import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  MAX_TOTAL_OUTPUT_BYTES,
  canStore,
  resetOutputs,
  saveOutputs,
  storeOutput,
  validateRenderedOutput,
} from '../src/main/outputs';

let dir = '';

beforeEach(async () => {
  resetOutputs();
  dir = await mkdtemp(join(tmpdir(), 'flipfile-save-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('saveOutputs (C8)', () => {
  it('menyimpan file baru dengan nama yang diminta', async () => {
    const stored = storeOutput({
      name: 'hasil_1.jpg',
      mime: 'image/jpeg',
      bytes: new Uint8Array([1, 2, 3, 4]),
    });
    expect(stored).not.toBeNull();

    const result = await saveOutputs([stored?.id ?? ''], dir);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.saved).toHaveLength(1);
    expect(result.value.failed).toEqual([]);
    const written = await readFile(join(dir, result.value.saved[0]?.name ?? ''));
    expect([...written]).toEqual([1, 2, 3, 4]);
  });

  it('tidak menimpa file yang sudah ada; memakai sufiks', async () => {
    await writeFile(join(dir, 'hasil_1.jpg'), 'asli');
    const stored = storeOutput({
      name: 'hasil_1.jpg',
      mime: 'image/jpeg',
      bytes: new Uint8Array([9, 9]),
    });

    const result = await saveOutputs([stored?.id ?? ''], dir);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.saved[0]?.name).toBe('hasil_1 (2).jpg');
    expect(await readFile(join(dir, 'hasil_1.jpg'), 'utf8')).toBe('asli');
    expect([...(await readFile(join(dir, 'hasil_1 (2).jpg')))]).toEqual([9, 9]);
  });

  it('menghindari tabrakan di antara beberapa hasil dalam satu penyimpanan', async () => {
    const first = storeOutput({ name: 'gambar.png', mime: 'image/png', bytes: new Uint8Array([1]) });
    const second = storeOutput({ name: 'gambar.png', mime: 'image/png', bytes: new Uint8Array([2]) });

    const result = await saveOutputs([first?.id ?? '', second?.id ?? ''], dir);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.saved.map((file) => file.name)).toEqual(['gambar.png', 'gambar (2).png']);
    expect([...(await readFile(join(dir, 'gambar.png')))]).toEqual([1]);
    expect([...(await readFile(join(dir, 'gambar (2).png')))]).toEqual([2]);
  });

  it('melaporkan NO_ACCESS untuk folder yang tidak ada', async () => {
    const stored = storeOutput({ name: 'a.png', mime: 'image/png', bytes: new Uint8Array([1]) });
    expect(await saveOutputs([stored?.id ?? ''], join(dir, 'tidak-ada'))).toEqual({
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
    const stored = storeOutput({
      name: 'kotak.png',
      mime: 'image/png',
      bytes: new Uint8Array(png),
    });

    const result = await saveOutputs([stored?.id ?? ''], dir);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const written = await readFile(join(dir, result.value.saved[0]?.name ?? ''));
    const meta = await sharp(written).metadata();
    expect(meta.format).toBe('png');
    expect(meta.width).toBe(3);
  });

  it('menolak hasil yang melewati batas total 400 MB', () => {
    expect(MAX_TOTAL_OUTPUT_BYTES).toBe(400 * 1024 * 1024);
    expect(canStore(MAX_TOTAL_OUTPUT_BYTES)).toBe(true);
    expect(canStore(MAX_TOTAL_OUTPUT_BYTES + 1)).toBe(false);

    const first = storeOutput({
      name: 'besar.bin',
      mime: 'application/octet-stream',
      bytes: new Uint8Array(1024),
    });
    expect(first).not.toBeNull();
    // Sisa ruang menyusut sebesar yang sudah tersimpan.
    expect(canStore(MAX_TOTAL_OUTPUT_BYTES - 1024)).toBe(true);
    expect(canStore(MAX_TOTAL_OUTPUT_BYTES - 1023)).toBe(false);
  });

  it('menolak nama keluaran yang mencoba keluar folder tujuan (F-05)', async () => {
    const bad = '../../luar.pdf';
    const stored = storeOutput({ name: bad, mime: 'application/pdf', bytes: new Uint8Array([1]) });
    expect(stored).not.toBeNull();
    const result = await saveOutputs([stored?.id ?? ''], dir);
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
      const stored = storeOutput({ name: bad, mime: 'application/pdf', bytes: new Uint8Array([1]) });
      expect(stored).not.toBeNull();
      const result = await saveOutputs([stored?.id ?? ''], dir);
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
