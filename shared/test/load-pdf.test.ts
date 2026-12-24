import { describe, expect, it } from 'vitest';

import { isJpeg, isPng, loadPdf } from '../src/pdf/load';
import {
  ENCRYPTED_PDF,
  CORRUPT_PDF,
  asciiBytes,
  pngFixtures,
  jpegFixture,
  makePdf,
} from './helpers/pdf-fixtures';

describe('loadPdf dan deteksi signature (C4)', () => {
  it('memetakan PDF terkunci, PDF rusak dan masukan kosong ke kode berbeda', async () => {
    expect(await loadPdf(ENCRYPTED_PDF)).toEqual({ ok: false, code: 'PDF_LOCKED' });
    expect(await loadPdf(CORRUPT_PDF)).toEqual({ ok: false, code: 'CORRUPT' });
    expect(await loadPdf(asciiBytes('%PDF-1.7'))).toEqual({
      ok: false,
      code: 'CORRUPT',
    });
    expect(await loadPdf(new Uint8Array())).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });

  it('memuat PDF valid tanpa mengubah bytes sumber', async () => {
    const source = await makePdf([{ marker: 'MARKER-1' }, { marker: 'MARKER-2' }]);
    const copy = new Uint8Array(source);

    const loaded = await loadPdf(source);
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.value.getPageCount()).toBe(2);
    }
    expect(source).toEqual(copy);
  });

  it('mendeteksi signature PNG dan JPEG dari isi sebenarnya', () => {
    expect(isPng(pngFixtures['2x3']())).toBe(true);
    expect(isPng(jpegFixture())).toBe(false);
    expect(isJpeg(jpegFixture())).toBe(true);
    expect(isJpeg(pngFixtures['2x3']())).toBe(false);
    expect(isPng(new Uint8Array([0x89, 0x50]))).toBe(false);
    expect(isJpeg(new Uint8Array([0xff, 0xd8]))).toBe(false);
  });
});
