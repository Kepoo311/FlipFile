/**
 * Pembersihan cache Android (F-13): hanya artefak yang dibuat aplikasi ini.
 * - `flatten-<waktu>-<kualitas>.jpg` di akar `Paths.cache` (image-native.ts)
 * - folder `ImageManipulator/` (keluaran expo-image-manipulator)
 * - folder `thumbs/` (thumbnail & pratinjau halaman PDF dari pdf-probe)
 * File masukan pilihan pengguna (DocumentPicker) dan folder `outputs/` tidak disentuh di sini.
 */

export type CacheEntry = { name: string; isDirectory: boolean };

const FLATTEN_PATTERN = /^flatten-\d+-\d+\.jpg$/;

export function isAppCacheArtifact(entry: CacheEntry): boolean {
  if (entry.isDirectory) return entry.name === 'ImageManipulator' || entry.name === 'thumbs';
  return FLATTEN_PATTERN.test(entry.name);
}

/**
 * Hapus artefak aplikasi dari daftar entri cache. `remove` dipanggil untuk
 * tiap entri yang cocok; kegagalan satu entri tidak menghentikan sisanya.
 * Mengembalikan nama yang berhasil dihapus.
 */
export function cleanupAppCache(
  entries: readonly CacheEntry[],
  remove: (entry: CacheEntry) => void,
): string[] {
  const removed: string[] = [];
  for (const entry of entries) {
    if (!isAppCacheArtifact(entry)) continue;
    try {
      remove(entry);
      removed.push(entry.name);
    } catch {
      // abaikan: cache akan dicoba lagi pada reset berikutnya
    }
  }
  return removed;
}
