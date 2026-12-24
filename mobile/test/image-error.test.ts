import { describe, expect, it } from 'vitest';

import { imageErrorCode } from '../src/services/image-error';

describe('imageErrorCode', () => {
  it('memetakan gambar yang gagal didekode ke CORRUPT', () => {
    expect(imageErrorCode(new Error('Could not load the image: file:///x/bad.png'))).toBe('CORRUPT');
    expect(imageErrorCode(new Error('decode failed'))).toBe('CORRUPT');
  });

  it('memetakan kegagalan tulis ke SAVE_FAILED atau NO_SPACE', () => {
    expect(imageErrorCode(new Error('Writing image data to the file has failed: /x'))).toBe(
      'SAVE_FAILED',
    );
    expect(imageErrorCode(new Error('Writing image data: no space left'))).toBe('NO_SPACE');
  });

  it('memetakan batas dimensi, izin, dan sisanya', () => {
    expect(imageErrorCode(new Error('Image dimension exceeds limit'))).toBe('LIMIT');
    expect(imageErrorCode(new Error('EACCES: permission denied'))).toBe('NO_ACCESS');
    expect(imageErrorCode(new Error('boom'))).toBe('INTERNAL');
  });
});
