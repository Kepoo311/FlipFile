import { describe, expect, it } from 'vitest';

import { APP_ID, APP_NAME, getAppIdentity } from '../src/index';

describe('branding publik @flipfile/shared', () => {
  it('memakai identitas aplikasi yang disepakati', () => {
    expect(APP_ID).toBe('app.flipfile.converter');
    expect(APP_NAME).toBe('FlipFile');
  });

  it('mengembalikan salinan identitas yang stabil', () => {
    const first = getAppIdentity();
    const second = getAppIdentity();

    expect(first).toEqual({ id: APP_ID, name: APP_NAME });
    expect(first).not.toBe(second);
  });
});
