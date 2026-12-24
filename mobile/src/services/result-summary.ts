import { formatBytes } from '@flipfile/shared';

/** Baris "Total sebelum → sesudah" untuk item yang punya ukuran sumber. */
export function sizeComparison(
  outputs: readonly { sizeBytes: number; sourceBytes?: number }[],
): string | null {
  if (!outputs.some((item) => (item.sourceBytes ?? 0) > 0)) return null;
  const before = outputs.reduce((sum, item) => sum + (item.sourceBytes ?? 0), 0);
  const after = outputs.reduce((sum, item) => sum + item.sizeBytes, 0);
  return `Total ${formatBytes(before)} → ${formatBytes(after)}${after > before ? ' (hasil lebih besar)' : ''}`;
}
