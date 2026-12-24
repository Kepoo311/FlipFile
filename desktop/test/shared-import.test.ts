import { describe, expect, it } from 'vitest';

import { APP_ID, getAppIdentity } from '@flipfile/shared';

describe('konsumsi publik @flipfile/shared dari desktop', () => {
  it('membaca identitas tanpa modul Electron', () => {
    expect(getAppIdentity()).toEqual({ id: APP_ID, name: 'FlipFile' });
  });
});
