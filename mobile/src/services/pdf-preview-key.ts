/**
 * Cache key untuk gambar pratinjau PDF yang dirender ke disk (Android).
 *
 * Masalah yang dicegah: sebelumnya `Preview.tsx` menulis hasil render ke
 * `${thumbsDir}/preview/halaman_<page>.jpeg` (dan `usePdfThumbs` ke
 * `thumbs/halaman_<page>.jpeg`) — nama file hanya memuat nomor halaman.
 * Dua file PDF berbeda yang sama-sama punya halaman 1 akan berebut path yang
 * sama, dan `<Image>` Android (Fresco) menyimpan cache per URI, sehingga
 * gambar halaman 1 dari file lain yang tampil walau caption "Halaman 1 dari
 * <file>" sudah benar.
 *
 * Kunci harus unik per FILE, bukan hanya per halaman: sertakan identitas file
 * (URI cache, ukuran) + nomor halaman + rotasi. Rotasi ikut karena hasil
 * render sudah diputar oleh `PdfRenderer` (bukan transform UI).
 */

export type PdfPreviewKeyInput = {
  /** URI cache dokumen PDF (sudah unik per file yang di-ingest). */
  uri: string;
  /** Nomor halaman 1-based. */
  page: number;
  /** Rotasi yang diterapkan saat render (0/90/180/270). */
  rotation?: number;
  /** Ukuran file dalam byte; ikut kunci agar file yang di-replace tidak memakai cache lama. */
  sizeBytes?: number;
};

function normalizeRotation(value: number | undefined): number {
  if (!Number.isFinite(value ?? 0)) return 0;
  return ((((value ?? 0) % 360) + 360) % 360) % 360;
}

/** FNV-1a 32-bit → hex 8 karakter; cukup untuk membedakan URI file yang dipakai bersamaan. */
function hash32(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Nama file kunci untuk satu halaman PDF. Deterministik untuk input yang
 * sama, tetapi berbeda untuk (file, halaman, rotasi) yang berbeda.
 */
export function pdfPreviewCacheKey(input: PdfPreviewKeyInput): string {
  const rotation = normalizeRotation(input.rotation);
  const size = Number.isFinite(input.sizeBytes) ? String(Math.trunc(input.sizeBytes ?? 0)) : '0';
  return `pdf-${hash32(input.uri)}-${size}-p${input.page}-r${rotation}`;
}

/**
 * Nama file hasil render untuk satu request. `renderPdfFiles` menerima
 * `name` (opsional, hanya huruf/angka/`-`/`_`) dari pemanggil supaya hasil
 * tiap file PDF tidak berebut path `halaman_<page>` yang sama. Tanpa `name`,
 * nama lama tetap dipakai (kompatibel dengan PDF → Gambar).
 */
export function pdfPreviewFileName(
  input: PdfPreviewKeyInput,
  format: 'png' | 'jpeg' = 'jpeg',
): string {
  const ext = format === 'png' ? 'png' : 'jpeg';
  return `${pdfPreviewCacheKey(input)}.${ext}`;
}

