import { mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { imagesToPdf } from '@flipfile/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { addPaths, clearRegistryForTests, readPreview, removeFile } from '../src/main/registry';

const PNG_1X1 = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

let dir = '';

async function makePdfFile(name: string, pages: number): Promise<string> {
  const bytes = await imagesToPdf(
    Array.from({ length: pages }, () => ({ bytes: PNG_1X1, format: 'png' as const })),
  );
  if (!bytes.ok) throw new Error('fixture gagal');
  const path = join(dir, name);
  await writeFile(path, bytes.value);
  return path;
}

beforeEach(async () => {
  clearRegistryForTests();
  dir = await mkdtemp(join(tmpdir(), 'flipfile-registry-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('registry file desktop', () => {
  it('mendaftarkan gambar dari signature dan melaporkan ukuran', async () => {
    const png = join(dir, 'gambar.png');
    await writeFile(png, PNG_1X1);

    const result = await addPaths([png]);
    expect(result.rejected).toEqual([]);
    expect(result.added).toHaveLength(1);
    expect(result.added[0]).toMatchObject({
      name: 'gambar.png',
      kind: 'png',
      sizeBytes: PNG_1X1.length,
    });
    expect(result.added[0]?.id).toMatch(/^f\d+$/);
  });

  it('menolak file yang melebihi batas 250 MB tanpa membacanya', async () => {
    const huge = join(dir, 'raksasa.png');
    await writeFile(huge, PNG_1X1);
    await truncate(huge, 250 * 1024 * 1024 + 1);

    const result = await addPaths([huge]);
    expect(result.added).toEqual([]);
    expect(result.rejected).toEqual([{ name: 'raksasa.png', reason: 'LIMIT' }]);
  });

  it('membaca jumlah halaman PDF dan menolak PDF terkunci serta file rusak', async () => {
    const pdf = await makePdfFile('tiga.pdf', 3);
    const locked = join(dir, 'locked.pdf');
    await writeFile(
      locked,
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
    const corrupt = join(dir, 'rusak.png');
    await writeFile(corrupt, 'bukan gambar');

    const result = await addPaths([pdf, locked, corrupt]);
    expect(result.added).toHaveLength(1);
    expect(result.added[0]).toMatchObject({ kind: 'pdf', pageCount: 3 });
    expect(result.rejected).toEqual(
      expect.arrayContaining([
        { name: 'locked.pdf', reason: 'LOCKED' },
        { name: 'rusak.png', reason: 'UNSUPPORTED' },
      ]),
    );
  });

  it('menolak duplikat dan file yang tidak ada', async () => {
    const png = join(dir, 'a.png');
    await writeFile(png, PNG_1X1);

    await addPaths([png]);
    const second = await addPaths([png, join(dir, 'hilang.png')]);
    expect(second.added).toEqual([]);
    expect(second.rejected).toEqual(
      expect.arrayContaining([
        { name: 'a.png', reason: 'DUPLICATE' },
        { name: 'hilang.png', reason: 'NO_ACCESS' },
      ]),
    );
  });

  it('membuat data URL pratinjau untuk gambar dan menolak PDF', async () => {
    const png = join(dir, 'p.png');
    await writeFile(png, PNG_1X1);
    const pdf = await makePdfFile('d.pdf', 1);

    const { added } = await addPaths([png, pdf]);
    const imageId = added[0]?.id ?? '';
    const pdfId = added[1]?.id ?? '';

    const preview = await readPreview(imageId);
    expect(preview.ok).toBe(true);
    if (preview.ok) {
      expect(preview.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    }
    expect(await readPreview(pdfId)).toEqual({ ok: false, code: 'UNSUPPORTED' });
    expect(await readPreview('tidak-ada')).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });

  it('menghapus file dari registry', async () => {
    const png = join(dir, 'hapus.png');
    await writeFile(png, PNG_1X1);
    const { added } = await addPaths([png]);
    const id = added[0]?.id ?? '';

    expect(await removeFile(id)).toEqual({ removed: true });
    expect(await removeFile(id)).toEqual({ removed: false });
    expect(await readPreview(id)).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });
});
