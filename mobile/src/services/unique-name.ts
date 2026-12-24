export function splitName(name: string): { base: string; ext: string } {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return { base: name, ext: '' };
  return { base: name.slice(0, dot), ext: name.slice(dot + 1) };
}

/** Pilih nama yang belum dipakai agar file lama tidak tertimpa (`hasil (2).png`). */
export function uniqueName(existingNames: Iterable<string>, desired: string): string {
  const existing = new Set(existingNames);
  if (!existing.has(desired)) return desired;
  const { base, ext } = splitName(desired);
  for (let n = 2; n < 1000; n += 1) {
    const candidate = ext ? `${base} (${n}).${ext}` : `${base} (${n})`;
    if (!existing.has(candidate)) return candidate;
  }
  return `${base}-${Date.now()}${ext ? `.${ext}` : ''}`;
}
