import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, '..');
const resources = join(projectRoot, 'desktop', 'resources');
const target = join(resources, 'icon.png');

const SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#0F172A"/>
  <g transform="translate(252 256)">
    <rect x="-112" y="-124" width="190" height="232" rx="24" fill="#1D4ED8" transform="rotate(-14)"/>
    <g transform="rotate(6)">
      <rect x="-96" y="-116" width="192" height="232" rx="24" fill="#F8FAFC"/>
      <rect x="-58" y="-70" width="116" height="18" rx="9" fill="#3B82F6"/>
      <rect x="-58" y="-32" width="88" height="18" rx="9" fill="#3B82F6"/>
      <rect x="-58" y="6" width="64" height="18" rx="9" fill="#93C5FD"/>
      <g transform="translate(44 64)">
        <circle r="46" fill="#3B82F6"/>
        <path d="M-24 6 A26 26 0 0 1 20 -18" stroke="#F8FAFC" stroke-width="10" stroke-linecap="round" fill="none"/>
        <path d="M20 -18 L4 -20 M20 -18 L18 -2" stroke="#F8FAFC" stroke-width="10" stroke-linecap="round" fill="none"/>
        <path d="M24 -6 A26 26 0 0 1 -20 18" stroke="#F8FAFC" stroke-width="10" stroke-linecap="round" fill="none"/>
        <path d="M-20 18 L-4 20 M-20 18 L-18 2" stroke="#F8FAFC" stroke-width="10" stroke-linecap="round" fill="none"/>
      </g>
    </g>
  </g>
</svg>
`;

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

function buildDibEntry(size, bgra) {
  const maskRowBytes = Math.ceil(size / 32) * 4;
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  header.writeUInt32LE(0, 16);
  header.writeUInt32LE(size * size * 4 + maskRowBytes * size, 20);
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const sourceRow = size - 1 - y;
    for (let x = 0; x < size; x += 1) {
      const from = (sourceRow * size + x) * 4;
      const to = (y * size + x) * 4;
      pixels[to] = bgra[from + 2];
      pixels[to + 1] = bgra[from + 1];
      pixels[to + 2] = bgra[from];
      pixels[to + 3] = bgra[from + 3];
    }
  }
  const mask = Buffer.alloc(maskRowBytes * size);
  return Buffer.concat([header, pixels, mask]);
}

function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const directory = Buffer.alloc(16 * entries.length);
  let offset = header.length + directory.length;
  entries.forEach((entry, index) => {
    const at = index * 16;
    directory.writeUInt8(entry.size >= 256 ? 0 : entry.size, at);
    directory.writeUInt8(entry.size >= 256 ? 0 : entry.size, at + 1);
    directory.writeUInt8(0, at + 2);
    directory.writeUInt8(0, at + 3);
    directory.writeUInt16LE(1, at + 4);
    directory.writeUInt16LE(32, at + 6);
    directory.writeUInt32LE(entry.data.length, at + 8);
    directory.writeUInt32LE(offset, at + 12);
    offset += entry.data.length;
  });
  return Buffer.concat([header, directory, ...entries.map((entry) => entry.data)]);
}

await mkdir(resources, { recursive: true });
const source = Buffer.from(SVG);
const png = await sharp(source).resize(512, 512).png({ compressionLevel: 9 }).toBuffer();
await writeFile(target, png);

const entries = [];
for (const size of ICO_SIZES) {
  const { data } = await sharp(source).resize(size, size).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  entries.push({ size, data: buildDibEntry(size, data) });
}
const ico = buildIco(entries);
const icoTarget = join(resources, 'icon.ico');
await writeFile(icoTarget, ico);

console.log(
  `FLIPFILE_ICON_OK ${JSON.stringify({ target, bytes: png.length, ico: icoTarget, icoBytes: ico.length, sizes: ICO_SIZES })}`,
);
