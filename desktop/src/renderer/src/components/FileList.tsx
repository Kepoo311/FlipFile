import { formatBytes, type FileItem } from '@flipfile/shared';
import type { ReactNode } from 'react';

import { KIND_LABEL } from '../tools';
import { FileThumb } from './FileThumb';
import { Icon } from './Icon';

type FileListProps = {
  files: readonly FileItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  busy: boolean;
  allowReorder?: boolean;
  onMove?: (id: string, direction: -1 | 1) => void;
  rotations?: Readonly<Record<string, number>>;
  onRotate?: (id: string) => void;
};

const controlClass =
  'inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1 rounded-sm border border-outline-variant bg-surface-container text-label-md font-semibold text-on-surface transition-colors duration-[120ms] hover:border-primary hover:text-primary disabled:opacity-40 disabled:hover:border-outline-variant disabled:hover:text-on-surface';

export function FileList({
  files,
  selectedId,
  onSelect,
  onRemove,
  busy,
  allowReorder = false,
  onMove,
  rotations,
  onRotate,
}: FileListProps): ReactNode {
  if (files.length === 0) {
    return null;
  }

  return (
    <ul className="flex flex-col gap-2" aria-label="Daftar file terpilih">
      {files.map((file, index) => {
        const isSelected = file.id === selectedId;
        const rotation = rotations?.[file.id] ?? 0;
        const detail = [
          KIND_LABEL[file.kind],
          formatBytes(file.sizeBytes),
          file.pageCount === undefined ? null : `${file.pageCount} halaman`,
          rotation === 0 ? null : `Diputar ${rotation}°`,
        ]
          .filter(Boolean)
          .join(' · ');

        return (
          <li key={file.id}>
            <div
              className={`flex flex-wrap items-center gap-2 rounded-md border p-2 transition-colors duration-[120ms] ${
                isSelected
                  ? 'border-primary bg-surface-low ring-1 ring-primary'
                  : 'border-outline-variant bg-surface-low'
              }`}
            >
              <span className="w-5 shrink-0 text-center font-mono text-mono-sm font-medium text-on-surface-variant">
                {index + 1}
              </span>
              {allowReorder && (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onMove?.(file.id, -1)}
                    disabled={busy || index === 0}
                    aria-label={`Naikkan ${file.name}`}
                    className={`${controlClass} w-9 px-0`}
                  >
                    <Icon name="arrow-up" size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMove?.(file.id, 1)}
                    disabled={busy || index === files.length - 1}
                    aria-label={`Turunkan ${file.name}`}
                    className={`${controlClass} w-9 px-0`}
                  >
                    <Icon name="arrow-down" size={16} />
                  </button>
                </div>
              )}
              <FileThumb id={file.id} name={file.name} kind={file.kind} sizeBytes={file.sizeBytes} />
              <button
                type="button"
                onClick={() => onSelect(file.id)}
                aria-pressed={isSelected}
                className="flex min-w-0 flex-1 basis-[160px] flex-col items-start gap-0.5 text-left"
              >
                <span
                  className="w-full truncate text-title-md font-semibold text-on-surface"
                  title={file.name}
                >
                  {file.name}
                </span>
                <span className="font-mono text-mono-sm font-medium text-on-surface-variant">
                  {detail}
                </span>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                {onRotate && (
                  <button
                    type="button"
                    onClick={() => onRotate(file.id)}
                    disabled={busy}
                    aria-label={`Putar ${file.name}`}
                    className={`${controlClass} px-2`}
                  >
                    <Icon name="rotate-cw" size={14} />
                    <span>90°</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onRemove(file.id)}
                  disabled={busy}
                  aria-label={`Hapus ${file.name} dari daftar`}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-sm border border-error bg-error-container px-3 text-label-md font-semibold text-on-error-container transition-opacity duration-[120ms] hover:opacity-90 disabled:opacity-50"
                >
                  <Icon name="trash-2" size={14} className="text-error" />
                  <span>Hapus</span>
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
