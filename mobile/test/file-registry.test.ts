import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';

import {
  MAX_FILE_BYTES,
  createFileRegistry,
  type FileAccessAdapter,
} from '../src/services/file-registry';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const TEXT_BYTES = new Uint8Array([0x68, 0x65, 0x6c, 0x6c, 0x6f]);

function makeMemoryAdapter(files: Map<string, Uint8Array>, overrides?: Partial<FileAccessAdapter>) {
  const removed: string[] = [];
  const adapter: FileAccessAdapter = {
    exists: (uri) => files.has(uri),
    sizeBytes: (uri) => files.get(uri)?.byteLength ?? null,
    readHead: async (uri, maxBytes) => {
      const data = files.get(uri);
      if (!data) throw new Error('ENOENT: no such file');
      return data.subarray(0, Math.min(maxBytes, data.length));
    },
    readAll: async (uri) => {
      const data = files.get(uri);
      if (!data) throw new Error('ENOENT: no such file');
      return data;
    },
    remove: (uri) => {
      removed.push(uri);
      files.delete(uri);
    },
    ...overrides,
  };
  return { adapter, removed };
}

describe('mobile file registry · urutan daftar file (F3.5)', () => {
  it('memindahkan file naik/turun dan menolak di batas', async () => {
    const files = new Map<string, Uint8Array>([
      ['file:///cache/a.png', PNG_BYTES],
      ['file:///cache/b.png', new Uint8Array([...PNG_BYTES, 1])],
      ['file:///cache/c.png', new Uint8Array([...PNG_BYTES, 2])],
    ]);
    const { adapter } = makeMemoryAdapter(files);
    const registry = createFileRegistry(adapter);
    await registry.ingest(
      [
        { name: 'a.png', uri: 'file:///cache/a.png' },
        { name: 'b.png', uri: 'file:///cache/b.png' },
        { name: 'c.png', uri: 'file:///cache/c.png' },
      ],
      ['png'],
      true,
    );
    const ids = registry.list().map((item) => item.name);
    expect(ids).toEqual(['a.png', 'b.png', 'c.png']);

    const thirdId = registry.list()[2]?.id ?? '';
    expect(registry.moveFile(thirdId, -1)).toBe(true);
    expect(registry.list().map((item) => item.name)).toEqual(['a.png', 'c.png', 'b.png']);

    const firstId = registry.list()[0]?.id ?? '';
    expect(registry.moveFile(firstId, -1)).toBe(false);
    expect(registry.moveFile('tidak-ada', 1)).toBe(false);
    expect(registry.list().map((item) => item.name)).toEqual(['a.png', 'c.png', 'b.png']);
  });

  it('memindahkan file ke indeks tujuan (seret-lepas) dan menolak indeks tidak valid', async () => {
    const files = new Map<string, Uint8Array>([
      ['file:///cache/a.png', PNG_BYTES],
      ['file:///cache/b.png', new Uint8Array([...PNG_BYTES, 1])],
      ['file:///cache/c.png', new Uint8Array([...PNG_BYTES, 2])],
      ['file:///cache/d.png', new Uint8Array([...PNG_BYTES, 3])],
    ]);
    const { adapter } = makeMemoryAdapter(files);
    const registry = createFileRegistry(adapter);
    await registry.ingest(
      [
        { name: 'a.png', uri: 'file:///cache/a.png' },
        { name: 'b.png', uri: 'file:///cache/b.png' },
        { name: 'c.png', uri: 'file:///cache/c.png' },
        { name: 'd.png', uri: 'file:///cache/d.png' },
      ],
      ['png'],
      true,
    );

    const first = registry.list()[0]?.id ?? '';
    expect(registry.moveFileTo(first, 3)).toBe(true);
    expect(registry.list().map((item) => item.name)).toEqual(['b.png', 'c.png', 'd.png', 'a.png']);

    const last = registry.list()[3]?.id ?? '';
    expect(registry.moveFileTo(last, 0)).toBe(true);
    expect(registry.list().map((item) => item.name)).toEqual(['a.png', 'b.png', 'c.png', 'd.png']);

    const same = registry.list()[1]?.id ?? '';
    expect(registry.moveFileTo(same, 1)).toBe(false);
    expect(registry.moveFileTo(same, -1)).toBe(false);
    expect(registry.moveFileTo(same, 9)).toBe(false);
    expect(registry.moveFileTo('tidak-ada', 0)).toBe(false);
    expect(registry.list().map((item) => item.name)).toEqual(['a.png', 'b.png', 'c.png', 'd.png']);
  });
});

async function makePdfBytes(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i += 1) {
    doc.addPage([100, 120]);
  }
  return doc.save();
}

