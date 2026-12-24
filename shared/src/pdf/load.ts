import { PDFDocument } from 'pdf-lib';

import type { Result } from '../types/result';
import { err, ok } from '../types/result';
import { hasPdfHeader } from '../utils/signatures';

export { isJpeg, isPng, startsWith } from '../utils/signatures';

export async function loadPdf(bytes: Uint8Array): Promise<Result<PDFDocument>> {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
    return err('INVALID_INPUT');
  }
  if (!hasPdfHeader(bytes)) {
    return err('CORRUPT');
  }

  try {
    const document = await PDFDocument.load(bytes, { updateMetadata: false });
    if (document.getPageCount() < 1) {
      return err('CORRUPT');
    }
    return ok(document);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.toLowerCase().includes('encrypt')) {
      return err('PDF_LOCKED');
    }
    return err('CORRUPT');
  }
}
