import { describe, expect, it } from 'vitest';

import { suggestionFor, HOME_MIME_TYPES } from '../src/services/home-suggest';

describe('beranda Android · saran alat (fitur #2)', () => {
  it('picker Beranda menerima gambar dan PDF', () => {
    expect([...HOME_MIME_TYPES]).toEqual([
      'image/png',
      'image/jpeg',
      'image/webp',
      'application/pdf',
    ]);
  });

  it('file gambar menyarankan alat gambar, PDF menyarankan alat PDF', () => {
    const image = suggestionFor([{ name: 'foto.jpg', kind: 'jpeg' }]);
    expect(image.status).toBe('image');
    expect(image.primary).toBe('convert');
    expect(image.others).toEqual(['compress', 'resize', 'image-to-pdf']);

    const pdf = suggestionFor([{ name: 'tiga.pdf', kind: 'pdf' }]);
    expect(pdf.status).toBe('pdf');
    expect(pdf.primary).toBe('pdf-to-image');
    expect(pdf.others).toEqual(['merge', 'split', 'rotate-delete']);
  });

  it('campuran gambar dan PDF memberi pesan jelas tanpa saran alat', () => {
    const mixed = suggestionFor([
      { name: 'foto.jpg', kind: 'jpeg' },
      { name: 'tiga.pdf', kind: 'pdf' },
    ]);
    expect(mixed.status).toBe('mixed');
    expect(mixed.primary).toBeNull();
    expect(mixed.message).toContain('foto.jpg');
    expect(mixed.message).toContain('tiga.pdf');
  });

  it('file ditolak ikut dilaporkan sebagai tidak didukung', () => {
    const result = suggestionFor([{ name: 'foto.jpg', kind: 'jpeg' }], [
      { name: 'catatan.txt', reason: 'UNSUPPORTED' },
    ]);
    expect(result.status).toBe('image');
    expect(result.message).toContain('catatan.txt');
    expect(result.unsupported).toEqual(['catatan.txt']);
  });
});
