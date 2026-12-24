import { File, Paths } from 'expo-file-system';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

import type { ImageOptions, ImageFormat } from '@flipfile/shared';
import { err, ok, type Result } from '@flipfile/shared';

import { flattenToJpeg } from '../../modules/pdf-native';
import { imageErrorCode } from '../services/image-error';

const MAX_ENCODES = 8;

function mapFormat(format: ImageFormat): SaveFormat {
  if (format === 'jpeg') return SaveFormat.JPEG;
  if (format === 'webp') return SaveFormat.WEBP;
  return SaveFormat.PNG;
}

function toExponent(quality: number): number {
  return Math.max(0.01, Math.min(1, quality / 100));
}

export type ConvertedImage = { uri: string; width: number; height: number; sizeBytes: number };

type Actions = Parameters<typeof manipulateAsync>[1];

async function encode(
  sourceUri: string,
  actions: Actions,
  opts: ImageOptions,
  quality: number,
): Promise<ConvertedImage | null> {
  // JPEG tidak punya kanal alfa. Manipulasi dulu ke PNG (alfa dipertahankan),
  // lalu ratakan ke latar pilihan lewat native sebelum encode JPEG.
  const wantsJpeg = opts.format === 'jpeg';
  const result = await manipulateAsync(sourceUri, actions, {
    format: wantsJpeg ? SaveFormat.PNG : mapFormat(opts.format),
    compress: toExponent(quality),
  });
  if (!result?.uri) return null;

  if (wantsJpeg) {
    const outPath = `${Paths.cache.uri.replace(/\/+$/, '')}/flatten-${Date.now()}-${quality}.jpg`;
    const flat = await flattenToJpeg(result.uri, opts.background ?? '#FFFFFF', quality, outPath);
    if (flat.ok && flat.uri) {
      return {
        uri: flat.uri,
        width: flat.width ?? result.width,
        height: flat.height ?? result.height,
        sizeBytes: flat.bytes ?? 0,
      };
    }
  }

  const sizeBytes = new File(result.uri).size ?? 0;
  return { uri: result.uri, width: result.width, height: result.height, sizeBytes };
}

export async function convertImageNative(
  sourceUri: string,
  opts: ImageOptions,
): Promise<Result<ConvertedImage>> {
  try {
    const actions: Actions = [];

    if (opts.resize) {
      if (opts.resize.mode === 'percent') {
        // Faktor persen dihitung dari dimensi sumber; API native hanya menerima px.
        const factor = opts.resize.value / 100;
        actions.push({
          resize: { width: Math.max(1, Math.round((await sourceWidth(sourceUri)) * factor)) },
        });
      } else if (opts.resize.mode === '1080p') {
        actions.push({ resize: { width: 1920, height: 1080 } });
      } else {
        actions.push({ resize: { width: opts.resize.width, height: opts.resize.height } });
      }
    }

    if (opts.compression?.mode === 'target') {
      return await encodeToTarget(sourceUri, actions, opts, opts.compression.maxBytes);
    }

    const quality = opts.compression?.mode === 'quality' ? opts.compression.quality : 85;
    const encoded = await encode(sourceUri, actions, opts, quality);
    return encoded ? ok(encoded) : err('INTERNAL');
  } catch (e) {
    return err(imageErrorCode(e));
  }
}

/**
 * Cari kualitas tertinggi yang hasilnya ≤ maxBytes (pencarian biner ≤ 8 encode,
 * sama seperti desktop). PNG lossless tidak punya kualitas: bila hasil terbaik
 * masih terlalu besar, laporkan TARGET_UNMET agar UI menawarkan opsi lain.
 */
async function encodeToTarget(
  sourceUri: string,
  actions: Actions,
  opts: ImageOptions,
  maxBytes: number,
): Promise<Result<ConvertedImage>> {
  let lo = 1;
  let hi = 100;
  let best: ConvertedImage | null = null;
  let encodes = 0;

  while (lo <= hi && encodes < MAX_ENCODES) {
    const mid = Math.floor((lo + hi) / 2);
    encodes += 1;
    const candidate = await encode(sourceUri, actions, opts, mid);
    if (!candidate) break;
    if (candidate.sizeBytes <= maxBytes) {
      best = candidate;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (best) return ok(best);
  return err('TARGET_UNMET');
}

async function sourceWidth(uri: string): Promise<number> {
  // Render tanpa aksi hanya untuk membaca dimensi sumber.
  const info = await manipulateAsync(uri, [], {});
  return info.width;
}
