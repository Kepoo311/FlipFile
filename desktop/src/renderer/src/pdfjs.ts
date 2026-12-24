import type * as PdfJsModule from 'pdfjs-dist/legacy/build/pdf.mjs';

let workerConfigured = false;

export async function loadPdfJs(): Promise<typeof PdfJsModule> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (!workerConfigured) {
    const workerUrl = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url);
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl.toString();
    workerConfigured = true;
  }
  return pdfjs;
}
