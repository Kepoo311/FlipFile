import { describe, expect, it } from 'vitest';

import { parseImageOptions } from '../src/utils/validate-image-options';

describe('parseImageOptions', () => {
  it('menerapkan default kualitas 85 untuk JPEG dan WebP', () => {
    expect(parseImageOptions({ format: 'jpeg' })).toEqual({
      ok: true,
      value: {
        format: 'jpeg',
        background: '#FFFFFF',
        compression: { mode: 'quality', quality: 85 },
      },
    });
    expect(parseImageOptions({ format: 'webp' })).toEqual({
      ok: true,
      value: { format: 'webp', compression: { mode: 'quality', quality: 85 } },
    });
  });

  it('tidak memberi kompresi lossy default untuk PNG', () => {
    expect(parseImageOptions({ format: 'png' })).toEqual({
      ok: true,
      value: { format: 'png' },
    });
  });

  it('menerima latar alfa untuk JPEG dan menormalkan warna', () => {
    const result = parseImageOptions({ format: 'jpeg', background: '#abc' });

    expect(result).toEqual({
      ok: true,
      value: {
        format: 'jpeg',
        background: '#AABBCC',
        compression: { mode: 'quality', quality: 85 },
      },
    });
  });

  it('menolak format, latar dan kualitas yang tidak valid', () => {
    expect(parseImageOptions({ format: 'gif' })).toEqual({ ok: false, code: 'UNSUPPORTED' });
    expect(parseImageOptions({ format: 'jpeg', background: 'white' })).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
    });
    expect(parseImageOptions({ format: 'png', background: '#FFFFFF' })).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
    });
    expect(parseImageOptions({ format: 'webp', compression: { mode: 'quality', quality: 0 } })).toEqual(
      { ok: false, code: 'INVALID_INPUT' },
    );
    expect(
      parseImageOptions({ format: 'webp', compression: { mode: 'quality', quality: 85.5 } }),
    ).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(
      parseImageOptions({ format: 'png', compression: { mode: 'quality', quality: 85 } }),
    ).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });

  it('menerima preset resize persen, 1080p dan kustom', () => {
    expect(parseImageOptions({ format: 'png', resize: { mode: 'percent', value: 50 } })).toEqual({
      ok: true,
      value: { format: 'png', resize: { mode: 'percent', value: 50 } },
    });

    expect(parseImageOptions({ format: 'png', resize: { mode: 'percent', value: 75 } }).ok).toBe(true);
    expect(parseImageOptions({ format: 'png', resize: { mode: '1080p' } }).ok).toBe(true);

    expect(
      parseImageOptions({
        format: 'png',
        resize: { mode: 'custom', width: 800, height: 600, lockRatio: true },
      }),
    ).toEqual({
      ok: true,
      value: {
        format: 'png',
        resize: { mode: 'custom', width: 800, height: 600, lockRatio: true },
      },
    });
  });

  it('menolak resize di luar kontrak', () => {
    expect(parseImageOptions({ format: 'png', resize: { mode: 'percent', value: 33 } })).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
    });
    expect(
      parseImageOptions({
        format: 'png',
        resize: { mode: 'custom', width: 0, height: 10, lockRatio: false },
      }),
    ).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(
      parseImageOptions({
        format: 'png',
        resize: { mode: 'custom', width: 10.5, height: 10, lockRatio: false },
      }),
    ).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(
      parseImageOptions({
        format: 'png',
        resize: { mode: 'custom', width: 20000, height: 10, lockRatio: false },
      }),
    ).toEqual({ ok: false, code: 'LIMIT' });
    expect(
      parseImageOptions({
        format: 'png',
        resize: { mode: 'custom', width: 100, height: 100 },
      }),
    ).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });

  it('menerima target ukuran untuk semua format termasuk PNG', () => {
    expect(
      parseImageOptions({ format: 'png', compression: { mode: 'target', maxBytes: 200_000 } }),
    ).toEqual({
      ok: true,
      value: { format: 'png', compression: { mode: 'target', maxBytes: 200_000 } },
    });
    expect(
      parseImageOptions({ format: 'jpeg', compression: { mode: 'quality', quality: 1 } }).ok,
    ).toBe(true);
    expect(
      parseImageOptions({ format: 'jpeg', compression: { mode: 'quality', quality: 100 } }).ok,
    ).toBe(true);
  });

  it('menolak target ukuran yang tidak positif atau pecahan', () => {
    expect(
      parseImageOptions({ format: 'jpeg', compression: { mode: 'target', maxBytes: 0 } }),
    ).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(
      parseImageOptions({ format: 'jpeg', compression: { mode: 'target', maxBytes: 1024.5 } }),
    ).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });

  it('menerima rotasi 0/90/180/270 dan membuang rotasi 0 (default lama)', () => {
    expect(parseImageOptions({ format: 'png', rotation: 0 })).toEqual({
      ok: true,
      value: { format: 'png' },
    });
    expect(parseImageOptions({ format: 'png', rotation: 90 })).toEqual({
      ok: true,
      value: { format: 'png', rotation: 90 },
    });
    expect(parseImageOptions({ format: 'png', rotation: 270 })).toEqual({
      ok: true,
      value: { format: 'png', rotation: 270 },
    });
  });

  it('menolak rotasi selain kelipatan 90 yang didukung', () => {
    for (const rotation of [45, 360, -90, 91, '90']) {
      expect(parseImageOptions({ format: 'png', rotation })).toEqual({
        ok: false,
        code: 'INVALID_INPUT',
      });
    }
  });

  it('menolak masukan yang bukan objek atau tanpa format', () => {
    expect(parseImageOptions(null)).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(parseImageOptions('jpeg')).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(parseImageOptions({})).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(parseImageOptions({ format: 42 })).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });
});
