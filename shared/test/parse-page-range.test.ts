import { describe, expect, it } from 'vitest';

import { parsePageRange } from '../src/pdf/parse-page-range';

describe('parsePageRange', () => {
  it('mengubah 1-3, 5 pada lima halaman menjadi urutan 1-based', () => {
    expect(parsePageRange('1-3, 5', 5)).toEqual({ ok: true, value: [1, 2, 3, 5] });
  });

  it('mempertahankan urutan permintaan dan menghapus duplikasi setelah kemunculan pertama', () => {
    expect(parsePageRange('3, 1-2, 3', 5)).toEqual({ ok: true, value: [3, 1, 2] });
    expect(parsePageRange('2, 2, 2', 5)).toEqual({ ok: true, value: [2] });
  });

  it('menerima spasi di sekitar koma dan tanda hubung', () => {
    expect(parsePageRange(' 4 , 2 - 3 ', 5)).toEqual({ ok: true, value: [4, 2, 3] });
    expect(parsePageRange('1', 1)).toEqual({ ok: true, value: [1] });
    expect(parsePageRange('1-5', 5)).toEqual({ ok: true, value: [1, 2, 3, 4, 5] });
  });

  it('menolak masukan kosong dan format salah', () => {
    for (const input of ['', '   ', ',', '1,,3', ',1', '1,', '1-', '-3', '3-', '1.5', 'a', '1 2', '1-2-3', 'all']) {
      expect(parsePageRange(input, 5)).toEqual({ ok: false, code: 'BAD_RANGE' });
    }
  });

  it('menolak nol, rentang terbalik dan di luar dokumen', () => {
    for (const input of ['0', '0-2', '4-2', '5-2', '6', '1-6', '2-6']) {
      expect(parsePageRange(input, 5)).toEqual({ ok: false, code: 'BAD_RANGE' });
    }
    expect(parsePageRange('1', 0)).toEqual({ ok: false, code: 'BAD_RANGE' });
    expect(parsePageRange('1', 2.5)).toEqual({ ok: false, code: 'BAD_RANGE' });
  });

  it('memeriksa batas sebelum mengekspansi rentang besar', () => {
    expect(parsePageRange('1-99999999999999999999', 5)).toEqual({ ok: false, code: 'BAD_RANGE' });
    expect(parsePageRange('99999999999999999999', 5)).toEqual({ ok: false, code: 'BAD_RANGE' });
  });

  it('menolak masukan yang bukan string', () => {
    expect(parsePageRange(null, 5)).toEqual({ ok: false, code: 'BAD_RANGE' });
    expect(parsePageRange(undefined, 5)).toEqual({ ok: false, code: 'BAD_RANGE' });
  });
});
