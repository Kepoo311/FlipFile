import { describe, expect, it } from 'vitest';

import { formatBytes } from '../src/utils/format-bytes';

describe('formatBytes', () => {
  it('memakai satuan byte untuk nilai kecil', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1)).toBe('1 B');
    expect(formatBytes(999)).toBe('999 B');
  });

  it('memakai satuan desimal kelipatan 1000', () => {
    expect(formatBytes(1000)).toBe('1 KB');
    expect(formatBytes(1500)).toBe('1,5 KB');
    expect(formatBytes(999_999)).toBe('1 MB');
    expect(formatBytes(1_000_000)).toBe('1 MB');
    expect(formatBytes(2_500_000)).toBe('2,5 MB');
    expect(formatBytes(1_250_000_000)).toBe('1,3 GB');
  });

  it('membulatkan ke satu desimal tanpa nol tambahan', () => {
    expect(formatBytes(1234)).toBe('1,2 KB');
    expect(formatBytes(1999)).toBe('2 KB');
    expect(formatBytes(1_049_999)).toBe('1 MB');
  });

  it('menolak nilai yang bukan byte valid', () => {
    expect(() => formatBytes(-1)).toThrow(RangeError);
    expect(() => formatBytes(Number.NaN)).toThrow(RangeError);
    expect(() => formatBytes(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
