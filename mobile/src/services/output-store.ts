import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { err, ok, type ErrorCode, type Result } from '@flipfile/shared';

import { splitName, uniqueName } from './unique-name';

export type SaveTarget = Directory;

// Direktori tujuan pilihan pengguna disimpan selama layar alat terbuka,
// sehingga beberapa hasil bisa disimpan tanpa memilih folder berulang kali.
let activeTarget: SaveTarget | null = null;

export function currentSaveTarget(): SaveTarget | null {
  return activeTarget;
}

export function clearSaveTarget(): void {
  activeTarget = null;
}

/** Buka pemilih folder (SAF). Batal ditandai `canceled`, bukan error. */
export async function pickSaveDirectory(): Promise<Result<SaveTarget>> {
  try {
    const dir = await Directory.pickDirectoryAsync();
    activeTarget = dir;
    return ok(dir);
  } catch (error) {
    const message = String((error as Error)?.message ?? error);
    if (/cancel/i.test(message)) {
      return err('INVALID_INPUT');
    }
    return err('NO_ACCESS');
  }
}

function mimeFor(name: string): string {
  const ext = splitName(name).ext.toLowerCase();
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

/**
 * Salin hasil dari cache ke folder pilihan pengguna tanpa menimpa file lama.
 * Mengembalikan URI file tersimpan.
 */
export async function saveOutputTo(
  dir: SaveTarget,
  sourceUri: string,
  name: string,
): Promise<Result<{ uri: string; sizeBytes: number }>> {
  if (!sourceUri) return err('SAVE_FAILED');
  try {
    const source = new File(sourceUri);
    if (!source.exists) return err('SAVE_FAILED');
    let existingNames: string[] = [];
    try {
      existingNames = dir.list().map((entry) => entry.name);
    } catch {
      // direktori kosong atau tidak bisa dibaca; biarkan nama apa adanya
    }
    const target = dir.createFile(uniqueName(existingNames, name), mimeFor(name));
    try {
      target.write(new Uint8Array(await source.bytes()));
      return ok({ uri: target.uri, sizeBytes: target.size ?? 0 });
    } catch (writeError) {
      try {
        target.delete();
      } catch {
        // biarkan file parsial bila penghapusan juga gagal
      }
      throw writeError;
    }
  } catch (error) {
    const message = String((error as Error)?.message ?? error);
    const code: ErrorCode = /ENOSPC|no space|disk full/i.test(message)
      ? 'NO_SPACE'
      : /permission|EACCES|no access/i.test(message)
        ? 'NO_ACCESS'
        : 'SAVE_FAILED';
    return err(code);
  }
}

/** Buka lembar Bagikan sistem untuk satu hasil. Membuka lembar ≠ terkirim. */
export async function shareOutput(
  sourceUri: string,
  name: string,
): Promise<Result<null>> {
  if (!sourceUri) return err('SHARE_UNAVAILABLE');
  try {
    if (!(await Sharing.isAvailableAsync())) return err('SHARE_UNAVAILABLE');
    await Sharing.shareAsync(sourceUri, {
      mimeType: mimeFor(name),
      dialogTitle: name,
    });
    return ok(null);
  } catch (error) {
    const message = String((error as Error)?.message ?? error);
    if (/cancel/i.test(message)) return ok(null);
    return err('SHARE_UNAVAILABLE');
  }
}

/** Lokasi cache hasil kerja; dipakai UI untuk membedakan cache vs tersimpan. */
export function cacheOutputsUri(): string {
  return `${Paths.cache.uri.replace(/\/+$/, '')}/outputs`;
}
