import { describe, expect, it } from 'vitest';

import type { FileItem } from '@flipfile/shared';

import { buildEntries, pageKey, type PageEntry } from '../src/renderer/src/entries';

const tiga: FileItem = { id: 't', name: 'tiga.pdf', kind: 'pdf', sizeBytes: 100, pageCount: 3 };
const dua: FileItem = { id: 'd', name: 'dua.pdf', kind: 'pdf', sizeBytes: 100, pageCount: 2 };

function entriesFor(files: readonly FileItem[], previous: readonly PageEntry[] = []): PageEntry[] {
  return buildEntries(files, previous);
}

describe('buildEntries', () => {
  it('membuat satu entri per halaman sesuai urutan file', () => {
    const entries = entriesFor([tiga, dua]);
    expect(entries.map((entry) => pageKey(entry))).toEqual([
      't-1',
      't-2',
      't-3',
      'd-1',
      'd-2',
    ]);
    expect(entries[0]?.fileName).toBe('tiga.pdf');
    expect(entries[3]?.fileName).toBe('dua.pdf');
  });

  it('mempertahankan rotasi dan tanda hapus saat daftar file berubah', () => {
    const first = entriesFor([tiga, dua]);
    const edited = first.map((entry) =>
      pageKey(entry) === 't-2' ? { ...entry, rotation: 90 } : pageKey(entry) === 'd-1' ? { ...entry, deleted: true } : entry,
    );

    const next = entriesFor([tiga, dua], edited);
    expect(next.find((entry) => pageKey(entry) === 't-2')?.rotation).toBe(90);
    expect(next.find((entry) => pageKey(entry) === 'd-1')?.deleted).toBe(true);
  });

  it('memindahkan blok halaman saat urutan file diubah', () => {
    const first = entriesFor([tiga, dua]);
    const next = entriesFor([dua, tiga], first);
    expect(next.map((entry) => pageKey(entry))).toEqual([
      'd-1',
      'd-2',
      't-1',
      't-2',
      't-3',
    ]);
  });

  it('menghapus entri file yang sudah tidak ada di daftar', () => {
    const first = entriesFor([tiga, dua]);
    const next = entriesFor([dua], first);
    expect(next.map((entry) => pageKey(entry))).toEqual(['d-1', 'd-2']);
  });

  it('menambahkan halaman baru di akhir blok file-nya', () => {
    const first = entriesFor([tiga]);
    const grown: FileItem = { ...tiga, pageCount: 4 };
    const next = entriesFor([grown], first);
    expect(next.map((entry) => pageKey(entry))).toEqual(['t-1', 't-2', 't-3', 't-4']);
  });
});
