import { describe, expect, it } from 'vitest';

import { fitImagePage, imagesToPdf } from '../src/pdf/images-to-pdf';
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

describe('imagesToPdf · ukuran halaman & orientasi (fitur #6)', () => {
  it('default (tanpa opsi) tetap mengikuti dimensi gambar 1 px = 1 pt', () => {
    expect(fitImagePage(60, 40)).toEqual({
      pageWidth: 60,
      pageHeight: 40,
      drawX: 0,
      drawY: 0,
      drawWidth: 60,
      drawHeight: 40,
    });
  });

  it('A4 orientasi otomatis mengikuti bentuk gambar (lanskap/portrait)', () => {
    const wide = fitImagePage(60, 40, { pageSize: 'a4', orientation: 'auto' });
    expect(Math.round(wide.pageWidth)).toBe(842);
    expect(Math.round(wide.pageHeight)).toBe(595);
    // contain tanpa crop: rasio gambar dipertahankan, terpusat.
    expect(wide.drawWidth / wide.drawHeight).toBeCloseTo(60 / 40, 5);
    expect(wide.drawX).toBeCloseTo((wide.pageWidth - wide.drawWidth) / 2, 5);
    expect(wide.drawY).toBeCloseTo((wide.pageHeight - wide.drawHeight) / 2, 5);

    const tall = fitImagePage(40, 60, { pageSize: 'a4', orientation: 'auto' });
    expect(Math.round(tall.pageWidth)).toBe(595);
    expect(Math.round(tall.pageHeight)).toBe(842);
  });

  it('A4 orientasi potret/lanskap memaksa orientasi walau gambar berlawanan', () => {
    const portrait = fitImagePage(60, 40, { pageSize: 'a4', orientation: 'portrait' });
    expect(Math.round(portrait.pageWidth)).toBe(595);
    expect(Math.round(portrait.pageHeight)).toBe(842);

    const landscape = fitImagePage(40, 60, { pageSize: 'a4', orientation: 'landscape' });
    expect(Math.round(landscape.pageWidth)).toBe(842);
    expect(Math.round(landscape.pageHeight)).toBe(595);
  });

  it('Letter = 612×792 pt (portrait) dan tidak melebihi halaman', () => {
    const box = fitImagePage(200, 100, { pageSize: 'letter', orientation: 'portrait' });
    expect(box.pageWidth).toBe(612);
    expect(box.pageHeight).toBe(792);
    expect(box.drawWidth).toBeLessThanOrEqual(612);
    expect(box.drawHeight).toBeLessThanOrEqual(792);
    expect(box.drawWidth / box.drawHeight).toBeCloseTo(2, 5);
  });

  it('Sesuai Gambar + Potret/Lanskap menukar halaman agar sesuai orientasi', () => {
    const portrait = fitImagePage(60, 40, { pageSize: 'image', orientation: 'portrait' });
    expect([portrait.pageWidth, portrait.pageHeight]).toEqual([40, 60]);
    const landscape = fitImagePage(40, 60, { pageSize: 'image', orientation: 'landscape' });
    expect([landscape.pageWidth, landscape.pageHeight]).toEqual([60, 40]);
  });

  it('menghasilkan PDF A4 dua halaman dan menolak opsi tidak dikenal', async () => {
    const result = await imagesToPdf(
      [
        { bytes: pngFixtures['2x3'](), format: 'png' },
        { bytes: pngFixtures['3x2'](), format: 'png' },
      ],
      { pageSize: 'a4', orientation: 'auto' },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const sizes = await pageSizes(result.value);
    expect(sizes.map((size) => [Math.round(size.width), Math.round(size.height)])).toEqual([
      [595, 842],
      [842, 595],
    ]);

    const bad = await imagesToPdf([{ bytes: pngFixtures['2x3'](), format: 'png' }], {
      pageSize: 'b5' as never,
    });
    expect(bad).toEqual({ ok: false, code: 'INVALID_INPUT' });
    const badOrientation = await imagesToPdf([{ bytes: pngFixtures['2x3'](), format: 'png' }], {
      orientation: 'square' as never,
    });
    expect(badOrientation).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });
});
