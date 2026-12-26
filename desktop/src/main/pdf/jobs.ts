import { readFile } from 'node:fs/promises';

import {
  err,
  imagesToPdf,
  mergePdf,
  ok,
  rotateOrDeletePages,
  splitPdf,
  type ErrorCode,
  type PageEdit,
  type PageRef,
  type Result,
} from '@flipfile/shared';

import { storeOutput, type OutputItem } from '../outputs';
import { convertImage } from '../image/convert';

export type PdfSource = { id: string; name: string; path: string };

export type PdfSummary = {
  outputs: OutputItem[];
  failures: { name: string; code: ErrorCode }[];
  canceled: boolean;
};

function fail(name: string, code: ErrorCode): PdfSummary {
  return { outputs: [], failures: [{ name, code }], canceled: false };
}

async function readSource(source: PdfSource): Promise<Result<Uint8Array>> {
  try {
    return ok(new Uint8Array(await readFile(source.path)));
  } catch {
    return err('NO_ACCESS');
  }
}

export type MergeRequest = { sources: readonly PdfSource[]; order: readonly PageRef[] };

export async function runMerge(request: MergeRequest): Promise<PdfSummary> {
  if (request.sources.length < 2) return fail('merge', 'INVALID_INPUT');
  for (const ref of request.order) {
    if (!request.sources.some((source) => source.id === ref.fileId)) {
      return fail('merge', 'INVALID_INPUT');
    }
  }

  const sources: Record<string, Uint8Array> = {};
  for (const source of request.sources) {
    const bytes = await readSource(source);
    if (!bytes.ok) return fail(source.name, bytes.code);
    sources[source.id] = bytes.value;
  }

  const merged = await mergePdf(sources, request.order);
  if (!merged.ok) return fail('merge', merged.code);

  const stored = await storeOutput({
    name: 'gabungan.pdf',
    mime: 'application/pdf',
    bytes: merged.value,
  });
  return stored.ok
    ? { outputs: [stored.item], failures: [], canceled: false }
    : fail('merge', stored.code);
}

export type SplitRequest = {
  source: PdfSource;
  mode: 'extract' | 'perPage';
  pages?: string;
};

export async function runSplit(request: SplitRequest): Promise<PdfSummary> {
  const bytes = await readSource(request.source);
  if (!bytes.ok) return fail(request.source.name, bytes.code);

  const split = await splitPdf(bytes.value, request.mode, request.pages);
  if (!split.ok) return fail(request.source.name, split.code);

  const outputs: OutputItem[] = [];
  for (const file of split.value) {
    const stored = await storeOutput({
      name: file.name,
      mime: 'application/pdf',
      bytes: file.bytes,
    });
    if (!stored.ok) return fail(request.source.name, stored.code);
    outputs.push(stored.item);
  }
  return { outputs, failures: [], canceled: false };
}

export type RotateRequest = { source: PdfSource; edits: readonly PageEdit[] };

export async function runRotate(request: RotateRequest): Promise<PdfSummary> {
  const bytes = await readSource(request.source);
  if (!bytes.ok) return fail(request.source.name, bytes.code);

  const edited = await rotateOrDeletePages(bytes.value, request.edits);
  if (!edited.ok) return fail(request.source.name, edited.code);

  const stored = await storeOutput({
    name: 'hasil.pdf',
    mime: 'application/pdf',
    bytes: edited.value,
  });
  return stored.ok
    ? { outputs: [stored.item], failures: [], canceled: false }
    : fail('hasil', stored.code);
}

export type ImagesToPdfRequest = {
  images: readonly {
    id: string;
    name: string;
    path: string;
    format: 'png' | 'jpeg' | 'webp';
    rotation?: 0 | 90 | 180 | 270;
  }[];
  /** Ukuran halaman & orientasi (fitur #6); default 'image' + 'auto'. */
  pageSize?: 'image' | 'a4' | 'letter';
  orientation?: 'auto' | 'portrait' | 'landscape';
};

/**
 * `imagesToPdf` (pdf-lib) hanya mengenal PNG/JPEG. WebP ditranscode lokal dulu
 * ke PNG — PNG dipilih agar kanal alfa WebP tidak hilang (paritas Android).
 * PNG/JPEG tidak disentuh sehingga hasil lama tidak berubah.
 */
async function normalizeForPdf(
  image: ImagesToPdfRequest['images'][number],
): Promise<Result<{ bytes: Uint8Array; format: 'png' | 'jpeg' }>> {
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await readFile(image.path));
  } catch {
    return err('NO_ACCESS');
  }
  if (image.format !== 'webp') {
    return ok({ bytes, format: image.format });
  }

  const transcoded = await convertImage(bytes, { format: 'png' });
  if (!transcoded.ok) return err(transcoded.code);
  return ok({ bytes: transcoded.value.bytes, format: 'png' });
}

export async function runImagesToPdf(request: ImagesToPdfRequest): Promise<PdfSummary> {
  if (request.images.length === 0) return fail('images', 'INVALID_INPUT');

  const loaded: { bytes: Uint8Array; format: 'png' | 'jpeg'; rotation?: 0 | 90 | 180 | 270 }[] = [];
  for (const image of request.images) {
    const normalized = await normalizeForPdf(image);
    if (!normalized.ok) return fail(image.name, normalized.code);
    loaded.push({
      bytes: normalized.value.bytes,
      format: normalized.value.format,
      ...(image.rotation === undefined ? {} : { rotation: image.rotation }),
    });
  }

  const pdf = await imagesToPdf(loaded, {
    ...(request.pageSize === undefined ? {} : { pageSize: request.pageSize }),
    ...(request.orientation === undefined ? {} : { orientation: request.orientation }),
  });
  if (!pdf.ok) return fail('images', pdf.code);

  const stored = await storeOutput({
    name: 'gambar.pdf',
    mime: 'application/pdf',
    bytes: pdf.value,
  });
  return stored.ok
    ? { outputs: [stored.item], failures: [], canceled: false }
    : fail('images', stored.code);
}
