import { PDFDocument, degrees } from 'pdf-lib';

import type { Result } from '../types/result';
import { err, ok } from '../types/result';
import { isJpeg, isPng } from './load';

export type PdfImageRotation = 0 | 90 | 180 | 270;

export type PdfImageInput = {
  bytes: Uint8Array;
  format: 'png' | 'jpeg';
  rotation?: PdfImageRotation;
};

const ROTATIONS: readonly number[] = [0, 90, 180, 270];

export async function imagesToPdf(images: readonly PdfImageInput[]): Promise<Result<Uint8Array>> {
  if (images.length === 0) {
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
      const page = document.addPage(swap ? [height, width] : [width, height]);

      if (rotation === 0) {
        page.drawImage(embedded, { x: 0, y: 0, width, height });
      } else if (rotation === 90) {
        page.drawImage(embedded, { x: height, y: 0, width, height, rotate: degrees(90) });
      } else if (rotation === 180) {
        page.drawImage(embedded, { x: width, y: height, width, height, rotate: degrees(180) });
      } else {
        page.drawImage(embedded, { x: 0, y: width, width, height, rotate: degrees(270) });
      }
    }

    const bytes = await document.save();
    return ok(new Uint8Array(bytes));
  } catch {
    return err('CORRUPT');
  }
}
