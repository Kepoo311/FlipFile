import { describe, expect, it } from 'vitest';

import * as shared from '@flipfile/shared';

describe('ekspor publik @flipfile/shared', () => {
  it('mengekspos helper dan operasi PDF lewat satu pintu', () => {
    const expected = [
      'APP_ID',
      'APP_NAME',
      'OFFLINE_LABEL',
      'TAGLINE_ID',
      'getAppIdentity',
      'formatBytes',
      'normalizeExtension',
      'parseImageOptions',
      'renameBatch',
      'sanitizeBaseName',
      'parsePageRange',
      'mergePdf',
      'splitPdf',
      'rotateOrDeletePages',
      'imagesToPdf',
      'loadPdf',
      'isPng',
      'isJpeg',
      'pageFileName',
      'mimeForFormat',
      'ok',
      'err',
    ] as const;

    for (const name of expected) {
      expect(shared).toHaveProperty(name);
    }
  });

  it('tidak membocorkan modul platform', () => {
    const keys = Object.keys(shared);
    expect(keys.some((key) => /^(fs|path|electron|react)/i.test(key))).toBe(false);
  });
});
