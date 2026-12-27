import { requireOptionalNativeModule } from 'expo';

export type NativeRenderRequest = {
  page: number;
  rotation: number;
  width: number;
  scale?: number;
  /**
   * Nama file opsional (huruf/angka/`-`/`_`). Dipakai pemanggil yang menulis
   * beberapa PDF ke folder cache yang sama agar path tidak bertabrakan
   * (`halaman_<page>` hanya unik per dokumen). Tanpa ini, nama lama dipakai.
   */
  name?: string;
};

export type NativePage = {
  page: number;
  rotation: number;
  targetWidth: number;
  width: number;
  height: number;
  ms: number;
  bytes: number;
  path?: string;
};

export type NativeRenderResult = {
  ok: boolean;
  pageCount?: number;
  pages?: NativePage[];
  totalMs?: number;
  error?: string;
};

type NativeModule = {
  renderPdf: (
    uri: string,
    requests: readonly NativeRenderRequest[],
    targetWidth: number,
  ) => Promise<NativeRenderResult>;
  renderPdfFiles?: (
    uri: string,
    requests: readonly NativeRenderRequest[],
    targetWidth: number,
    format: string,
    outDir: string,
  ) => Promise<NativeRenderResult>;
  flattenImage?: (
    uri: string,
    background: string,
    quality: number,
    outPath: string,
  ) => Promise<{
    ok: boolean;
    path?: string;
    width?: number;
    height?: number;
    bytes?: number;
    error?: string;
  }>;
};

const native = requireOptionalNativeModule<NativeModule>('PdfProbe');

export const hasNativePdf: boolean = Boolean(native?.renderPdf);

export async function renderPdfToFiles(
  uri: string,
  requests: readonly NativeRenderRequest[],
  targetWidth: number,
  format: 'png' | 'jpeg',
  outDir: string,
): Promise<NativeRenderResult> {
  if (!native?.renderPdfFiles) {
    return { ok: false, error: 'RENDER_FAILED' };
  }
  try {
    return await native.renderPdfFiles(uri, requests, targetWidth, format, outDir);
  } catch (error) {
    return { ok: false, error: String(error) };
  }
}

export type FlattenResult = {
  ok: boolean;
  uri?: string;
  width?: number;
  height?: number;
  bytes?: number;
  error?: string;
};

/** Ratakan alfa ke latar solid dan encode JPEG (dipakai saat PNG transparan → JPEG). */
export async function flattenToJpeg(
  uri: string,
  background: string,
  quality: number,
  outPath: string,
): Promise<FlattenResult> {
  if (!native?.flattenImage) {
    return { ok: false, error: 'FLATTEN_UNAVAILABLE' };
  }
  try {
    const result = await native.flattenImage(uri, background, quality, outPath);
    return { ...result, uri: result.path ? `file://${result.path}` : undefined };
  } catch (error) {
    return { ok: false, error: String(error) };
  }
}
