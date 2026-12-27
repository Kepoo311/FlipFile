import { describe, expect, it } from 'vitest';

import {
  pdfPreviewCacheKey,
  pdfPreviewFileName,
} from '../src/services/pdf-preview-key';

/**
 * Reproduksi gejala BUG preview PDF Android:
 *
 * 1. Dua file (`file-a.pdf` halaman 1, `file-b.pdf` halaman 1) → gambar
 *    pratinjau halaman 1 tertukar karena nama file cache hanya `halaman_1`.
 * 2. Keluar-masuk alat lalu pilih file baru (`file-c.pdf`) → halaman 1-3
 *    menampilkan gambar sesi sebelumnya (URI/file sama).
 */
describe('kunci cache pratinjau PDF per file (bukan per pageNumber)', () => {
  const fileA = 'file:///cache/DocumentPicker/file-a.pdf';
  const fileB = 'file:///cache/DocumentPicker/file-b.pdf';

  it('dua file berbeda dengan halaman yang sama menghasilkan kunci BERBEDA', () => {
    const a1 = pdfPreviewCacheKey({ uri: fileA, page: 1, rotation: 0, sizeBytes: 2048 });
    const b1 = pdfPreviewCacheKey({ uri: fileB, page: 1, rotation: 0, sizeBytes: 1024 });
    expect(a1).not.toBe(b1);
  });

  it('file yang sama, halaman sama, rotasi berbeda menghasilkan kunci BERBEDA', () => {
    const r0 = pdfPreviewCacheKey({ uri: fileA, page: 2, rotation: 0, sizeBytes: 2048 });
    const r90 = pdfPreviewCacheKey({ uri: fileA, page: 2, rotation: 90, sizeBytes: 2048 });
    expect(r0).not.toBe(r90);
  });

  it('file sesi baru (URI baru) tidak pernah memakai kunci file lama', () => {
    const oldFile = pdfPreviewCacheKey({ uri: fileA, page: 1, rotation: 0, sizeBytes: 2048 });
    const newSession = pdfPreviewCacheKey({
      uri: 'file:///cache/DocumentPicker/file-c.pdf',
      page: 1,
      rotation: 0,
      sizeBytes: 4096,
    });
    expect(newSession).not.toBe(oldFile);
  });

  it('deterministik: input sama → kunci sama (cache hit yang aman)', () => {
    const input = { uri: fileA, page: 3, rotation: 270, sizeBytes: 2048 } as const;
    expect(pdfPreviewCacheKey(input)).toBe(pdfPreviewCacheKey({ ...input }));
    expect(pdfPreviewFileName(input)).toBe(`${pdfPreviewCacheKey(input)}.jpeg`);
  });

  it('nama file tidak lagi hanya memakai nomor halaman', () => {
    const name = pdfPreviewFileName({ uri: fileA, page: 1, rotation: 0, sizeBytes: 2048 });
    expect(name).not.toBe('halaman_1.jpeg');
    expect(name).toMatch(/^pdf-[0-9a-f]{8}-2048-p1-r0\.jpeg$/);
  });

  it('ukuran file ikut kunci (file yang di-replace tidak memakai cache lama)', () => {
    const before = pdfPreviewCacheKey({ uri: fileA, page: 1, rotation: 0, sizeBytes: 2048 });
    const after = pdfPreviewCacheKey({ uri: fileA, page: 1, rotation: 0, sizeBytes: 4096 });
    expect(before).not.toBe(after);
  });

  it('rotasi dinormalkan (360 = 0, -90 = 270)', () => {
    const zero = pdfPreviewCacheKey({ uri: fileA, page: 1, rotation: 0, sizeBytes: 1 });
    expect(pdfPreviewCacheKey({ uri: fileA, page: 1, rotation: 360, sizeBytes: 1 })).toBe(zero);
    const minus = pdfPreviewCacheKey({ uri: fileA, page: 1, rotation: 270, sizeBytes: 1 });
    expect(pdfPreviewCacheKey({ uri: fileA, page: 1, rotation: -90, sizeBytes: 1 })).toBe(minus);
  });
});
