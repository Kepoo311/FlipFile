import { detectKind, loadPdf, type FileItem, type FileKind } from '@flipfile/shared';

export type RejectReason =
  | 'UNSUPPORTED'
  | 'CORRUPT'
  | 'LOCKED'
  | 'LIMIT'
  | 'DUPLICATE'
  | 'NO_ACCESS'
  | 'MISSING';

export type RejectedFile = {
  name: string;
  reason: RejectReason;
};

export type PickedAsset = {
  name: string;
  uri: string;
  sizeBytes?: number;
};

export type PickResult =
  | { canceled: true }
  | { canceled: false; assets: PickedAsset[] };

export type AddFilesResult = {
  added: FileItem[];
  rejected: RejectedFile[];
};

export type CachedEntry = {
  item: FileItem;
  cacheUri: string;
  sourceUri: string;
};

export interface FileAccessAdapter {
  exists: (uri: string) => boolean;
  sizeBytes: (uri: string) => number | null;
  readHead: (uri: string, maxBytes: number) => Promise<Uint8Array>;
  readAll: (uri: string) => Promise<Uint8Array>;
  remove: (uri: string) => void;
}

export const MAX_FILE_BYTES = 250 * 1024 * 1024;
const HEAD_BYTES = 32;

export const REJECT_LABEL: Record<RejectReason, string> = {
  UNSUPPORTED: 'Format tidak didukung. Pilih PNG, JPEG, WebP, atau PDF.',
  CORRUPT: 'File tidak dapat dibaca atau rusak.',
  LOCKED: 'PDF ini terkunci. Pilih salinan tanpa kata sandi.',
  LIMIT: 'Ukuran file melebihi batas 250 MB.',
  DUPLICATE: 'File sudah ada di daftar.',
  NO_ACCESS: 'Izin membaca file ditolak atau tidak tersedia.',
  MISSING: 'File lokal tidak lagi tersedia. Pilih ulang file.',
};

function isPermissionError(error: unknown): boolean {
  const message = String((error as Error | null)?.message ?? error).toLowerCase();
  return (
    message.includes('permission') ||
    message.includes('securityexception') ||
    message.includes('denied') ||
    message.includes('not permitted') ||
    message.includes('eacces')
  );
}

function isMissingError(error: unknown): boolean {
  const message = String((error as Error | null)?.message ?? error).toLowerCase();
  return (
    message.includes('not exist') ||
    message.includes('no such file') ||
    message.includes('enoent') ||
    message.includes('not found')
  );
}

