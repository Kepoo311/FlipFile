import { existsSync } from 'node:fs';
import type * as FsPromises from 'node:fs/promises';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type WriteFault = { match: string; error: NodeJS.ErrnoException; partialBytes?: number };
type RenameFault = { match: string; error: NodeJS.ErrnoException };

const faults = vi.hoisted(() => ({
  write: null as WriteFault | null,
  rename: null as RenameFault | null,
  written: [] as string[],
  tempBase: '',
}));

// Folder temp sendiri per tes: `cleanupStaleOutputs` di berkas tes lain
// menghapus `flipfile-out-<prefix>-*` di tmpdir OS saat berjalan paralel.
vi.mock('electron', () => ({
  app: {
    getPath: (name: string) => {
      if (name === 'temp') return faults.tempBase;
      if (name === 'userData') return `${faults.tempBase}-userdata`;
      throw new Error(`getPath tidak dikenal: ${name}`);
    },
  },
}));

// Gagalkan writeFile/rename secara selektif untuk mensimulasikan disk penuh
// (ENOSPC) atau izin ditolak (EPERM) tanpa mengubah dependensi.
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>();
  const actualWrite = actual.writeFile as unknown as (
    path: string,
    data: Uint8Array | string,
    options?: unknown,
  ) => Promise<void>;
  const actualRename = actual.rename as unknown as (from: string, to: string) => Promise<void>;
  return {
    ...actual,
    writeFile: async (path: string, data: Uint8Array | string, options?: unknown) => {
      faults.written.push(path);
      const fault = faults.write;
      if (fault && path.includes(fault.match)) {
        const partial = fault.partialBytes ?? 0;
        if (partial > 0 && data instanceof Uint8Array) {
          // Tinggalkan file .part sebagian seperti tulis nyata yang kehabisan ruang.
          await actualWrite(path, data.subarray(0, Math.min(partial, data.length)));
        }
        throw fault.error;
      }
      return actualWrite(path, data, options);
    },
    rename: async (from: string, to: string) => {
      const fault = faults.rename;
      if (fault && from.includes(fault.match)) {
        throw fault.error;
      }
      return actualRename(from, to);
    },
  };
});

import {
  MAX_TOTAL_OUTPUT_BYTES,
  canStore,
  getOutput,
  listOutputs,
  resetOutputs,
  storedBytes,
  storeOutput,
} from '../src/main/outputs';

function errno(code: string): NodeJS.ErrnoException {
  const error = new Error(`${code}: simulasi kegagalan tulis`) as NodeJS.ErrnoException;
  error.code = code;
  return error;
}

let dir = '';

beforeEach(async () => {
  resetOutputs();
  faults.write = null;
  faults.rename = null;
  faults.written.length = 0;
  dir = await mkdtemp(join(tmpdir(), 'flipfile-failure-'));
  faults.tempBase = dir;
});

afterEach(async () => {
  faults.write = null;
  faults.rename = null;
  resetOutputs();
  await new Promise((resolve) => setTimeout(resolve, 100));
  await rm(dir, { recursive: true, force: true });
});

describe('kegagalan tulis/rename storeOutput (F-10)', () => {
  it('writeFile ENOSPC → NO_SPACE, .part dihapus, kuota kembali', async () => {
    faults.write = { match: '.part', error: errno('ENOSPC'), partialBytes: 8 };
    const result = await storeOutput({
      name: 'gagal.png',
      mime: 'image/png',
      bytes: new Uint8Array(64),
    });

    expect(result).toEqual({ ok: false, code: 'NO_SPACE' });
    expect(storedBytes()).toBe(0);
    expect(canStore(MAX_TOTAL_OUTPUT_BYTES)).toBe(true);
    expect(listOutputs()).toEqual([]);

    const partPath = faults.written.find((path) => path.endsWith('.part')) ?? '';
    expect(partPath).not.toBe('');
    // File .part yang sempat tertulis sebagian harus dibersihkan.
    expect(existsSync(partPath)).toBe(false);
    expect(existsSync(partPath.replace(/\.part$/, ''))).toBe(false);
  });

  it('rename ENOSPC → NO_SPACE, .part dihapus, kuota kembali', async () => {
    faults.rename = { match: '.part', error: errno('ENOSPC') };
    const result = await storeOutput({
      name: 'gagal.png',
      mime: 'image/png',
      bytes: new Uint8Array(64),
    });

    expect(result).toEqual({ ok: false, code: 'NO_SPACE' });
    expect(storedBytes()).toBe(0);
    expect(canStore(MAX_TOTAL_OUTPUT_BYTES)).toBe(true);
    expect(listOutputs()).toEqual([]);

    const partPath = faults.written.find((path) => path.endsWith('.part')) ?? '';
    expect(partPath).not.toBe('');
    expect(existsSync(partPath)).toBe(false);
    expect(existsSync(partPath.replace(/\.part$/, ''))).toBe(false);

    // Kuota utuh: penyimpanan berikutnya berhasil.
    faults.rename = null;
    const retry = await storeOutput({
      name: 'baik.png',
      mime: 'image/png',
      bytes: new Uint8Array(16),
    });
    expect(retry.ok).toBe(true);
    expect(storedBytes()).toBe(16);
  });

  it('rename gagal selain ENOSPC (EPERM) → SAVE_FAILED, .part dihapus', async () => {
    faults.rename = { match: '.part', error: errno('EPERM') };
    const result = await storeOutput({
      name: 'gagal.png',
      mime: 'image/png',
      bytes: new Uint8Array(32),
    });

    expect(result).toEqual({ ok: false, code: 'SAVE_FAILED' });
    expect(storedBytes()).toBe(0);
    const partPath = faults.written.find((path) => path.endsWith('.part')) ?? '';
    expect(partPath).not.toBe('');
    expect(existsSync(partPath)).toBe(false);
  });
});

describe('dua storeOutput bersamaan di dekat batas 400 MB (F-10)', () => {
  it('hanya satu yang masuk kuota; sisanya LIMIT tanpa mengurangi kuota', async () => {
    const half = 200 * 1024 * 1024;
    const first = new Uint8Array(half);
    const second = new Uint8Array(half + 1);

    const [a, b] = await Promise.all([
      storeOutput({ name: 'a.bin', mime: 'application/octet-stream', bytes: first }),
      storeOutput({ name: 'b.bin', mime: 'application/octet-stream', bytes: second }),
    ]);

    expect(a.ok).toBe(true);
    expect(b).toEqual({ ok: false, code: 'LIMIT' });
    expect(storedBytes()).toBe(half);
    expect(listOutputs()).toHaveLength(1);
    expect(canStore(1)).toBe(true);

    if (a.ok) {
      const filePath = getOutput(a.item.id)?.filePath ?? '';
      expect((await stat(filePath)).size).toBe(half);
    }
  });
});
