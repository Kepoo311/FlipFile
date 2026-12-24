import { describe, expect, it } from 'vitest';

import { moveById, moveItem, nextRotation } from '../src/renderer/src/reorder';

const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

describe('moveItem', () => {
  it('memindahkan item ke posisi tujuan tanpa mengubah yang lain', () => {
    expect(moveItem(items, 0, 2).map((item) => item.id)).toEqual(['b', 'c', 'a']);
    expect(moveItem(items, 2, 0).map((item) => item.id)).toEqual(['c', 'a', 'b']);
  });

  it('mengembalikan daftar semula untuk indeks di luar batas atau tujuan sama', () => {
    expect(moveItem(items, 1, 1)).toBe(items);
    expect(moveItem(items, -1, 0)).toBe(items);
    expect(moveItem(items, 0, 9)).toBe(items);
  });

  it('tidak mengubah daftar asal', () => {
    const copy = [...items];
    moveItem(items, 0, 1);
    expect(items).toEqual(copy);
  });
});

describe('moveById', () => {
  it('menaikkan dan menurunkan sesuai arah', () => {
    expect(moveById(items, 'c', -1).map((item) => item.id)).toEqual(['a', 'c', 'b']);
    expect(moveById(items, 'a', 1).map((item) => item.id)).toEqual(['b', 'a', 'c']);
  });

  it('tidak berubah di ujung atau id tidak dikenal', () => {
    expect(moveById(items, 'a', -1)).toBe(items);
    expect(moveById(items, 'c', 1)).toBe(items);
    expect(moveById(items, 'z', 1)).toBe(items);
  });
});

describe('nextRotation', () => {
  it('berputar akumulatif 90° dan kembali ke 0 setelah 360°', () => {
    expect(nextRotation(0)).toBe(90);
    expect(nextRotation(90)).toBe(180);
    expect(nextRotation(180)).toBe(270);
    expect(nextRotation(270)).toBe(0);
    expect(nextRotation(360)).toBe(90);
  });

  it('menormalkan nilai negatif', () => {
    expect(nextRotation(-90)).toBe(0);
    expect(nextRotation(-180)).toBe(270);
  });
});
