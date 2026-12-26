import { describe, expect, it } from 'vitest';

import { suggestToolsFor } from '@flipfile/shared';

describe('suggestToolsFor', () => {
  it('mengembalikan empty tanpa file', () => {
    const result = suggestToolsFor([]);
    expect(result.status).toBe('empty');
    expect(result.primary).toBeNull();
    expect(result.message).toBeNull();
  });

  it('menyarankan alat gambar untuk PNG/JPEG/WebP', () => {
    const result = suggestToolsFor([
      { name: 'foto.jpg', kind: 'jpeg' },
      { name: 'logo.webp', kind: 'webp' },
    ]);
    expect(result.status).toBe('image');
    expect(result.primary).toBe('convert');
    expect(result.others).toEqual(['compress', 'resize', 'image-to-pdf']);
    expect(result.message).toBeNull();
    expect(result.supported).toEqual(['foto.jpg', 'logo.webp']);
  });

  it('menyarankan alat PDF untuk PDF saja', () => {
    const result = suggestToolsFor([{ name: 'tiga.pdf', kind: 'pdf' }]);
    expect(result.status).toBe('pdf');
    expect(result.primary).toBe('pdf-to-image');
    expect(result.others).toEqual(['merge', 'split', 'rotate-delete']);
    expect(result.message).toBeNull();
  });

  it('menolak campuran gambar dan PDF dengan pesan yang menyebut file', () => {
    const result = suggestToolsFor([
      { name: 'foto.jpg', kind: 'jpeg' },
      { name: 'tiga.pdf', kind: 'pdf' },
    ]);
    expect(result.status).toBe('mixed');
    expect(result.primary).toBeNull();
    expect(result.others).toEqual([]);
    expect(result.message).toContain('tiga.pdf');
    expect(result.message).toContain('foto.jpg');
    expect(result.message).toContain('Keluarkan');
  });

  it('melaporkan file tidak didukung dan tidak menyarankan alat untuknya saja', () => {
    const only = suggestToolsFor([{ name: 'catatan.txt', kind: null }]);
    expect(only.status).toBe('unsupported');
    expect(only.primary).toBeNull();
    expect(only.message).toContain('catatan.txt');
    expect(only.message).toContain('format tidak didukung');

    const mixed = suggestToolsFor([
      { name: 'foto.jpg', kind: 'jpeg' },
      { name: 'catatan.txt', kind: null },
    ]);
    expect(mixed.status).toBe('image');
    expect(mixed.primary).toBe('convert');
    expect(mixed.message).toContain('catatan.txt');
    expect(mixed.supported).toEqual(['foto.jpg']);
    expect(mixed.unsupported).toEqual(['catatan.txt']);
  });

  it('menyertakan catatan file tidak didukung saat campuran gambar+PDF', () => {
    const result = suggestToolsFor([
      { name: 'a.png', kind: 'png' },
      { name: 'b.pdf', kind: 'pdf' },
      { name: 'c.txt', kind: null },
    ]);
    expect(result.status).toBe('mixed');
    expect(result.message).toContain('c.txt');
    expect(result.unsupported).toEqual(['c.txt']);
  });
});
