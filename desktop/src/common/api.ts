import type { ErrorCode, FileItem, FileKind, ImageOptions, PageEdit, PageRef } from '@flipfile/shared';

export type ToolId =
  | 'convert'
  | 'compress'
  | 'resize'
  | 'image-to-pdf'
  | 'merge'
  | 'split'
  | 'rotate-delete'
  | 'pdf-to-image';

export const TOOL_IDS: readonly ToolId[] = [
  'convert',
  'compress',
  'resize',
  'image-to-pdf',
  'merge',
  'split',
  'rotate-delete',
  'pdf-to-image',
];

export const TOOL_ACCEPT: Record<ToolId, readonly FileKind[]> = {
  convert: ['png', 'jpeg', 'webp'],
  compress: ['png', 'jpeg', 'webp'],
  resize: ['png', 'jpeg', 'webp'],
  'image-to-pdf': ['png', 'jpeg', 'webp'],
  merge: ['pdf'],
  split: ['pdf'],
  'rotate-delete': ['pdf'],
  'pdf-to-image': ['pdf'],
};

export type RejectReason =
  | 'UNSUPPORTED'
  | 'CORRUPT'
  | 'LOCKED'
  | 'LIMIT'
  | 'DUPLICATE'
  | 'NO_ACCESS';

export type RejectedFile = { name: string; reason: RejectReason };

export type AddResult = { added: FileItem[]; rejected: RejectedFile[] };

export type PickResult = AddResult & { canceled: boolean };

export type PreviewResult = { ok: true; dataUrl: string } | { ok: false; code: string };

export type RemoveResult = { removed: boolean };

export type ImageInfoResult =
  | { ok: true; width: number; height: number; format: string; hasAlpha: boolean }
  | { ok: false; code: string };

export type OutputItem = {
  id: string;
  name: string;
  mime: string;
  sizeBytes: number;
  originalName?: string;
  originalSizeBytes?: number;
  quality?: number;
};

export type JobFailure = { fileId?: string; name: string; code: ErrorCode };

export type JobSummary = {
  outputs: OutputItem[];
  failures: JobFailure[];
  canceled: boolean;
};

export type SaveResult = {
  canceled: boolean;
  saved: { name: string; sizeBytes: number }[];
  failed: { name: string; code: ErrorCode }[];
  folderName: string | null;
};

export type ProgressEvent = { done: number; total: number; name: string };

export type MergePayload = { fileIds: readonly string[]; order: readonly PageRef[] };

export type SplitPayload = {
  fileId: string;
  mode: 'extract' | 'perPage';
  pages?: string;
};

export type RotatePayload = { fileId: string; edits: readonly PageEdit[] };

export type RenderPayload = {
  fileId: string;
  pages: string;
  format: 'png' | 'jpeg';
  scale: number;
};

export type RenderedPage = { name: string; mime: string; bytes: Uint8Array };

export type RenderedPayload = { fileId: string; pages: readonly RenderedPage[] };

export type PdfImageRotation = 0 | 90 | 180 | 270;

export type PdfPageSizeOption = 'image' | 'a4' | 'letter';
export type PdfOrientationOption = 'auto' | 'portrait' | 'landscape';

export type ImagesToPdfPayload = {
  fileIds: readonly string[];
  rotations?: Readonly<Record<string, PdfImageRotation>>;
  pageSize?: PdfPageSizeOption;
  orientation?: PdfOrientationOption;
};

export type FlipfileApi = {
  identity: { id: string; name: string };
  offlineLabel: string;
  tagline: string;
  pickFiles: (tool: ToolId) => Promise<PickResult>;
  pickAnyFiles: () => Promise<PickResult>;
  addPaths: (paths: string[]) => Promise<AddResult>;
  removeFile: (id: string) => Promise<RemoveResult>;
  readPreview: (id: string) => Promise<PreviewResult>;
  readImageInfo: (id: string) => Promise<ImageInfoResult>;
  getPathForFile: (file: File) => string;
  runImageJob: (
    tool: 'convert' | 'compress' | 'resize',
    fileIds: readonly string[],
    options: ImageOptions,
  ) => Promise<JobSummary>;
  runImagesToPdf: (payload: ImagesToPdfPayload) => Promise<JobSummary>;
  runMerge: (payload: MergePayload) => Promise<JobSummary>;
  runSplit: (payload: SplitPayload) => Promise<JobSummary>;
  runRotate: (payload: RotatePayload) => Promise<JobSummary>;
  cancelJob: () => Promise<{ canceled: boolean }>;
  storeRendered: (payload: RenderedPayload) => Promise<JobSummary>;
  saveOutputs: (outputIds: readonly string[]) => Promise<SaveResult>;
  revealSaved: () => Promise<{ ok: boolean }>;
  resetSession: () => Promise<{ ok: boolean }>;
  readPdfBytes: (fileId: string) => Promise<{ ok: true; bytes: Uint8Array } | { ok: false; code: string }>;
  onProgress: (listener: (event: ProgressEvent) => void) => () => void;
};

export function isToolId(value: unknown): value is ToolId {
  return typeof value === 'string' && (TOOL_IDS as readonly string[]).includes(value);
}
