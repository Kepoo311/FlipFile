import { createHash } from 'node:crypto';
import { constants, rmSync } from 'node:fs';
import { copyFile, mkdtemp, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { app } from 'electron';
import { sanitizeBaseName, type ErrorCode, type Result } from '@flipfile/shared';

export type StoredOutput = {
  id: string;
  name: string;
  mime: string;
  sizeBytes: number;
  originalName?: string;
  originalSizeBytes?: number;
  quality?: number;
  /** Lokasi file temp (bukan byte di RAM, F-10). */
  filePath: string;
  /** Generasi saat output dibuat; reset menaikkan generasi. */
  generation: number;
};

export type OutputItem = Omit<StoredOutput, 'filePath' | 'generation'>;
export type SavedFile = { name: string; path: string; sizeBytes: number };
export type SaveSummary = {
  saved: SavedFile[];
  failed: { name: string; code: ErrorCode }[];
  canceled: boolean;
  directory: string | null;
};

/** Hasil `storeOutput`: item siap pakai atau kode kegagalan per file. */
export type StoreResult =
  | { ok: true; item: OutputItem }
  | { ok: false; code: ErrorCode };

export const MAX_TOTAL_OUTPUT_BYTES = 400 * 1024 * 1024;

const PREFIX_BASE = 'flipfile-out-';

let outputs = new Map<string, StoredOutput>();
let sequence = 0;
let generation = 0;
/** Byte yang sudah dipesan (termasuk yang sedang ditulis) untuk kuota. */
let reservedBytes = 0;
let tempRoot: string | null = null;
let tempPrefix = PREFIX_BASE;

/** Prefix unik per userData: build dev dan paket tidak saling hapus folder temp. */
function userDataTag(): string {
  try {
    const dir = app.getPath('userData');
    return createHash('sha1').update(dir).digest('hex').slice(0, 8);
  } catch {
    return 'local';
  }
}

export function outputTempPrefix(): string {
  if (tempPrefix === PREFIX_BASE) {
    tempPrefix = `${PREFIX_BASE}${userDataTag()}-`;
  }
  return tempPrefix;
}

function baseTempDir(): string {
  try {
    return app.getPath('temp');
  } catch {
    // di luar Electron (mis. unit test): pakai temp OS
    return tmpdir();
  }
}

/**
 * Bersihkan folder temp milik prefix ini (sisa crash). Dipanggil saat start;
 * single-instance lock menjamin tidak ada instance lain yang masih memakai.
 */
export async function cleanupStaleOutputs(): Promise<void> {
  const base = baseTempDir();
  const prefix = outputTempPrefix();
  let entries: string[];
  try {
    entries = await readdir(base);
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.startsWith(prefix)) continue;
    try {
      await rm(join(base, entry), { recursive: true, force: true });
    } catch {
      // abaikan: sisa yang masih terkunci akan dicoba lagi pada start berikutnya
    }
  }
}

async function ensureTempRoot(): Promise<string> {
  if (tempRoot) return tempRoot;
  const base = baseTempDir();
  const created = await mkdtemp(join(base, outputTempPrefix()));
  tempRoot = created;
  return created;
}

/** Bersihkan folder temp saat keluar (sinkron, dipanggil di `will-quit`). */
export function cleanupOutputsSync(): void {
  const dir = tempRoot;
  tempRoot = null;
  if (!dir) return;
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // sisa dibersihkan saat start berikutnya
  }
}

/** Hapus file temp + metadata semua output dan buka generasi baru. */
export function resetOutputs(): void {
  generation += 1;
  outputs = new Map();
  sequence = 0;
  reservedBytes = 0;
  // File temp lama dihapus langsung; job yang masih berjalan memakai
  // generasi lama dan hasilnya akan ditolak saat storeOutput.
  const dir = tempRoot;
  if (dir) {
    void rm(dir, { recursive: true, force: true }).catch(() => undefined);
    tempRoot = null;
  }
}

export function storedBytes(): number {
  return reservedBytes;
}

export function canStore(bytes: number): boolean {
  return reservedBytes + bytes <= MAX_TOTAL_OUTPUT_BYTES;
}

function toPublic(item: StoredOutput): OutputItem {
  return {
    id: item.id,
    name: item.name,
    mime: item.mime,
    sizeBytes: item.sizeBytes,
    ...(item.originalName === undefined ? {} : { originalName: item.originalName }),
    ...(item.originalSizeBytes === undefined
      ? {}
      : { originalSizeBytes: item.originalSizeBytes }),
    ...(item.quality === undefined ? {} : { quality: item.quality }),
  };
}

function errorCode(error: unknown): ErrorCode {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  if (code === 'ENOSPC') return 'NO_SPACE';
  if (code === 'EACCES' || code === 'EPERM' || code === 'ENOENT') return 'SAVE_FAILED';
  return 'SAVE_FAILED';
}

/**
 * Tulis output ke file temp (bukan RAM). Kuota 400 MB dicek SEBELUM menulis
 * dan dikembalikan bila tulis gagal. Nama file memakai ID acak (bukan nama
 * output). Hasil dari generasi lama (reset di tengah job) dihapus & ditolak.
 */