export function createFileRegistry(adapter: FileAccessAdapter) {
  const entries = new Map<string, CachedEntry>();
  let sequence = 0;

  async function ingest(
    assets: readonly PickedAsset[],
    accepts: readonly FileKind[],
    multiple: boolean,
  ): Promise<AddFilesResult> {
    const added: FileItem[] = [];
    const rejected: RejectedFile[] = [];

    for (const asset of assets) {
      const name = asset.name || 'file';
      try {
        if (!adapter.exists(asset.uri)) {
          rejected.push({ name, reason: 'MISSING' });
          adapter.remove(asset.uri);
          continue;
        }
        const sizeBytes = adapter.sizeBytes(asset.uri) ?? asset.sizeBytes ?? 0;
        if (sizeBytes <= 0) {
          rejected.push({ name, reason: 'CORRUPT' });
          adapter.remove(asset.uri);
          continue;
        }
        if (sizeBytes > MAX_FILE_BYTES) {
          rejected.push({ name, reason: 'LIMIT' });
          adapter.remove(asset.uri);
          continue;
        }

        const key = `${name.toLowerCase()}::${sizeBytes}`;
        let duplicate = false;
        for (const existing of entries.values()) {
          if (`${existing.item.name.toLowerCase()}::${existing.item.sizeBytes}` === key) {
            duplicate = true;
            break;
          }
        }
        if (duplicate) {
          rejected.push({ name, reason: 'DUPLICATE' });
          adapter.remove(asset.uri);
          continue;
        }

        const head = await adapter.readHead(asset.uri, HEAD_BYTES);
        const kind = detectKind(head);
        if (!kind || !accepts.includes(kind)) {
          rejected.push({ name, reason: 'UNSUPPORTED' });
          adapter.remove(asset.uri);
          continue;
        }

        let pageCount: number | undefined;
        if (kind === 'pdf') {
          const bytes = await adapter.readAll(asset.uri);
          const loaded = await loadPdf(bytes);
          if (!loaded.ok) {
            rejected.push({ name, reason: loaded.code === 'PDF_LOCKED' ? 'LOCKED' : 'CORRUPT' });
            adapter.remove(asset.uri);
            continue;
          }
          pageCount = loaded.value.getPageCount();
        }

        if (!multiple && entries.size > 0) {
          clear();
        }

        sequence += 1;
        const item: FileItem = {
          id: `m${sequence}`,
          name,
          kind,
          sizeBytes,
          ...(pageCount === undefined ? {} : { pageCount }),
        };
        entries.set(item.id, { item, cacheUri: asset.uri, sourceUri: asset.uri });
        added.push(item);
      } catch (error) {
        const reason: RejectReason = isMissingError(error)
          ? 'MISSING'
          : isPermissionError(error)
            ? 'NO_ACCESS'
            : 'NO_ACCESS';
        rejected.push({ name, reason });
        adapter.remove(asset.uri);
      }
    }

    return { added, rejected };
  }

  function remove(id: string): boolean {
    const entry = entries.get(id);
    if (!entry) return false;
    entries.delete(id);
    adapter.remove(entry.cacheUri);
    return true;
  }

  function clear(): void {
    for (const entry of entries.values()) {
      adapter.remove(entry.cacheUri);
    }
    entries.clear();
  }

  function verifyAll(): { valid: FileItem[]; missing: RejectedFile[] } {
    const valid: FileItem[] = [];
    const missing: RejectedFile[] = [];
    for (const [id, entry] of entries) {
      if (adapter.exists(entry.cacheUri)) {
        valid.push(entry.item);
      } else {
        entries.delete(id);
        missing.push({ name: entry.item.name, reason: 'MISSING' });
      }
    }
    return { valid, missing };
  }

  function getEntry(id: string): CachedEntry | undefined {
    return entries.get(id);
  }

  function list(): FileItem[] {
    return Array.from(entries.values(), (entry) => entry.item);
  }

  function listEntries(): readonly CachedEntry[] {
    return Array.from(entries.values());
  }

  /** Pindahkan satu file dalam urutan daftar; urutan daftar = urutan hasil. */
  function moveFile(id: string, direction: -1 | 1): boolean {
    const order = Array.from(entries.keys());
    const index = order.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= order.length) return false;
    const [moved] = order.splice(index, 1);
    if (!moved) return false;
    order.splice(target, 0, moved);
    const reordered = new Map<string, CachedEntry>();
    for (const key of order) {
      const entry = entries.get(key);
      if (entry) reordered.set(key, entry);
    }
    entries.clear();
    for (const [key, entry] of reordered) entries.set(key, entry);
    return true;
  }

  /** Pindahkan file ke indeks tujuan (hasil seret-lepas). Urutan daftar = urutan hasil. */
  function moveFileTo(id: string, toIndex: number): boolean {
    const order = Array.from(entries.keys());
    const index = order.indexOf(id);
    if (index < 0 || toIndex < 0 || toIndex >= order.length || index === toIndex) return false;
    const [moved] = order.splice(index, 1);
    if (!moved) return false;
    order.splice(toIndex, 0, moved);
    const reordered = new Map<string, CachedEntry>();
    for (const key of order) {
      const entry = entries.get(key);
      if (entry) reordered.set(key, entry);
    }
    entries.clear();
    for (const [key, entry] of reordered) entries.set(key, entry);
    return true;
  }

  return { ingest, remove, clear, verifyAll, getEntry, list, listEntries, moveFile, moveFileTo };
}
