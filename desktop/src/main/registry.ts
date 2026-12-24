import { open } from 'node:fs/promises';
import { readFile, stat } from 'node:fs/promises';
import { basename, resolve } from 'node:path';

import { detectKind, loadPdf, mimeForFormat, type FileItem } from '@flipfile/shared';

import type { AddResult, PreviewResult, RejectReason, RemoveResult } from '../common/api';

type Entry = { item: FileItem; path: string };

const MAX_FILE_BYTES = 250 * 1024 * 1024;
const MAX_PREVIEW_BYTES = 20 * 1024 * 1024;
const HEAD_BYTES = 32;

const entries = new Map<string, Entry>();
let sequence = 0;

async function readHead(path: string): Promise<Uint8Array> {
  const handle = await open(path, 'r');
  try {
    const buffer = new Uint8Array(HEAD_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, HEAD_BYTES, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

function reject(name: string, reason: RejectReason, rejected: AddResult['rejected']): void {
  rejected.push({ name, reason });
}

export async function addPaths(paths: readonly string[]): Promise<AddResult> {
  const added: FileItem[] = [];
  const rejected: AddResult['rejected'] = [];

  for (const raw of paths) {
    const name = basename(raw);
    try {
      const info = await stat(raw);
      if (!info.isFile()) {
        reject(name, 'UNSUPPORTED', rejected);
        continue;
      }
      if (info.size === 0) {
        reject(name, 'CORRUPT', rejected);
        continue;
      }
      if (info.size > MAX_FILE_BYTES) {
        reject(name, 'LIMIT', rejected);
        continue;
      }

      const fullPath = resolve(raw);
      const lower = fullPath.toLowerCase();
      let duplicate = false;
      for (const entry of entries.values()) {
        if (entry.path.toLowerCase() === lower) {
          duplicate = true;
          break;
        }
      }
      if (duplicate) {
        reject(name, 'DUPLICATE', rejected);
        continue;
      }

      const head = await readHead(fullPath);
      const kind = detectKind(head);
      if (!kind) {
        reject(name, 'UNSUPPORTED', rejected);
        continue;
      }

      let pageCount: number | undefined;
      if (kind === 'pdf') {
        const bytes = await readFile(fullPath);
        const loaded = await loadPdf(new Uint8Array(bytes));
        if (!loaded.ok) {
          reject(name, loaded.code === 'PDF_LOCKED' ? 'LOCKED' : 'CORRUPT', rejected);
          continue;
        }
        pageCount = loaded.value.getPageCount();
      }

      sequence += 1;
      const item: FileItem = {
        id: `f${sequence}`,
        name,
        kind,
        sizeBytes: info.size,
        ...(pageCount === undefined ? {} : { pageCount }),
      };
      entries.set(item.id, { item, path: fullPath });
      added.push(item);
    } catch {
      reject(name, 'NO_ACCESS', rejected);
    }
  }

  return { added, rejected };
}

export async function removeFile(id: string): Promise<RemoveResult> {
  return { removed: entries.delete(id) };
}

export async function readPreview(id: string): Promise<PreviewResult> {
  const entry = entries.get(id);
  if (!entry) {
    return { ok: false, code: 'INVALID_INPUT' };
  }
  if (entry.item.kind === 'pdf') {
    return { ok: false, code: 'UNSUPPORTED' };
  }
  if (entry.item.sizeBytes > MAX_PREVIEW_BYTES) {
    return { ok: false, code: 'LIMIT' };
  }

  try {
    const bytes = await readFile(entry.path);
    const mime = mimeForFormat(entry.item.kind);
    return { ok: true, dataUrl: `data:${mime};base64,${bytes.toString('base64')}` };
  } catch {
    return { ok: false, code: 'NO_ACCESS' };
  }
}

export function getEntryPath(id: string): string | undefined {
  return entries.get(id)?.path;
}

export function getEntryItem(id: string): FileItem | undefined {
  return entries.get(id)?.item;
}

export function clearRegistryForTests(): void {
  entries.clear();
  sequence = 0;
}

export function clearRegistry(): void {
  entries.clear();
}
