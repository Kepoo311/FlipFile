import type { FileKind } from '@flipfile/shared';

export type ToolId =
  | 'convert'
  | 'compress'
  | 'resize'
  | 'image-to-pdf'
  | 'merge'
  | 'split'
  | 'rotate-delete'
  | 'pdf-to-image';

export type Tool = {
  id: ToolId;
  label: string;
  description: string;
  accepts: readonly FileKind[];
  mimeTypes: readonly string[];
  multiple: boolean;
  actionLabel: string;
  hint: string;
};

export const IMAGE_TOOLS: readonly Tool[] = [
  {
    id: 'convert',
    label: 'Ubah Format',
    description: 'PNG, JPEG, atau WebP.',
    accepts: ['png', 'jpeg', 'webp'],
    mimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    multiple: true,
    actionLabel: 'Ubah format',
    hint: 'Pilih satu atau beberapa gambar PNG, JPEG, atau WebP.',
  },
  {
    id: 'compress',
    label: 'Kompres Gambar',
    description: 'Kualitas atau target ukuran.',
    accepts: ['png', 'jpeg', 'webp'],
    mimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    multiple: true,
    actionLabel: 'Kompres',
    hint: 'Pilih gambar yang ingin diperkecil ukurannya.',
  },
  {
    id: 'resize',
    label: 'Ubah Ukuran',
    description: 'Persen, 1080p, atau kustom.',
    accepts: ['png', 'jpeg', 'webp'],
    mimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    multiple: true,
    actionLabel: 'Ubah ukuran',
    hint: 'Pilih gambar untuk diubah dimensinya.',
  },
  {
    id: 'image-to-pdf',
    label: 'Gambar ke PDF',
    description: 'Satu dokumen dari foto.',
    accepts: ['png', 'jpeg', 'webp'],
    mimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    multiple: true,
    actionLabel: 'Buat PDF',
    hint: 'Urutan gambar menjadi urutan halaman PDF.',
  },
];

export const PDF_TOOLS: readonly Tool[] = [
  {
    id: 'merge',
    label: 'Gabung PDF',
    description: 'Susun file dan halaman.',
    accepts: ['pdf'],
    mimeTypes: ['application/pdf'],
    multiple: true,
    actionLabel: 'Gabungkan',
    hint: 'Pilih minimal dua PDF; urutan bisa disusun pada tahap berikutnya.',
  },
  {
    id: 'split',
    label: 'Pisah PDF',
    description: 'Ekstrak atau pecah per halaman.',
    accepts: ['pdf'],
    mimeTypes: ['application/pdf'],
    multiple: false,
    actionLabel: 'Pisahkan',
    hint: 'Pilih satu PDF untuk mengekstrak atau memecah halaman.',
  },
  {
    id: 'rotate-delete',
    label: 'Putar & Hapus',
    description: 'Atur orientasi halaman.',
    accepts: ['pdf'],
    mimeTypes: ['application/pdf'],
    multiple: false,
    actionLabel: 'Terapkan perubahan',
    hint: 'Pilih satu PDF untuk memutar atau menghapus halaman.',
  },
  {
    id: 'pdf-to-image',
    label: 'PDF ke Gambar',
    description: 'Ekspor halaman ke PNG/JPEG.',
    accepts: ['pdf'],
    mimeTypes: ['application/pdf'],
    multiple: false,
    actionLabel: 'Ekspor gambar',
    hint: 'Pilih satu PDF untuk diekspor ke PNG atau JPEG.',
  },
];

export const ALL_TOOLS: readonly Tool[] = [...IMAGE_TOOLS, ...PDF_TOOLS];

export const KIND_LABEL: Record<FileKind, string> = {
  png: 'PNG',
  jpeg: 'JPEG',
  webp: 'WebP',
  pdf: 'PDF',
};

export function acceptTextFor(accepts: readonly FileKind[], multiple: boolean): string {
  const labels = accepts.map((kind) => KIND_LABEL[kind]).join(', ');
  return multiple ? `${labels} · boleh beberapa file` : `${labels} · satu file`;
}
