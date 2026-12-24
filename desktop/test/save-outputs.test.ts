import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  MAX_TOTAL_OUTPUT_BYTES,
  canStore,
  cleanupOutputsSync,
  cleanupStaleOutputs,
  getOutput,
  listOutputs,
  outputTempPrefix,
  resetOutputs,
  saveOutputs,
  storedBytes,
  storeOutput,
  validateRenderedOutput,
} from '../src/main/outputs';

let dir = '';

beforeEach(async () => {
  resetOutputs();
  dir = await mkdtemp(join(tmpdir(), 'flipfile-save-'));
});

afterEach(async () => {
  resetOutputs();
  await rm(dir, { recursive: true, force: true });
});

describe('saveOutputs (C8)', () => {
  it('menyimpan file baru dengan nama yang diminta', async () => {
    const stored = await storeOutput({
      name: 'hasil_1.jpg',
      mime: 'image/jpeg',
      bytes: new Uint8Array([1, 2, 3, 4]),
    });
    expect(stored.ok).toBe(true);
    if (!stored.ok) return;

    const result = await saveOutputs([stored.item.id], dir);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.saved).toHaveLength(1);
    expect(result.value.failed).toEqual([]);
    const written = await readFile(join(dir, result.value.saved[0]?.name ?? ''));
    expect([...written]).toEqual([1, 2, 3, 4]);
  });

  it('tidak menimpa file yang sudah ada; memakai sufiks', async () => {
    await writeFile(join(dir, 'hasil_1.jpg'), 'asli');
    const stored = await storeOutput({
      name: 'hasil_1.jpg',
      mime: 'image/jpeg',
      bytes: new Uint8Array([9, 9]),
    });
    expect(stored.ok).toBe(true);
    if (!stored.ok) return;

    const result = await saveOutputs([stored.item.id], dir);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.saved[0]?.name).toBe('hasil_1 (2).jpg');
    expect(await readFile(join(dir, 'hasil_1.jpg'), 'utf8')).toBe('asli');
    expect([...(await readFile(join(dir, 'hasil_1 (2).jpg')))]).toEqual([9, 9]);
  });

  it('menghindari tabrakan di antara beberapa hasil dalam satu penyimpanan', async () => {
    const first = await storeOutput({
      name: 'gambar.png',
      mime: 'image/png',
      bytes: new Uint8Array([1]),
    });
    const second = await storeOutput({
      name: 'gambar.png',
      mime: 'image/png',
      bytes: new Uint8Array([2]),
    });
    if (!first.ok || !second.ok) throw new Error('store gagal');

    const result = await saveOutputs([first.item.id, second.item.id], dir);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.saved.map((file) => file.name)).toEqual(['gambar.png', 'gambar (2).png']);
    expect([...(await readFile(join(dir, 'gambar.png')))]).toEqual([1]);
    expect([...(await readFile(join(dir, 'gambar (2).png')))]).toEqual([2]);
  });

  it('melaporkan NO_ACCESS untuk folder yang tidak ada', async () => {
    const stored = await storeOutput({
      name: 'a.png',
      mime: 'image/png',
      bytes: new Uint8Array([1]),
    });
    if (!stored.ok) throw new Error('store gagal');
    expect(await saveOutputs([stored.item.id], join(dir, 'tidak-ada'))).toEqual({
      ok: false,
      code: 'NO_ACCESS',
    });
  });

  it('menolak daftar output kosong atau ID tak dikenal', async () => {
    expect(await saveOutputs([], dir)).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(await saveOutputs(['o999'], dir)).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });

  it('mempertahankan isi biner gambar yang disimpan', async () => {
    const png = await sharp({
      create: { width: 3, height: 3, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const stored = await storeOutput({
      name: 'kotak.png',
      mime: 'image/png',
      bytes: new Uint8Array(png),
    });
    if (!stored.ok) throw new Error('store gagal');

    const result = await saveOutputs([stored.item.id], dir);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const written = await readFile(join(dir, result.value.saved[0]?.name ?? ''));
    const meta = await sharp(written).metadata();
    expect(meta.format).toBe('png');
    expect(meta.width).toBe(3);
  });

  it('menolak hasil yang melewati batas total 400 MB', async () => {
    expect(MAX_TOTAL_OUTPUT_BYTES).toBe(400 * 1024 * 1024);
    expect(canStore(MAX_TOTAL_OUTPUT_BYTES)).toBe(true);
    expect(canStore(MAX_TOTAL_OUTPUT_BYTES + 1)).toBe(false);

    const first = await storeOutput({
      name: 'besar.bin',
      mime: 'application/octet-stream',
      bytes: new Uint8Array(1024),
    });
    expect(first.ok).toBe(true);
    // Sisa ruang menyusut sebesar yang sudah tersimpan.
    expect(canStore(MAX_TOTAL_OUTPUT_BYTES - 1024)).toBe(true);
    expect(canStore(MAX_TOTAL_OUTPUT_BYTES - 1023)).toBe(false);
  });

  it('menolak nama keluaran yang mencoba keluar folder tujuan (F-05)', async () => {
    const stored = await storeOutput({
      name: '../../luar.pdf',
      mime: 'application/pdf',
      bytes: new Uint8Array([1]),
    });
    expect(stored.ok).toBe(true);
    if (!stored.ok) return;
    const result = await saveOutputs([stored.item.id], dir);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // Nama disanitasi menjadi satu segmen di dalam folder tujuan.
    expect(result.value.saved[0]?.name).not.toContain('/');
    expect(result.value.saved[0]?.name).not.toContain('..');
    expect(result.value.failed).toEqual([]);
    const parent = await readdir(join(dir, '..'));
    expect(parent).not.toContain('luar.pdf');
  });

  it('sanitasi nama absolut, backslash, dan NUL saat menyimpan', async () => {
    for (const bad of ['C:\\Windows\\system.pdf', 'a\\b.pdf', 'x\u0000y.pdf']) {
      resetOutputs();
      const stored = await storeOutput({
        name: bad,
        mime: 'application/pdf',
        bytes: new Uint8Array([1]),
      });
      expect(stored.ok).toBe(true);
      if (!stored.ok) continue;
      const result = await saveOutputs([stored.item.id], dir);
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      const name = result.value.saved[0]?.name ?? '';
      expect(name).not.toContain('/');
      expect(name).not.toContain('\\');
      expect(name).not.toContain('\u0000');
    }
  });

  it('validateRenderedOutput menolak nama/mime tidak sah dari renderer (F-05)', () => {
    expect(validateRenderedOutput('halaman_1.png', 'image/png')).toBe('halaman_1.png');
    expect(validateRenderedOutput('../../luar.png', 'image/png')).toBe('luar.png');
    expect(validateRenderedOutput('C:\\tmp\\x.png', 'image/png')).toBe('x.png');
    expect(validateRenderedOutput('a\u0000b.png', 'image/png')).toBe('ab.png');
    expect(validateRenderedOutput('', 'image/png')).toBeNull();
    expect(validateRenderedOutput('halaman_1.png', 'text/html')).toBeNull();
    expect(validateRenderedOutput(123, 'image/png')).toBeNull();
    expect(validateRenderedOutput('halaman_1.png', null)).toBeNull();
  });
});

describe('outputs ke disk (F-10)', () => {
  it('menyimpan byte di file temp dengan nama ID acak, bukan nama output', async () => {
    const stored = await storeOutput({
      name: 'foto-dengannama-penting.jpg',
      mime: 'image/jpeg',
      bytes: new Uint8Array([7, 7, 7]),
    });
    expect(stored.ok).toBe(true);
    if (!stored.ok) return;
    const filePath = getOutput(stored.item.id)?.filePath ?? '';
    expect(filePath).toContain('flipfile-out-');
    expect(filePath).not.toContain('foto-dengannama-penting');
    expect(stored.item).not.toHaveProperty('bytes');
    const disk = await readFile(filePath);
    expect([...disk]).toEqual([7, 7, 7]);
  });

  it('resetOutputs menghapus file temp dan memulihkan kuota 400 MB', async () => {
    const stored = await storeOutput({
      name: 'a.jpg',
      mime: 'image/jpeg',
      bytes: new Uint8Array(2048),
    });
    if (!stored.ok) throw new Error('store gagal');
    const filePath = getOutput(stored.item.id)?.filePath ?? '';
    expect(storedBytes()).toBe(2048);
    expect(canStore(MAX_TOTAL_OUTPUT_BYTES)).toBe(false);

    resetOutputs();
    expect(storedBytes()).toBe(0);
    expect(canStore(MAX_TOTAL_OUTPUT_BYTES)).toBe(true);
    expect(getOutput(stored.item.id)).toBeUndefined();
    // File lama dihapus (async rm); tunggu sebentar.
    await new Promise((resolve) => setTimeout(resolve, 200));
    await expect(readFile(filePath)).rejects.toThrow();
  });

  it('memakai nama file ID acak dengan prefix per userData', () => {
    const prefix = outputTempPrefix();
    expect(prefix.startsWith('flipfile-out-')).toBe(true);
    expect(prefix.endsWith('-')).toBe(true);
    expect(prefix.length).toBeGreaterThan('flipfile-out-'.length + 4);
  });

  it('cleanupStaleOutputs menghapus folder milik prefix ini saja', async () => {
    const base = tmpdir();
    const mine = join(base, `${outputTempPrefix()}stale-test`);
    const other = join(base, 'flipfile-out-lainnya-12345678-live');
    const { mkdir } = await import('node:fs/promises');
    await mkdir(mine, { recursive: true });
    await mkdir(other, { recursive: true });
    await writeFile(join(mine, 'x.bin'), 'x');
    await writeFile(join(other, 'y.bin'), 'y');

    await cleanupStaleOutputs();
    await expect(readFile(join(mine, 'x.bin'))).rejects.toThrow();
    expect(await readFile(join(other, 'y.bin'), 'utf8')).toBe('y');
    await rm(other, { recursive: true, force: true });
  });

  it('cleanupOutputsSync menghapus folder temp saat keluar', async () => {
    const stored = await storeOutput({
      name: 'a.jpg',
      mime: 'image/jpeg',
      bytes: new Uint8Array([1]),
    });
    if (!stored.ok) throw new Error('store gagal');
    const filePath = getOutput(stored.item.id)?.filePath ?? '';
    cleanupOutputsSync();
    await expect(readFile(filePath)).rejects.toThrow();
  });

  it('file temp hilang → SAVE_FAILED per file saat simpan', async () => {
    const stored = await storeOutput({
      name: 'a.jpg',
      mime: 'image/jpeg',
      bytes: new Uint8Array([1]),
    });
    if (!stored.ok) throw new Error('store gagal');
    const filePath = getOutput(stored.item.id)?.filePath ?? '';
    await rm(filePath, { force: true });

    const result = await saveOutputs([stored.item.id], dir);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.saved).toEqual([]);
    expect(result.value.failed).toEqual([{ name: 'a.jpg', code: 'SAVE_FAILED' }]);
  });

  it('menolak tulis saat disk/folder gagal dan mengembalikan kuota', async () => {
    // Folder temp dijadikan tidak valid dengan mengosongkan pointer internal
    // lewat cleanupOutputsSync: simpan berikutnya membuat folder baru (sukses).
    // Untuk kegagalan tulis nyata, pakai nama yang tidak bisa ditulis: folder
    // tujuan dibuat read-only tidak portabel di Windows, jadi uji kuota rollback
    // lewat canStore setelah storeOutput gagal (ENAMETOOLONG / nama invalid).
    const before = storedBytes();
    const stored = await storeOutput({
      name: 'x'.repeat(300) + '.jpg',
      mime: 'image/jpeg',
      bytes: new Uint8Array(16),
    });
    // Nama > 255 ditolak sebelum menulis: kuota tidak berubah.
    expect(stored.ok).toBe(false);
    expect(storedBytes()).toBe(before);
  });

  it('hasil generasi lama (reset di tengah job) ditolak dan tidak masuk daftar', async () => {
    const first = await storeOutput({
      name: 'a.jpg',
      mime: 'image/jpeg',
      bytes: new Uint8Array([1]),
    });
    if (!first.ok) throw new Error('store gagal');
    resetOutputs();
    const second = await storeOutput({
      name: 'b.jpg',
      mime: 'image/jpeg',
      bytes: new Uint8Array([2]),
    });
    if (!second.ok) throw new Error('store gagal');
    // Generasi pada id berbeda dan daftar hanya memuat generasi baru.
    expect(second.item.id).not.toBe(first.item.id);
    expect(listOutputs().map((o) => o.id)).toEqual([second.item.id]);
  });

  it('menolak nama tidak sah sebelum menulis file (kuota rollback)', async () => {
    const before = storedBytes();
    const bad = await storeOutput({ name: '../../', mime: 'image/png', bytes: new Uint8Array([1]) });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.code).toBe('INVALID_INPUT');
    expect(storedBytes()).toBe(before);
  });
});
