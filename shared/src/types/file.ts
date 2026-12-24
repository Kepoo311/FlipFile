export type ImageFormat = 'png' | 'jpeg' | 'webp';

export type FileKind = ImageFormat | 'pdf';

export type FileItem = {
  id: string;
  name: string;
  kind: FileKind;
  sizeBytes: number;
  pageCount?: number;
};

export type PageRef = { fileId: string; page: number };

export type Output = {
  id: string;
  name: string;
  sizeBytes: number;
  mime: string;
};

const MIME_BY_FORMAT: Record<ImageFormat | 'pdf', string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

export function mimeForFormat(format: ImageFormat | 'pdf'): string {
  return MIME_BY_FORMAT[format];
}
