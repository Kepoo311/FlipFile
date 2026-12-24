import { describe, expect, it } from 'vitest';

import { canRetryFailed, retryTargets } from '@flipfile/shared';

const items = [
  { id: 'f1', name: 'satu.png' },
  { id: 'f2', name: 'dua.png' },
  { id: 'f3', name: 'tiga.png' },
];

describe('retryTargets', () => {
  it('mengembalikan hanya item gagal dalam urutan asli', () => {
    const failures = [
      { fileId: 'f3', name: 'tiga.png' },
      { fileId: 'f1', name: 'satu.png' },
    ];
    expect(retryTargets(items, failures).map((item) => item.id)).toEqual(['f1', 'f3']);
  });

  it('mengabaikan kegagalan tanpa fileId dan id yang sudah tidak ada', () => {
    const failures = [{ name: 'gambar' }, { fileId: 'hilang', name: 'x.png' }];
    expect(retryTargets(items, failures)).toEqual([]);
    expect(canRetryFailed(items, failures)).toBe(false);
  });

  it('tidak menggandakan item bila kegagalan menyebut file sama dua kali', () => {
    const failures = [
      { fileId: 'f2', name: 'dua.png' },
      { fileId: 'f2', name: 'dua.png' },
    ];
    expect(retryTargets(items, failures).map((item) => item.id)).toEqual(['f2']);
    expect(canRetryFailed(items, failures)).toBe(true);
  });
});
