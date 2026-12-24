import { describe, expect, it } from 'vitest';

import { mergePdf } from '../src/pdf/merge';
import { splitPdf } from '../src/pdf/split';
import { makePdf, readPageMarkers, ENCRYPTED_PDF, CORRUPT_PDF } from './helpers/pdf-fixtures';

describe('splitPdf (C2)', () => {
  it('mengekstrak halaman terpilih sesuai urutan permintaan', async () => {
    const source = await makePdf([
      { marker: 'MARKER-1' },
      { marker: 'MARKER-2' },
      { marker: 'MARKER-3' },
      { marker: 'MARKER-4' },
    ]);

    const result = await splitPdf(source, 'extract', '3, 1');
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value).toHaveLength(1);
    const file = result.value[0];
    expect(file?.name).toBe('hasil.pdf');
    expect(file ? await readPageMarkers(file.bytes) : []).toEqual(['MARKER-3', 'MARKER-1']);
  });

  it('memecah per halaman dengan nama halaman asli dan semua halaman sebagai default', async () => {
    const source = await makePdf([
      { marker: 'MARKER-1' },
      { marker: 'MARKER-2' },
      { marker: 'MARKER-3' },
      { marker: 'MARKER-4' },
      { marker: 'MARKER-5' },
    ]);

    const result = await splitPdf(source, 'perPage');
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.map((file) => file.name)).toEqual([
      'halaman_1.pdf',
      'halaman_2.pdf',
      'halaman_3.pdf',
      'halaman_4.pdf',
      'halaman_5.pdf',
    ]);

    for (const [index, file] of result.value.entries()) {
      expect(await readPageMarkers(file.bytes)).toEqual([`MARKER-${index + 1}`]);
    }
  });

  it('mempertahankan urutan dan menghapus duplikasi pada pecah per halaman', async () => {
    const source = await makePdf([
      { marker: 'MARKER-1' },
      { marker: 'MARKER-2' },
      { marker: 'MARKER-3' },
    ]);

    const result = await splitPdf(source, 'perPage', '3, 1-2, 3');
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.map((file) => file.name)).toEqual([
      'halaman_3.pdf',
      'halaman_1.pdf',
      'halaman_2.pdf',
    ]);
    expect(result.value[0] ? await readPageMarkers(result.value[0].bytes) : []).toEqual([
      'MARKER-3',
    ]);
  });

  it('menolak rentang salah, PDF terkunci dan PDF rusak', async () => {
    const source = await makePdf([{ marker: 'MARKER-1' }, { marker: 'MARKER-2' }]);

    for (const input of ['0', '3', '2-1', '1,,2', '']) {
      expect(await splitPdf(source, 'extract', input)).toEqual({ ok: false, code: 'BAD_RANGE' });
    }
    expect(await splitPdf(ENCRYPTED_PDF, 'extract', '1')).toEqual({ ok: false, code: 'PDF_LOCKED' });
    expect(await splitPdf(CORRUPT_PDF, 'extract', '1')).toEqual({ ok: false, code: 'CORRUPT' });
  });

  it('gabung lalu ekstrak membuka ulang konten yang benar', async () => {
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

    const extracted = await splitPdf(merged.value, 'extract', '1, 3');
    expect(extracted.ok).toBe(true);
    if (!extracted.ok) return;

    const file = extracted.value[0];
    expect(file ? await readPageMarkers(file.bytes) : []).toEqual(['MARKER-B1', 'MARKER-A1']);
  });
});
