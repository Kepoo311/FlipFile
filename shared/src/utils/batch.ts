import type { FileItem } from '../types/file';

export type BatchFailureRef = {
  fileId?: string;
  name: string;
};

/**
 * Item yang perlu diulang setelah kegagalan sebagian: hanya item gagal, urutan
 * pilihan asli dipertahankan. Nomor asli dipakai lagi lewat peta nama yang disimpan.
 */
export function retryTargets<T extends Pick<FileItem, 'id'>>(
  items: readonly T[],
  failures: readonly BatchFailureRef[],
): T[] {
  const ids = new Set<string>();
  for (const failure of failures) {
    if (failure.fileId) ids.add(failure.fileId);
  }
  if (ids.size === 0) return [];
  return items.filter((item) => ids.has(item.id));
}

/** Apakah kegagalan berasal dari item yang masih ada di daftar (bisa diulang). */
export function canRetryFailed(
  items: readonly Pick<FileItem, 'id'>[],
  failures: readonly BatchFailureRef[],
): boolean {
  return retryTargets(items, failures).length > 0;
}
