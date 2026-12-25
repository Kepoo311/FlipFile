import { useEffect, useState, type ReactNode } from 'react';

import { Icon } from './Icon';

/** Batas ukuran file yang thumbnail-nya dimuat ke baris daftar (menghemat memori). */
const THUMB_MAX_BYTES = 5 * 1024 * 1024;

const thumbCache = new Map<string, string | null>();

type FileThumbProps = {
  id: string;
  name: string;
  kind: 'png' | 'jpeg' | 'webp' | 'pdf';
  sizeBytes: number;
};

/**
 * Thumbnail kecil (44 px) untuk baris daftar file. Gambar memakai pratinjau
 * lokal yang sudah tersedia lewat IPC (`readPreview`); PDF menampilkan ikon.
 */
export function FileThumb({ id, name, kind, sizeBytes }: FileThumbProps): ReactNode {
  const cached = thumbCache.get(id) ?? null;
  const [dataUrl, setDataUrl] = useState<string | null>(cached);

  useEffect(() => {
    if (kind === 'pdf' || sizeBytes > THUMB_MAX_BYTES || thumbCache.has(id)) {
      setDataUrl(thumbCache.get(id) ?? null);
      return;
    }
    let cancelled = false;
    void window.flipfile
      .readPreview(id)
      .then((result) => {
        const next = result.ok ? result.dataUrl : null;
        thumbCache.set(id, next);
        if (!cancelled) setDataUrl(next);
      })
      .catch(() => {
        thumbCache.set(id, null);
        if (!cancelled) setDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [id, kind, sizeBytes]);

  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-outline-variant bg-surface-container text-primary">
      {kind !== 'pdf' && dataUrl ? (
        <img src={dataUrl} alt="" className="h-full w-full object-cover" draggable={false} />
      ) : (
        <Icon
          name={kind === 'pdf' ? 'file-text' : 'image'}
          size={20}
          className={kind === 'pdf' ? 'text-on-surface-variant' : 'text-primary'}
        />
      )}
      <span className="sr-only">{name}</span>
    </span>
  );
}
