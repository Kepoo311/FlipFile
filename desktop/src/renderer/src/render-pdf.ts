import type { PageRef } from '@flipfile/shared';

import { loadPdfJs } from './pdfjs';

export type RenderResult = { pages: { name: string; mime: string; bytes: Uint8Array }[] };

function normalizeRotation(rotation: number): number {
  return ((rotation % 360) + 360) % 360;
}

export async function renderPdfPages(
  bytes: Uint8Array,
  pages: readonly PageRef[],
  format: 'png' | 'jpeg',
  scale: number,
  /** Rotasi tambahan per nomor halaman asli (0/90/180/270), hasil tombol putar. */
  rotations: Readonly<Record<number, number>> = {},
): Promise<RenderResult> {
  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({
    data: bytes.slice(),
    disableAutoFetch: true,
    disableStream: true,
  });
  const pdfDocument = await task.promise;

  const outputs: RenderResult['pages'] = [];
  try {
    for (const ref of pages) {
      const page = await pdfDocument.getPage(ref.page);
      const extra = normalizeRotation(rotations[ref.page] ?? 0);
      const viewport = page.getViewport({
        scale,
        rotation: normalizeRotation((page.rotate ?? 0) + extra),
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const context = canvas.getContext('2d');
      if (!context) {
        throw new Error('RENDER_FAILED');
      }
      context.fillStyle = '#FFFFFF';
      context.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, canvasContext: context, viewport }).promise;
      page.cleanup();

      const mime = format === 'png' ? 'image/png' : 'image/jpeg';
      const dataUrl = canvas.toDataURL(mime, 0.92);
      const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      const binary = atob(base64);
      const bytesOut = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) {
        bytesOut[index] = binary.charCodeAt(index);
      }
      outputs.push({
        name: `halaman_${ref.page}.${format === 'png' ? 'png' : 'jpg'}`,
        mime,
        bytes: bytesOut,
      });

      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    await task.destroy();
  }

  return { pages: outputs };
}
