import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runConversion, type ImageJobTool } from '../src/main/image/jobs';
import { resetOutputs } from '../src/main/outputs';

let dir = '';

async function writeImage(
  name: string,
  format: 'png' | 'jpeg' | 'webp',
  width = 40,
  height = 20,
): Promise<{ id: string; name: string; sizeBytes: number; path: string; kind: string }> {
  const pipeline = sharp({
    create: {
      width,
      height,
      channels: format === 'jpeg' ? 3 : 4,
      background:
        format === 'jpeg'
          ? { r: 200, g: 40, b: 40 }
          : { r: 40, g: 120, b: 200, alpha: 1 },
    },
  });
  const buffer =
    format === 'png'
      ? await pipeline.png().toBuffer()
      : format === 'jpeg'
        ? await pipeline.jpeg({ quality: 92 }).toBuffer()
        : await pipeline.webp().toBuffer();
  const path = join(dir, name);
  await writeFile(path, buffer);
  return { id: name, name, sizeBytes: buffer.length, path, kind: format };
}

async function run(
  tool: ImageJobTool,
  files: Awaited<ReturnType<typeof writeImage>>[],
  options: unknown,
): Promise<Awaited<ReturnType<typeof runConversion>>> {
  return runConversion({ files, tool, options }, () => {});
}

beforeEach(async () => {
  resetOutputs();
  dir = await mkdtemp(join(tmpdir(), 'flipfile-imagejobs-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('runConversion format asli (convert/compress/resize)', () => {
  it('resize mempertahankan format asli tiap file', async () => {
    const png = await writeImage('a.png', 'png');
    const jpeg = await writeImage('b.jpg', 'jpeg');
    const webp = await writeImage('c.webp', 'webp');

    const summary = await run('resize', [png, jpeg, webp], {
      format: 'png',
      resize: { mode: 'percent', value: 50 },
    });

    expect(summary.failures).toEqual([]);
    const names = summary.outputs.map((item) => item.name);
    expect(names).toEqual(['a.png', 'b.jpg', 'c.webp']);
    expect(summary.outputs.map((item) => item.mime)).toEqual([
      'image/png',
      'image/jpeg',
      'image/webp',
    ]);
  });

  it('compress mempertahankan format asli dan hanya memakai opsi yang valid', async () => {
    const png = await writeImage('p.png', 'png');
    const jpeg = await writeImage('j.jpg', 'jpeg');

    const summary = await run('compress', [png, jpeg], {
      format: 'jpeg',
      background: '#000000',
      compression: { mode: 'quality', quality: 70 },
    });

    expect(summary.failures).toEqual([]);
    const byName = new Map(summary.outputs.map((item) => [item.name, item]));
    expect(byName.get('p.png')?.mime).toBe('image/png');
    expect(byName.get('j.jpg')?.mime).toBe('image/jpeg');
  });

  it('convert tetap memakai format pilihan pengguna untuk semua file', async () => {
    const png = await writeImage('x.png', 'png');
    const webp = await writeImage('y.webp', 'webp');

    const summary = await run('convert', [png, webp], { format: 'jpeg' });
    expect(summary.failures).toEqual([]);
    expect(summary.outputs.map((item) => item.name)).toEqual(['x.jpg', 'y.jpg']);
    expect(summary.outputs.every((item) => item.mime === 'image/jpeg')).toBe(true);
  });

  it('melaporkan kegagalan per file tanpa menghentikan batch', async () => {
    const png = await writeImage('ok.png', 'png');
    const broken = {
      id: 'rusak',
      name: 'rusak.png',
      sizeBytes: 3,
      path: join(dir, 'rusak.png'),
      kind: 'png',
    };
    await writeFile(broken.path, Buffer.from([1, 2, 3]));

    const summary = await run('resize', [png, broken], { resize: { mode: '1080p' } });
    expect(summary.outputs.map((item) => item.name)).toEqual(['ok.png']);
    expect(summary.failures).toEqual([{ fileId: 'rusak', name: 'rusak.png', code: 'CORRUPT' }]);
  });

  it('membatalkan di antara file dan mengembalikan hasil yang sudah jadi', async () => {
    const first = await writeImage('satu.png', 'png');
    const second = await writeImage('dua.png', 'png');
    const { cancelJob } = await import('../src/main/image/jobs');

    let calls = 0;
    const summary = await runConversion(
      { files: [first, second], tool: 'resize', options: { resize: { mode: 'percent', value: 50 } } },
      () => {
        calls += 1;
        if (calls === 2) cancelJob();
      },
    );

    expect(summary.canceled).toBe(true);
    expect(summary.outputs.map((item) => item.name)).toEqual(['satu.png']);
  });

  it('memberi nama otomatis hasil_1, hasil_2 saat opsi autoName aktif', async () => {
    const png = await writeImage('a.png', 'png');
    const jpg = await writeImage('b.jpg', 'jpeg');
    const summary = await run('convert', [png, jpg], { format: 'jpeg', autoName: true });
    expect(summary.outputs.map((item) => item.name)).toEqual(['hasil_1.jpeg', 'hasil_2.jpeg']);
  });

  it('mempertahankan nama sumber bila opsi autoName tidak aktif', async () => {
    const png = await writeImage('a.png', 'png');
    const summary = await run('convert', [png], { format: 'jpeg' });
    expect(summary.outputs.map((item) => item.name)).toEqual(['a.jpg']);
  });

  it('menerapkan rotasi per file (fitur #5) dan autoName mengikuti urutan daftar', async () => {
    const a = await writeImage('a.png', 'png', 40, 20);
    const b = await writeImage('b.png', 'png', 40, 20);

    const summary = await runConversion(
      {
        files: [b, a],
        tool: 'convert',
        options: { format: 'png', autoName: true },
        rotations: { [a.id]: 90 },
      },
      () => {},
    );

    expect(summary.failures).toEqual([]);
    // Urutan daftar (b dulu) menentukan penomoran nama.
    expect(summary.outputs.map((item) => item.name)).toEqual(['hasil_1.png', 'hasil_2.png']);

    const sharp = (await import('sharp')).default;
    const { getOutput } = await import('../src/main/outputs');
    const sizes = [];
    for (const output of summary.outputs) {
      const stored = getOutput(output.id);
      const meta = await sharp(stored?.filePath ?? '').metadata();
      sizes.push([meta.width, meta.height]);
    }
    // b tanpa rotasi 40×20, a diputar 90° menjadi 20×40.
    expect(sizes).toEqual([
      [40, 20],
      [20, 40],
    ]);
  });

  it('menolak file dengan jenis bukan gambar', async () => {
    const fake = { id: 'p', name: 'p.pdf', sizeBytes: 1, path: join(dir, 'p.pdf'), kind: 'pdf' };
    const summary = await run('convert', [fake], { format: 'png' });
    expect(summary.failures[0]?.code).toBe('UNSUPPORTED');
  });
});
