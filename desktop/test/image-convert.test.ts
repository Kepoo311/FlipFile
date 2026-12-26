import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { convertImage, readImageInfo, targetDimensions } from '../src/main/image/convert';

async function transparentPng(width: number, height: number): Promise<Uint8Array> {
  const buffer = await sharp({
    create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer();
  return new Uint8Array(buffer);
}

async function solidPng(
  width: number,
  height: number,
  color: { r: number; g: number; b: number },
): Promise<Uint8Array> {
  const buffer = await sharp({
    create: { width, height, channels: 4, background: { ...color, alpha: 1 } },
  })
    .png()
    .toBuffer();
  return new Uint8Array(buffer);
}

async function pixelAt(bytes: Uint8Array, x: number, y: number): Promise<{ r: number; g: number; b: number; a: number }> {
  const { data, info } = await sharp(Buffer.from(bytes)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return {
    r: data[offset] ?? 0,
    g: data[offset + 1] ?? 0,
    b: data[offset + 2] ?? 0,
    a: data[offset + 3] ?? 0,
  };
}

describe('convertImage · rotasi (fitur #5)', () => {
  it('tanpa rotation menghasilkan dimensi sama seperti sebelumnya', async () => {
    const source = await solidPng(40, 20, { r: 10, g: 20, b: 30 });
    const result = await convertImage(source, { format: 'png' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect([result.value.width, result.value.height]).toEqual([40, 20]);
  });

  it('rotation 90 dan 270 menukar lebar/tinggi', async () => {
    const source = await solidPng(40, 20, { r: 10, g: 20, b: 30 });
    const rotated = await convertImage(source, { format: 'png', rotation: 90 });
    expect(rotated.ok).toBe(true);
    if (rotated.ok) expect([rotated.value.width, rotated.value.height]).toEqual([20, 40]);

    const other = await convertImage(source, { format: 'png', rotation: 270 });
    expect(other.ok).toBe(true);
    if (other.ok) expect([other.value.width, other.value.height]).toEqual([20, 40]);

    const half = await convertImage(source, { format: 'png', rotation: 180 });
    expect(half.ok).toBe(true);
    if (half.ok) expect([half.value.width, half.value.height]).toEqual([40, 20]);
  });

  it('rotasi diterapkan sebelum resize persen', async () => {
    const source = await solidPng(40, 20, { r: 10, g: 20, b: 30 });
    const result = await convertImage(source, {
      format: 'png',
      rotation: 90,
      resize: { mode: 'percent', value: 50 },
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect([result.value.width, result.value.height]).toEqual([10, 20]);
  });
});

describe('convertImage (C5/C6)', () => {
  it('mengonversi PNG transparan ke JPEG dengan latar putih default', async () => {
    const source = await transparentPng(20, 10);
    const result = await convertImage(source, { format: 'jpeg' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.format).toBe('jpeg');
    expect(result.value.extension).toBe('jpg');
    expect(result.value.mime).toBe('image/jpeg');
    expect(result.value.width).toBe(20);
    expect(result.value.height).toBe(10);

    const meta = await sharp(Buffer.from(result.value.bytes)).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.hasAlpha).toBe(false);
    const pixel = await pixelAt(result.value.bytes, 5, 5);
    expect(pixel.r).toBeGreaterThan(240);
    expect(pixel.g).toBeGreaterThan(240);
    expect(pixel.b).toBeGreaterThan(240);
  });

  it('memakai warna latar khusus saat mengonversi alfa ke JPEG', async () => {
    const source = await transparentPng(8, 8);
    const result = await convertImage(source, { format: 'jpeg', background: '#FF0000' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const pixel = await pixelAt(result.value.bytes, 4, 4);
    expect(pixel.r).toBeGreaterThan(200);
    expect(pixel.g).toBeLessThan(60);
    expect(pixel.b).toBeLessThan(60);
  });

  it('mempertahankan alfa pada PNG dan WebP', async () => {
    const source = await transparentPng(10, 10);

    const png = await convertImage(source, { format: 'png' });
    expect(png.ok).toBe(true);
    if (png.ok) {
      const meta = await sharp(Buffer.from(png.value.bytes)).metadata();
      expect(meta.format).toBe('png');
      expect(meta.hasAlpha).toBe(true);
      expect((await pixelAt(png.value.bytes, 1, 1)).a).toBe(0);
    }

    const webp = await convertImage(source, { format: 'webp' });
    expect(webp.ok).toBe(true);
    if (webp.ok) {
      const meta = await sharp(Buffer.from(webp.value.bytes)).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.hasAlpha).toBe(true);
    }
  });

  it('mendukung semua arah PNG/JPEG/WebP', async () => {
    const png = await solidPng(12, 6, { r: 30, g: 90, b: 200 });
    const toJpeg = await convertImage(png, { format: 'jpeg', compression: { mode: 'quality', quality: 92 } });
    expect(toJpeg.ok).toBe(true);
    if (!toJpeg.ok) return;

    const toWebp = await convertImage(toJpeg.value.bytes, { format: 'webp' });
    expect(toWebp.ok).toBe(true);
    if (!toWebp.ok) return;

    const backToPng = await convertImage(toWebp.value.bytes, { format: 'png' });
    expect(backToPng.ok).toBe(true);
    if (!backToPng.ok) return;

    const meta = await sharp(Buffer.from(backToPng.value.bytes)).metadata();
    expect(meta.format).toBe('png');
    expect(meta.width).toBe(12);
    expect(meta.height).toBe(6);
  });

  it('menerapkan orientasi EXIF sebelum menghitung dimensi dan resize', async () => {
    const landscape = await sharp({
      create: { width: 40, height: 20, channels: 3, background: { r: 200, g: 20, b: 20 } },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const info = await readImageInfo(new Uint8Array(landscape));
    expect(info?.orientation).toBe(6);

    const result = await convertImage(new Uint8Array(landscape), { format: 'png' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.width).toBe(20);
    expect(result.value.height).toBe(40);
  });

  it('menghitung preset resize dari dimensi setelah orientasi', async () => {
    const source = await solidPng(100, 50, { r: 10, g: 10, b: 10 });

    const half = await convertImage(source, { format: 'png', resize: { mode: 'percent', value: 50 } });
    expect(half.ok).toBe(true);
    if (half.ok) {
      expect([half.value.width, half.value.height]).toEqual([50, 25]);
    }

    const p1080 = await convertImage(
      await solidPng(3840, 2160, { r: 10, g: 10, b: 10 }),
      { format: 'jpeg', resize: { mode: '1080p' } },
    );
    expect(p1080.ok).toBe(true);
    if (p1080.ok) {
      expect([p1080.value.width, p1080.value.height]).toEqual([1920, 1080]);
    }

    const portrait = await convertImage(
      await solidPng(1080, 3840, { r: 10, g: 10, b: 10 }),
      { format: 'jpeg', resize: { mode: '1080p' } },
    );
    expect(portrait.ok).toBe(true);
    if (portrait.ok) {
      expect([portrait.value.width, portrait.value.height]).toEqual([540, 1920]);
    }
  });

  it('tidak memperbesar gambar kecil pada preset 1080p', async () => {
    const source = await solidPng(320, 240, { r: 5, g: 5, b: 5 });
    const result = await convertImage(source, { format: 'png', resize: { mode: '1080p' } });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect([result.value.width, result.value.height]).toEqual([320, 240]);
    }
  });

  it('menerapkan resize kustom dengan rasio terkunci maupun lepas', async () => {
    const source = await solidPng(200, 100, { r: 0, g: 0, b: 0 });

    const locked = await convertImage(source, {
      format: 'png',
      resize: { mode: 'custom', width: 50, height: 50, lockRatio: true },
    });
    expect(locked.ok).toBe(true);
    if (locked.ok) {
      expect([locked.value.width, locked.value.height]).toEqual([50, 50]);
    }

    const free = await convertImage(source, {
      format: 'png',
      resize: { mode: 'custom', width: 30, height: 90, lockRatio: false },
    });
    expect(free.ok).toBe(true);
    if (free.ok) {
      expect([free.value.width, free.value.height]).toEqual([30, 90]);
    }
  });

  it('mencapai target ukuran JPEG dan melaporkan TARGET_UNMET bila mustahil', async () => {
    const noisy = await sharp({
      create: { width: 300, height: 300, channels: 3, background: { r: 120, g: 60, b: 200 } },
    })
      .jpeg({ quality: 100 })
      .toBuffer();

    const reachable = await convertImage(new Uint8Array(noisy), {
      format: 'jpeg',
      compression: { mode: 'target', maxBytes: 20_000 },
    });
    expect(reachable.ok).toBe(true);
    if (reachable.ok) {
      expect(reachable.value.bytes.length).toBeLessThanOrEqual(20_000);
    }

    const impossible = await convertImage(new Uint8Array(noisy), {
      format: 'jpeg',
      compression: { mode: 'target', maxBytes: 200 },
    });
    expect(impossible).toEqual({ ok: false, code: 'TARGET_UNMET' });
  });

  it('menolak target mustahil untuk PNG lossless', async () => {
    const source = await solidPng(600, 600, { r: 12, g: 200, b: 100 });
    const result = await convertImage(source, {
      format: 'png',
      compression: { mode: 'target', maxBytes: 50 },
    });
    expect(result).toEqual({ ok: false, code: 'TARGET_UNMET' });
  });

  it('menolak bytes rusak dan opsi tidak valid', async () => {
    expect(await convertImage(new Uint8Array([1, 2, 3]), { format: 'png' })).toEqual({
      ok: false,
      code: 'CORRUPT',
    });
    expect(await convertImage(await transparentPng(4, 4), { format: 'gif' })).toEqual({
      ok: false,
      code: 'UNSUPPORTED',
    });
    expect(
      await convertImage(await transparentPng(4, 4), {
        format: 'png',
        resize: { mode: 'custom', width: 0, height: 0, lockRatio: false },
      }),
    ).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });

  it('membaca info gambar termasuk alfa dan format', async () => {
    const info = await readImageInfo(await transparentPng(16, 9));
    expect(info).toMatchObject({ width: 16, height: 9, format: 'png', hasAlpha: true });
    expect(await readImageInfo(new Uint8Array([0, 1, 2]))).toBeNull();
  });
});

describe('targetDimensions', () => {
  it('membulatkan ke piksel terdekat dan minimal 1', () => {
    expect(targetDimensions({ mode: 'percent', value: 50 }, 3, 3)).toEqual({ width: 2, height: 2 });
    expect(targetDimensions({ mode: 'percent', value: 50 }, 1, 1)).toEqual({ width: 1, height: 1 });
    expect(targetDimensions(undefined, 7, 9)).toEqual({ width: 7, height: 9 });
  });
});
