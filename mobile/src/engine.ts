import { Directory, File, Paths } from 'expo-file-system';

import {
  imagesToPdf,
  mergePdf,
  parsePageRange,
  rotateOrDeletePages,
  splitPdf,
  type ErrorCode,
  type ImageOptions,
  type PageEdit,
  type PageRef,
  type PdfImageInput,
  type PdfImageRotation,
  type SplitMode,
} from '@flipfile/shared';

import { convertImageNative } from './adapters/image-native';
import { renderPdfToFiles } from '../modules/pdf-native';
import type { CachedEntry } from './services/file-registry';
import { diskErrorCode } from './services/disk-error';
import { collectMergeSources } from './services/merge-sources';
import { pdfExportRequests } from './services/pdf-export-requests';

// ─── helpers ─────────────────────────────────────────────────────────────────

function stripExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

async function readAll(uri: string): Promise<Uint8Array> {
  return new Uint8Array(await new File(uri).bytes());
}

function ensureExtension(name: string, ext: string): string {
  const dot = name.lastIndexOf('.');
  const cur = dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
  if (cur === ext) return name;
  return `${name}.${ext}`;
}

// ─── result shapes ────────────────────────────────────────────────────────────

export type ProcessResult = {
  ok: boolean;
  outputs: ProcessOutput[];
  failures: ProcessFailure[];
  /** Dihentikan pengguna di tengah antrean; hasil yang sudah jadi tetap ada. */
  canceled: boolean;
};

export type RunControl = {
  isCanceled?: () => boolean;
};

export type ProcessOutput = {
  name: string;
  uri: string;
  /** URI file nyata di disk (untuk Simpan/Bagikan); kosong bila penulisan gagal. */
  fileUri: string;
  sizeBytes: number;
  mime: string;
  width?: number;
  height?: number;
  /** Diisi bila file gagal ditulis (mis. NO_SPACE). */
  errorCode?: ErrorCode;
  /** Ukuran sumber (byte) bila diketahui, untuk perbandingan sebelum → sesudah. */
  sourceBytes?: number;
};

export type ProcessFailure = {
  fileId?: string;
  name: string;
  code: ErrorCode;
};

export type ConversionProgress = {
  done: number;
  total: number;
  name: string;
};

export type ProcessCallback = (progress: ConversionProgress) => void;

// ─── output management ────────────────────────────────────────────────────────

const _outputDir = new Directory(Paths.cache, 'outputs');
let _outputSequence = 0;

let _outputs: ProcessOutput[] = [];

export function mobileReset(): void {
  _outputs = [];
  _outputSequence = 0;
  try {
    _outputDir.list().forEach((f) => f.delete());
  } catch {
    // ignore
  }
}

