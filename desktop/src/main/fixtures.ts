import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';

export type FixturePaths = {
  transparentPng: string;
  solidPng: string;
  solidJpeg: string;
  solidWebp: string;
  pdfThreePages: string;
  pdfTwoPages: string;
  corrupt: string;
  corruptPng: string;
};

export const ARTIFACTS_DIR =
  process.env['FLIPFILE_ARTIFACTS_DIR'] ?? join(__dirname, '../../artifacts');
export const FIXTURE_DIR = join(ARTIFACTS_DIR, 'fixtures');
export const OUT_DIR = join(ARTIFACTS_DIR, 'out');

async function makePdf(
  pages: number,
  color: { r: number; g: number; b: number },
  size: { width: number; height: number } = { width: 40, height: 30 },
): Promise<Uint8Array> {
  const png = await sharp({
    create: { width: size.width, height: size.height, channels: 3, background: color },
  })
    .png()
    .toBuffer();
  const document = await PDFDocument.create();
  const image = await document.embedPng(png);
  for (let index = 0; index < pages; index += 1) {
    const page = document.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }
  return new Uint8Array(await document.save());
}

export async function createFixtures(dir = FIXTURE_DIR): Promise<FixturePaths> {
  await mkdir(dir, { recursive: true });

  const transparentPng = join(dir, 'transparan.png');
  await sharp({
    create: { width: 48, height: 32, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toFile(transparentPng);

  const solidPng = join(dir, 'kotak.png');
  await sharp({
    create: { width: 60, height: 40, channels: 3, background: { r: 40, g: 120, b: 200 } },
  })
    .png()
    .toFile(solidPng);

  const solidJpeg = join(dir, 'foto.jpg');
  await sharp({
    create: { width: 50, height: 50, channels: 3, background: { r: 200, g: 60, b: 60 } },
  })
    .jpeg({ quality: 90 })
    .toFile(solidJpeg);

  const solidWebp = join(dir, 'foto.webp');
  await sharp({
    create: { width: 50, height: 50, channels: 4, background: { r: 20, g: 180, b: 90, alpha: 1 } },
  })
    .webp()
    .toFile(solidWebp);

  const pdfThreePages = join(dir, 'tiga.pdf');
  await writeFile(pdfThreePages, await makePdf(3, { r: 230, g: 120, b: 20 }));

  const pdfTwoPages = join(dir, 'dua.pdf');
  await writeFile(pdfTwoPages, await makePdf(2, { r: 30, g: 60, b: 220 }, { width: 60, height: 40 }));

  const corrupt = join(dir, 'rusak.txt');
  await writeFile(corrupt, 'bukan gambar maupun pdf');

  // PNG dengan signature benar tetapi isi rusak: lolos deteksi jenis, gagal didekode.
  const corruptPng = join(dir, 'rusak.png');
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  await writeFile(corruptPng, Buffer.concat([signature, Buffer.alloc(400, 7)]));

  return {
    transparentPng,
    solidPng,
    solidJpeg,
    solidWebp,
    pdfThreePages,
    pdfTwoPages,
    corrupt,
    corruptPng,
  };
}

export async function cleanDir(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
}

export type SavedEntry = {
  name: string;
  format: string | null;
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  rotation?: number;
  pages?: number;
  pageSizes?: [number, number][];
  size: number;
};

async function describe(path: string): Promise<SavedEntry | null> {
  const bytes = await readFile(path);
  const name = path.split(/[\\/]/).pop() ?? path;

  if (/\.(png|jpe?g|webp)$/i.test(name)) {
    try {
      const meta = await sharp(bytes).metadata();
      return {
        name,
        format: meta.format ?? null,
        width: meta.width,
        height: meta.height,
        hasAlpha: meta.hasAlpha,
        size: bytes.length,
      };
    } catch {
      return null;
    }
  }

  if (/\.pdf$/i.test(name)) {
    try {
      const doc = await PDFDocument.load(bytes, { updateMetadata: false });
      const first = doc.getPage(0);
      return {
        name,
        format: 'pdf',
        pages: doc.getPageCount(),
        rotation: first ? first.getRotation().angle : 0,
        pageSizes: doc.getPages().map((page) => {
          const { width, height } = page.getSize();
          return [Math.round(width), Math.round(height)];
        }),
        size: bytes.length,
      };
    } catch {
      return null;
    }
  }

  return null;
}

export async function inspectDir(dir: string): Promise<SavedEntry[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const entries: SavedEntry[] = [];
  for (const name of names.sort()) {
    const entry = await describe(join(dir, name));
    if (entry) entries.push(entry);
  }
  return entries;
}

export async function samplePixel(
  path: string,
  x: number,
  y: number,
): Promise<{ r: number; g: number; b: number; a: number } | null> {
  try {
    const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const offset = (y * info.width + x) * 4;
    return {
      r: data[offset] ?? 0,
      g: data[offset + 1] ?? 0,
      b: data[offset + 2] ?? 0,
      a: data[offset + 3] ?? 0,
    };
  } catch {
    return null;
  }
}
