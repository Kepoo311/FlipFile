import { describe, expect, it } from 'vitest';

import {
  BACK_BUSY_CANCEL_MESSAGE,
  BACK_BUSY_MESSAGE,
  BACK_SAVING_MESSAGE,
  backDecision,
  shouldDeferCleanup,
} from '../src/services/back-guard';

describe('penjaga tombol Kembali (F-19)', () => {
  it('batch gambar (punya tombol Batal): pesan menyebut tekan Batal', () => {
    const decision = backDecision({ busy: true, saving: false, cancellable: true });
    expect(decision.allow).toBe(false);
    expect(decision.message).toBe(BACK_BUSY_CANCEL_MESSAGE);
  });

  it('alat tanpa tombol Batal: pesan tidak menyebut Batal', () => {
    const decision = backDecision({ busy: true, saving: false, cancellable: false });
    expect(decision.allow).toBe(false);
    expect(decision.message).toBe(BACK_BUSY_MESSAGE);
    expect(decision.message).not.toMatch(/batal/i);
  });

  it('menolak Kembali saat menyimpan hasil', () => {
    const decision = backDecision({ busy: false, saving: true, cancellable: true });
    expect(decision.allow).toBe(false);
    expect(decision.message).toBe(BACK_SAVING_MESSAGE);
  });

  it('mengizinkan Kembali setelah selesai, gagal, atau dibatalkan', () => {
    expect(backDecision({ busy: false, saving: false })).toEqual({ allow: true, message: null });
  });

  it('menunda pembersihan cache/registry hanya selama job atau simpan aktif', () => {
    expect(shouldDeferCleanup({ busy: true, saving: false })).toBe(true);
    expect(shouldDeferCleanup({ busy: false, saving: true })).toBe(true);
    expect(shouldDeferCleanup({ busy: true, saving: true })).toBe(true);
    expect(shouldDeferCleanup({ busy: false, saving: false })).toBe(false);
  });
});
