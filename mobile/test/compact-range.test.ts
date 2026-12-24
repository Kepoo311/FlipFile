import { describe, expect, it } from 'vitest';

import { compactRange } from '../src/services/page-range';

describe('compactRange', () => {
  it('menggabungkan halaman berurutan menjadi rentang', () => {
    expect(compactRange([1, 2, 3, 5])).toBe('1-3, 5');
    expect(compactRange([2])).toBe('2');
    expect(compactRange([4, 5, 6, 7])).toBe('4-7');
  });

  it('mengurutkan, membuang duplikat, dan menangani daftar kosong', () => {
    expect(compactRange([5, 1, 2, 2])).toBe('1-2, 5');
    expect(compactRange([])).toBe('');
  });
});
