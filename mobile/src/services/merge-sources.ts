import type { ErrorCode } from '@flipfile/shared';

export type MergeEntry = { item: { id: string; name: string }; cacheUri: string };

export type MergeFailure = { fileId?: string; name: string; code: ErrorCode };

export type MergeSourceResult =
  | { ok: true; sources: Record<string, Uint8Array>; failures: [] }
  | { ok: false; sources: Record<string, Uint8Array>; failures: MergeFailure[] };

/**
 * Baca semua sumber Gabung PDF dari cache (F-04). File yang gagal dibaca
 * dilaporkan per file sebagai `NO_ACCESS` — tidak pernah dilewati diam-diam
 * sehingga halaman tidak hilang dari hasil tanpa pemberitahuan.
 */
export async function collectMergeSources(
  entries: readonly MergeEntry[],
  read: (uri: string) => Promise<Uint8Array>,
): Promise<MergeSourceResult> {
  const sources: Record<string, Uint8Array> = {};
  const failures: MergeFailure[] = [];

  for (const entry of entries) {
    try {
      sources[entry.item.id] = await read(entry.cacheUri);
    } catch {
      failures.push({ fileId: entry.item.id, name: entry.item.name, code: 'NO_ACCESS' });
    }
  }

  if (failures.length > 0) {
    return { ok: false, sources, failures };
  }
  return { ok: true, sources, failures: [] };
}
