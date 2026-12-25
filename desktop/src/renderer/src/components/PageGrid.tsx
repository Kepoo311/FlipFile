import { useState, type DragEvent, type ReactNode } from 'react';

import { pageKey, type PageEntry } from '../entries';
import { moveItem, nextRotation } from '../reorder';
import { usePdfThumbnail } from '../use-pdf-thumbnail';
import { Icon } from './Icon';

export type { PageEntry };
export { pageKey };

type Props = {
  entries: readonly PageEntry[];
  disabled: boolean;
  allowReorder: boolean;
  allowRotate: boolean;
  allowDelete: boolean;
  selectedKey: string | null;
  onSelect: (key: string) => void;
  onChange: (next: readonly PageEntry[]) => void;
};

const actionClass =
  'inline-flex min-h-[36px] items-center justify-center gap-1 rounded-sm border border-outline-variant bg-surface-container px-2 text-label-md font-semibold text-on-surface transition-colors duration-[120ms] hover:border-primary hover:text-primary disabled:opacity-40';

function PageThumb({
  entry,
  selected,
  disabled,
  onSelect,
}: {
  entry: PageEntry;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}): ReactNode {
  const thumbnail = usePdfThumbnail(entry.fileId, entry.page, entry.rotation, 150);

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={`Pilih halaman ${entry.page} ${entry.fileName}`}
      className={`flex h-[112px] w-full items-center justify-center overflow-hidden rounded-sm border p-1 disabled:cursor-default ${
        selected ? 'border-primary bg-surface-container' : 'border-outline-variant bg-white'
      }`}
    >
      {thumbnail.status === 'ready' ? (
        <img
          data-testid="page-thumb"
          src={thumbnail.dataUrl}
          alt={`Thumbnail halaman ${entry.page}`}
          className={`h-full w-full object-contain ${entry.deleted ? 'opacity-40 grayscale' : ''}`}
          draggable={false}
        />
      ) : (
        <span className="text-label-sm text-on-surface-variant">
          {thumbnail.status === 'error' ? 'Gagal' : 'Memuat…'}
        </span>
      )}
    </button>
  );
}

