import { useEffect, useState, type DragEvent, type ReactNode } from 'react';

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
      className={`flex flex-col items-start gap-3 rounded-2xl border-2 border-dashed p-6 transition-colors ${
        dragging ? 'border-primary bg-primary/10' : 'border-outline/40 bg-surface'
      }`}
    >
      <p className="text-base font-medium text-text">
        {dragging ? 'Lepaskan file di sini' : 'Seret file ke sini'}
      </p>
      <p className="text-sm text-muted">{acceptText}</p>
      <button
        type="button"
        onClick={onPick}
        disabled={busy}
        className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary/90 disabled:opacity-60"
      >
        Pilih file
      </button>
    </div>
  );
}
