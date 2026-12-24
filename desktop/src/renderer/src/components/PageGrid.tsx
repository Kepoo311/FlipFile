import { useState, type DragEvent, type ReactNode } from 'react';

import { pageKey, type PageEntry } from '../entries';
import { moveItem, nextRotation } from '../reorder';
import { usePdfThumbnail } from '../use-pdf-thumbnail';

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
      className={`flex h-[112px] w-full items-center justify-center overflow-hidden rounded-lg border p-1 disabled:cursor-default ${
        selected ? 'border-primary bg-primary/5' : 'border-outline/20 bg-white'
      }`}
    >
      {thumbnail.status === 'ready' ? (
        <img
          data-testid="page-thumb"
          src={thumbnail.dataUrl}
          alt={`Thumbnail halaman ${entry.page}`}
          className={`h-full w-full object-contain ${entry.deleted ? 'opacity-35 grayscale' : ''}`}
          draggable={false}
        />
      ) : (
        <span className="text-xs text-muted">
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
      <p className="rounded-xl border border-outline/25 bg-surface px-3 py-2 text-sm text-muted">
        Halaman muncul setelah file dipilih.
      </p>
    );
  }

  const remaining = entries.filter((entry) => !entry.deleted).length;

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted">
        {entries.length} halaman · {remaining} dipakai
        {allowReorder ? ' · urutan di bawah adalah urutan hasil' : ''}
      </p>
      <ol className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2" aria-label="Urutan halaman">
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
              className={`flex flex-col gap-1 rounded-xl border p-2 ${
                selected ? 'border-primary ring-1 ring-primary' : isSwapSource ? 'border-success ring-1 ring-success' : entry.deleted ? 'border-danger/40 bg-danger/5 opacity-70' : 'border-outline/25 bg-surface'
              }`}
            >
              <PageThumb
                entry={entry}
                selected={selected}
                disabled={disabled}
                onSelect={() => onSelect(key)}
              />
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-text">Hal. {entry.page}</span>
                <span className="text-xs text-muted">#{index + 1}</span>
              </div>
              <span className="truncate text-xs text-muted" title={entry.fileName}>
                {entry.fileName}
              </span>
              <span className="text-xs text-muted">
                {entry.deleted ? 'Dihapus' : `Rotasi ${entry.rotation}°`}
              </span>
              <div className="mt-1 flex flex-wrap gap-1">
                {allowReorder && (
                  <>
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={disabled || index === 0}
                      aria-label={`Naikkan halaman ${entry.page}`}
                      className="rounded border border-outline/30 px-1.5 py-0.5 text-xs text-muted hover:border-primary hover:text-primary disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={disabled || index === entries.length - 1}
                      aria-label={`Turunkan halaman ${entry.page}`}
                      className="rounded border border-outline/30 px-1.5 py-0.5 text-xs text-muted hover:border-primary hover:text-primary disabled:opacity-40"
                    >
                      ↓
                    </button>
                    {swapSource === null ? (
                      <button
                        type="button"
                        onClick={() => setSwapSource(key)}
                        disabled={disabled}
                        aria-label={`Tukar posisi halaman ${entry.page}`}
                        className="rounded border border-outline/30 px-1.5 py-0.5 text-xs text-muted hover:border-success hover:text-success disabled:opacity-40"
                      >
                        Tukar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => swap(swapSource, key)}
                        disabled={disabled}
                        aria-label={`Tukar dengan halaman ${entry.page}`}
                        className="rounded border border-success px-1.5 py-0.5 text-xs font-semibold text-success disabled:opacity-40"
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
                    className="rounded border border-outline/30 px-1.5 py-0.5 text-xs text-muted hover:border-primary hover:text-primary disabled:opacity-40"
                  >
                    ⟳
                  </button>
                )}
                {allowDelete && (
                  <button
                    type="button"
                    onClick={() => toggleDelete(index)}
                    disabled={disabled || (!entry.deleted && remaining === 1)}
                    aria-label={`${entry.deleted ? 'Batalkan hapus' : 'Hapus'} halaman ${entry.page}`}
                    className="rounded border border-outline/30 px-1.5 py-0.5 text-xs text-muted hover:border-danger hover:text-danger disabled:opacity-40"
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
