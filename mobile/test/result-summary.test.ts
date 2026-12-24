import { describe, expect, it } from 'vitest';

import { sizeComparison } from '../src/services/result-summary';

describe('sizeComparison', () => {
  it('menjumlahkan ukuran sumber dan hasil dari item yang punya sumber', () => {
    expect(
      sizeComparison([
        { sizeBytes: 2800, sourceBytes: 8600 },
        { sizeBytes: 2800, sourceBytes: 3100 },
      ]),
    ).toBe('Total 11,7 KB → 5,6 KB');
  });

  it('menandai hasil yang lebih besar dari sumber', () => {
    expect(sizeComparison([{ sizeBytes: 332, sourceBytes: 176 }])).toBe(
      'Total 176 B → 332 B (hasil lebih besar)',
    );
  });

  it('mengembalikan null bila tidak ada ukuran sumber', () => {
    expect(sizeComparison([{ sizeBytes: 500 }])).toBeNull();
    expect(sizeComparison([])).toBeNull();
  });
});
