import { useEffect, useState } from 'react';

import { pdfDocument } from './pdf-preview';

export type ThumbnailState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; dataUrl: string }
  | { status: 'error' };

export function usePdfThumbnail(
  fileId: string | null,
  page: number | null,
  rotation: number,
  width: number,
): ThumbnailState {
  const [state, setState] = useState<ThumbnailState>({ status: 'idle' });

  useEffect(() => {
    if (!fileId || !page) {
      setState({ status: 'idle' });
      return;
    }

    let cancelled = false;
    setState({ status: 'loading' });

    void (async () => {
      try {
        const handle = await pdfDocument(fileId, async () => {
          const result = await window.flipfile.readPdfBytes(fileId);
          if (!result.ok) throw new Error(result.code);
          return result.bytes;
        });
        if (cancelled) return;
        const dataUrl = await handle.render(page, rotation, width);
        if (cancelled) return;
        setState({ status: 'ready', dataUrl });
      } catch {
        if (!cancelled) setState({ status: 'error' });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fileId, page, rotation, width]);

  return state;
}
