import { describe, expect, it } from 'vitest';

import { uniqueName } from '../src/services/unique-name';

describe('uniqueName', () => {
  it('mempertahankan nama bila belum dipakai', () => {
    expect(uniqueName([], 'hasil.png')).toBe('hasil.png');
    expect(uniqueName(['lain.pdf'], 'hasil.png')).toBe('hasil.png');
  });

  it('menambah sufiks (2), (3) alih-alih menimpa', () => {
    expect(uniqueName(['hasil.png'], 'hasil.png')).toBe('hasil (2).png');
    expect(uniqueName(['hasil.png', 'hasil (2).png'], 'hasil.png')).toBe('hasil (3).png');
  });

  it('menangani file tanpa ekstensi dan dengan banyak titik', () => {
    expect(uniqueName(['catatan'], 'catatan')).toBe('catatan (2)');
    expect(uniqueName(['foto.besar.jpg'], 'foto.besar.jpg')).toBe('foto.besar (2).jpg');
  });
});
