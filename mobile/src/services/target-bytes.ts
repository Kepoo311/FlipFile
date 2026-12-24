/**
 * Batas byte untuk mode target ukuran (TECH_SPEC §6 poin 5): KB = 1.000 byte,
 * sama dengan desktop (`image-options.ts` multiplier 1000) dan `formatBytes`.
 * Mengembalikan null bila masukan bukan bilangan bulat positif.
 */
export function targetMaxBytes(kb: number): number | null {
  if (!Number.isInteger(kb) || kb < 1) return null;
  return kb * 1000;
}
