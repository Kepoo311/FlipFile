import { describe, expect, it } from 'vitest';

import { APP_ID, OFFLINE_LABEL, getAppIdentity } from '@flipfile/shared';

describe('konsumsi publik @flipfile/shared dari mobile', () => {
  it('membaca identitas dan label offline tanpa modul native', () => {
    expect(getAppIdentity()).toEqual({ id: APP_ID, name: 'FlipFile' });
    expect(OFFLINE_LABEL).toBe('Diproses di perangkat');
  });
});
