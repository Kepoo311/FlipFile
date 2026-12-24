import { PDFDocument } from 'pdf-lib';

import type { Result } from '../types/result';
import { err, ok } from '../types/result';
import { loadPdf } from './load';
import { parsePageRange } from './parse-page-range';

export type SplitMode = 'extract' | 'perPage';

export type SplitResultFile = {
  name: string;
  bytes: Uint8Array;
};

export function pageFileName(page: number, extension = 'pdf'): string {
  return `halaman_${page}.${extension}`;
}

async function copyPagesToNewDocument(
  source: PDFDocument,
  pages: readonly number[],
): Promise<Result<Uint8Array>> {
  try {
    const output = await PDFDocument.create();
    const copied = await output.copyPages(
      source,
      pages.map((page) => page - 1),
    );
    for (const page of copied) {
      output.addPage(page);
    }
    const bytes = await output.save();
    return ok(new Uint8Array(bytes));
  } catch {
    return err('INTERNAL');
  }
}

export async function splitPdf(
  sourceBytes: Uint8Array,
  mode: SplitMode,
  pagesInput?: string,
): Promise<Result<SplitResultFile[]>> {
  const loaded = await loadPdf(sourceBytes);
  if (!loaded.ok) {
    return loaded;
  }

  const source = loaded.value;
  const pageCount = source.getPageCount();
  if (pageCount < 1) {
    return err('CORRUPT');
  }

  const parsed = parsePageRange(pagesInput ?? `1-${pageCount}`, pageCount);
  if (!parsed.ok) {
    return parsed;
  }
  const pages = parsed.value;

  if (mode === 'extract') {
    const bytes = await copyPagesToNewDocument(source, pages);
    if (!bytes.ok) {
      return bytes;
    }
    return ok([{ name: 'hasil.pdf', bytes: bytes.value }]);
  }

  if (mode !== 'perPage') {
    return err('INVALID_INPUT');
  }

  const files: SplitResultFile[] = [];
  for (const page of pages) {
    const bytes = await copyPagesToNewDocument(source, [page]);
    if (!bytes.ok) {
      return bytes;
    }
    files.push({ name: pageFileName(page), bytes: bytes.value });
  }
  return ok(files);
}
