import { open, readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { sanitizeBaseName, type ErrorCode, type Result } from '@flipfile/shared';

export type StoredOutput = {
  id: string;
  name: string;
  mime: string;
  sizeBytes: number;
  originalName?: string;
  originalSizeBytes?: number;
  quality?: number;
  bytes: Uint8Array;
};

export type OutputItem = Omit<StoredOutput, 'bytes'>;

export type SavedFile = { name: string; path: string; sizeBytes: number };

export type SaveSummary = {
  saved: SavedFile[];
  failed: { name: string; code: ErrorCode }[];
  canceled: boolean;
  directory: string | null;
};

export const MAX_TOTAL_OUTPUT_BYTES = 400 * 1024 * 1024;
const outputs = new Map<string, StoredOutput>();
let sequence = 0;

export function resetOutputs(): void {
  outputs.clear();
  sequence = 0;
}

export function storedBytes(): number {
  let total = 0;
  for (const item of outputs.values()) total += item.sizeBytes;
  return total;
}

export function canStore(bytes: number): boolean {
  return storedBytes() + bytes <= MAX_TOTAL_OUTPUT_BYTES;
}

export function storeOutput(
  input: { name: string; mime: string; bytes: Uint8Array } & Partial<
    Pick<StoredOutput, 'originalName' | 'originalSizeBytes' | 'quality'>
  >,
): OutputItem | null {
  if (!canStore(input.bytes.length)) {
    return null;
  }
  const safeName = sanitizeOutputName(input.name);
  if (!safeName) {
    return null;
  }
  sequence += 1;
  const item: StoredOutput = {
    id: `o${sequence}`,
    name: safeName,
    mime: input.mime,
    sizeBytes: input.bytes.length,
    ...(input.originalName === undefined ? {} : { originalName: input.originalName }),
    ...(input.originalSizeBytes === undefined
      ? {}
      : { originalSizeBytes: input.originalSizeBytes }),
    ...(input.quality === undefined ? {} : { quality: input.quality }),
    bytes: input.bytes,
  };
  outputs.set(item.id, item);
  return toPublic(item);
}

export function getOutput(id: string): StoredOutput | undefined {
  return outputs.get(id);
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
  // Ambil segmen terakhir bila ada pemisah jalur, lalu bersihkan sisa karakter.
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

async function writeExclusive(path: string, bytes: Uint8Array): Promise<void> {
  const handle = await open(path, 'wx');
  try {
    await handle.writeFile(bytes);
  } finally {
    await handle.close();
  }
}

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

      try {
        await writeExclusive(join(directory, candidate), item.bytes);
        taken.add(candidate.toLowerCase());
        saved.push({
          name: candidate,
          path: join(directory, candidate),
          sizeBytes: item.sizeBytes,
        });
        written = true;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === 'EEXIST') {
          taken.add(candidate.toLowerCase());
          continue;
        }
        failed.push({ name: item.name, code: code === 'ENOSPC' ? 'NO_SPACE' : 'SAVE_FAILED' });
        break;
      }
    }

    if (!written && !failed.some((entry) => entry.name === item.name)) {
      failed.push({ name: item.name, code: 'SAVE_FAILED' });
    }
  }

  return { ok: true, value: { saved, failed, canceled: false, directory } };
}
