import { describe, expect, it } from 'vitest';

import { dropTargetIndex } from '../src/services/drag-reorder';

const rows = [
  { top: 100, bottom: 160 },
  { top: 168, bottom: 228 },
  { top: 236, bottom: 296 },
];

describe('dropTargetIndex', () => {
  it('mengembalikan indeks baris yang ditunjuk jari', () => {
    expect(dropTargetIndex(rows, 130)).toBe(0);
    expect(dropTargetIndex(rows, 200)).toBe(1);
    expect(dropTargetIndex(rows, 290)).toBe(2);
  });

  it('memilih ujung terdekat di luar baris dan null bila daftar kosong', () => {
    expect(dropTargetIndex(rows, 40)).toBe(0);
    expect(dropTargetIndex(rows, 400)).toBe(2);
    expect(dropTargetIndex([], 150)).toBeNull();
  });

  it('mengabaikan celah antar baris (kembali null bila celah dan bukan ujung)', () => {
    // 164 jatuh di celah 160–168 → tidak berada di baris mana pun.
    expect(dropTargetIndex(rows, 164)).toBeNull();
  });
});
