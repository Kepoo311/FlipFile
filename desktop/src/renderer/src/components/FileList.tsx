import { formatBytes, type FileItem } from '@flipfile/shared';
import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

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
  onReorder?: (id: string, toIndex: number) => void;
  rotations?: Readonly<Record<string, number>>;
  onRotate?: (id: string) => void;
};

const controlClass =
  'inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1 rounded-sm border border-outline-variant bg-surface-container text-label-md font-semibold text-on-surface transition-colors duration-[120ms] hover:border-primary hover:text-primary disabled:opacity-40 disabled:hover:border-outline-variant disabled:hover:text-on-surface';

/**
 * Urutan file bisa diubah dengan dua cara: menyeret pegangan (drag) atau
 * tombol naik/turun. Seret hanya aktif di pegangan agar klik/pilih baris dan
 * seleksi teks tidak terganggu; tombol tetap jalur alternatif tanpa menyeret.
 */
export function FileList({
  files,
  selectedId,
  onSelect,
  onRemove,
  busy,
  allowReorder = false,
  onMove,
  onReorder,
  rotations,
  onRotate,
}: FileListProps): ReactNode {
  const listRef = useRef<HTMLUListElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [targetIndex, setTargetIndex] = useState<number | null>(null);
  const dragState = useRef<{ id: string; pointerId: number } | null>(null);

  if (files.length === 0) {
    return null;
  }

  function indexAtPoint(clientY: number): number | null {
    const list = listRef.current;
    if (!list) return null;
    const items = Array.from(list.querySelectorAll('li'));
    for (let i = 0; i < items.length; i += 1) {
      const rect = items[i]?.getBoundingClientRect();
      if (rect && clientY >= rect.top && clientY <= rect.bottom) {
        return i;
      }
    }
    return null;
  }

  function handleGripDown(event: ReactPointerEvent<HTMLButtonElement>, id: string): void {
    if (busy || !onReorder) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragState.current = { id, pointerId: event.pointerId };
    setDraggingId(id);
    setTargetIndex(indexAtPoint(event.clientY));
  }

  function handleGripMove(event: ReactPointerEvent<HTMLButtonElement>): void {
    if (!dragState.current) return;
    setTargetIndex(indexAtPoint(event.clientY));
  }

  function finishDrag(event: ReactPointerEvent<HTMLButtonElement>, commit: boolean): void {
    const state = dragState.current;
    if (!state) return;
    const next = indexAtPoint(event.clientY);
    if (commit && next !== null && onReorder) {
      onReorder(state.id, next);
    }
    dragState.current = null;
    setDraggingId(null);
    setTargetIndex(null);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  return (
    <ul ref={listRef} className="flex flex-col gap-2" aria-label="Daftar file terpilih">
      {files.map((file, index) => {
        const isSelected = file.id === selectedId;
        const rotation = rotations?.[file.id] ?? 0;
        const isDragging = draggingId === file.id;
        const isDropTarget = draggingId !== null && targetIndex === index && !isDragging;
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
              data-dragging={isDragging ? 'true' : undefined}
              data-drop-target={isDropTarget ? 'true' : undefined}
              className={`flex flex-wrap items-center gap-2 rounded-md border p-2 transition-colors duration-[120ms] ${
                isSelected
                  ? 'border-primary bg-surface-low ring-1 ring-primary'
                  : 'border-outline-variant bg-surface-low'
              } ${isDragging ? 'opacity-60' : ''} ${isDropTarget ? 'border-primary bg-surface-container' : ''}`}
            >
              {allowReorder && onReorder && (
                <button
                  type="button"
                  onPointerDown={(event) => handleGripDown(event, file.id)}
                  onPointerMove={handleGripMove}
                  onPointerUp={(event) => finishDrag(event, true)}
                  onPointerCancel={(event) => finishDrag(event, false)}
                  disabled={busy}
                  aria-label={`Seret ${file.name} untuk ubah urutan`}
                  title="Seret untuk ubah urutan"
                  className="inline-flex min-h-[36px] min-w-[28px] cursor-grab touch-none items-center justify-center rounded-sm border-0 bg-transparent px-1 text-on-surface-variant hover:text-primary active:cursor-grabbing disabled:opacity-40"
                >
                  <Icon name="grip-vertical" size={16} />
                </button>
              )}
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
