import { describe, expect, it } from 'vitest';

import {
  DEFAULT_IMAGE_OPTIONS,
  defaultOptionsFor,
  imageOptionsProblem,
  toImageOptions,
  type ImageOptionState,
} from '../src/renderer/src/image-options';

function state(patch: Partial<ImageOptionState> = {}): ImageOptionState {
  return { ...DEFAULT_IMAGE_OPTIONS, ...patch };
}

describe('toImageOptions', () => {
  it('mengirim latar hanya untuk JPEG dan kualitas hanya untuk format lossy', () => {
    expect(toImageOptions(state({ format: 'jpeg' }))).toMatchObject({
      format: 'jpeg',
      background: '#FFFFFF',
      compression: { mode: 'quality', quality: 85 },
    });
    expect(toImageOptions(state({ format: 'png' }))).toEqual({ format: 'png' });
    expect(toImageOptions(state({ format: 'webp' }))).toMatchObject({
      format: 'webp',
      compression: { mode: 'quality', quality: 85 },
    });
  });

  it('meneruskan opsi autoName hanya saat aktif', () => {
    expect(toImageOptions(state({ format: 'png' }))).not.toHaveProperty('autoName');
    expect(toImageOptions(state({ format: 'png', autoName: true }))).toMatchObject({ autoName: true });
  });

  it('mengubah target KB/MB menjadi byte dan koma desimal', () => {
    expect(
      toImageOptions(state({ compression: 'target', targetValue: '2', targetUnit: 'KB' })),
    ).toMatchObject({ compression: { mode: 'target', maxBytes: 2000 } });
    expect(
      toImageOptions(state({ compression: 'target', targetValue: '1,5', targetUnit: 'MB' })),
    ).toMatchObject({ compression: { mode: 'target', maxBytes: 1_500_000 } });
  });

  it('meneruskan resize persen, 1080p, dan kustom', () => {
    expect(toImageOptions(state({ resize: '75' }))).toMatchObject({
      resize: { mode: 'percent', value: 75 },
    });
    expect(toImageOptions(state({ resize: '1080p' }))).toMatchObject({ resize: { mode: '1080p' } });
    expect(
      toImageOptions(state({ resize: 'custom', customWidth: '30', customHeight: '20' })),
    ).toMatchObject({ resize: { mode: 'custom', width: 30, height: 20, lockRatio: true } });
  });
});

describe('imageOptionsProblem', () => {
  it('lolos untuk opsi default setiap alat', () => {
    expect(imageOptionsProblem(defaultOptionsFor('convert'))).toBeNull();
    expect(imageOptionsProblem(defaultOptionsFor('compress'))).toBeNull();
    expect(imageOptionsProblem(defaultOptionsFor('resize'))).toBeNull();
  });

  it('menolak resize kustom kosong atau nol', () => {
    expect(imageOptionsProblem(state({ resize: 'custom' }))).toContain('lebar dan tinggi');
    expect(
      imageOptionsProblem(state({ resize: 'custom', customWidth: '0', customHeight: '10' })),
    ).toContain('lebar dan tinggi');
  });

  it('menolak target kosong atau nol', () => {
    expect(imageOptionsProblem(state({ compression: 'target' }))).toContain('batas ukuran target');
    expect(imageOptionsProblem(state({ compression: 'target', targetValue: '0' }))).toContain(
      'batas ukuran target',
    );
  });

  it('menolak dimensi kustom melebihi batas core', () => {
    expect(
      imageOptionsProblem(state({ resize: 'custom', customWidth: '20000', customHeight: '10' })),
    ).toContain('16384');
  });

  it('menolak warna latar tidak valid', () => {
    expect(imageOptionsProblem(state({ format: 'jpeg', background: 'merah' }))).toContain(
      'tidak valid',
    );
  });
});
