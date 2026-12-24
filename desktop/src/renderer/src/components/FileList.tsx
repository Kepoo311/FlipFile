import { formatBytes, type FileItem } from '@flipfile/shared';
import type { ReactNode } from 'react';

import { KIND_LABEL } from '../tools';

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
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${
                isSelected ? 'border-primary bg-primary/5' : 'border-outline/25 bg-surface'
              }`}
            >
              <span className="w-6 text-center text-sm tabular-nums text-muted">{index + 1}</span>
              {allowReorder && (
                <div className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => onMove?.(file.id, -1)}
                    disabled={busy || index === 0}
                    aria-label={`Naikkan ${file.name}`}
                    className="rounded border border-outline/30 px-1 text-[10px] leading-4 text-muted hover:border-primary hover:text-primary disabled:opacity-40"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => onMove?.(file.id, 1)}
                    disabled={busy || index === files.length - 1}
                    aria-label={`Turunkan ${file.name}`}
                    className="rounded border border-outline/30 px-1 text-[10px] leading-4 text-muted hover:border-primary hover:text-primary disabled:opacity-40"
                  >
                    ↓
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => onSelect(file.id)}
                aria-pressed={isSelected}
                className="flex min-w-0 flex-1 flex-col items-start text-left"
              >
                <span className="w-full truncate text-sm font-medium text-text" title={file.name}>
                  {file.name}
                </span>
                <span className="text-xs text-muted">{detail}</span>
              </button>
              {onRotate && (
                <button
                  type="button"
                  onClick={() => onRotate(file.id)}
                  disabled={busy}
                  aria-label={`Putar ${file.name}`}
                  className="rounded-lg border border-outline/30 px-2 py-1 text-xs font-medium text-muted hover:border-primary hover:text-primary disabled:opacity-50"
                >
                  ⟳ 90°
                </button>
              )}
              <button
                type="button"
                onClick={() => onRemove(file.id)}
                disabled={busy}
                aria-label={`Hapus ${file.name} dari daftar`}
                className="rounded-lg border border-outline/30 px-2 py-1 text-xs font-medium text-muted hover:border-danger hover:text-danger disabled:opacity-50"
              >
                Hapus
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
