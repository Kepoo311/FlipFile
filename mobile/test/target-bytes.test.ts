import { describe, expect, it } from 'vitest';

import { targetMaxBytes } from '../src/services/target-bytes';

describe('targetMaxBytes (F-09)', () => {
  it('memakai KB desimal 1.000 byte seperti spec dan desktop', () => {
    expect(targetMaxBytes(1)).toBe(1000);
    expect(targetMaxBytes(30)).toBe(30_000);
    expect(targetMaxBytes(250)).toBe(250_000);
  });

  it('menolak nilai bukan bilangan bulat positif', () => {
    expect(targetMaxBytes(0)).toBeNull();
    expect(targetMaxBytes(-5)).toBeNull();
    expect(targetMaxBytes(1.5)).toBeNull();
    expect(targetMaxBytes(Number.NaN)).toBeNull();
  });
});
