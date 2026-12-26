import type { FileItem, PageRef } from '../types/file';

export type PageEntry = PageRef & { fileName: string; rotation: number; deleted: boolean };

export function pageKey(entry: PageRef): string {
  return `${entry.fileId}-${entry.page}`;
}

/**
 * Bangun daftar halaman dari daftar file sambil mempertahankan susunan manual,
 * rotasi, dan tanda hapus. Blok halaman tiap file mengikuti urutan file.
 */
export function buildEntries(
  files: readonly FileItem[],
  previous: readonly PageEntry[],
): PageEntry[] {
  const next: PageEntry[] = [];
  for (const file of files) {
    const block = previous.filter((entry) => entry.fileId === file.id);
    const known = new Set(block.map((entry) => entry.page));
    for (const entry of block) {
      next.push({ ...entry, fileName: file.name });
    }
    const pageCount = file.pageCount ?? 0;
    for (let page = 1; page <= pageCount; page += 1) {
      if (known.has(page)) continue;
      next.push({ fileId: file.id, page, fileName: file.name, rotation: 0, deleted: false });
    }
  }
  return next;
}

export function moveItem<T>(list: readonly T[], from: number, to: number): readonly T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item === undefined) return list;
  next.splice(to, 0, item);
  return next;
}

export function moveById<T extends { id: string }>(
  list: readonly T[],
  id: string,
  direction: -1 | 1,
): readonly T[] {
  const index = list.findIndex((item) => item.id === id);
  if (index < 0) return list;
  return moveItem(list, index, index + direction);
}

/** Pindahkan item ke indeks tujuan (mis. hasil seret-lepas). */
export function moveByIdTo<T extends { id: string }>(
  list: readonly T[],
  id: string,
  toIndex: number,
): readonly T[] {
  const index = list.findIndex((item) => item.id === id);
  if (index < 0) return list;
  return moveItem(list, index, toIndex);
}

export function nextRotation(current: number): 0 | 90 | 180 | 270 {
  const normalized = ((current % 360) + 360) % 360;
  const next = (normalized + 90) % 360;
  return next === 90 || next === 180 || next === 270 ? next : 0;
}
