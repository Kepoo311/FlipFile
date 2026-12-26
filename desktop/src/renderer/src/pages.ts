import { parsePageRange, type PageRef } from '@flipfile/shared';

import { ERROR_TEXT } from './errors';

export type PageCandidate = PageRef & { deleted: boolean };

export type PageSelection = { ok: true; pages: PageRef[] } | { ok: false; message: string };

export function resolvePageSelection(
  input: string,
  entries: readonly PageCandidate[],
): PageSelection {
  const available = entries.filter((entry) => !entry.deleted);
  const trimmed = input.trim();

  if (trimmed.length === 0) {
    if (available.length === 0) {
      return { ok: false, message: 'Tidak ada halaman yang tersedia.' };
    }
    return { ok: true, pages: available.map((entry) => ({ fileId: entry.fileId, page: entry.page })) };
  }

  const maxPage = entries.reduce((max, entry) => Math.max(max, entry.page), 0);
  const parsed = parsePageRange(trimmed, maxPage);
  if (!parsed.ok) {
    return { ok: false, message: ERROR_TEXT['BAD_RANGE'] ?? 'Rentang halaman tidak valid.' };
  }

  const pages: PageRef[] = [];
  for (const page of parsed.value) {
    const match = available.find((entry) => entry.page === page);
    if (!match) {
      return {
        ok: false,
        message: `Halaman ${page} sudah dihapus. Batalkan hapus atau ubah rentang.`,
      };
    }
    pages.push({ fileId: match.fileId, page: match.page });
  }

  return { ok: true, pages };
}

/** Peta rotasi per nomor halaman asli dari entri grid (halaman terhapus diabaikan). */
export function pageRotationMap(
  entries: readonly (PageRef & { rotation?: number; deleted?: boolean })[],
): Record<number, number> {
  const map: Record<number, number> = {};
  for (const entry of entries) {
    if (entry.deleted) continue;
    const rotation = ((entry.rotation ?? 0) % 360 + 360) % 360;
    if (rotation !== 0) map[entry.page] = rotation;
  }
  return map;
}
