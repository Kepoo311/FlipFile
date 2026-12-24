import { describe, expect, it } from 'vitest';

import { detectKind, hasPdfHeader, isWebp } from '../src/utils/signatures';

function bytes(...values: number[]): Uint8Array {
  return new Uint8Array(values);
}

function ascii(value: string): Uint8Array {
  const out = new Uint8Array(value.length);
  for (let index = 0; index < value.length; index += 1) out[index] = value.charCodeAt(index);
  return out;
}

describe('detectKind', () => {
  it('mendeteksi jenis dari signature, bukan ekstensi', () => {
    expect(detectKind(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('png');
    expect(detectKind(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('jpeg');
    expect(detectKind(ascii('RIFF\x00\x00\x00\x00WEBPVP8 '))).toBe('webp');
    expect(detectKind(ascii('%PDF-1.7\n'))).toBe('pdf');
    expect(detectKind(ascii('bukan file'))).toBeNull();
    expect(detectKind(new Uint8Array())).toBeNull();
  });

  it('mendeteksi header PDF yang tidak berada di awal berkas', () => {
    expect(hasPdfHeader(ascii('xx%PDF-1.4 body'))).toBe(true);
    expect(hasPdfHeader(ascii('xx'.repeat(600) + '%PDF-1.4'))).toBe(false);
  });

  it('menolak RIFF yang bukan WebP', () => {
    expect(isWebp(ascii('RIFF\x00\x00\x00\x00WAVEfmt '))).toBe(false);
    expect(isWebp(ascii('RIFF'))).toBe(false);
  });
});
