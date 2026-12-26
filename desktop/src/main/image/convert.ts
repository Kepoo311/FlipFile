import { readFile } from 'node:fs/promises';

import sharp, { type Sharp } from 'sharp';

import {
  err,
  ok,
  parseImageOptions,
  type ErrorCode,
  type ImageFormat,
  type ImageOptions,
  type Resize,
  type Result,
} from '@flipfile/shared';

const EXTENSION: Record<ImageFormat, string> = { png: 'png', jpeg: 'jpg', webp: 'webp' };
const MIME: Record<ImageFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};
const MAX_ENCODES = 8;
const MAX_OUTPUT_PIXELS = 100_000_000;

export type EncodedImage = {
  bytes: Uint8Array;
  format: ImageFormat;
  width: number;
  height: number;
  extension: string;
  mime: string;
  quality?: number;
};

type Rgb = { r: number; g: number; b: number };

function normalizeHex(value: string): Rgb {
  const hex = value.replace('#', '');
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
  };
}

export function targetDimensions(
  resize: Resize | undefined,
  width: number,
  height: number,
): { width: number; height: number } {
  if (!resize) return { width, height };

  switch (resize.mode) {
    case 'percent': {
      const factor = resize.value / 100;
      return {
        width: Math.max(1, Math.round(width * factor)),
        height: Math.max(1, Math.round(height * factor)),
      };
    }
    case '1080p': {
      const landscape = width >= height;
      const maxWidth = landscape ? 1920 : 1080;
      const maxHeight = landscape ? 1080 : 1920;
      const scale = Math.min(1, maxWidth / width, maxHeight / height);
      return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
      };
    }
    case 'custom':
      return { width: resize.width, height: resize.height };
    default:
      return { width, height };
  }
}

function encode(
  pipeline: Sharp,
  format: ImageFormat,
  options: { quality?: number; background: Rgb; palette?: boolean },
): Sharp {
  switch (format) {
    case 'jpeg':
      return pipeline.flatten({ background: options.background }).jpeg({
        quality: options.quality ?? 85,
        mozjpeg: true,
        chromaSubsampling: '4:2:0',
      });
    case 'webp':
      return pipeline.webp({ quality: options.quality ?? 85, alphaQuality: 100, effort: 4 });
    case 'png':
      return pipeline.png({
        compressionLevel: 9,
        palette: options.palette === true,
        adaptiveFiltering: true,
      });
    default:
      return pipeline;
  }
}

async function encodeOnce(
  source: Uint8Array,
  options: ImageOptions,
  encodeOptions: { quality?: number; background: Rgb; palette?: boolean },
): Promise<EncodedImage> {
  // `.rotate()` tanpa argumen = ikuti orientasi EXIF; dengan sudut = rotasi
  // tambahan pengguna (fitur #5) diterapkan SEBELUM resize & encode sehingga
  // 90°/270° menukar lebar dan tinggi hasil.
  const extra = options.rotation ?? 0;
  let base = sharp(Buffer.from(source), { failOn: 'none', animated: false }).rotate();
  const meta = await base.metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (width < 1 || height < 1) {
    throw new Error('DIMENSION');
  }
  if (extra !== 0) {
    base = base.rotate(extra);
  }

  // sharp menerapkan `rotate()` sebelum resize; dimensi target dihitung dari
  // gambar yang SUDAH diputar agar 90°/270° menukar sumbu dengan benar.
  const swap = extra === 90 || extra === 270;
  const box = targetDimensions(options.resize, swap ? height : width, swap ? width : height);
  if (box.width * box.height > MAX_OUTPUT_PIXELS) {
    throw new Error('LIMIT');
  }

  let pipeline = base;
  if (options.resize) {
    pipeline = pipeline.resize({ width: box.width, height: box.height, fit: 'fill' });
  }

  const { data, info } = await encode(pipeline, options.format, encodeOptions).toBuffer({
    resolveWithObject: true,
  });

  return {
    bytes: new Uint8Array(data),
    format: options.format,
    width: info.width,
    height: info.height,
    extension: EXTENSION[options.format],
    mime: MIME[options.format],
    ...(encodeOptions.quality === undefined ? {} : { quality: encodeOptions.quality }),
  };
}

function mapError(error: unknown): ErrorCode {
  const message = error instanceof Error ? error.message : '';
  if (message === 'LIMIT') return 'LIMIT';
  if (message === 'DIMENSION') return 'CORRUPT';
  if (/corrupt|unsupported image format|not a valid|premature end/i.test(message)) return 'CORRUPT';
  return 'INTERNAL';
}

export async function convertImage(
  source: Uint8Array,
  rawOptions: unknown,
): Promise<Result<EncodedImage>> {
  const parsed = parseImageOptions(rawOptions);
  if (!parsed.ok) return parsed;

  const options = parsed.value;
  const background = normalizeHex(options.background ?? '#FFFFFF');

  try {
    const compression = options.compression;

    if (!compression || compression.mode === 'quality') {
      return ok(
        await encodeOnce(source, options, {
          background,
          ...(compression?.mode === 'quality' ? { quality: compression.quality } : {}),
        }),
      );
    }

    const limit = compression.maxBytes;

    if (options.format === 'png') {
      const plain = await encodeOnce(source, options, { background });
      if (plain.bytes.length <= limit) return ok(plain);
      const palette = await encodeOnce(source, options, { background, palette: true });
      if (palette.bytes.length <= limit) return ok(palette);
      return err('TARGET_UNMET');
    }

    let best: EncodedImage | null = null;
    let low = 1;
    let high = 100;
    let encodes = 0;

    while (low <= high && encodes < MAX_ENCODES) {
      const quality = Math.floor((low + high) / 2);
      const encoded = await encodeOnce(source, options, { background, quality });
      encodes += 1;
      if (encoded.bytes.length <= limit) {
        best = encoded;
        low = quality + 1;
      } else {
        high = quality - 1;
      }
    }

    return best ? ok(best) : err('TARGET_UNMET');
  } catch (error) {
    return err(mapError(error));
  }
}

export type ImageInfo = {
  width: number;
  height: number;
  format: string;
  hasAlpha: boolean;
  orientation: number;
};

export async function readImageInfo(source: Uint8Array): Promise<ImageInfo | null> {
  try {
    const meta = await sharp(Buffer.from(source), { failOn: 'none' }).metadata();
    if (!meta.width || !meta.height) return null;
    return {
      width: meta.width,
      height: meta.height,
      format: meta.format ?? 'unknown',
      hasAlpha: meta.hasAlpha === true,
      orientation: meta.orientation ?? 1,
    };
  } catch {
    return null;
  }
}

export async function infoFromPath(path: string): Promise<ImageInfo | null> {
  try {
    return await readImageInfo(new Uint8Array(await readFile(path)));
  } catch {
    return null;
  }
}
