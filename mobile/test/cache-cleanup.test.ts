import { describe, expect, it } from 'vitest';

import { cleanupAppCache, isAppCacheArtifact } from '../src/services/cache-cleanup';

describe('pembersihan cache Android (F-13)', () => {
  it('mengenali artefak milik aplikasi: flatten-*.jpg, folder ImageManipulator, folder thumbs', () => {
    expect(isAppCacheArtifact({ name: 'flatten-1700000000000-85.jpg', isDirectory: false })).toBe(true);
    expect(isAppCacheArtifact({ name: 'flatten-1-1.jpg', isDirectory: false })).toBe(true);
    expect(isAppCacheArtifact({ name: 'ImageManipulator', isDirectory: true })).toBe(true);
    expect(isAppCacheArtifact({ name: 'thumbs', isDirectory: true })).toBe(true);
  });

  it('tidak menyentuh file/folder lain di cache (input pilihan pengguna, folder sistem)', () => {
    expect(isAppCacheArtifact({ name: 'DocumentPicker', isDirectory: true })).toBe(false);
    expect(isAppCacheArtifact({ name: 'outputs', isDirectory: true })).toBe(false);
    expect(isAppCacheArtifact({ name: 'flatten-abc.jpg', isDirectory: false })).toBe(false);
    expect(isAppCacheArtifact({ name: 'foto.jpg', isDirectory: false })).toBe(false);
    expect(isAppCacheArtifact({ name: 'ImageManipulator', isDirectory: false })).toBe(false);
    expect(isAppCacheArtifact({ name: 'thumbs', isDirectory: false })).toBe(false);
    expect(isAppCacheArtifact({ name: 'cache', isDirectory: true })).toBe(false);
  });

  it('hanya menghapus artefak aplikasi dan mengembalikan daftar yang dihapus', () => {
    const entries = [
      { name: 'flatten-1700000000000-85.jpg', isDirectory: false },
      { name: 'DocumentPicker', isDirectory: true },
      { name: 'ImageManipulator', isDirectory: true },
      { name: 'catatan.txt', isDirectory: false },
    ];
    const removed: string[] = [];
    const result = cleanupAppCache(entries, (entry) => removed.push(entry.name));
    expect(result).toEqual(['flatten-1700000000000-85.jpg', 'ImageManipulator']);
    expect(removed).toEqual(['flatten-1700000000000-85.jpg', 'ImageManipulator']);
  });

  it('tidak melempar bila penghapusan satu entri gagal', () => {
    const entries = [
      { name: 'flatten-1-1.jpg', isDirectory: false },
      { name: 'ImageManipulator', isDirectory: true },
    ];
    const removed: string[] = [];
    const result = cleanupAppCache(entries, (entry) => {
      if (entry.isDirectory) throw new Error('EBUSY');
      removed.push(entry.name);
    });
    expect(result).toEqual(['flatten-1-1.jpg']);
    expect(removed).toEqual(['flatten-1-1.jpg']);
  });
});
