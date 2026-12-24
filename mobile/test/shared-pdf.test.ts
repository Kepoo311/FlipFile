import { describe, expect, it } from 'vitest';

import {
  formatBytes,
  getAppIdentity,
  parseImageOptions,
  parsePageRange,
  renameBatch,
  sanitizeBaseName,
} from '@flipfile/shared';

describe('mobile memakai ekspor publik shared', () => {
  it('membaca identitas dan helper tanpa modul native', () => {
    expect(getAppIdentity()).toEqual({ id: 'app.flipfile.converter', name: 'FlipFile' });
    expect(formatBytes(1_500)).toBe('1,5 KB');
    expect(sanitizeBaseName('CON')).toBe('CON_');
    expect(renameBatch({ count: 1, extension: 'png', baseName: 'foto' })).toEqual(['foto_1.png']);
    expect(parseImageOptions({ format: 'png' }).ok).toBe(true);
    expect(parsePageRange('2-3', 4)).toEqual({ ok: true, value: [2, 3] });
  });
});
