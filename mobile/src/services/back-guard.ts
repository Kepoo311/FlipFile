/**
 * Penjaga tombol Kembali di layar alat (F-19): selama proses atau simpan
 * berjalan, tombol ← Kembali dan tombol back Android tidak menutup layar.
 * Setelah selesai/gagal/dibatalkan, kembali normal. Pembersihan cache dan
 * registry ditunda bila job masih aktif.
 *
 * Pesan menyebut "tekan Batal" hanya bila alat memang punya tombol Batal
 * (batch gambar: Ubah Format, Kompres Gambar, Ubah Ukuran).
 */

export type BackGuardState = { busy: boolean; saving: boolean; cancellable?: boolean };

export const BACK_BUSY_CANCEL_MESSAGE = 'Proses masih berjalan. Tunggu selesai atau tekan Batal.';
export const BACK_BUSY_MESSAGE = 'Proses masih berjalan. Tunggu sampai selesai.';
export const BACK_SAVING_MESSAGE = 'Sedang menyimpan hasil. Tunggu sampai selesai.';

/** Boleh menutup layar? Bila tidak, sertakan pesan singkat untuk ditampilkan. */
export function backDecision(state: BackGuardState): { allow: boolean; message: string | null } {
  if (state.saving) return { allow: false, message: BACK_SAVING_MESSAGE };
  if (state.busy) {
    return { allow: false, message: state.cancellable ? BACK_BUSY_CANCEL_MESSAGE : BACK_BUSY_MESSAGE };
  }
  return { allow: true, message: null };
}

/** Pembersihan cache/registry harus ditunda selama job atau simpan aktif. */
export function shouldDeferCleanup(state: BackGuardState): boolean {
  return state.busy || state.saving;
}
