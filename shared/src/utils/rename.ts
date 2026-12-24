const MAX_BASE_LENGTH = 120;
const RESERVED_DEVICE_NAMES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  'COM1',
  'COM2',
  'COM3',
  'COM4',
  'COM5',
  'COM6',
  'COM7',
  'COM8',
  'COM9',
  'LPT1',
  'LPT2',
  'LPT3',
  'LPT4',
  'LPT5',
  'LPT6',
  'LPT7',
  'LPT8',
  'LPT9',
]);

function stripIllegal(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '');
}

function trimEdges(value: string): string {
  return value.replace(/^[\s.]+|[\s.]+$/g, '');
}

function escapeReservedDeviceName(value: string): string {
  const dotIndex = value.indexOf('.');
  const stem = dotIndex === -1 ? value : value.slice(0, dotIndex);
  if (RESERVED_DEVICE_NAMES.has(stem.toUpperCase())) {
    return `${stem}_${dotIndex === -1 ? '' : value.slice(dotIndex)}`;
  }
  return value;
}

export function sanitizeBaseName(input: string): string {
  let value = stripIllegal(input);
  value = trimEdges(value);
  value = escapeReservedDeviceName(value);
  value = trimEdges(value);
  if (value.length > MAX_BASE_LENGTH) {
    value = trimEdges(value.slice(0, MAX_BASE_LENGTH));
  }
  return value;
}

export function normalizeExtension(extension: string): string {
  const cleaned = stripIllegal(extension).replace(/^\.+/, '').toLowerCase();
  if (!/^[a-z0-9]{1,10}$/.test(cleaned)) {
    throw new RangeError('Ekstensi hasil tidak valid.');
  }
  return cleaned;
}

export type RenameBatchOptions = {
  count: number;
  /** Satu ekstensi untuk semua item, atau daftar ekstensi per item (batch campuran). */
  extension: string | readonly string[];
  baseName?: string;
  existingNames?: Iterable<string>;
};

export function renameBatch(options: RenameBatchOptions): string[] {
  const { count, extension, existingNames } = options;
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError('Jumlah item harus bilangan bulat positif.');
  }

  const perItem = Array.isArray(extension)
    ? extension.map((value) => normalizeExtension(value))
    : null;
  if (perItem && perItem.length !== count) {
    throw new RangeError('Jumlah ekstensi harus sama dengan jumlah item.');
  }
  const singleExt = perItem ? null : normalizeExtension(extension as string);
  const base = sanitizeBaseName(options.baseName ?? '') || 'hasil';
  const taken = new Set<string>();
  for (const name of existingNames ?? []) {
    taken.add(name.toLowerCase());
  }

  const names: string[] = [];
  for (let index = 1; index <= count; index += 1) {
    const ext = perItem ? (perItem[index - 1] ?? singleExt ?? 'bin') : singleExt;
    let suffix = 2;
    let candidate = `${base}_${index}.${ext}`;
    while (taken.has(candidate.toLowerCase())) {
      candidate = `${base}_${index} (${suffix}).${ext}`;
      suffix += 1;
    }
    taken.add(candidate.toLowerCase());
    names.push(candidate);
  }
  return names;
}
