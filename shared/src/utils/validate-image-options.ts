import type { ImageFormat } from '../types/file';
import {
  DEFAULT_JPEG_BACKGROUND,
  DEFAULT_QUALITY,
  MAX_CUSTOM_DIMENSION,
  QUALITY_MAX,
  QUALITY_MIN,
  type Compression,
  type ImageOptions,
  type Resize,
} from '../types/options';
import type { Result } from '../types/result';
import { err, ok } from '../types/result';

const IMAGE_FORMATS: readonly ImageFormat[] = ['png', 'jpeg', 'webp'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isImageFormat(value: unknown): value is ImageFormat {
  return typeof value === 'string' && (IMAGE_FORMATS as readonly string[]).includes(value);
}

function normalizeHexColor(value: string): string | null {
  const match = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const raw = (match[1] ?? '').toUpperCase();
  if (raw.length === 3) {
    return `#${raw[0] ?? ''}${raw[0] ?? ''}${raw[1] ?? ''}${raw[1] ?? ''}${raw[2] ?? ''}${raw[2] ?? ''}`;
  }
  return `#${raw}`;
}

function parseResize(value: unknown): Result<Resize> {
  if (!isRecord(value)) {
    return err('INVALID_INPUT');
  }

  switch (value['mode']) {
    case 'percent': {
      const percent = value['value'];
      if (percent === 50 || percent === 75) {
        return ok({ mode: 'percent', value: percent });
      }
      return err('INVALID_INPUT');
    }
    case '1080p':
      return ok({ mode: '1080p' });
    case 'custom': {
      const width = value['width'];
      const height = value['height'];
      const lockRatio = value['lockRatio'];
      if (
        typeof width !== 'number' ||
        typeof height !== 'number' ||
        typeof lockRatio !== 'boolean' ||
        !Number.isInteger(width) ||
        !Number.isInteger(height)
      ) {
        return err('INVALID_INPUT');
      }
      if (width < 1 || height < 1) {
        return err('INVALID_INPUT');
      }
      if (width > MAX_CUSTOM_DIMENSION || height > MAX_CUSTOM_DIMENSION) {
        return err('LIMIT');
      }
      return ok({ mode: 'custom', width, height, lockRatio });
    }
    default:
      return err('INVALID_INPUT');
  }
}

function parseCompression(value: unknown, format: ImageFormat): Result<Compression> {
  if (!isRecord(value)) {
    return err('INVALID_INPUT');
  }

  switch (value['mode']) {
    case 'quality': {
      const quality = value['quality'];
      if (format === 'png') {
        return err('INVALID_INPUT');
      }
      if (
        typeof quality !== 'number' ||
        !Number.isInteger(quality) ||
        quality < QUALITY_MIN ||
        quality > QUALITY_MAX
      ) {
        return err('INVALID_INPUT');
      }
      return ok({ mode: 'quality', quality });
    }
    case 'target': {
      const maxBytes = value['maxBytes'];
      if (typeof maxBytes !== 'number' || !Number.isInteger(maxBytes) || maxBytes < 1) {
        return err('INVALID_INPUT');
      }
      return ok({ mode: 'target', maxBytes });
    }
    default:
      return err('INVALID_INPUT');
  }
}

export function parseImageOptions(input: unknown): Result<ImageOptions> {
  if (!isRecord(input)) {
    return err('INVALID_INPUT');
  }

  const format = input['format'];
  if (typeof format !== 'string') {
    return err('INVALID_INPUT');
  }
  if (!isImageFormat(format)) {
    return err('UNSUPPORTED');
  }

  const parsed: ImageOptions = { format };

  const background = input['background'];
  if (background !== undefined) {
    if (format !== 'jpeg' || typeof background !== 'string') {
      return err('INVALID_INPUT');
    }
    const normalized = normalizeHexColor(background);
    if (!normalized) {
      return err('INVALID_INPUT');
    }
    parsed.background = normalized;
  } else if (format === 'jpeg') {
    parsed.background = DEFAULT_JPEG_BACKGROUND;
  }

  const resize = input['resize'];
  if (resize !== undefined) {
    const parsedResize = parseResize(resize);
    if (!parsedResize.ok) {
      return parsedResize;
    }
    parsed.resize = parsedResize.value;
  }

  const compression = input['compression'];
  if (compression !== undefined) {
    const parsedCompression = parseCompression(compression, format);
    if (!parsedCompression.ok) {
      return parsedCompression;
    }
    parsed.compression = parsedCompression.value;
  } else if (format !== 'png') {
    parsed.compression = { mode: 'quality', quality: DEFAULT_QUALITY };
  }

  const rotation = input['rotation'];
  if (rotation !== undefined) {
    if (rotation !== 0 && rotation !== 90 && rotation !== 180 && rotation !== 270) {
      return err('INVALID_INPUT');
    }
    if (rotation !== 0) {
      parsed.rotation = rotation;
    }
  }

  return ok(parsed);
}
