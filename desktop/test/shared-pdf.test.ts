import { describe, expect, it } from 'vitest';

import {
  formatBytes,
  imagesToPdf,
  mergePdf,
  parseImageOptions,
  parsePageRange,
  renameBatch,
  splitPdf,
} from '@flipfile/shared';

describe('desktop memakai ekspor publik shared', () => {
  it('menjalankan helper tanpa modul Electron', () => {
    expect(formatBytes(2_500_000)).toBe('2,5 MB');
    expect(renameBatch({ count: 2, extension: 'jpg' })).toEqual(['hasil_1.jpg', 'hasil_2.jpg']);
    expect(parseImageOptions({ format: 'webp' }).ok).toBe(true);
    expect(parsePageRange('3, 1-2, 3', 5)).toEqual({ ok: true, value: [3, 1, 2] });
  });

  it('memakai operasi PDF nyata dari core', async () => {
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
      0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f,
      0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00,
      0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
      0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ]);

    const pdf = await imagesToPdf([{ bytes: png, format: 'png' }]);
    expect(pdf.ok).toBe(true);
    if (!pdf.ok) return;

    const split = await splitPdf(pdf.value, 'perPage');
    expect(split.ok).toBe(true);

    const merged = await mergePdf(
      { one: pdf.value, two: pdf.value },
      [
        { fileId: 'two', page: 1 },
        { fileId: 'one', page: 1 },
      ],
    );
    expect(merged.ok).toBe(true);
  });
});
