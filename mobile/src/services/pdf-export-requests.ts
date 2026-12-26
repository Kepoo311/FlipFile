/**
 * Request raster PDF → Gambar: satu request per halaman terpilih, membawa
 * rotasi tambahan hasil tombol Putar di grid (0 bila tidak diputar).
 */
export function pdfExportRequests(
  pages: readonly number[],
  rotations: Readonly<Record<number, number>>,
  scale: number,
  targetWidth = 1080,
): { page: number; rotation: number; width: number; scale: number }[] {
  return pages.map((page) => ({
    page,
    rotation: ((rotations[page] ?? 0) % 360 + 360) % 360,
    width: targetWidth,
    scale,
  }));
}
