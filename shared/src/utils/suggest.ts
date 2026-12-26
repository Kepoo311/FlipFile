import type { FileKind } from '../types/file';

/** ID alat yang disarankan di Beranda; sengaja string agar shared tidak
 * mengimpor tipe platform. Nilainya sama dengan `ToolId` kedua aplikasi. */
export type SuggestedToolId =
  | 'convert'
  | 'compress'
  | 'resize'
  | 'image-to-pdf'
  | 'pdf-to-image'
  | 'merge'
  | 'split'
  | 'rotate-delete';

export type SuggestInput = { name: string; kind: FileKind | null };

export type SuggestStatus = 'empty' | 'image' | 'pdf' | 'mixed' | 'unsupported';

export type ToolSuggestion = {
  status: SuggestStatus;
  /** Alat utama (tombol disorot) atau null bila tidak ada saran. */
  primary: SuggestedToolId | null;
  /** Alat lain yang cocok, dalam urutan tampil. */
  others: SuggestedToolId[];
  /** Pesan jelas untuk campuran / tidak didukung; null bila semua cocok. */
  message: string | null;
  /** Nama file yang mendasari saran (semua file yang didukung). */
  supported: string[];
  /** Nama file yang tidak didukung. */
  unsupported: string[];
};

const IMAGE_KINDS: readonly FileKind[] = ['png', 'jpeg', 'webp'];

function isImage(kind: FileKind | null): boolean {
  return kind !== null && IMAGE_KINDS.includes(kind);
}

function isPdf(kind: FileKind | null): boolean {
  return kind === 'pdf';
}

/**
 * Tentukan saran alat di Beranda dari jenis file yang dipilih/dijatuhkan.
 * Aturan: gambar saja → alat gambar; PDF saja → alat PDF; campuran gambar+PDF
 * → tidak ada saran dan sebutkan file yang perlu dikeluarkan; file tak
 * didukung → pesan jelas. File tak didukung tidak ikut menentukan saran.
 */
export function suggestToolsFor(files: readonly SuggestInput[]): ToolSuggestion {
  if (files.length === 0) {
    return { status: 'empty', primary: null, others: [], message: null, supported: [], unsupported: [] };
  }

  const unsupported = files.filter((file) => !isImage(file.kind) && !isPdf(file.kind));
  const images = files.filter((file) => isImage(file.kind));
  const pdfs = files.filter((file) => isPdf(file.kind));
  const supported = [...images, ...pdfs].map((file) => file.name);
  const unsupportedNames = unsupported.map((file) => file.name);
  const unsupportedNote =
    unsupportedNames.length > 0
      ? `${unsupportedNames.join(', ')} — format tidak didukung. Pilih PNG, JPEG, WebP, atau PDF.`
      : null;

  if (images.length > 0 && pdfs.length > 0) {
    const pdfNames = pdfs.map((file) => file.name).join(', ');
    const imageNames = images.map((file) => file.name).join(', ');
    const message = `Campuran gambar dan PDF tidak bisa disarankan. Keluarkan ${pdfNames} (PDF) atau ${imageNames} (gambar) agar bisa memilih alat.${unsupportedNote ? ` ${unsupportedNote}` : ''}`;
    return {
      status: 'mixed',
      primary: null,
      others: [],
      message,
      supported,
      unsupported: unsupportedNames,
    };
  }

  if (images.length > 0) {
    return {
      status: 'image',
      primary: 'convert',
      others: ['compress', 'resize', 'image-to-pdf'],
      message: unsupportedNote,
      supported,
      unsupported: unsupportedNames,
    };
  }

  if (pdfs.length > 0) {
    return {
      status: 'pdf',
      primary: 'pdf-to-image',
      others: ['merge', 'split', 'rotate-delete'],
      message: unsupportedNote,
      supported,
      unsupported: unsupportedNames,
    };
  }

  return {
    status: 'unsupported',
    primary: null,
    others: [],
    message: unsupportedNote,
    supported: [],
    unsupported: unsupportedNames,
  };
}
