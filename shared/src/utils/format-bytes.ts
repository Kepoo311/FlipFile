const DECIMAL_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const;

function formatNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(1).replace('.', ',');
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    throw new RangeError('formatBytes membutuhkan angka byte yang valid.');
  }

  if (bytes < 1000) {
    return `${Math.round(bytes)} B`;
  }

  let value = bytes;
  let unitIndex = 0;
  while (value >= 1000 && unitIndex < DECIMAL_UNITS.length - 1) {
    value /= 1000;
    unitIndex += 1;
  }

  if (value >= 999.95 && unitIndex < DECIMAL_UNITS.length - 1) {
    value /= 1000;
    unitIndex += 1;
  }

  return `${formatNumber(value)} ${DECIMAL_UNITS[unitIndex] ?? 'B'}`;
}
