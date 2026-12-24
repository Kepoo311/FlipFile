import { describe, expect, it } from 'vitest';

import { loadPdf } from '../src/pdf/load';
import { mergePdf } from '../src/pdf/merge';
import { makePdf, readPageMarkers, CORRUPT_PDF, ENCRYPTED_PDF } from './helpers/pdf-fixtures';

describe('mergePdf (C2)', () => {
  it('menyusun B1, A2, A1 sesuai urutan yang diminta', async () => {
    const a = await makePdf([{ marker: 'MARKER-A1' }, { marker: 'MARKER-A2' }]);
    const b = await makePdf([{ marker: 'MARKER-B1' }]);

    const merged = await mergePdf(
      { a, b },
      [
        { fileId: 'b', page: 1 },
        { fileId: 'a', page: 2 },
        { fileId: 'a', page: 1 },
      ],
    );

    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(await readPageMarkers(merged.value)).toEqual(['MARKER-B1', 'MARKER-A2', 'MARKER-A1']);

    const reopened = await loadPdf(merged.value);
    expect(reopened.ok).toBe(true);
    if (reopened.ok) {
      expect(reopened.value.getPageCount()).toBe(3);
    }
  });

  it('menolak kurang dari dua sumber, referensi ganda, halaman di luar batas dan ID tak dikenal', async () => {
    const a = await makePdf([{ marker: 'MARKER-A1' }]);
    const b = await makePdf([{ marker: 'MARKER-B1' }]);

    expect(await mergePdf({ a }, [{ fileId: 'a', page: 1 }])).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
    });
    expect(await mergePdf({ a, b }, [])).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(
      await mergePdf({ a, b }, [
        { fileId: 'a', page: 1 },
        { fileId: 'a', page: 1 },
      ]),
    ).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(
      await mergePdf({ a, b }, [
        { fileId: 'a', page: 1 },
        { fileId: 'a', page: 2 },
      ]),
    ).toEqual({ ok: false, code: 'BAD_RANGE' });
    expect(
      await mergePdf({ a, b }, [
        { fileId: 'a', page: 1 },
        { fileId: 'z', page: 1 },
      ]),
    ).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(
      await mergePdf({ a, b }, [
        { fileId: 'a', page: 0 },
        { fileId: 'b', page: 1 },
      ]),
    ).toEqual({ ok: false, code: 'BAD_RANGE' });
  });

  it('mengembalikan kode PDF_LOCKED dan CORRUPT tanpa mengubah sumber', async () => {
    const good = await makePdf([{ marker: 'MARKER-A1' }]);
    const goodCopy = new Uint8Array(good);

    expect(await mergePdf({ a: ENCRYPTED_PDF, b: good }, [{ fileId: 'a', page: 1 }])).toEqual({
      ok: false,
      code: 'PDF_LOCKED',
    });
    expect(await mergePdf({ a: CORRUPT_PDF, b: good }, [{ fileId: 'a', page: 1 }])).toEqual({
      ok: false,
      code: 'CORRUPT',
    });
    expect(good).toEqual(goodCopy);
  });
});
