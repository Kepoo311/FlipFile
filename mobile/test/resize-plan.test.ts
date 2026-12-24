import { describe, expect, it } from 'vitest';

import { lockedCustomSize, resizeAction, resizeActionFor } from '../src/services/resize-plan';

describe('resizeAction Android (F-01/F-11)', () => {
  it('1080p menjaga rasio: 4000×3000 lanskap menjadi 1440×1080', () => {
    expect(resizeAction({ mode: '1080p' }, { width: 4000, height: 3000 })).toEqual({
      resize: { width: 1440, height: 1080 },
    });
  });

  it('1080p pada potret tidak gepeng: 1080×3840 menjadi 540×1920', () => {
    expect(resizeAction({ mode: '1080p' }, { width: 1080, height: 3840 })).toEqual({
      resize: { width: 540, height: 1920 },
    });
  });

  it('1080p tidak memperbesar gambar yang sudah muat batas', () => {
    expect(resizeAction({ mode: '1080p' }, { width: 320, height: 240 })).toBeNull();
    expect(resizeActionFor({ format: 'png', resize: { mode: '1080p' } }, { width: 320, height: 240 })).toBeNull();
  });

  it('1080p lanskap besar dibatasi tinggi 1080 dan lebar 1920', () => {
    expect(resizeAction({ mode: '1080p' }, { width: 1920, height: 1200 })).toEqual({
      resize: { width: 1728, height: 1080 },
    });
    expect(resizeAction({ mode: '1080p' }, { width: 8000, height: 3000 })).toEqual({
      resize: { width: 1920, height: 720 },
    });
  });

  it('persen dihitung dari dimensi sumber dan minimal 1 px', () => {
    expect(resizeAction({ mode: 'percent', value: 50 }, { width: 400, height: 201 })).toEqual({
      resize: { width: 200, height: 101 },
    });
    expect(resizeAction({ mode: 'percent', value: 50 }, { width: 1, height: 1 })).toEqual({
      resize: { width: 1, height: 1 },
    });
  });

  it('kustom tanpa kunci rasio memakai kedua dimensi yang diminta', () => {
    expect(
      resizeAction({ mode: 'custom', width: 300, height: 100, lockRatio: false }, { width: 200, height: 100 }),
    ).toEqual({ resize: { width: 300, height: 100 } });
  });

  it('kustom dengan kunci rasio hanya mengirim lebar agar native menjaga rasio sumber', () => {
    expect(
      resizeAction({ mode: 'custom', width: 300, height: 150, lockRatio: true }, { width: 200, height: 100 }),
    ).toEqual({ resize: { width: 300 } });
  });

  it('tanpa resize atau sumber tidak valid tidak menghasilkan aksi', () => {
    expect(resizeAction(undefined, { width: 100, height: 100 })).toBeNull();
    expect(resizeAction({ mode: '1080p' }, { width: 0, height: 100 })).toBeNull();
  });
});

describe('lockedCustomSize Android (F-02)', () => {
  it('lebar berubah menentukan tinggi mengikuti rasio sumber', () => {
    expect(lockedCustomSize({ width: 200, height: 100 }, 'width', 300)).toEqual({ width: 300, height: 150 });
  });

  it('tinggi berubah menentukan lebar mengikuti rasio sumber', () => {
    expect(lockedCustomSize({ width: 200, height: 100 }, 'height', 300)).toEqual({ width: 600, height: 300 });
  });

  it('potret 300×600 dengan lebar 150 menjadi 150×300', () => {
    expect(lockedCustomSize({ width: 300, height: 600 }, 'width', 150)).toEqual({ width: 150, height: 300 });
  });

  it('minimal 1 px pada nilai sangat kecil', () => {
    expect(lockedCustomSize({ width: 4000, height: 3000 }, 'width', 1)).toEqual({ width: 1, height: 1 });
  });
});
