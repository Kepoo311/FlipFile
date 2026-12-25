import { useEffect, useState, type DragEvent, type ReactNode } from 'react';

import { Icon } from './Icon';

type DropZoneProps = {
  onPaths: (paths: string[]) => void;
  acceptText: string;
  multiple: boolean;
  onPick: () => void;
  busy: boolean;
};

export function DropZone({
  onPaths,
  acceptText,
  multiple,
  onPick,
  busy,
}: DropZoneProps): ReactNode {
  const [dragging, setDragging] = useState(false);

  function collectPaths(event: DragEvent<HTMLDivElement>): string[] {
    const files = Array.from(event.dataTransfer?.files ?? []);
    return files
      .map((file) => window.flipfile.getPathForFile(file))
      .filter((path) => path.length > 0);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    if (!busy) {
      setDragging(true);
    }
  }

  function handleDragLeave(): void {
    setDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setDragging(false);
    if (busy) {
      return;
    }
    const paths = collectPaths(event);
    if (paths.length === 0) {
      return;
    }
    onPaths(multiple ? paths : paths.slice(0, 1));
  }

  useEffect(() => {
    function prevent(event: globalThis.DragEvent): void {
      event.preventDefault();
    }
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', prevent);
    };
  }, []);

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex flex-wrap items-center justify-between gap-4 rounded-lg border-2 border-dashed p-6 transition-colors duration-[120ms] ${
        dragging ? 'border-primary bg-surface-container' : 'border-outline-variant bg-surface-low'
      }`}
    >
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-surface-container text-primary">
          <Icon name="cloud-upload" size={24} />
        </span>
        <div className="flex flex-col gap-1">
          <p className="text-title-md font-semibold text-on-surface">
            {dragging ? 'Lepaskan file di sini' : 'Seret file ke sini'}
          </p>
          <p className="text-body-md text-on-surface-variant">{acceptText}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onPick}
        disabled={busy}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary-container px-6 text-label-lg font-semibold text-on-primary-container transition-opacity duration-[120ms] hover:opacity-90 disabled:opacity-60"
      >
        <Icon name="folder-open" size={16} />
        Pilih file
      </button>
    </div>
  );
}
