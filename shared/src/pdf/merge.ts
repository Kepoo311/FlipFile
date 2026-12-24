import { PDFDocument } from 'pdf-lib';

import type { PageRef } from '../types/file';
import type { Result } from '../types/result';
import { err, ok } from '../types/result';
import { loadPdf } from './load';

export async function mergePdf(
  sources: Readonly<Record<string, Uint8Array>>,
  order: readonly PageRef[],
): Promise<Result<Uint8Array>> {
  const sourceIds = Object.keys(sources);
  if (sourceIds.length < 2 || order.length === 0) {
    return err('INVALID_INPUT');
  }

  const loaded = new Map<string, PDFDocument>();
  for (const id of sourceIds) {
    const bytes = sources[id];
    if (!bytes) {
      return err('INVALID_INPUT');
    }
    const result = await loadPdf(bytes);
    if (!result.ok) {
      return result;
    }
    loaded.set(id, result.value);
  }

  const seen = new Set<string>();
  for (const ref of order) {
    if (!Number.isInteger(ref.page) || ref.page < 1) {
      return err('BAD_RANGE');
    }
    const source = loaded.get(ref.fileId);
    if (!source) {
      return err('INVALID_INPUT');
    }
    if (ref.page > source.getPageCount()) {
      return err('BAD_RANGE');
    }
    const key = `${ref.fileId}#${ref.page}`;
    if (seen.has(key)) {
      return err('INVALID_INPUT');
    }
    seen.add(key);
  }

  try {
    const output = await PDFDocument.create();
    for (const ref of order) {
      const source = loaded.get(ref.fileId);
      if (!source) {
        return err('INVALID_INPUT');
      }
      const [copied] = await output.copyPages(source, [ref.page - 1]);
      if (!copied) {
        return err('INTERNAL');
      }
      output.addPage(copied);
    }

    const bytes = await output.save();
    return ok(new Uint8Array(bytes));
  } catch {
    return err('INTERNAL');
  }
}
