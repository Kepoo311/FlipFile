import { suggestToolsFor, type FileKind, type ToolSuggestion } from '@flipfile/shared';

import type { RejectedFile } from './file-registry';

export const HOME_MIME_TYPES: readonly string[] = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
];

/** Saran alat untuk file yang baru dipilih di Beranda (modul murni, tanpa Expo). */
export function suggestionFor(
  added: readonly { name: string; kind: FileKind }[],
  rejected: readonly RejectedFile[] = [],
): ToolSuggestion {
  const inputs = [
    ...added.map((item) => ({ name: item.name, kind: item.kind as FileKind | null })),
    ...rejected.map((item) => ({ name: item.name, kind: null })),
  ];
  return suggestToolsFor(inputs);
}
