import { describe, expect, it } from 'vitest';

import { buildEntries, moveById, moveByIdTo, moveItem, nextRotation, pageKey } from '@flipfile/shared';
import type { FileItem, PageEntry } from '@flipfile/shared';

function pdf(id: string, name: string, pageCount: number): FileItem {
  return { id, name, kind: 'pdf', sizeBytes: 100, pageCount };
}

describe('moveItem', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('memindahkan item tanpa mengubah yang lain', () => {
    expect(moveItem(items, 0, 2).map((item) => item.id)).toEqual(['b', 'c', 'a']);
    expect(moveItem(items, 2, 0).map((item) => item.id)).toEqual(['c', 'a', 'b']);
  });

  it('mengembalikan daftar semula untuk indeks di luar batas atau tujuan sama', () => {
    expect(moveItem(items, 1, 1)).toBe(items);
    expect(moveItem(items, -1, 0)).toBe(items);
    expect(moveItem(items, 0, 9)).toBe(items);
  });

  it('tidak mengubah daftar asal', () => {
    const copy = [...items];
    moveItem(items, 0, 1);
    expect(items).toEqual(copy);
  });
});

describe('moveById', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('menaikkan dan menurunkan sesuai arah', () => {
    expect(moveById(items, 'c', -1).map((item) => item.id)).toEqual(['a', 'c', 'b']);
    expect(moveById(items, 'a', 1).map((item) => item.id)).toEqual(['b', 'a', 'c']);
  });

  it('mengabaikan id yang tidak ada', () => {
    expect(moveById(items, 'z', 1)).toBe(items);
  });
});

describe('moveByIdTo', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('memindahkan item ke indeks tujuan hasil seret', () => {
    expect(moveByIdTo(items, 'a', 2).map((item) => item.id)).toEqual(['b', 'c', 'a']);
    expect(moveByIdTo(items, 'c', 0).map((item) => item.id)).toEqual(['c', 'a', 'b']);
  });

  it('tidak berubah untuk indeks di luar batas atau id tak dikenal', () => {
    expect(moveByIdTo(items, 'b', 1)).toBe(items);
    expect(moveByIdTo(items, 'z', 0)).toBe(items);
    expect(moveByIdTo(items, 'a', 9)).toBe(items);
  });
});

describe('nextRotation', () => {
  it('berputar 0 → 90 → 180 → 270 → 0', () => {
    expect(nextRotation(0)).toBe(90);
    expect(nextRotation(90)).toBe(180);
    expect(nextRotation(180)).toBe(270);
    expect(nextRotation(270)).toBe(0);
  });

  it('menormalkan nilai di luar 0–359', () => {
    expect(nextRotation(360)).toBe(90);
    expect(nextRotation(-90)).toBe(0);
  });
});

describe('buildEntries', () => {
  it('mempertahankan blok halaman, rotasi, dan tanda hapus saat urutan file berubah', () => {
    const a = pdf('a', 'a.pdf', 2);
    const b = pdf('b', 'b.pdf', 1);
    let entries: PageEntry[] = buildEntries([a, b], []);
    expect(entries.map(pageKey)).toEqual(['a-1', 'a-2', 'b-1']);

    entries = entries.map((entry) =>
      entry.page === 2 ? { ...entry, rotation: 90, deleted: true } : entry,
    );
    const reordered = buildEntries([b, a], entries);
    expect(reordered.map(pageKey)).toEqual(['b-1', 'a-1', 'a-2']);
    const moved = reordered.find((entry) => pageKey(entry) === 'a-2');
    expect(moved?.rotation).toBe(90);
    expect(moved?.deleted).toBe(true);
  });

  it('menambahkan halaman baru di akhir blok filenya dan membuang file yang dihapus', () => {
    const a = pdf('a', 'a.pdf', 1);
    const entries = buildEntries([a], []);
    const grown = buildEntries([pdf('a', 'a.pdf', 3)], entries);
    expect(grown.map(pageKey)).toEqual(['a-1', 'a-2', 'a-3']);
    expect(buildEntries([], grown)).toEqual([]);
  });
});
