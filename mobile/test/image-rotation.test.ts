import { describe, expect, it } from 'vitest';

import { parseImageOptions } from '@flipfile/shared';

/**
 * Rotasi per file di Ubah Format (fitur #5) masuk lewat `ImageOptions.rotation`
 * dan diteruskan adapter ke expo-image-manipulator sebagai aksi `rotate`.
 */
describe('rotasi di Ubah Format (fitur #5)', () => {
  it('opsi per file membawa rotation setelah buildOptions', () => {
    const opts = parseImageOptions({ format: 'png', rotation: 90 });
    expect(opts.ok).toBe(true);
    if (!opts.ok) return;
    expect(opts.value.rotation).toBe(90);
  });

  it('rotasi 0 tidak menambahkan field (output lama tidak berubah)', () => {
    const opts = parseImageOptions({ format: 'png', rotation: 0 });
    expect(opts.ok).toBe(true);
    if (!opts.ok) return;
    expect('rotation' in opts.value).toBe(false);
  });

  it('rotasi tidak sah ditolak sebelum menyentuh mesin gambar', () => {
    expect(parseImageOptions({ format: 'png', rotation: 45 })).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
    });
  });
});
