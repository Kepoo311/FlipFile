import { Directory, Paths } from 'expo-file-system';

import { cleanupAppCache, type CacheEntry } from './cache-cleanup';

/**
 * Bersihkan artefak cache milik aplikasi di akar `Paths.cache` (F-13):
 * `flatten-*.jpg` dan folder `ImageManipulator/`. Dipanggil saat layar alat
 * ditutup (hasil sudah tidak ditampilkan lagi) agar hasil yang sedang tampil
 * di UI tidak terhapus. File masukan DocumentPicker dan folder lain di cache
 * tidak disentuh.
 */
export function cleanupAppCacheNative(): string[] {
  let entries: { name: string; isDirectory: boolean; delete: () => void }[];
  try {
    entries = Paths.cache.list().map((item) => ({
      name: item.name,
      isDirectory: item instanceof Directory,
      delete: () => item.delete(),
    }));
  } catch {
    return [];
  }
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  return cleanupAppCache(
    entries.map((entry): CacheEntry => ({ name: entry.name, isDirectory: entry.isDirectory })),
    (entry) => byName.get(entry.name)?.delete(),
  );
}
