import { describe, expect, it } from 'vitest';

import { collectMergeSources } from '../src/services/merge-sources';

const entries = [
  { item: { id: 'f1', name: 'satu.pdf' }, cacheUri: 'file:///cache/satu.pdf' },
  { item: { id: 'f2', name: 'dua.pdf' }, cacheUri: 'file:///cache/dua.pdf' },
];

describe('collectMergeSources (F-04)', () => {
  it('mengembalikan sumber berurutan bila semua file bisa dibaca', async () => {
    const result = await collectMergeSources(entries, async (uri) => new Uint8Array([uri.length]));
    expect(result.ok).toBe(true);
    expect(Object.keys(result.sources)).toEqual(['f1', 'f2']);
    expect(result.failures).toEqual([]);
  });

  it('file cache yang hilang dilaporkan per file, bukan dilewati', async () => {
    const result = await collectMergeSources(entries, async (uri) => {
      if (uri.endsWith('dua.pdf')) throw new Error('ENOENT');
      return new Uint8Array([1]);
    });
    expect(result.ok).toBe(false);
    expect(result.failures).toEqual([{ fileId: 'f2', name: 'dua.pdf', code: 'NO_ACCESS' }]);
  });

  it('semua file gagal dilaporkan seluruhnya', async () => {
    const result = await collectMergeSources(entries, async () => {
      throw new Error('gone');
    });
    expect(result.ok).toBe(false);
    expect(result.failures.map((f) => f.fileId)).toEqual(['f1', 'f2']);
  });
});
