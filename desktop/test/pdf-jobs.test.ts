import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetOutputs, getOutput } from '../src/main/outputs';
import { runImagesToPdf, runMerge, runRotate, runSplit } from '../src/main/pdf/jobs';

let dir = '';

async function writePng(name: string, width = 8, height = 8): Promise<string> {
  const buffer = await sharp({
    create: { width, height, channels: 3, background: { r: 40, g: 120, b: 200 } },
  })
    .png()
    .toBuffer();
  const path = join(dir, name);
  await writeFile(path, buffer);
  return path;
}

async function writeJpeg(name: string, width = 6, height = 4): Promise<string> {
  const buffer = await sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 40, b: 40 } },
  })
    .jpeg()
    .toBuffer();
  const path = join(dir, name);
  await writeFile(path, buffer);
  return path;
}

async function writeWebp(name: string, width = 12, height = 6): Promise<string> {
  const buffer = await sharp({
    create: { width, height, channels: 4, background: { r: 20, g: 180, b: 90, alpha: 1 } },
  })
    .webp()
    .toBuffer();
  const path = join(dir, name);
  await writeFile(path, buffer);
  return path;
}

async function writePdf(name: string, pngPaths: readonly string[]): Promise<string> {
  const { PDFDocument } = await import('pdf-lib');
  const document = await PDFDocument.create();
  for (const pngPath of pngPaths) {
    const image = await document.embedPng(await (await import('node:fs/promises')).readFile(pngPath));
    const page = document.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }
  const path = join(dir, name);
  await writeFile(path, await document.save());
  return path;
}

