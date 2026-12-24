import type { FileItem } from '@flipfile/shared';
import { useEffect, useState, type ReactNode } from 'react';

import { usePdfThumbnail } from '../use-pdf-thumbnail';

type PdfPageSelection = {
  fileId: string;
  page: number;
  rotation: number;
  deleted: boolean;
  fileName: string;
};

type PreviewProps = {
  file: FileItem | null;
  pdfPage?: PdfPageSelection | null;
  rotation?: number;
};

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; dataUrl: string }
  | { status: 'error'; message: string };

const ERROR_TEXT: Record<string, string> = {
  UNSUPPORTED: 'Pratinjau tidak tersedia untuk berkas ini.',
  LIMIT: 'File terlalu besar untuk dipratinjau.',
  NO_ACCESS: 'File tidak dapat dibaca.',
  INVALID_INPUT: 'File tidak dikenal.',
};

export function Preview({ file, pdfPage = null, rotation = 0 }: PreviewProps): ReactNode {
  const [state, setState] = useState<State>({ status: 'idle' });
  const pdf = file?.kind === 'pdf' ? pdfPage : null;
  const imageRotation = ((rotation % 360) + 360) % 360;
  const thumbnail = usePdfThumbnail(
    pdf?.fileId ?? null,
    pdf?.page ?? null,
    pdf?.rotation ?? 0,
    360,
  );

  useEffect(() => {
    if (!file) {
      setState({ status: 'idle' });
      return;
    }
    if (file.kind === 'pdf') {
      setState({ status: 'idle' });
      return;
    }

    let cancelled = false;
    setState({ status: 'loading' });
    void window.flipfile.readPreview(file.id).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setState({ status: 'ready', dataUrl: result.dataUrl });
      } else {
        setState({
          status: 'error',
          message: ERROR_TEXT[result.code] ?? 'Pratinjau gagal dimuat.',
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [file]);

  const caption = pdf ? `Halaman ${pdf.page} dari ${pdf.fileName}` : null;

  return (
    <div className="flex min-h-[240px] flex-col gap-2 rounded-2xl border border-outline/25 bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-text">Pratinjau</h3>
        <span className="text-xs text-muted">
          {caption ?? (imageRotation === 0 ? null : `Diputar ${imageRotation}°`)}
        </span>
      </div>

      {!file && <p className="text-sm text-muted">Belum ada file dipilih.</p>}

      {file && file.kind !== 'pdf' && state.status === 'loading' && (
        <p className="text-sm text-muted">Memuat pratinjau…</p>
      )}
      {file && file.kind !== 'pdf' && state.status === 'error' && (
        <p className="text-sm text-muted">{state.message}</p>
      )}
      {file && file.kind !== 'pdf' && state.status === 'ready' && (
        <div
          data-testid="preview-box"
          className="flex h-[240px] items-center justify-center overflow-hidden rounded-lg border border-outline/20 p-2"
          style={{
            backgroundImage:
              'repeating-conic-gradient(rgba(255, 255, 255, 0.045) 0% 25%, transparent 0% 50%)',
            backgroundSize: '16px 16px',
          }}
        >
          <div
            className={
              imageRotation === 90 || imageRotation === 270
                ? 'flex aspect-square h-full items-center justify-center'
                : 'flex h-full w-full items-center justify-center'
            }
          >
            <img
              data-testid="preview-image"
              data-rotation={imageRotation}
              src={state.dataUrl}
              alt={file ? `Pratinjau ${file.name}` : 'Pratinjau'}
              className="h-full w-full object-contain"
              style={{
                transform: imageRotation === 0 ? undefined : `rotate(${imageRotation}deg)`,
              }}
            />
          </div>
        </div>
      )}

      {file && file.kind === 'pdf' && !pdf && (
        <p className="text-sm text-muted">
          Pilih halaman di daftar halaman untuk melihat pratinjaunya.
        </p>
      )}

      {file && pdf && thumbnail.status === 'loading' && (
        <p className="text-sm text-muted">Memuat halaman {pdf.page}…</p>
      )}
      {file && pdf && thumbnail.status === 'error' && (
        <p className="text-sm text-muted">Halaman ini gagal dirender.</p>
      )}
      {file && pdf && thumbnail.status === 'ready' && (
        <div
          data-testid="preview-box"
          data-pdf="true"
          className="flex h-[240px] items-center justify-center overflow-hidden rounded-lg border border-outline/20 bg-white p-2"
        >
          <img
            data-testid="preview-pdf-image"
            src={thumbnail.dataUrl}
            alt={`Pratinjau halaman ${pdf.page} ${pdf.fileName}`}
            className={`h-full w-full object-contain ${pdf.deleted ? 'opacity-40' : ''}`}
          />
        </div>
      )}
      {file && pdf?.deleted && (
        <p className="text-xs text-danger">Halaman ini ditandai dihapus dan tidak akan ikut hasil.</p>
      )}
    </div>
  );
}
