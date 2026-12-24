import type { ImageFormat } from './file';

export type Resize =
  | { mode: 'percent'; value: 50 | 75 }
  | { mode: '1080p' }
  | { mode: 'custom'; width: number; height: number; lockRatio: boolean };

export type Compression =
  | { mode: 'quality'; quality: number }
  | { mode: 'target'; maxBytes: number };

export type ImageOptions = {
  format: ImageFormat;
  background?: string;
  resize?: Resize;
  compression?: Compression;
};

export const DEFAULT_QUALITY = 85;
export const QUALITY_MIN = 1;
export const QUALITY_MAX = 100;
export const DEFAULT_JPEG_BACKGROUND = '#FFFFFF';

export const MAX_CUSTOM_DIMENSION = 16384;
