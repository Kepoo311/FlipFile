import { describe, expect, it } from 'vitest';

import { rotateOrDeletePages } from '../src/pdf/rotate';
import {
  ENCRYPTED_PDF,
  CORRUPT_PDF,
  makePdf,
  pageSizes,
  readPageMarkers,
  withInitialRotation,
} from './helpers/pdf-fixtures';

describe('rotateOrDeletePages (C3)', () => {
  it('rotasi awal 90° ditambah 270° kembali ke 0°', async () => {
    const source = await withInitialRotation(90);

    const result = await rotateOrDeletePages(source, [{ page: 1, rotate: 270 }]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect((await pageSizes(result.value))[0]?.rotation).toBe(0);
  });

  it('rotasi 90° + 270° kembali ke 0° dan rotasi relatif menumpuk', async () => {
    const source = await makePdf([{ marker: 'MARKER-1' }]);

    const first = await rotateOrDeletePages(source, [{ page: 1, rotate: 90 }]);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect((await pageSizes(first.value))[0]?.rotation).toBe(90);

    const second = await rotateOrDeletePages(first.value, [{ page: 1, rotate: 90 }]);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect((await pageSizes(second.value))[0]?.rotation).toBe(180);

    const third = await rotateOrDeletePages(second.value, [{ page: 1, rotate: 270 }]);
    expect(third.ok).toBe(true);
    if (!third.ok) return;
    expect((await pageSizes(third.value))[0]?.rotation).toBe(90);
  });

  it('menghapus halaman memakai nomor asli dan mempertahankan urutan sisanya', async () => {
    const source = await makePdf([
      { marker: 'MARKER-1' },
      { marker: 'MARKER-2' },
      { marker: 'MARKER-3' },
      { marker: 'MARKER-4' },
    ]);

    const result = await rotateOrDeletePages(source, [
      { page: 2, delete: true },
      { page: 4, delete: true },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(await readPageMarkers(result.value)).toEqual(['MARKER-1', 'MARKER-3']);

    const rotated = await rotateOrDeletePages(source, [{ page: 1, rotate: 180 }]);
    expect(rotated.ok).toBe(true);
    if (rotated.ok) {
      expect((await pageSizes(rotated.value))[0]?.rotation).toBe(180);
      expect((await pageSizes(rotated.value))[1]?.rotation).toBe(0);
    }
  });

  it('menolak menghapus semua halaman, nomor di luar batas dan rotasi tidak valid', async () => {
    const source = await makePdf([
      { marker: 'MARKER-1' },
      { marker: 'MARKER-2' },
    ]);

    expect(await rotateOrDeletePages(source, [{ page: 1, delete: true }, { page: 2, delete: true }])).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
    });
    expect(await rotateOrDeletePages(source, [{ page: 3, rotate: 90 }])).toEqual({
      ok: false,
      code: 'BAD_RANGE',
    });
    expect(await rotateOrDeletePages(source, [{ page: 0, rotate: 90 }])).toEqual({
      ok: false,
      code: 'BAD_RANGE',
    });
    expect(
      await rotateOrDeletePages(source, [{ page: 1, rotate: 45 as unknown as 90 }]),
    ).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(await rotateOrDeletePages(source, [{ page: 1, rotate: 90 }, { page: 1, delete: true }])).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
    });
    expect(await rotateOrDeletePages(source, [])).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });

  it('tidak memodifikasi sumber dan memetakan PDF terkunci/rusak', async () => {
    const source = await makePdf([{ marker: 'MARKER-1' }, { marker: 'MARKER-2' }]);
    const copy = new Uint8Array(source);

    const result = await rotateOrDeletePages(source, [{ page: 1, rotate: 90 }]);
    expect(result.ok).toBe(true);
    expect(source).toEqual(copy);

    expect(await rotateOrDeletePages(ENCRYPTED_PDF, [{ page: 1, rotate: 90 }])).toEqual({
      ok: false,
      code: 'PDF_LOCKED',
    });
    expect(await rotateOrDeletePages(CORRUPT_PDF, [{ page: 1, rotate: 90 }])).toEqual({
      ok: false,
      code: 'CORRUPT',
    });
  });
});
