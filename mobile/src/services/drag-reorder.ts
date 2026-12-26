/**
 * Hitung indeks baris tujuan dari posisi jari saat menyeret.
 * `rows` adalah batas atas/bawah (y) tiap baris relatif terhadap layar;
 * mengembalikan indeks yang ditunjuk atau `null` bila di luar baris mana pun.
 */
export function dropTargetIndex(
  rows: readonly { top: number; bottom: number }[],
  y: number,
): number | null {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    if (row && y >= row.top && y <= row.bottom) return index;
  }
  // Di atas baris pertama atau di bawah baris terakhir: pilih ujung terdekat.
  if (rows.length > 0) {
    const first = rows[0];
    const last = rows[rows.length - 1];
    if (first && y < first.top) return 0;
    if (last && y > last.bottom) return rows.length - 1;
  }
  return null;
}