function _store(
  name: string,
  mime: string,
  bytes: Uint8Array,
): ProcessOutput | null {
  _outputSequence += 1;
  const output: ProcessOutput = {
    name,
    uri: '',
    fileUri: '',
    sizeBytes: bytes.length,
    mime,
  };
  try {
    const cacheBase = Paths.cache.uri.replace(/\/+$/, '');
    const safeName = name.replace(/[/\\?%*:|"<>]/g, '_');
    const dest = new File(`${cacheBase}/outputs/${safeName}_${_outputSequence}`);
    dest.create({ intermediates: true, overwrite: true });
    dest.write(bytes);
    output.uri = dest.uri;
    output.fileUri = dest.uri;
  } catch (error) {
    output.uri = '';
    output.errorCode = diskErrorCode(error);
  }
  _outputs.push(output);
  return output;
}

// ─── image tools ──────────────────────────────────────────────────────────────

async function runImageTool(
  files: readonly CachedEntry[],
  options: ImageOptions,
  onProgress: ProcessCallback,
  perFile?: Readonly<Record<string, ImageOptions>>,
  outputNames?: Readonly<Record<string, string>>,
  isCanceled?: () => boolean,
): Promise<{ outputs: ProcessOutput[]; failures: ProcessFailure[]; canceled: boolean }> {
  const outputs: ProcessOutput[] = [];
  const failures: ProcessFailure[] = [];
  let canceled = false;

  for (let i = 0; i < files.length; i++) {
    if (isCanceled?.()) {
      canceled = true;
      break;
    }
    const file = files[i];
    if (!file) continue;
    const { item, cacheUri } = file;
    onProgress({ done: i, total: files.length, name: item.name });
    const opts = perFile?.[item.id] ?? options;
    try {
      const result = await convertImageNative(cacheUri, opts);
      if (!result.ok) {
        failures.push({ fileId: item.id, name: item.name, code: result.code });
        continue;
      }
      const ext = opts.format;
      outputs.push({
        name: outputNames?.[item.id] ?? ensureExtension(stripExtension(item.name), ext),
        uri: result.value.uri,
        fileUri: result.value.uri,
        sizeBytes: result.value.sizeBytes,
        mime: `image/${ext === 'jpeg' ? 'jpeg' : ext}`,
        width: result.value.width,
        height: result.value.height,
        sourceBytes: item.sizeBytes,
      });
    } catch {
      failures.push({ fileId: item.id, name: item.name, code: 'INTERNAL' });
    }
  }
  onProgress({ done: outputs.length + failures.length, total: files.length, name: '' });

  return { outputs, failures, canceled };
}

// ─── PDF tools ─────────────────────────────────────────────────────────────────

async function runImageToPdf(
  files: readonly CachedEntry[],
  imageRotations: Readonly<Record<string, 0 | 90 | 180 | 270>>,
  pageOptions: { pageSize?: 'image' | 'a4' | 'letter'; orientation?: 'auto' | 'portrait' | 'landscape' } = {},
): Promise<{ outputs: ProcessOutput[]; failures: ProcessFailure[] }> {
  if (files.length === 0) {
    return { outputs: [], failures: [{ name: 'images', code: 'INVALID_INPUT' }] };
  }

  const inputs: PdfImageInput[] = [];
  const failures: ProcessFailure[] = [];

  for (const { item, cacheUri } of files) {
    const rot = imageRotations[item.id] ?? 0;
    const kind = item.kind;
    if (kind !== 'png' && kind !== 'jpeg' && kind !== 'webp') {
      failures.push({ fileId: item.id, name: item.name, code: 'UNSUPPORTED' });
      continue;
    }
    try {
      let bytes = await readAll(cacheUri);
      let format: 'png' | 'jpeg' = kind === 'webp' ? 'jpeg' : kind;
      if (kind === 'webp') {
        // `imagesToPdf` hanya menerima PNG/JPEG: normalisasi WebP secara lokal.
        const normalized = await convertImageNative(cacheUri, {
          format: 'jpeg',
          compression: { mode: 'quality', quality: 95 },
        });
        if (!normalized.ok) {
          failures.push({ fileId: item.id, name: item.name, code: normalized.code });
          continue;
        }
        bytes = await readAll(normalized.value.uri);
        format = 'jpeg';
      }
      inputs.push({
        bytes,
        format,
        rotation: (rot as PdfImageRotation) || undefined,
      });
    } catch {
      failures.push({ fileId: item.id, name: item.name, code: 'NO_ACCESS' });
    }
  }

  if (inputs.length === 0) {
    return { outputs: [], failures };
  }

  const pdf = await imagesToPdf(inputs, pageOptions);
  if (!pdf.ok) {
    failures.push({ name: 'gambar', code: pdf.code });
    return { outputs: [], failures };
  }

  const stored = _store('gambar.pdf', 'application/pdf', pdf.value);
  if (stored?.errorCode) failures.push({ name: 'gambar.pdf', code: stored.errorCode });
  return {
    outputs: stored && !stored.errorCode ? [stored] : [],
    failures,
  };
}

async function runMerge(
  sources: Readonly<Record<string, Uint8Array>>,
  order: readonly PageRef[],
): Promise<{ outputs: ProcessOutput[]; failures: ProcessFailure[] }> {
  const merged = await mergePdf(sources, order);
  if (!merged.ok) {
    return { outputs: [], failures: [{ name: 'gabungan', code: merged.code }] };
  }
  const stored = _store('gabungan.pdf', 'application/pdf', merged.value);
  if (stored?.errorCode) return { outputs: [], failures: [{ name: 'gabungan.pdf', code: stored.errorCode }] };
  return { outputs: stored ? [stored] : [], failures: [] };
}

async function runSplit(
  bytes: Uint8Array,
  mode: SplitMode,
  pages?: string,
  fileName = 'hasil',
): Promise<{ outputs: ProcessOutput[]; failures: ProcessFailure[] }> {
  const result = await splitPdf(bytes, mode, pages);
  if (!result.ok) {
    return { outputs: [], failures: [{ name: fileName, code: result.code }] };
  }
  const outputs: ProcessOutput[] = [];
  const failures: ProcessFailure[] = [];
  for (const file of result.value) {
    const stored = _store(file.name, 'application/pdf', file.bytes);
    if (stored?.errorCode) {
      failures.push({ name: file.name, code: stored.errorCode });
    } else if (stored) {
      outputs.push(stored);
    }
  }
  return { outputs, failures };
}

async function runRotate(
  bytes: Uint8Array,
  edits: readonly PageEdit[],
  fileName: string,
): Promise<{ outputs: ProcessOutput[]; failures: ProcessFailure[] }> {
  const edited = await rotateOrDeletePages(bytes, edits);
  if (!edited.ok) {
    return { outputs: [], failures: [{ name: fileName, code: edited.code }] };
  }
  const stored = _store(ensureExtension(fileName, 'pdf'), 'application/pdf', edited.value);
  if (stored?.errorCode) return { outputs: [], failures: [{ name: fileName, code: stored.errorCode }] };
  return { outputs: stored ? [stored] : [], failures: [] };
}

async function runPdfToImage(
  uri: string,
  pageCount: number,
  range: string | undefined,
  format: 'png' | 'jpeg' = 'jpeg',
  scale = 1,
  pageRotations: Readonly<Record<number, number>> = {},
): Promise<{ outputs: ProcessOutput[]; failures: ProcessFailure[] }> {
  const parsed = range
    ? parsePageRange(range, pageCount)
    : parsePageRange(`1-${pageCount}`, pageCount);

  if (!parsed.ok) {
    return { outputs: [], failures: [{ name: 'ekspor', code: 'BAD_RANGE' }] };
  }

  const requests = pdfExportRequests(parsed.value, pageRotations, scale);
  const outDir = joinCacheDir('pdf-export');
  const rendered = await renderPdfToFiles(uri, requests, 1080, format, outDir);
  if (!rendered.ok) {
    const code: ErrorCode =
      rendered.error === 'PDF_LOCKED' || rendered.error === 'BAD_RANGE' || rendered.error === 'CORRUPT'
        ? rendered.error
        : 'RENDER_FAILED';
    return { outputs: [], failures: [{ name: 'ekspor', code }] };
  }

  const outputs: ProcessOutput[] = [];
  for (const page of rendered.pages ?? []) {
    if (!page.path) continue;
    const fileUri = encodeURI(`file://${page.path}`);
    outputs.push({
      name: `halaman_${page.page}.${format}`,
      uri: fileUri,
      fileUri,
      sizeBytes: page.bytes,
      mime: `image/${format}`,
    });
  }
  return { outputs, failures: [] };
}

function joinCacheDir(name: string): string {
  return `${Paths.cache.uri.replace(/\/+$/, '')}/${name}`;
}

// ─── public runner ─────────────────────────────────────────────────────────────

export type ImageTool = 'convert' | 'compress' | 'resize' | 'image-to-pdf';
export type PdfTool = 'merge' | 'split' | 'rotate-delete' | 'pdf-to-image';

export type ProcessRequest =
  | {
      tool: ImageTool;
      entries: readonly CachedEntry[];
      options?: ImageOptions;
      perFileOptions?: Readonly<Record<string, ImageOptions>>;
      /** Nama keluaran per file (dari `renameBatch`) untuk batch bernama otomatis. */
      outputNames?: Readonly<Record<string, string>>;
      imageRotations?: Readonly<Record<string, 0 | 90 | 180 | 270>>;
      /** Ukuran halaman & orientasi Gambar ke PDF (fitur #6); default lama. */
      pdfPageSize?: 'image' | 'a4' | 'letter';
      pdfOrientation?: 'auto' | 'portrait' | 'landscape';
    }
  | {
      tool: PdfTool;
      entries: readonly CachedEntry[];
      mergeOrder?: readonly PageRef[];
      mergeSources?: Readonly<Record<string, Uint8Array>>;
      splitMode?: SplitMode;
      splitPages?: string;
      pageEdits?: readonly PageEdit[];
      pdfRange?: string;
      pdfFormat?: 'png' | 'jpeg';
      /** Skala raster PDF ke Gambar: 1 = 72 dpi, 2 = 144 dpi, 3 = 216 dpi. */
      pdfScale?: 1 | 2 | 3;
      /** Rotasi tambahan per nomor halaman asli (hasil tombol Putar di grid). */
      pageRotations?: Readonly<Record<number, number>>;
    };

export async function runProcess(
  request: ProcessRequest,
  onProgress?: ProcessCallback,
  control?: RunControl,
): Promise<ProcessResult> {
  mobileReset();

  const tool = request.tool;

  if (tool === 'convert' || tool === 'compress' || tool === 'resize') {
    const result = await runImageTool(
      request.entries,
      request.options ?? { format: 'jpeg' },
      onProgress ?? (() => {}),
      request.perFileOptions,
      request.outputNames,
      control?.isCanceled,
    );
    return {
      ok: result.outputs.length > 0 || (result.failures.length === 0 && !result.canceled),
      outputs: result.outputs,
      failures: result.failures,
      canceled: result.canceled,
    };
  }

  if (tool === 'image-to-pdf') {
    const result = await runImageToPdf(request.entries, request.imageRotations ?? {}, {
      ...(request.pdfPageSize === undefined ? {} : { pageSize: request.pdfPageSize }),
      ...(request.pdfOrientation === undefined ? {} : { orientation: request.pdfOrientation }),
    });
    return { ok: result.outputs.length > 0, outputs: result.outputs, failures: result.failures , canceled: false };
  }

  if (tool === 'merge') {
    if (request.mergeOrder && request.mergeSources) {
      const result = await runMerge(request.mergeSources, request.mergeOrder);
      return { ok: result.outputs.length > 0, outputs: result.outputs, failures: result.failures , canceled: false };
    }
    // File cache yang hilang/terbaca gagal dilaporkan per file (F-04),
    // tidak dilewati diam-diam.
    const collected = await collectMergeSources(request.entries, readAll);
    if (!collected.ok) {
      return { ok: false, outputs: [], failures: collected.failures, canceled: false };
    }
    const sources = collected.sources;
    const order = (request.mergeOrder ?? []).filter((r) => sources[r.fileId] !== undefined);
    const resolved = order.length > 0 ? order : orderFromEntries(request.entries);
    const result = await runMerge(sources, resolved);
    return { ok: result.outputs.length > 0, outputs: result.outputs, failures: result.failures , canceled: false };
  }

  if (tool === 'split') {
    if (request.entries.length === 0) return { ok: false, outputs: [], failures: [{ name: 'pisah', code: 'INVALID_INPUT' }], canceled: false };
    const first = request.entries[0];
    if (!first) return { ok: false, outputs: [], failures: [{ name: 'pisah', code: 'INVALID_INPUT' }], canceled: false };
    try {
      const bytes = await readAll(first.cacheUri);
      const result = await runSplit(bytes, request.splitMode ?? 'perPage', request.splitPages, first.item.name);
      return { ok: result.outputs.length > 0, outputs: result.outputs, failures: result.failures , canceled: false };
    } catch {
      return { ok: false, outputs: [], failures: [{ name: first.item.name, code: 'NO_ACCESS' }] , canceled: false };
    }
  }

  if (tool === 'rotate-delete') {
    if (request.entries.length === 0) return { ok: false, outputs: [], failures: [{ name: 'putar', code: 'INVALID_INPUT' }], canceled: false };
    if (!request.pageEdits || request.pageEdits.length === 0) return { ok: false, outputs: [], failures: [{ name: 'putar', code: 'INVALID_INPUT' }], canceled: false };
    const first = request.entries[0];
    if (!first) return { ok: false, outputs: [], failures: [{ name: 'putar', code: 'INVALID_INPUT' }], canceled: false };
    try {
      const bytes = await readAll(first.cacheUri);
      const result = await runRotate(bytes, request.pageEdits, first.item.name);
      return { ok: result.outputs.length > 0, outputs: result.outputs, failures: result.failures , canceled: false };
    } catch {
      return { ok: false, outputs: [], failures: [{ name: first.item.name, code: 'NO_ACCESS' }] , canceled: false };
    }
  }

  if (tool === 'pdf-to-image') {
    if (request.entries.length === 0) return { ok: false, outputs: [], failures: [{ name: 'ekspor', code: 'INVALID_INPUT' }], canceled: false };
    const first = request.entries[0];
    if (!first) return { ok: false, outputs: [], failures: [{ name: 'ekspor', code: 'INVALID_INPUT' }], canceled: false };
    const result = await runPdfToImage(
      first.cacheUri,
      first.item.pageCount ?? 1,
      request.pdfRange,
      request.pdfFormat ?? 'jpeg',
      request.pdfScale ?? 1,
      request.pageRotations ?? {},
    );
    return { ok: result.outputs.length > 0, outputs: result.outputs, failures: result.failures , canceled: false };
  }

  return { ok: false, outputs: [], failures: [{ name: tool, code: 'INTERNAL' }] , canceled: false };
}

function orderFromEntries(entries: readonly CachedEntry[]): PageRef[] {
  const order: PageRef[] = [];
  for (const entry of entries) {
    const pageCount = entry.item.pageCount ?? 1;
    for (let p = 1; p <= pageCount; p++) {
      order.push({ fileId: entry.item.id, page: p });
    }
  }
  return order;
}

