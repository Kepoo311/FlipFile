import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';

import {
  createFileRegistry,
  type FileAccessAdapter,
  type PickResult,
  type RejectReason,
} from './file-registry';

function isCacheUri(uri: string): boolean {
  const cacheBase = Paths.cache.uri.replace(/\/+$/, '');
  return uri.startsWith(`${cacheBase}/`);
}

function safeRemove(uri: string): void {
  if (!isCacheUri(uri)) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Ignore cleanup errors for cache entries already removed by the OS.
  }
}

const expoFileAdapter: FileAccessAdapter = {
  exists(uri: string): boolean {
    try {
      return new File(uri).exists;
    } catch {
      return false;
    }
  },
  sizeBytes(uri: string): number | null {
    try {
      const size = new File(uri).size;
      return typeof size === 'number' && Number.isFinite(size) ? size : null;
    } catch {
      return null;
    }
  },
  async readHead(uri: string, maxBytes: number): Promise<Uint8Array> {
    const file = new File(uri);
    const bytes = new Uint8Array(await file.bytes());
    return bytes.subarray(0, Math.min(maxBytes, bytes.length));
  },
  async readAll(uri: string): Promise<Uint8Array> {
    return new Uint8Array(await new File(uri).bytes());
  },
  remove: safeRemove,
};

export const mobileRegistry = createFileRegistry(expoFileAdapter);

export type PickError = { ok: false; reason: RejectReason; detail: string };
export type PickOutcome = PickResult & { ok: true } | PickError;

export async function pickFiles(
  mimeTypes: readonly string[],
  multiple: boolean,
): Promise<PickOutcome> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: mimeTypes.length === 1 ? (mimeTypes[0] as string) : [...mimeTypes],
      multiple,
      copyToCacheDirectory: true,
    });
    if (result.canceled) {
      return { ok: true, canceled: true };
    }
    return {
      ok: true,
      canceled: false,
      assets: result.assets.map((asset) => ({
        name: asset.name,
        uri: asset.uri,
        ...(typeof asset.size === 'number' ? { sizeBytes: asset.size } : {}),
      })),
    };
  } catch (error) {
    const message = String((error as Error | null)?.message ?? error);
    const lower = message.toLowerCase();
    const reason: RejectReason =
      lower.includes('permission') || lower.includes('denied') || lower.includes('security')
        ? 'NO_ACCESS'
        : lower.includes('not found') || lower.includes('no such file')
          ? 'MISSING'
          : 'NO_ACCESS';
    return { ok: false, reason, detail: message };
  }
}
