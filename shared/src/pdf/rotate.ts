import { degrees } from 'pdf-lib';

import type { Result } from '../types/result';
import { err, ok } from '../types/result';
import { loadPdf } from './load';

export type PageRotation = 90 | 180 | 270;

export type PageEdit = {
  page: number;
  rotate?: PageRotation;
  delete?: boolean;
};

function normalizeRotation(angle: number): number {
  const normalized = ((angle % 360) + 360) % 360;
  return normalized;
}

export async function rotateOrDeletePages(
  sourceBytes: Uint8Array,
  edits: readonly PageEdit[],
): Promise<Result<Uint8Array>> {
  const loaded = await loadPdf(sourceBytes);
  if (!loaded.ok) {
    return loaded;
  }

  const document = loaded.value;
  const pageCount = document.getPageCount();
  if (pageCount < 1) {
    return err('CORRUPT');
  }
  if (edits.length === 0) {
    return err('INVALID_INPUT');
  }

  const touched = new Set<number>();
  for (const edit of edits) {
    if (!Number.isInteger(edit.page) || edit.page < 1 || edit.page > pageCount) {
      return err('BAD_RANGE');
    }
    if (touched.has(edit.page)) {
      return err('INVALID_INPUT');
    }
    touched.add(edit.page);
    if (edit.rotate !== undefined && ![90, 180, 270].includes(edit.rotate)) {
      return err('INVALID_INPUT');
    }
    if (edit.delete === true && edit.rotate !== undefined) {
      return err('INVALID_INPUT');
    }
  }

  const deletions = edits.filter((edit) => edit.delete === true);
  if (pageCount - deletions.length < 1) {
    return err('INVALID_INPUT');
  }

  try {
    for (const edit of edits) {
      if (edit.delete === true) {
        continue;
      }
      if (edit.rotate !== undefined) {
        const page = document.getPage(edit.page - 1);
        const current = page.getRotation().angle;
        page.setRotation(degrees(normalizeRotation(current + edit.rotate)));
      }
    }

    const deleteIndices = deletions.map((edit) => edit.page - 1).sort((a, b) => b - a);
    for (const index of deleteIndices) {
      document.removePage(index);
    }

    const bytes = await document.save();
    return ok(new Uint8Array(bytes));
  } catch {
    return err('INTERNAL');
  }
}
