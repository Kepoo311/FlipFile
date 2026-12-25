import type { FileItem } from '@flipfile/shared';
import { useEffect, useState, type ReactNode } from 'react';

import { usePdfThumbnail } from '../use-pdf-thumbnail';
import { Icon } from './Icon';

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
  const rotationCaption = imageRotation === 0 ? null : `Diputar ${imageRotation}°`;

  const boxHeight = 'h-[clamp(140px,28vh,520px)]';

  return (
    <section className="flex flex-col gap-2 rounded-lg border border-outline-variant bg-surface-low p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="flex items-center gap-2 text-title-md font-semibold text-on-surface">
          <Icon name="image" size={18} className="text-primary" />
          Pratinjau
        </h3>
        <span className="font-mono text-mono-sm font-medium text-on-surface-variant">
          {caption ?? rotationCaption}
        </span>
      </div>

      {!file && <p className="text-body-md text-on-surface-variant">Belum ada file dipilih.</p>}

      {file && file.kind !== 'pdf' && state.status === 'loading' && (
        <div
          className={`flex ${boxHeight} items-center justify-center rounded-md border border-outline-variant bg-surface-container`}
        >
          <p className="text-body-md text-on-surface-variant">Memuat pratinjau…</p>
        </div>
      )}
      {file && file.kind !== 'pdf' && state.status === 'error' && (
        <div
          className={`flex ${boxHeight} items-center justify-center rounded-md border border-outline-variant bg-surface-container px-4`}
        >
          <p className="text-center text-body-md text-on-surface-variant">{state.message}</p>
        </div>
      )}
      {file && file.kind !== 'pdf' && state.status === 'ready' && (
        <div
          data-testid="preview-box"
          className={`flex ${boxHeight} items-center justify-center overflow-hidden rounded-md border border-outline-variant p-2`}
          style={{
            backgroundImage:
              'repeating-conic-gradient(rgba(148, 163, 184, 0.16) 0% 25%, transparent 0% 50%)',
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
        <div
          className={`flex ${boxHeight} items-center justify-center rounded-md border border-outline-variant bg-surface-container px-4`}
        >
          <p className="text-center text-body-md text-on-surface-variant">
            Pilih halaman di daftar halaman untuk melihat pratinjaunya.
          </p>
        </div>
      )}

      {file && pdf && thumbnail.status === 'loading' && (
        <div
          className={`flex ${boxHeight} items-center justify-center rounded-md border border-outline-variant bg-surface-container`}
        >
          <p className="text-body-md text-on-surface-variant">Memuat halaman {pdf.page}…</p>
        </div>
      )}
      {file && pdf && thumbnail.status === 'error' && (
        <div
          className={`flex ${boxHeight} items-center justify-center rounded-md border border-outline-variant bg-surface-container px-4`}
        >
          <p className="text-center text-body-md text-on-surface-variant">Halaman ini gagal dirender.</p>
        </div>
      )}
      {file && pdf && thumbnail.status === 'ready' && (
        <div
          data-testid="preview-box"
          data-pdf="true"
          className={`flex ${boxHeight} items-center justify-center overflow-hidden rounded-md border border-outline-variant bg-white p-2`}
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
        <p className="flex items-start gap-2 text-label-md font-semibold text-on-error-container">
          <Icon name="circle-alert" size={16} className="mt-0.5 shrink-0 text-error" />
          <span>Halaman ini ditandai dihapus dan tidak akan ikut hasil.</span>
        </p>
      )}
    </section>
  );
}
