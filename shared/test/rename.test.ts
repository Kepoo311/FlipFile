import { describe, expect, it } from 'vitest';

import { renameBatch, sanitizeBaseName } from '../src/utils/rename';

describe('sanitizeBaseName', () => {
  it('membuang pemisah path dan karakter ilegal', () => {
    expect(sanitizeBaseName('laporan/2026:final?.jpg')).toBe('laporan2026final.jpg');
    expect(sanitizeBaseName('a\\b*c|d"e<f>g')).toBe('abcdefg');
  });

  it('membuang karakter kontrol dan spasi/titik di ujung', () => {
    expect(sanitizeBaseName('  hasil\u0000\u001f  ')).toBe('hasil');
    expect(sanitizeBaseName('hasil...   ')).toBe('hasil');
    expect(sanitizeBaseName('...')).toBe('');
  });

  it('mengganti nama perangkat Windows yang dicadangkan', () => {
    expect(sanitizeBaseName('CON')).toBe('CON_');
    expect(sanitizeBaseName('con')).toBe('con_');
    expect(sanitizeBaseName('NUL.txt')).toBe('NUL_.txt');
    expect(sanitizeBaseName('COM7')).toBe('COM7_');
    expect(sanitizeBaseName('LPT9.foto')).toBe('LPT9_.foto');
    expect(sanitizeBaseName('CONTOH')).toBe('CONTOH');
  });

  it('membatasi panjang nama', () => {
    expect(sanitizeBaseName('a'.repeat(300)).length).toBe(120);
  });
});

describe('renameBatch', () => {
  it('memberi nomor mulai 1 sesuai urutan', () => {
    expect(renameBatch({ count: 3, extension: 'jpg' })).toEqual([
      'hasil_1.jpg',
      'hasil_2.jpg',
      'hasil_3.jpg',
    ]);
  });

  it('menormalkan ekstensi dan nama dasar', () => {
    expect(renameBatch({ count: 1, extension: '.PNG', baseName: 'Foto Liburan' })).toEqual([
      'Foto Liburan_1.png',
    ]);
  });

  it('memakai nama cadangan bila nama dasar kosong', () => {
    expect(renameBatch({ count: 2, extension: 'webp', baseName: '///' })).toEqual([
      'hasil_1.webp',
      'hasil_2.webp',
    ]);
  });

  it('menambahkan sufiks saat nama sudah ada tanpa membedakan kapital', () => {
    expect(
      renameBatch({
        count: 3,
        extension: 'jpg',
        existingNames: ['Hasil_1.JPG', 'hasil_1 (2).jpg', 'hasil_2.jpg'],
      }),
    ).toEqual(['hasil_1 (3).jpg', 'hasil_2 (2).jpg', 'hasil_3.jpg']);
  });

  it('menghindari tabrakan antar hasil dalam satu batch', () => {
    expect(
      renameBatch({
        count: 2,
        extension: 'jpg',
        existingNames: ['hasil_1.jpg', 'hasil_2.jpg'],
      }),
    ).toEqual(['hasil_1 (2).jpg', 'hasil_2 (2).jpg']);
  });

  it('menerima daftar ekstensi per item untuk batch campuran', () => {
    expect(renameBatch({ count: 3, extension: ['png', 'jpg', 'webp'] })).toEqual([
      'hasil_1.png',
      'hasil_2.jpg',
      'hasil_3.webp',
    ]);
  });

  it('menolak daftar ekstensi yang jumlahnya tidak sama dengan item', () => {
    expect(() => renameBatch({ count: 2, extension: ['png'] })).toThrow(RangeError);
  });

  it('menolak jumlah, ekstensi atau nama yang tidak valid', () => {
    expect(() => renameBatch({ count: 0, extension: 'jpg' })).toThrow(RangeError);
    expect(() => renameBatch({ count: 1.5, extension: 'jpg' })).toThrow(RangeError);
    expect(() => renameBatch({ count: 1, extension: 'jp g' })).toThrow(RangeError);
    expect(() => renameBatch({ count: 1, extension: '' })).toThrow(RangeError);
  });
});
