import type { FileKind } from '@flipfile/shared';

import { mobileRegistry, pickFiles } from './file-picker';
import { HOME_MIME_TYPES } from './home-suggest';
import type { RejectedFile } from './file-registry';

const ALL_KINDS: readonly FileKind[] = ['png', 'jpeg', 'webp', 'pdf'];

export type HomePickOutcome =
  | { status: 'canceled' }
  | { status: 'error'; reason: RejectedFile['reason'] }
  | { status: 'picked'; added: { name: string; kind: FileKind }[]; rejected: RejectedFile[] };

/**
 * Beranda Android: pilih gambar/PDF lalu masukkan ke registry agar bisa
 * dibawa ke alat yang disarankan. File lama di registry dikosongkan lebih
 * dulu supaya tidak bentrok DUPLICATE dengan pilihan sebelumnya.
 */
export async function pickForHome(): Promise<HomePickOutcome> {
  const picked = await pickFiles(HOME_MIME_TYPES, true);
  if (!picked.ok) {
    return { status: 'error', reason: picked.reason };
  }
  if (picked.canceled) {
    return { status: 'canceled' };
  }
  mobileRegistry.clear();
  const result = await mobileRegistry.ingest(picked.assets, ALL_KINDS, true);
  return {
    status: 'picked',
    added: result.added.map((item) => ({ name: item.name, kind: item.kind })),
    rejected: result.rejected,
  };
}

export { suggestionFor } from './home-suggest';
