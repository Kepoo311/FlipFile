/** Ringkas daftar halaman menjadi rentang: [1,2,3,5] → "1-3, 5". */
export function compactRange(pages: readonly number[]): string {
  const sorted = Array.from(new Set(pages)).sort((a, b) => a - b);
  const parts: string[] = [];
  let start: number | null = null;
  let prev: number | null = null;
  for (const page of sorted) {
    if (start === null || prev === null) {
      start = page;
    } else if (page !== prev + 1) {
      parts.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = page;
    }
    prev = page;
  }
  if (start !== null && prev !== null) {
    parts.push(start === prev ? `${start}` : `${start}-${prev}`);
  }
  return parts.join(', ');
}
