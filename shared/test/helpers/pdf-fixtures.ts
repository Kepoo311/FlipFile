import { PDFDocument, StandardFonts, decodePDFRawStream, degrees } from 'pdf-lib';

const PNG_2X3 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAEUlEQVR4nGP4z8DwnwGMERQARNAF+7BYSawAAAAASUVORK5CYII=';
const PNG_3X2 =
  'iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAEElEQVR4nGP4z8AAQQxwFgBB0gX7h/C5SAAAAABJRU5ErkJggg==';
const PNG_5X4 =
  'iVBORw0KGgoAAAANSUhEUgAAAAUAAAAECAIAAADJUWIXAAAAEUlEQVR4nGP4z8CAjBhI5AMAkcoT7byO1IUAAAAASUVORK5CYII=';
const JPEG_2X3 =
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAADAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDxSiiivzc/tU//2Q==';

function fromBase64(value: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = value.replace(/=+$/, '');
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    const index = alphabet.indexOf(char);
    if (index === -1) {
      continue;
    }
    buffer = (buffer << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

export function asciiBytes(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length);
  for (let index = 0; index < value.length; index += 1) {
    bytes[index] = value.charCodeAt(index) & 0xff;
  }
  return bytes;
}

export const pngFixtures = {
  '2x3': (): Uint8Array => fromBase64(PNG_2X3),
  '3x2': (): Uint8Array => fromBase64(PNG_3X2),
  '5x4': (): Uint8Array => fromBase64(PNG_5X4),
};

export const jpegFixture = (): Uint8Array => fromBase64(JPEG_2X3);

export const ENCRYPTED_PDF = asciiBytes(
  [
    '%PDF-1.7',
    '1 0 obj',
    '<< /Type /Catalog /Pages 2 0 R >>',
    'endobj',
    '2 0 obj',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    'endobj',
    '3 0 obj',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >>',
    'endobj',
    '99 0 obj',
    '<< /Filter /Standard /V 1 /R 2 /O <00> /U <00> /P -4 >>',
    'endobj',
    'trailer',
    '<< /Size 100 /Root 1 0 R /Encrypt 99 0 R >>',
    '%%EOF',
  ].join('\n'),
);

export const CORRUPT_PDF = asciiBytes('bukan pdf sama sekali');

export type FixturePage = {
  marker: string;
  width?: number;
  height?: number;
};

export async function makePdf(pages: readonly FixturePage[]): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (const spec of pages) {
    const page = document.addPage([spec.width ?? 200, spec.height ?? 300]);
    page.drawText(spec.marker, { x: 20, y: 200, size: 18, font });
  }
  return new Uint8Array(await document.save());
}

function decodeStreamBytes(stream: { dict: unknown; contents: Uint8Array }): Uint8Array {
  try {
    return decodePDFRawStream(stream as never).decode();
  } catch {
    return stream.contents;
  }
}

function decodeAsciiHex(hex: string): string {
  let out = '';
  for (let index = 0; index + 1 < hex.length; index += 2) {
    out += String.fromCharCode(Number.parseInt(hex.slice(index, index + 2), 16));
  }
  return out;
}

export async function readPageMarkers(bytes: Uint8Array): Promise<string[]> {
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  const markers: string[] = [];

  for (const page of document.getPages()) {
    const contents = page.node.Contents();
    const resolved = contents ? document.context.lookup(contents) : undefined;
    const items: unknown[] =
      resolved && 'asArray' in resolved && typeof resolved.asArray === 'function'
        ? resolved.asArray()
        : resolved
          ? [resolved]
          : [];

    let text = '';
    for (const item of items) {
      const stream = document.context.lookup(item as never);
      if (!stream || !('contents' in stream)) {
        continue;
      }
      const raw = decodeStreamBytes(stream as unknown as { dict: unknown; contents: Uint8Array });
      let decoded = '';
      for (const byte of raw) {
        decoded += String.fromCharCode(byte);
      }
      text += decoded;
    }

    const hexMatches = [...text.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)];
    const literalMatches = [...text.matchAll(/\(([^)]*)\)\s*Tj/g)];
    const found = [
      ...hexMatches.map((match) => decodeAsciiHex(match[1] ?? '')),
      ...literalMatches.map((match) => match[1] ?? ''),
    ];
    markers.push(found.join('|'));
  }

  return markers;
}

export async function pageSizes(
  bytes: Uint8Array,
): Promise<{ width: number; height: number; rotation: number }[]> {
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  return document.getPages().map((page) => {
    const { width, height } = page.getSize();
    return { width, height, rotation: page.getRotation().angle };
  });
}

export async function withInitialRotation(angle: number): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const page = document.addPage([200, 300]);
  page.setRotation(degrees(angle));
  page.drawText('MARKER-ROT', { x: 20, y: 200, size: 18, font });
  return new Uint8Array(await document.save());
}