describe('mobile file registry (F3.2)', () => {
  it('menerima gambar valid dan menolak duplikat serta format salah', async () => {
    const files = new Map<string, Uint8Array>([
      ['file:///cache/a.png', PNG_BYTES],
      ['file:///cache/b.png', PNG_BYTES],
      ['file:///cache/c.txt', TEXT_BYTES],
    ]);
    const { adapter, removed } = makeMemoryAdapter(files);
    const registry = createFileRegistry(adapter);

    const first = await registry.ingest(
      [{ name: 'foto.png', uri: 'file:///cache/a.png' }],
      ['png', 'jpeg', 'webp'],
      true,
    );
    expect(first.added).toHaveLength(1);
    expect(first.added[0]).toMatchObject({ name: 'foto.png', kind: 'png', sizeBytes: 10 });
    expect(first.rejected).toEqual([]);

    const second = await registry.ingest(
      [
        { name: 'foto.png', uri: 'file:///cache/b.png' },
        { name: 'palsu.png', uri: 'file:///cache/c.txt' },
      ],
      ['png', 'jpeg', 'webp'],
      true,
    );
    expect(second.added).toEqual([]);
    expect(second.rejected).toEqual([
      { name: 'foto.png', reason: 'DUPLICATE' },
      { name: 'palsu.png', reason: 'UNSUPPORTED' },
    ]);
    expect(removed).toEqual(['file:///cache/b.png', 'file:///cache/c.txt']);
  });

  it('membaca jumlah halaman PDF valid dan menolak PDF rusak', async () => {
    const validPdf = await makePdfBytes(3);
    const brokenPdf = new TextEncoder().encode('%PDF-1.7 rusak');
    const files = new Map<string, Uint8Array>([
      ['file:///cache/ok.pdf', validPdf],
      ['file:///cache/bad.pdf', brokenPdf],
    ]);
    const { adapter, removed } = makeMemoryAdapter(files);
    const registry = createFileRegistry(adapter);

    const result = await registry.ingest(
      [
        { name: 'ok.pdf', uri: 'file:///cache/ok.pdf' },
        { name: 'bad.pdf', uri: 'file:///cache/bad.pdf' },
      ],
      ['pdf'],
      true,
    );
    expect(result.added).toHaveLength(1);
    expect(result.added[0]?.pageCount).toBe(3);
    expect(result.rejected).toEqual([{ name: 'bad.pdf', reason: 'CORRUPT' }]);
    expect(removed).toEqual(['file:///cache/bad.pdf']);
  });

  it('menangani izin ditolak, file hilang, dan batas ukuran', async () => {
    const files = new Map<string, Uint8Array>([
      ['file:///cache/denied.png', PNG_BYTES],
      ['file:///cache/huge.png', PNG_BYTES],
    ]);
    const { adapter } = makeMemoryAdapter(files, {
      sizeBytes: (uri) => (uri.endsWith('huge.png') ? MAX_FILE_BYTES + 1 : PNG_BYTES.byteLength),
      readHead: async (uri) => {
        if (uri.endsWith('denied.png')) throw new Error('SecurityException: permission denied');
        return PNG_BYTES;
      },
    });
    const registry = createFileRegistry(adapter);

    const result = await registry.ingest(
      [
        { name: 'hilang.png', uri: 'file:///cache/gone.png' },
        { name: 'izin.png', uri: 'file:///cache/denied.png' },
        { name: 'besar.png', uri: 'file:///cache/huge.png' },
      ],
      ['png'],
      true,
    );
    expect(result.added).toEqual([]);
    expect(result.rejected).toEqual([
      { name: 'hilang.png', reason: 'MISSING' },
      { name: 'izin.png', reason: 'NO_ACCESS' },
      { name: 'besar.png', reason: 'LIMIT' },
    ]);
  });

  it('mengganti file lama pada mode satu file dan mendeteksi cache yang hilang', async () => {
    const files = new Map<string, Uint8Array>([
      ['file:///cache/1.png', PNG_BYTES],
      ['file:///cache/2.png', new Uint8Array([...PNG_BYTES, 1])],
    ]);
    const { adapter, removed } = makeMemoryAdapter(files);
    const registry = createFileRegistry(adapter);

    await registry.ingest([{ name: '1.png', uri: 'file:///cache/1.png' }], ['png'], false);
    await registry.ingest([{ name: '2.png', uri: 'file:///cache/2.png' }], ['png'], false);
    expect(registry.list().map((item) => item.name)).toEqual(['2.png']);
    expect(removed).toContain('file:///cache/1.png');

    files.delete('file:///cache/2.png');
    const checked = registry.verifyAll();
    expect(checked.valid).toEqual([]);
    expect(checked.missing).toEqual([{ name: '2.png', reason: 'MISSING' }]);
    expect(registry.list()).toEqual([]);
  });

  it('membersihkan cache saat hapus dan clear', async () => {
    const files = new Map<string, Uint8Array>([
      ['file:///cache/1.png', PNG_BYTES],
      ['file:///cache/2.png', new Uint8Array([...PNG_BYTES, 2])],
    ]);
    const { adapter, removed } = makeMemoryAdapter(files);
    const registry = createFileRegistry(adapter);

    const added = await registry.ingest(
      [
        { name: '1.png', uri: 'file:///cache/1.png' },
        { name: '2.png', uri: 'file:///cache/2.png' },
      ],
      ['png'],
      true,
    );
    registry.remove(added.added[0]!.id);
    expect(removed).toEqual(['file:///cache/1.png']);
    expect(registry.list()).toHaveLength(1);

    registry.clear();
    expect(removed).toEqual(['file:///cache/1.png', 'file:///cache/2.png']);
    expect(registry.list()).toEqual([]);
  });
});