export async function storeOutput(
  input: { name: string; mime: string; bytes: Uint8Array } & Partial<
    Pick<StoredOutput, 'originalName' | 'originalSizeBytes' | 'quality'>
  >,
): Promise<StoreResult> {
  const safeName = sanitizeOutputName(input.name);
  if (!safeName) {
    return { ok: false, code: 'INVALID_INPUT' };
  }
  const size = input.bytes.length;
  if (!canStore(size)) {
    return { ok: false, code: 'LIMIT' };
  }
  const startedGeneration = generation;
  reservedBytes += size;
  let filePath: string | null = null;
  let partPath: string | null = null;
  try {
    const dir = await ensureTempRoot();
    if (startedGeneration !== generation) {
      // resetOutputs() terjadi saat menulis: jangan masukkan ke daftar.
      // reservedBytes sudah di-nol-kan oleh reset; jangan dikurangi lagi.
      return { ok: false, code: 'SAVE_FAILED' };
    }
    sequence += 1;
    const id = `o${generation}-${sequence}`;
    filePath = join(dir, `${id}.bin`);
    partPath = `${filePath}.part`;
    await writeFile(partPath, input.bytes, { flag: 'wx' });
    await rename(partPath, filePath);
    partPath = null;
    if (startedGeneration !== generation) {
      // Reset terjadi saat menulis: hapus file dan jangan masukkan ke daftar.
      await rm(filePath, { force: true }).catch(() => undefined);
      return { ok: false, code: 'SAVE_FAILED' };
    }
    const item: StoredOutput = {
      id,
      name: safeName,
      mime: input.mime,
      sizeBytes: size,
      ...(input.originalName === undefined ? {} : { originalName: input.originalName }),
      ...(input.originalSizeBytes === undefined
        ? {}
        : { originalSizeBytes: input.originalSizeBytes }),
      ...(input.quality === undefined ? {} : { quality: input.quality }),
      filePath,
      generation: startedGeneration,
    };
    outputs.set(id, item);
    return { ok: true, item: toPublic(item) };
  } catch (error) {
    if (startedGeneration === generation) reservedBytes -= size;
    // Jangan tinggalkan .part (atau file yang sudah di-rename) saat gagal.
    if (partPath) await rm(partPath, { force: true }).catch(() => undefined);
    if (filePath) await rm(filePath, { force: true }).catch(() => undefined);
    return { ok: false, code: errorCode(error) };
  }
}

export function getOutput(id: string): StoredOutput | undefined {
  return outputs.get(id);
}

export function listOutputs(): OutputItem[] {
  return [...outputs.values()].map(toPublic);
}

/**
 * Nama keluaran selalu satu segmen berkas yang aman: buang pemisah jalur,
 * karakter kontrol, dan nama perangkat Windows (F-05). `../`, nama absolut,
 * backslash dan NUL tidak pernah sampai ke `join(directory, name)`.
 */
export function sanitizeOutputName(raw: string): string | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 255) return null;
  const lastSegment = raw.split(/[\\/]/).pop() ?? '';
  if (lastSegment.length === 0) return null;
  const cleaned = sanitizeBaseName(lastSegment);
  if (cleaned.length === 0 || cleaned === '.' || cleaned === '..') return null;
  return cleaned;
}

const RENDERED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

/**
 * Validasi keluaran render dari renderer sebelum disimpan (F-05).
 * Mengembalikan nama tersanitasi atau null bila nama/mime tidak sah.
 */
export function validateRenderedOutput(name: unknown, mime: unknown): string | null {
  if (typeof mime !== 'string' || !RENDERED_MIME.has(mime)) return null;
  if (typeof name !== 'string') return null;
  return sanitizeOutputName(name);
}

function splitName(name: string): { base: string; extension: string } {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return { base: name || 'hasil', extension: '' };
  return { base: name.slice(0, dot), extension: name.slice(dot + 1) };
}

function candidateName(name: string, attempt: number): string {
  if (attempt === 1) return name;
  const { base, extension } = splitName(name);
  return extension ? `${base} (${attempt}).${extension}` : `${base} (${attempt})`;
}

/**
 * Salin file temp ke folder tujuan tanpa menimpa (`COPYFILE_EXCL`). Bila nama
 * sudah dipakai, coba sufiks ` (2)` dst. Nama selalu lewat sanitasi F-05.
 */
export async function saveOutputs(
  outputIds: readonly string[],
  directory: string,
): Promise<Result<SaveSummary>> {
  const items = outputIds
    .map((id) => outputs.get(id))
    .filter((item): item is StoredOutput => item !== undefined);
  if (items.length === 0) {
    return { ok: false, code: 'INVALID_INPUT' };
  }

  let existing: string[];
  try {
    existing = await readdir(directory);
  } catch {
    return { ok: false, code: 'NO_ACCESS' };
  }

  const taken = new Set(existing.map((name) => name.toLowerCase()));
  const saved: SavedFile[] = [];
  const failed: { name: string; code: ErrorCode }[] = [];

  for (const item of items) {
    let written = false;

    for (let attempt = 1; attempt <= 50 && !written; attempt += 1) {
      const candidate = sanitizeOutputName(candidateName(item.name, attempt));
      if (!candidate) {
        break;
      }
      if (taken.has(candidate.toLowerCase())) {
        continue;
      }

      const destination = join(directory, candidate);
      try {
        await copyFile(item.filePath, destination, constants.COPYFILE_EXCL);
        taken.add(candidate.toLowerCase());
        saved.push({ name: candidate, path: destination, sizeBytes: item.sizeBytes });
        written = true;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === 'EEXIST') {
          taken.add(candidate.toLowerCase());
          continue;
        }
        failed.push({
          name: item.name,
          code: code === 'ENOSPC' ? 'NO_SPACE' : 'SAVE_FAILED',
        });
        break;
      }
    }

    if (!written && !failed.some((entry) => entry.name === item.name)) {
      failed.push({ name: item.name, code: 'SAVE_FAILED' });
    }
  }

  return { ok: true, value: { saved, failed, canceled: false, directory } };
}
