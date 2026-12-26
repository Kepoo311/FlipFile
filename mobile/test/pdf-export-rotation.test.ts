import { describe, expect, it } from 'vitest';

import { pdfExportRequests } from '../src/services/pdf-export-requests';

describe('pdfExportRequests · rotasi per halaman PDF ke Gambar (fitur #8)', () => {
  it('tanpa rotasi: semua request rotation 0 (perilaku lama)', () => {
    expect(pdfExportRequests([1, 2], {}, 1)).toEqual([
      { page: 1, rotation: 0, width: 1080, scale: 1 },
      { page: 2, rotation: 0, width: 1080, scale: 1 },
    ]);
  });

  it('membawa rotasi per halaman sesuai peta', () => {
    expect(pdfExportRequests([1, 2, 3], { 1: 90, 3: 270 }, 2)).toEqual([
      { page: 1, rotation: 90, width: 1080, scale: 2 },
      { page: 2, rotation: 0, width: 1080, scale: 2 },
      { page: 3, rotation: 270, width: 1080, scale: 2 },
    ]);
  });

  it('menormalkan rotasi negatif/lebih dari 360', () => {
    expect(pdfExportRequests([1, 2], { 1: -90, 2: 450 }, 1)).toEqual([
      { page: 1, rotation: 270, width: 1080, scale: 1 },
      { page: 2, rotation: 90, width: 1080, scale: 1 },
    ]);
  });
});
