import { describe, expect, it } from 'vitest';

import { imagesToPdf } from '../src/pdf/images-to-pdf';
import {
  CORRUPT_PDF,
  asciiBytes,
  jpegFixture,
  pageSizes,
  pngFixtures,
  readPageMarkers,
} from './helpers/pdf-fixtures';

describe('imagesToPdf (C3/F1.4)', () => {
  it('membuat satu halaman per gambar dengan urutan dan rasio sesuai dimensi', async () => {
    const result = await imagesToPdf([
      { bytes: pngFixtures['2x3'](), format: 'png' },
      { bytes: pngFixtures['3x2'](), format: 'png' },
      { bytes: jpegFixture(), format: 'jpeg' },
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(await pageSizes(result.value)).toEqual([
      { width: 2, height: 3, rotation: 0 },
      { width: 3, height: 2, rotation: 0 },
      { width: 2, height: 3, rotation: 0 },
    ]);
  });

  it('membuka ulang PDF hasil dan menyisakan halaman tanpa teks', async () => {
    const result = await imagesToPdf([{ bytes: pngFixtures['5x4'](), format: 'png' }]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(await pageSizes(result.value)).toEqual([{ width: 5, height: 4, rotation: 0 }]);
    expect(await readPageMarkers(result.value)).toEqual(['']);
  });

  it('memutar halaman 90/180/270 dan menukar dimensi untuk 90/270', async () => {
    const result = await imagesToPdf([
      { bytes: pngFixtures['2x3'](), format: 'png', rotation: 90 },
      { bytes: pngFixtures['2x3'](), format: 'png', rotation: 180 },
      { bytes: pngFixtures['2x3'](), format: 'png', rotation: 270 },
      { bytes: pngFixtures['2x3'](), format: 'png', rotation: 0 },
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(await pageSizes(result.value)).toEqual([
      { width: 3, height: 2, rotation: 0 },
      { width: 2, height: 3, rotation: 0 },
      { width: 3, height: 2, rotation: 0 },
      { width: 2, height: 3, rotation: 0 },
    ]);
  });

  it('menolak rotasi selain 0/90/180/270', async () => {
    for (const rotation of [45, 360, -90, 91]) {
      const result = await imagesToPdf([
        { bytes: pngFixtures['2x3'](), format: 'png', rotation: rotation as never },
      ]);
      expect(result).toEqual({ ok: false, code: 'INVALID_INPUT' });
    }
  });

  it('menolak daftar kosong dan bytes yang bukan PNG/JPEG valid', async () => {
    expect(await imagesToPdf([])).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(await imagesToPdf([{ bytes: new Uint8Array(), format: 'png' }])).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
    });
    expect(await imagesToPdf([{ bytes: CORRUPT_PDF, format: 'png' }])).toEqual({
      ok: false,
      code: 'CORRUPT',
    });
    expect(await imagesToPdf([{ bytes: pngFixtures['2x3'](), format: 'jpeg' }])).toEqual({
      ok: false,
      code: 'CORRUPT',
    });
    expect(
      await imagesToPdf([{ bytes: asciiBytes('bukan gambar'), format: 'jpeg' }]),
    ).toEqual({ ok: false, code: 'CORRUPT' });
  });
});
