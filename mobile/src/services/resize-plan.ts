import type { ImageOptions, Resize } from '@flipfile/shared';

export type SourceSize = { width: number; height: number };

export type ResizeAction = { resize: { width?: number; height?: number } };

function normalizeSource(source: SourceSize): SourceSize | null {
  const width = Math.round(source.width);
  const height = Math.round(source.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    return null;
  }
  return { width, height };
}

/**
 * Perhitungan aksi resize murni untuk adapter Android (tanpa modul native).
 * Mengikuti kontrak `shared` (`TECH_SPEC.md` §6 poin 3):
 * - persen: dari dimensi sumber, bulat terdekat, minimal 1 px;
 * - 1080p: muat dalam 1920×1080 (lanskap) atau 1080×1920 (potret), tanpa crop
 *   dan tanpa pembesaran, rasio sumber dipertahankan;
 * - kustom: tanpa kunci rasio memakai lebar/tinggi yang diminta; dengan kunci
 *   rasio hanya lebar yang dikirim agar native menghitung tinggi proporsional
 *   (sama seperti `ResizeTransformer`: satu sisi → sisi lain ikut rasio sumber).
 */
export function resizeAction(resize: Resize | undefined, source: SourceSize): ResizeAction | null {
  if (!resize) return null;
  const size = normalizeSource(source);
  if (!size) return null;

  switch (resize.mode) {
    case 'percent': {
      const factor = resize.value / 100;
      return {
        resize: {
          width: Math.max(1, Math.round(size.width * factor)),
          height: Math.max(1, Math.round(size.height * factor)),
        },
      };
    }
    case '1080p': {
      const landscape = size.width >= size.height;
      const maxWidth = landscape ? 1920 : 1080;
      const maxHeight = landscape ? 1080 : 1920;
      const scale = Math.min(1, maxWidth / size.width, maxHeight / size.height);
      if (scale === 1) return null;
      return {
        resize: {
          width: Math.max(1, Math.round(size.width * scale)),
          height: Math.max(1, Math.round(size.height * scale)),
        },
      };
    }
    case 'custom': {
      const width = Math.max(1, Math.round(resize.width));
      const height = Math.max(1, Math.round(resize.height));
      if (!resize.lockRatio) {
        return { resize: { width, height } };
      }
      // Kunci rasio: kirim satu sisi; tinggi mengikuti rasio sumber di native.
      return { resize: { width } };
    }
    default:
      return null;
  }
}

/**
 * Ukuran kustom dengan kunci rasio: sisi yang terakhir diubah menentukan sisi
 * lain mengikuti rasio sumber (sama seperti `ImageOptionsPanel` desktop).
 */
export function lockedCustomSize(
  source: SourceSize,
  changed: 'width' | 'height',
  value: number,
): SourceSize {
  const size = normalizeSource(source) ?? { width: 1, height: 1 };
  const ratio = size.width / size.height;
  if (changed === 'width') {
    return {
      width: Math.max(1, Math.round(value)),
      height: Math.max(1, Math.round(value / ratio)),
    };
  }
  return {
    width: Math.max(1, Math.round(value * ratio)),
    height: Math.max(1, Math.round(value)),
  };
}

/**
 * Aksi resize untuk `convertImageNative`: 1080p pada gambar yang sudah muat
 * (skala 1) tidak mengubah ukuran; fungsi ini mengembalikan `null` agar
 * pemanggil menjalankan encode tanpa aksi resize (rasio & ukuran tetap).
 */
export function resizeActionFor(options: ImageOptions, source: SourceSize): ResizeAction | null {
  return resizeAction(options.resize, source);
}
