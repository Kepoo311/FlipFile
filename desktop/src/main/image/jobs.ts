import { readFile } from 'node:fs/promises';

import { parseImageOptions, renameBatch, type ErrorCode, type ImageFormat } from '@flipfile/shared';

import { convertImage } from './convert';
import { storeOutput, type OutputItem } from '../outputs';

export type ConvertFailure = {
  fileId: string;
  name: string;
  code: ErrorCode;
};

export type ConvertSummary = {
  outputs: OutputItem[];
  failures: ConvertFailure[];
  canceled: boolean;
};

export type ImageJobTool = 'convert' | 'compress' | 'resize';

export type ConvertInput = {
  files: readonly { id: string; name: string; sizeBytes: number; path: string; kind: string }[];
  tool: ImageJobTool;
  options: unknown;
  /** Rotasi per file (fitur #5, Ubah Format & alat gambar lain); default 0. */
  rotations?: Readonly<Record<string, 0 | 90 | 180 | 270>>;
};

/** Nama otomatis batch (`hasil_1.png`, …) hanya bila diminta lewat opsi `autoName`. */
function batchAutoNames(request: ConvertInput): string[] | null {
  if (typeof request.options !== 'object' || request.options === null) return null;
  if ((request.options as Record<string, unknown>)['autoName'] !== true) return null;
  const extensions: string[] = [];
  for (const file of request.files) {
    if (!isImageFormat(file.kind)) {
      extensions.push(file.kind);
      continue;
    }
    const perFile = optionsForFile(request.tool, request.options, file.kind);
    const format = (perFile as { format?: unknown } | null)?.format;
    extensions.push(typeof format === 'string' && isImageFormat(format) ? format : file.kind);
  }
  try {
    return renameBatch({ count: request.files.length, extension: extensions });
  } catch {
    return null;
  }
}

const IMAGE_FORMATS: readonly ImageFormat[] = ['png', 'jpeg', 'webp'];

let currentJob: { canceled: boolean } | null = null;

export function cancelJob(): void {
  if (currentJob) currentJob.canceled = true;
}

function isImageFormat(value: string): value is ImageFormat {
  return (IMAGE_FORMATS as readonly string[]).includes(value);
}

export function optionsForFile(tool: ImageJobTool, rawOptions: unknown, sourceFormat: ImageFormat): unknown {
  if (tool === 'convert') return rawOptions;
  if (typeof rawOptions !== 'object' || rawOptions === null || Array.isArray(rawOptions)) {
    return rawOptions;
  }

  const base: Record<string, unknown> = { ...(rawOptions as Record<string, unknown>) };
  if (tool === 'resize') {
    delete base['compression'];
  }
  if (tool === 'compress' && sourceFormat === 'png') {
    const compression = base['compression'];
    if (
      typeof compression === 'object' &&
      compression !== null &&
      (compression as { mode?: unknown }).mode === 'quality'
    ) {
      delete base['compression'];
    }
  }
  if (sourceFormat !== 'jpeg') {
    delete base['background'];
  }
  base['format'] = sourceFormat;

  const parsed = parseImageOptions(base);
  return parsed.ok ? parsed.value : base;
}

function stripExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

export async function runConversion(
  request: ConvertInput,
  onProgress: (progress: { done: number; total: number; name: string }) => void,
): Promise<ConvertSummary> {
  const job = { canceled: false };
  currentJob = job;
  const outputs: OutputItem[] = [];
  const failures: ConvertFailure[] = [];
  const autoNames = batchAutoNames(request);

  try {
    for (const [index, file] of request.files.entries()) {
      if (job.canceled) {
        return { outputs, failures, canceled: true };
      }
      onProgress({ done: index, total: request.files.length, name: file.name });
      if (job.canceled) {
        return { outputs, failures, canceled: true };
      }

      try {
        if (!isImageFormat(file.kind)) {
          failures.push({ fileId: file.id, name: file.name, code: 'UNSUPPORTED' });
          continue;
        }
        const source = new Uint8Array(await readFile(file.path));
        const baseOptions = optionsForFile(request.tool, request.options, file.kind);
        const rotation = request.rotations?.[file.id] ?? 0;
        const withRotation =
          rotation !== 0 &&
          typeof baseOptions === 'object' &&
          baseOptions !== null &&
          !Array.isArray(baseOptions)
            ? { ...(baseOptions as Record<string, unknown>), rotation }
            : baseOptions;
        const converted = await convertImage(source, withRotation);
        if (!converted.ok) {
          failures.push({ fileId: file.id, name: file.name, code: converted.code });
          continue;
        }

        const stored = await storeOutput({
          name:
            autoNames?.[index] ??
            `${stripExtension(file.name)}.${converted.value.extension}`,
          mime: converted.value.mime,
          bytes: converted.value.bytes,
          originalName: file.name,
          originalSizeBytes: file.sizeBytes,
          ...(converted.value.quality === undefined ? {} : { quality: converted.value.quality }),
        });

        if (!stored.ok) {
          failures.push({ fileId: file.id, name: file.name, code: stored.code });
          continue;
        }
        outputs.push(stored.item);
      } catch {
        failures.push({ fileId: file.id, name: file.name, code: 'NO_ACCESS' });
      }
    }

    onProgress({ done: request.files.length, total: request.files.length, name: '' });
    return { outputs, failures, canceled: false };
  } finally {
    if (currentJob === job) currentJob = null;
  }
}
