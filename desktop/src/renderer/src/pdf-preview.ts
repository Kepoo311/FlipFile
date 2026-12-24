import { loadPdfJs } from './pdfjs';

type PdfModule = Awaited<ReturnType<typeof loadPdfJs>>;
type LoadingTask = ReturnType<PdfModule['getDocument']>;
export type PdfDocument = Awaited<LoadingTask['promise']>;

export type PdfHandle = {
  document: PdfDocument;
  render: (pageNumber: number, rotation: number, targetWidth: number) => Promise<string>;
};

type Loaded = { task: LoadingTask; handle: PdfHandle; chain: Promise<unknown> };

const documents = new Map<string, Promise<Loaded>>();

function normalizeRotation(rotation: number): number {
  return ((rotation % 360) + 360) % 360;
}

async function renderPage(
  document: PdfDocument,
  pageNumber: number,
  rotation: number,
  targetWidth: number,
): Promise<string> {
  const page = await document.getPage(pageNumber);
  try {
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(2, Math.max(0.05, targetWidth / Math.max(1, base.width)));
    const viewport = page.getViewport({
      scale,
      rotation: normalizeRotation(page.rotate + rotation),
    });

    const canvas = window.document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('RENDER_FAILED');

    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: context, viewport }).promise;

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    canvas.width = 0;
    canvas.height = 0;
    return dataUrl;
  } finally {
    page.cleanup();
  }
}

async function loadPdf(getBytes: () => Promise<Uint8Array>): Promise<Loaded> {
  const pdfjs = await loadPdfJs();
  const bytes = await getBytes();
  const task = pdfjs.getDocument({
    data: bytes.slice(),
    disableAutoFetch: true,
    disableStream: true,
  });

  let document: PdfDocument;
  try {
    document = await task.promise;
  } catch (error) {
    void task.destroy().catch(() => undefined);
    throw error;
  }

  const loaded: Loaded = {
    task,
    chain: Promise.resolve(),
    handle: {
      document,
      render: (pageNumber, rotation, targetWidth) => {
        const run = (): Promise<string> => renderPage(document, pageNumber, rotation, targetWidth);
        const next = loaded.chain.then(run, run);
        loaded.chain = next.then(
          () => undefined,
          () => undefined,
        );
        return next;
      },
    },
  };

  return loaded;
}

export async function pdfDocument(
  fileId: string,
  getBytes: () => Promise<Uint8Array>,
): Promise<PdfHandle> {
  const existing = documents.get(fileId);
  if (existing) {
    const loaded = await existing;
    return loaded.handle;
  }

  const promise = loadPdf(getBytes);
  documents.set(fileId, promise);
  promise.catch(() => {
    if (documents.get(fileId) === promise) documents.delete(fileId);
  });
  return (await promise).handle;
}

export function releasePdfDocument(fileId: string): void {
  const entry = documents.get(fileId);
  if (!entry) return;
  documents.delete(fileId);
  void entry
    .then((loaded) => {
      void loaded.chain
        .then(() => loaded.task.destroy())
        .catch(() => undefined);
    })
    .catch(() => {
      // dokumen gagal dimuat, tidak ada yang perlu dilepas
    });
}

export function resetPdfDocuments(): void {
  for (const fileId of [...documents.keys()]) releasePdfDocument(fileId);
}
