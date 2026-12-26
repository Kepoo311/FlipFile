import { describe, expect, it } from 'vitest';

import { pageRotationMap, resolvePageSelection } from '../src/renderer/src/pages';

function entry(page: number, deleted = false): { fileId: string; page: number; deleted: boolean } {
  return { fileId: 'f1', page, deleted };
}

const three = [entry(1), entry(2), entry(3)];

describe('resolvePageSelection', () => {
  it('memakai semua halaman tersedia saat input kosong', () => {
    const result = resolvePageSelection('   ', three);
    expect(result).toEqual({
      ok: true,
      pages: [
        { fileId: 'f1', page: 1 },
        { fileId: 'f1', page: 2 },
        { fileId: 'f1', page: 3 },
      ],
    });
  });

  it('mem-parse rentang dan urutan eksplisit', () => {
    const result = resolvePageSelection('3, 1-2', three);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.pages.map((page) => page.page)).toEqual([3, 1, 2]);
  });

  it('menolak rentang di luar jumlah halaman', () => {
    const result = resolvePageSelection('4', three);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain('Rentang tidak valid');
  });

  it('menolak sintaks tidak dikenal tanpa diam-diam mengabaikannya', () => {
    expect(resolvePageSelection('1,abc', three).ok).toBe(false);
    expect(resolvePageSelection('2-1', three).ok).toBe(false);
    expect(resolvePageSelection('1,,2', three).ok).toBe(false);
  });

  it('menolak halaman yang sudah dihapus', () => {
    const result = resolvePageSelection('2', [entry(1), entry(2, true), entry(3)]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain('Halaman 2 sudah dihapus');
  });

  it('melewati halaman terhapus saat input kosong', () => {
    const result = resolvePageSelection('', [entry(1), entry(2, true), entry(3)]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.pages.map((page) => page.page)).toEqual([1, 3]);
  });

  it('melaporkan kegagalan bila semua halaman dihapus', () => {
    const result = resolvePageSelection('', [entry(1, true)]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain('Tidak ada halaman');
  });
});

describe('pageRotationMap', () => {
  it('memetakan rotasi per halaman terpilih dan mengabaikan halaman terhapus', () => {
    const map = pageRotationMap([
      { fileId: 'f1', page: 1, rotation: 90 },
      { fileId: 'f1', page: 2, rotation: 180, deleted: true },
      { fileId: 'f1', page: 3, rotation: 0 },
      { fileId: 'f1', page: 4, rotation: 270 },
    ]);
    expect(map).toEqual({ 1: 90, 4: 270 });
  });

  it('kosong bila tidak ada halaman diputar (perilaku lama)', () => {
    expect(pageRotationMap([{ fileId: 'f1', page: 1, rotation: 0 }])).toEqual({});
  });
});