beforeEach(async () => {
  resetOutputs();
  dir = await mkdtemp(join(tmpdir(), 'flipfile-pdfjobs-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('job PDF desktop (C7)', () => {
  it('menggabung dua PDF sesuai urutan referensi', async () => {
    const png = await writePng('s.png');
    const a = await writePdf('a.pdf', [png, png]);
    const b = await writePdf('b.pdf', [png]);

    const summary = await runMerge({
      sources: [
        { id: 'a', name: 'a.pdf', path: a },
        { id: 'b', name: 'b.pdf', path: b },
      ],
      order: [
        { fileId: 'b', page: 1 },
        { fileId: 'a', page: 2 },
        { fileId: 'a', page: 1 },
      ],
    });

    expect(summary.failures).toEqual([]);
    expect(summary.outputs).toHaveLength(1);
    expect(summary.outputs[0]?.name).toBe('gabungan.pdf');
    expect(summary.outputs[0]?.mime).toBe('application/pdf');
  });

  it('menolak gabung dengan kurang dari dua sumber', async () => {
    const png = await writePng('s.png');
    const a = await writePdf('a.pdf', [png]);
    const summary = await runMerge({
      sources: [{ id: 'a', name: 'a.pdf', path: a }],
      order: [{ fileId: 'a', page: 1 }],
    });
    expect(summary.failures[0]?.code).toBe('INVALID_INPUT');
  });

  it('memecah per halaman dan mengekstrak rentang', async () => {
    const png = await writePng('s.png');
    const pdf = await writePdf('tiga.pdf', [png, png, png]);

    const perPage = await runSplit({ source: { id: 'p', name: 'tiga.pdf', path: pdf }, mode: 'perPage' });
    expect(perPage.outputs.map((item) => item.name)).toEqual([
      'halaman_1.pdf',
      'halaman_2.pdf',
      'halaman_3.pdf',
    ]);

    const extract = await runSplit({
      source: { id: 'p', name: 'tiga.pdf', path: pdf },
      mode: 'extract',
      pages: '3, 1',
    });
    expect(extract.outputs).toHaveLength(1);
    expect(extract.outputs[0]?.name).toBe('hasil.pdf');
  });

  it('memetakan rentang tidak valid ke BAD_RANGE', async () => {
    const png = await writePng('s.png');
    const pdf = await writePdf('dua.pdf', [png, png]);
    const summary = await runSplit({
      source: { id: 'p', name: 'dua.pdf', path: pdf },
      mode: 'extract',
      pages: '9',
    });
    expect(summary.failures[0]?.code).toBe('BAD_RANGE');
  });

  it('memutar dan menghapus halaman, menolak hapus semua', async () => {
    const png = await writePng('s.png');
    const pdf = await writePdf('tiga.pdf', [png, png, png]);

    const rotated = await runRotate({
      source: { id: 'p', name: 'tiga.pdf', path: pdf },
      edits: [{ page: 1, rotate: 90 }, { page: 2, delete: true }],
    });
    expect(rotated.failures).toEqual([]);
    expect(rotated.outputs[0]?.name).toBe('hasil.pdf');

    const allDeleted = await runRotate({
      source: { id: 'p', name: 'tiga.pdf', path: pdf },
      edits: [
        { page: 1, delete: true },
        { page: 2, delete: true },
        { page: 3, delete: true },
      ],
    });
    expect(allDeleted.failures[0]?.code).toBe('INVALID_INPUT');
  });

  it('membuat PDF dari PNG dan JPEG', async () => {
    const png = await writePng('foto.png', 12, 6);
    const jpg = await writeJpeg('foto.jpg', 6, 12);

    const summary = await runImagesToPdf({
      images: [
        { id: 'a', name: 'foto.png', path: png, format: 'png' },
        { id: 'b', name: 'foto.jpg', path: jpg, format: 'jpeg' },
      ],
    });
    expect(summary.failures).toEqual([]);
    expect(summary.outputs[0]?.name).toBe('gambar.pdf');

    const bytes = summary.outputs[0];
    expect(bytes).toBeDefined();
  });

  it('meneruskan rotasi per gambar dan menukar dimensi halaman 90/270', async () => {
    const png = await writePng('landscape.png', 12, 6);

    const summary = await runImagesToPdf({
      images: [
        { id: 'a', name: 'landscape.png', path: png, format: 'png', rotation: 90 },
        { id: 'b', name: 'landscape.png', path: png, format: 'png', rotation: 270 },
        { id: 'c', name: 'landscape.png', path: png, format: 'png', rotation: 180 },
      ],
    });

    expect(summary.failures).toEqual([]);
    const output = summary.outputs[0];
    expect(output).toBeDefined();
    if (!output) return;

    const { PDFDocument } = await import('pdf-lib');
    const stored = getOutput(output.id);
    expect(stored).toBeDefined();
    if (!stored) return;
    // F-10: byte output ada di file temp, bukan di RAM.
    const reopened = await PDFDocument.load(await readFile(stored.filePath), {
      updateMetadata: false,
    });
    const sizes = reopened.getPages().map((page) => {
      const { width, height } = page.getSize();
      return [Math.round(width), Math.round(height)];
    });
    expect(sizes).toEqual([
      [6, 12],
      [6, 12],
      [12, 6],
    ]);
  });

  it('menerima WebP dan menormalisasinya sebelum imagesToPdf (fitur #7)', async () => {
    const webp = await writeWebp('foto.webp', 12, 6);
    const png = await writePng('foto.png', 8, 8);

    const summary = await runImagesToPdf({
      images: [
        { id: 'a', name: 'foto.webp', path: webp, format: 'webp' },
        { id: 'b', name: 'foto.png', path: png, format: 'png' },
      ],
    });

    expect(summary.failures).toEqual([]);
    const output = summary.outputs[0];
    expect(output?.name).toBe('gambar.pdf');
    if (!output) return;

    const { PDFDocument } = await import('pdf-lib');
    const stored = getOutput(output.id);
    expect(stored).toBeDefined();
    if (!stored) return;

    const reopened = await PDFDocument.load(await readFile(stored.filePath), {
      updateMetadata: false,
    });
    const sizes = reopened.getPages().map((page) => {
      const { width, height } = page.getSize();
      return [Math.round(width), Math.round(height)];
    });
    // WebP 12×6 tetap 12×6: normalisasi ke PNG tidak mengubah dimensi.
    expect(sizes).toEqual([
      [12, 6],
      [8, 8],
    ]);
  });

  it('mempertahankan rotasi per gambar untuk input WebP', async () => {
    const webp = await writeWebp('landscape.webp', 12, 6);

    const summary = await runImagesToPdf({
      images: [
        { id: 'a', name: 'landscape.webp', path: webp, format: 'webp', rotation: 90 },
        { id: 'b', name: 'landscape.webp', path: webp, format: 'webp', rotation: 270 },
      ],
    });

    expect(summary.failures).toEqual([]);
    const output = summary.outputs[0];
    if (!output) return;

    const { PDFDocument } = await import('pdf-lib');
    const stored = getOutput(output.id);
    if (!stored) return;

    const reopened = await PDFDocument.load(await readFile(stored.filePath), {
      updateMetadata: false,
    });
    const sizes = reopened.getPages().map((page) => {
      const { width, height } = page.getSize();
      return [Math.round(width), Math.round(height)];
    });
    expect(sizes).toEqual([
      [6, 12],
      [6, 12],
    ]);
  });

  it('melaporkan NO_ACCESS bila file sumber hilang', async () => {
    const summary = await runSplit({
      source: { id: 'x', name: 'hilang.pdf', path: join(dir, 'hilang.pdf') },
      mode: 'perPage',
    });
    expect(summary.failures[0]?.code).toBe('NO_ACCESS');
  });
});
