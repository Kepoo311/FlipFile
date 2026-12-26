import { PDFDocument, degrees } from 'pdf-lib';

import type { Result } from '../types/result';
import { err, ok } from '../types/result';
import { isJpeg, isPng } from './load';

export type PdfImageRotation = 0 | 90 | 180 | 270;

/** Ukuran halaman PDF untuk Gambar ke PDF (fitur #6). */
export type PdfPageSize = 'image' | 'a4' | 'letter';

/** Orientasi halaman; `auto` mengikuti bentuk gambar. */
export type PdfOrientation = 'auto' | 'portrait' | 'landscape';

export type PdfImageToPdfOptions = {
  pageSize?: PdfPageSize;
  orientation?: PdfOrientation;
};

export type PdfImageInput = {
  bytes: Uint8Array;
  format: 'png' | 'jpeg';
  rotation?: PdfImageRotation;
};

const ROTATIONS: readonly number[] = [0, 90, 180, 270];
const PAGE_SIZES: readonly PdfPageSize[] = ['image', 'a4', 'letter'];
const ORIENTATIONS: readonly PdfOrientation[] = ['auto', 'portrait', 'landscape'];

/** Ukuran tetap dalam poin (72 dpi): A4 = 210×297 mm, Letter = 8,5×11 inci. */
const NAMED_SIZES: Record<'a4' | 'letter', { portrait: [number, number] }> = {
  a4: { portrait: [595.28, 841.89] },
  letter: { portrait: [612, 792] },
};

export type PageBox = {
  pageWidth: number;
  pageHeight: number;
  /** Posisi & ukuran gambar setelah diskalakan agar muat (contain, tanpa crop). */
  drawX: number;
  drawY: number;
  drawWidth: number;
  drawHeight: number;
};

/**
 * Hitung kotak halaman dan posisi gambar. `imageWidth/imageHeight` adalah
 * dimensi gambar SETELAH rotasi (90/270 sudah ditukar). Tanpa pageSize /
 * orientation (default) halaman = dimensi gambar 1 px = 1 pt, sama seperti
 * perilaku lama.
 */
export function fitImagePage(
  imageWidth: number,
  imageHeight: number,
  options: PdfImageToPdfOptions = {},
): PageBox {
  const pageSize = options.pageSize ?? 'image';
  const orientation = options.orientation ?? 'auto';
  const imageLandscape = imageWidth > imageHeight;

  let pageWidth: number;
  let pageHeight: number;
  if (pageSize === 'image') {
    const swap =
      (orientation === 'portrait' && imageLandscape) ||
      (orientation === 'landscape' && !imageLandscape && imageWidth !== imageHeight);
    pageWidth = swap ? imageHeight : imageWidth;
    pageHeight = swap ? imageWidth : imageHeight;
  } else {
    const [shortSide, longSide] = NAMED_SIZES[pageSize].portrait;
    const landscape =
      orientation === 'landscape' || (orientation === 'auto' && imageLandscape);
    pageWidth = landscape ? longSide : shortSide;
    pageHeight = landscape ? shortSide : longSide;
  }

  const scale = Math.min(pageWidth / imageWidth, pageHeight / imageHeight);
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  return {
    pageWidth,
    pageHeight,
    drawWidth,
    drawHeight,
    drawX: (pageWidth - drawWidth) / 2,
    drawY: (pageHeight - drawHeight) / 2,
  };
}

export async function imagesToPdf(
  images: readonly PdfImageInput[],
  options: PdfImageToPdfOptions = {},
): Promise<Result<Uint8Array>> {
  if (images.length === 0) {
    return err('INVALID_INPUT');
  }

  const pageSize = options.pageSize ?? 'image';
  const orientation = options.orientation ?? 'auto';
  if (!PAGE_SIZES.includes(pageSize) || !ORIENTATIONS.includes(orientation)) {
    return err('INVALID_INPUT');
  }

  for (const image of images) {
    if (!(image.bytes instanceof Uint8Array) || image.bytes.length === 0) {
      return err('INVALID_INPUT');
    }
    if (image.format === 'png' && !isPng(image.bytes)) {
      return err('CORRUPT');
    }
    if (image.format === 'jpeg' && !isJpeg(image.bytes)) {
      return err('CORRUPT');
    }
    if (!ROTATIONS.includes(image.rotation ?? 0)) {
      return err('INVALID_INPUT');
    }
  }

  try {
    const document = await PDFDocument.create();

    for (const image of images) {
      const embedded =
        image.format === 'png'
          ? await document.embedPng(image.bytes)
          : await document.embedJpg(image.bytes);
      const width = embedded.width;
      const height = embedded.height;
      const rotation = image.rotation ?? 0;
      const swap = rotation === 90 || rotation === 270;
      const placedWidth = swap ? height : width;
      const placedHeight = swap ? width : height;

      const box = fitImagePage(placedWidth, placedHeight, { pageSize, orientation });
      const page = document.addPage([box.pageWidth, box.pageHeight]);

      // `drawImage` memakai skala (width, height) lalu memutar di sekitar titik
      // (x, y); posisi titik itu bergantung rotasi agar gambar muat di kotak.
      if (rotation === 0) {
        page.drawImage(embedded, {
          x: box.drawX,
          y: box.drawY,
          width: box.drawWidth,
          height: box.drawHeight,
        });
      } else if (rotation === 90) {
        page.drawImage(embedded, {
          x: box.drawX + box.drawWidth,
          y: box.drawY,
          width: box.drawHeight,
          height: box.drawWidth,
          rotate: degrees(90),
        });
      } else if (rotation === 180) {
        page.drawImage(embedded, {
          x: box.drawX + box.drawWidth,
          y: box.drawY + box.drawHeight,
          width: box.drawWidth,
          height: box.drawHeight,
          rotate: degrees(180),
        });
      } else {
        page.drawImage(embedded, {
          x: box.drawX,
          y: box.drawY + box.drawHeight,
          width: box.drawHeight,
          height: box.drawWidth,
          rotate: degrees(270),
        });
      }
    }

    const bytes = await document.save();
    return ok(new Uint8Array(bytes));
  } catch {
    return err('CORRUPT');
  }
}