export function PageGrid({
  entries,
  disabled,
  allowReorder,
  allowRotate,
  allowDelete,
  selectedKey,
  onSelect,
  onChange,
}: Props): ReactNode {
  const [swapSource, setSwapSource] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  function swap(fromKey: string, toKey: string): void {
    if (fromKey === toKey) {
      setSwapSource(null);
      return;
    }
    const from = entries.findIndex((entry) => pageKey(entry) === fromKey);
    const to = entries.findIndex((entry) => pageKey(entry) === toKey);
    setSwapSource(null);
    if (from < 0 || to < 0) return;
    onChange(moveItem(entries, from, to));
  }

  function move(index: number, direction: -1 | 1): void {
    const target = index + direction;
    if (target < 0 || target >= entries.length) return;
    const current = entries[index];
    const neighbor = entries[target];
    if (!current || !neighbor) return;
    const next = [...entries];
    next[index] = neighbor;
    next[target] = current;
    onChange(next);
  }

  function rotate(index: number): void {
    const next = entries.map((entry, position) =>
      position === index ? { ...entry, rotation: nextRotation(entry.rotation) } : entry,
    );
    onChange(next);
  }

  function toggleDelete(index: number): void {
    const next = entries.map((entry, position) =>
      position === index ? { ...entry, deleted: !entry.deleted } : entry,
    );
    onChange(next);
  }

  function handleDrop(event: DragEvent<HTMLLIElement>, toIndex: number): void {
    event.preventDefault();
    const fromIndex = dragIndex;
    setDragIndex(null);
    if (fromIndex === null) return;
    onChange(moveItem(entries, fromIndex, toIndex));
  }

  if (entries.length === 0) {
    return (
      <p className="rounded-md border border-outline-variant bg-surface-low px-4 py-3 text-body-md text-on-surface-variant">
        Halaman muncul setelah file dipilih.
      </p>
    );
  }

  const remaining = entries.filter((entry) => !entry.deleted).length;

  return (
    <div className="flex flex-col gap-2">
      <p className="text-body-md text-on-surface-variant">
        {entries.length} halaman · {remaining} dipakai
        {allowReorder ? ' · urutan di bawah adalah urutan hasil' : ''}
      </p>
      <ol
        className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2"
        aria-label="Urutan halaman"
      >
        {entries.map((entry, index) => {
          const key = pageKey(entry);
          const selected = selectedKey === key;
          const isSwapSource = swapSource === key;
          return (
            <li
              key={key}
              data-page-key={key}
              draggable={allowReorder && !disabled}
              onDragStart={() => setDragIndex(index)}
              onDragOver={(event) => {
                if (allowReorder && dragIndex !== null) event.preventDefault();
              }}
              onDrop={(event) => {
                if (allowReorder) handleDrop(event, index);
              }}
              onDragEnd={() => setDragIndex(null)}
              className={`flex flex-col gap-2 rounded-md border p-2 ${
                selected
                  ? 'border-2 border-primary bg-surface-low'
                  : isSwapSource
                    ? 'border-2 border-success bg-surface-low'
                    : entry.deleted
                      ? 'border-error bg-error-container/40'
                      : 'border-outline-variant bg-surface-low'
              }`}
            >
              <PageThumb
                entry={entry}
                selected={selected}
                disabled={disabled}
                onSelect={() => onSelect(key)}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-title-md font-semibold text-on-surface">Hal. {entry.page}</span>
                <span className="font-mono text-mono-sm font-medium text-on-surface-variant">
                  #{index + 1}
                </span>
              </div>
              <span
                className="truncate text-label-sm text-on-surface-variant"
                title={entry.fileName}
              >
                {entry.fileName}
              </span>
              <div className="flex items-center justify-between gap-2">
                <span className="text-label-sm text-on-surface-variant">
                  {`Rotasi ${entry.rotation}°`}
                </span>
                {entry.deleted ? (
                  <span className="rounded-sm bg-error-container px-2 py-0.5 text-label-sm font-medium text-on-error-container">
                    Dihapus
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1">
                {allowReorder && (
                  <>
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={disabled || index === 0}
                      aria-label={`Naikkan halaman ${entry.page}`}
                      className={`${actionClass} w-8 px-0`}
                    >
                      <Icon name="arrow-up" size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={disabled || index === entries.length - 1}
                      aria-label={`Turunkan halaman ${entry.page}`}
                      className={`${actionClass} w-8 px-0`}
                    >
                      <Icon name="arrow-down" size={14} />
                    </button>
                    {swapSource === null ? (
                      <button
                        type="button"
                        onClick={() => setSwapSource(key)}
                        disabled={disabled}
                        aria-label={`Tukar posisi halaman ${entry.page}`}
                        className={actionClass}
                      >
                        Tukar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => swap(swapSource, key)}
                        disabled={disabled}
                        aria-label={`Tukar dengan halaman ${entry.page}`}
                        className="inline-flex min-h-[36px] items-center justify-center rounded-sm border border-success bg-surface-container px-2 text-label-md font-semibold text-success disabled:opacity-40"
                      >
                        {isSwapSource ? 'Batal' : 'Tukar di sini'}
                      </button>
                    )}
                  </>
                )}
                {allowRotate && (
                  <button
                    type="button"
                    onClick={() => rotate(index)}
                    disabled={disabled || entry.deleted}
                    aria-label={`Putar halaman ${entry.page}`}
                    className={`${actionClass} w-8 px-0`}
                  >
                    <Icon name="rotate-cw" size={14} />
                  </button>
                )}
                {allowDelete && (
                  <button
                    type="button"
                    onClick={() => toggleDelete(index)}
                    disabled={disabled || (!entry.deleted && remaining === 1)}
                    aria-label={`${entry.deleted ? 'Batalkan hapus' : 'Hapus'} halaman ${entry.page}`}
                    className={`inline-flex min-h-[36px] flex-1 items-center justify-center rounded-sm border px-2 text-label-md font-semibold transition-opacity duration-[120ms] hover:opacity-90 disabled:opacity-40 ${
                      entry.deleted
                        ? 'border-outline-variant bg-surface-container text-on-surface'
                        : 'border-error bg-error-container text-on-error-container'
                    }`}
                  >
                    {entry.deleted ? 'Batal' : 'Hapus'}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
