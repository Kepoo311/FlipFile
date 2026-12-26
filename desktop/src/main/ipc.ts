import { readFile } from 'node:fs/promises';

import { type PageEdit, type PageRef } from '@flipfile/shared';
import { dialog, ipcMain, shell, type WebContents } from 'electron';

import {
  TOOL_ACCEPT,
  isToolId,
  type AddResult,
  type JobSummary,
  type PickResult,
  type ProgressEvent,
  type SaveResult,
  type ToolId,
} from '../common/api';
import { infoFromPath, type ImageInfo } from './image/convert';
import { cancelJob, runConversion, type ImageJobTool } from './image/jobs';
import { resetOutputs, saveOutputs, storeOutput, validateRenderedOutput } from './outputs';
import { runImagesToPdf, runMerge, runRotate, runSplit } from './pdf/jobs';
import { addPaths, clearRegistry, getEntryItem, getEntryPath, readPreview, removeFile } from './registry';
import { takeReadPdfHook } from './read-pdf-hook';

const allowedSenders = new Set<number>();
const MAX_PATHS = 200;
const MAX_IDS = 500;

let lastSavedDirectory: string | null = null;

export function allowSender(webContents: WebContents): void {
  allowedSenders.add(webContents.id);
  webContents.once('destroyed', () => {
    allowedSenders.delete(webContents.id);
  });
}

export function resetSession(): void {
  resetOutputs();
  clearRegistry();
  lastSavedDirectory = null;
}

function isTrusted(id: number): boolean {
  return allowedSenders.has(id);
}

function isStringArray(value: unknown, limit: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= limit &&
    value.every((item) => typeof item === 'string' && item.length > 0 && item.length < 4096)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function filtersForTool(tool: keyof typeof TOOL_ACCEPT): Electron.FileFilter[] {
  const kinds = TOOL_ACCEPT[tool];
  if (kinds.includes('pdf')) {
    return [{ name: 'Dokumen PDF', extensions: ['pdf'] }];
  }
  return [{ name: 'Gambar', extensions: ['png', 'jpg', 'jpeg', 'webp'] }];
}

const IMAGE_JOB_TOOLS: readonly ToolId[] = ['convert', 'compress', 'resize'];

type Source = { id: string; name: string; path: string; sizeBytes: number; kind: string };

function resolveSources(fileIds: readonly string[]): Source[] | null {
  const sources: Source[] = [];
  for (const id of fileIds) {
    const item = getEntryItem(id);
    const path = getEntryPath(id);
    if (!item || !path) return null;
    sources.push({ id, name: item.name, path, sizeBytes: item.sizeBytes, kind: item.kind });
  }
  return sources;
}

function emitProgress(sender: WebContents, event: ProgressEvent): void {
  if (!sender.isDestroyed()) {
    sender.send('flipfile:progress', event);
  }
}

function invalid(name: string): JobSummary {
  return { outputs: [], failures: [{ name, code: 'INVALID_INPUT' }], canceled: false };
}

export function registerIpcHandlers(): void {
  ipcMain.handle('flipfile:pick', async (event, tool: unknown): Promise<PickResult> => {
    if (!isTrusted(event.sender.id) || !isToolId(tool)) {
      return { added: [], rejected: [], canceled: true };
    }

    const result = await dialog.showOpenDialog({
      title: 'Pilih file',
      properties: ['openFile', 'multiSelections'],
      filters: filtersForTool(tool),
    });

    if (result.canceled || result.filePaths.length === 0) {
      return { added: [], rejected: [], canceled: true };
    }

    const added = await addPaths(result.filePaths);
    return { ...added, canceled: false };
  });

  ipcMain.handle('flipfile:pick-any', async (event): Promise<PickResult> => {
    if (!isTrusted(event.sender.id)) {
      return { added: [], rejected: [], canceled: true };
    }

    const result = await dialog.showOpenDialog({
      title: 'Pilih file',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Gambar atau PDF', extensions: ['png', 'jpg', 'jpeg', 'webp', 'pdf'] },
        { name: 'Gambar', extensions: ['png', 'jpg', 'jpeg', 'webp'] },
        { name: 'Dokumen PDF', extensions: ['pdf'] },
      ],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return { added: [], rejected: [], canceled: true };
    }

    const added = await addPaths(result.filePaths);
    return { ...added, canceled: false };
  });

  ipcMain.handle('flipfile:add-paths', async (event, paths: unknown): Promise<AddResult> => {
    if (!isTrusted(event.sender.id) || !isStringArray(paths, MAX_PATHS)) {
      return { added: [], rejected: [] };
    }
    return addPaths(paths);
  });

  ipcMain.handle('flipfile:remove', async (event, id: unknown) => {
    if (!isTrusted(event.sender.id) || typeof id !== 'string') {
      return { removed: false };
    }
    return removeFile(id);
  });

  ipcMain.handle('flipfile:preview', async (event, id: unknown) => {
    if (!isTrusted(event.sender.id) || typeof id !== 'string') {
      return { ok: false as const, code: 'INVALID_INPUT' };
    }
    return readPreview(id);
  });

  ipcMain.handle('flipfile:image-info', async (event, id: unknown) => {
    if (!isTrusted(event.sender.id) || typeof id !== 'string') {
      return { ok: false as const, code: 'INVALID_INPUT' };
    }
    const path = getEntryPath(id);
    if (!path) return { ok: false as const, code: 'INVALID_INPUT' };
    const info: ImageInfo | null = await infoFromPath(path);
    if (!info) return { ok: false as const, code: 'CORRUPT' };
    return {
      ok: true as const,
      width: info.width,
      height: info.height,
      format: info.format,
      hasAlpha: info.hasAlpha,
    };
  });

  ipcMain.handle(
    'flipfile:run-image',
    async (event, tool: unknown, fileIds: unknown, options: unknown): Promise<JobSummary> => {
      if (
        !isTrusted(event.sender.id) ||
        !isToolId(tool) ||
        !IMAGE_JOB_TOOLS.includes(tool) ||
        !isStringArray(fileIds, MAX_IDS) ||
        !isRecord(options)
      ) {
        return invalid('input');
      }
      const sources = resolveSources(fileIds);
      if (!sources) return invalid('input');

      const allowed = TOOL_ACCEPT[tool];
      for (const source of sources) {
        const item = getEntryItem(source.id);
        if (!item || !allowed.includes(item.kind)) {
          return { outputs: [], failures: [{ name: source.name, code: 'UNSUPPORTED' }], canceled: false };
        }
      }

      const rotationsRaw = (options as Record<string, unknown>)['rotations'];
      const rotations: Record<string, 0 | 90 | 180 | 270> = {};
      if (isRecord(rotationsRaw)) {
        for (const [id, value] of Object.entries(rotationsRaw)) {
          if (value === 90 || value === 180 || value === 270) rotations[id] = value;
        }
      }
      const { rotations: _ignored, ...cleanOptions } = options as Record<string, unknown>;
      void _ignored;
      return runConversion(
        { files: sources, tool: tool as ImageJobTool, options: cleanOptions, rotations },
        (progress) => emitProgress(event.sender, progress),
      );
    },
  );

  ipcMain.handle(
    'flipfile:run-images-to-pdf',
    async (event, payload: unknown): Promise<JobSummary> => {
      if (!isTrusted(event.sender.id) || !isRecord(payload)) return invalid('input');
      const fileIds = payload['fileIds'];
      const rotations = payload['rotations'];
      const pageSize = payload['pageSize'];
      const orientation = payload['orientation'];
      if (!isStringArray(fileIds, MAX_IDS)) return invalid('input');
      if (rotations !== undefined && !isRecord(rotations)) return invalid('input');
      if (pageSize !== undefined && pageSize !== 'image' && pageSize !== 'a4' && pageSize !== 'letter') {
        return invalid('input');
      }
      if (
        orientation !== undefined &&
        orientation !== 'auto' &&
        orientation !== 'portrait' &&
        orientation !== 'landscape'
      ) {
        return invalid('input');
      }

      const rotationFor = (id: string): 0 | 90 | 180 | 270 => {
        if (!isRecord(rotations)) return 0;
        const value = rotations[id];
        return value === 90 || value === 180 || value === 270 ? value : 0;
      };

      const sources = resolveSources(fileIds);
      if (!sources) return invalid('input');

      const images: {
        id: string;
        name: string;
        path: string;
        format: 'png' | 'jpeg' | 'webp';
        rotation: 0 | 90 | 180 | 270;
      }[] = [];
      for (const source of sources) {
        const item = getEntryItem(source.id);
        if (!item) return invalid(source.name);
        if (item.kind !== 'png' && item.kind !== 'jpeg' && item.kind !== 'webp') {
          return {
            outputs: [],
            failures: [{ name: item.name, code: 'UNSUPPORTED' }],
            canceled: false,
          };
        }
        images.push({
          id: source.id,
          name: source.name,
          path: source.path,
          format: item.kind,
          rotation: rotationFor(source.id),
        });
      }
      return runImagesToPdf({
        images,
        ...(typeof pageSize === 'string' ? { pageSize } : {}),
        ...(typeof orientation === 'string' ? { orientation } : {}),
      });
    },
  );

  ipcMain.handle('flipfile:run-merge', async (event, payload: unknown): Promise<JobSummary> => {
    if (!isTrusted(event.sender.id) || !isRecord(payload)) return invalid('merge');
    const fileIds = payload['fileIds'];
    const order = payload['order'];
    if (!isStringArray(fileIds, MAX_IDS) || !Array.isArray(order)) return invalid('merge');

    const refs: PageRef[] = [];
    for (const ref of order) {
      if (!isRecord(ref) || typeof ref['fileId'] !== 'string' || typeof ref['page'] !== 'number') {
        return invalid('merge');
      }
      refs.push({ fileId: ref['fileId'], page: ref['page'] });
    }

    const sources = resolveSources(fileIds);
    if (!sources) return invalid('merge');
    return runMerge({ sources, order: refs });
  });

  ipcMain.handle('flipfile:run-split', async (event, payload: unknown): Promise<JobSummary> => {
    if (!isTrusted(event.sender.id) || !isRecord(payload)) return invalid('split');
    const fileId = payload['fileId'];
    const mode = payload['mode'];
    const pages = payload['pages'];
    if (
      typeof fileId !== 'string' ||
      (mode !== 'extract' && mode !== 'perPage') ||
      (pages !== undefined && typeof pages !== 'string')
    ) {
      return invalid('split');
    }

    const source = resolveSources([fileId])?.[0];
    if (!source) return invalid('split');
    return runSplit({
      source,
      mode,
      ...(typeof pages === 'string' ? { pages } : {}),
    });
  });

  ipcMain.handle('flipfile:run-rotate', async (event, payload: unknown): Promise<JobSummary> => {
    if (!isTrusted(event.sender.id) || !isRecord(payload)) return invalid('rotate');
    const fileId = payload['fileId'];
    const edits = payload['edits'];
    if (typeof fileId !== 'string' || !Array.isArray(edits) || edits.length > MAX_IDS) {
      return invalid('rotate');
    }

    const parsed: PageEdit[] = [];
    for (const edit of edits) {
      if (!isRecord(edit) || typeof edit['page'] !== 'number') return invalid('rotate');
      const rotate = edit['rotate'];
      const remove = edit['delete'];
      if (rotate !== undefined && rotate !== 90 && rotate !== 180 && rotate !== 270) {
        return invalid('rotate');
      }
      parsed.push({
        page: edit['page'],
        ...(rotate === undefined ? {} : { rotate }),
        ...(remove === true ? { delete: true } : {}),
      });
    }

    const source = resolveSources([fileId])?.[0];
    if (!source) return invalid('rotate');
    return runRotate({ source, edits: parsed });
  });

  ipcMain.handle('flipfile:read-pdf', async (event, id: unknown) => {
    if (!isTrusted(event.sender.id) || typeof id !== 'string') {
      return { ok: false as const, code: 'INVALID_INPUT' };
    }
    const hook = takeReadPdfHook();
    if (hook) {
      await hook();
    }
    const path = getEntryPath(id);
    if (!path) return { ok: false as const, code: 'INVALID_INPUT' };
    try {
      return { ok: true as const, bytes: new Uint8Array(await readFile(path)) };
    } catch {
      return { ok: false as const, code: 'NO_ACCESS' };
    }
  });

  ipcMain.handle('flipfile:store-rendered', async (event, payload: unknown): Promise<JobSummary> => {
    if (!isTrusted(event.sender.id) || !isRecord(payload) || typeof payload['fileId'] !== 'string') {
      return invalid('render');
    }
    const pages = payload['pages'];
    if (!Array.isArray(pages) || pages.length === 0 || pages.length > MAX_IDS) {
      return invalid('render');
    }

    const outputs: JobSummary['outputs'] = [];
    for (const page of pages) {
      if (
        !isRecord(page) ||
        typeof page['name'] !== 'string' ||
        typeof page['mime'] !== 'string' ||
        !(page['bytes'] instanceof Uint8Array)
      ) {
        return invalid('render');
      }
      const safeName = validateRenderedOutput(page['name'], page['mime']);
      if (!safeName) {
        return invalid('render');
      }
      const stored = await storeOutput({
        name: safeName,
        mime: page['mime'] as string,
        bytes: page['bytes'],
      });
      if (!stored.ok) {
        return { outputs: [], failures: [{ name: 'render', code: stored.code }], canceled: false };
      }
      outputs.push(stored.item);
    }
    return { outputs, failures: [], canceled: false };
  });

  ipcMain.handle('flipfile:cancel', async (event) => {
    if (!isTrusted(event.sender.id)) return { canceled: false };
    cancelJob();
    return { canceled: true };
  });

  ipcMain.handle('flipfile:save', async (event, outputIds: unknown): Promise<SaveResult> => {
    if (!isTrusted(event.sender.id) || !isStringArray(outputIds, MAX_IDS)) {
      return { canceled: true, saved: [], failed: [], folderName: null };
    }

    const result = await dialog.showOpenDialog({
      title: 'Pilih folder tujuan',
      properties: ['openDirectory', 'createDirectory'],
      buttonLabel: 'Simpan di sini',
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true, saved: [], failed: [], folderName: null };
    }

    const directory = result.filePaths[0];
    if (!directory) {
      return { canceled: true, saved: [], failed: [], folderName: null };
    }

    const saved = await saveOutputs(outputIds, directory);
    if (!saved.ok) {
      return {
        canceled: false,
        saved: [],
        failed: [{ name: 'simpan', code: saved.code }],
        folderName: null,
      };
    }

    lastSavedDirectory = directory;
    return {
      canceled: false,
      saved: saved.value.saved.map((file) => ({ name: file.name, sizeBytes: file.sizeBytes })),
      failed: saved.value.failed,
      folderName: directory.split(/[\\/]/).filter(Boolean).pop() ?? null,
    };
  });

  ipcMain.handle('flipfile:reveal', async (event) => {
    if (!isTrusted(event.sender.id) || !lastSavedDirectory) {
      return { ok: false };
    }
    const error = await shell.openPath(lastSavedDirectory);
    return { ok: error === '' };
  });

  ipcMain.handle('flipfile:reset', async (event) => {
    if (!isTrusted(event.sender.id)) return { ok: false };
    resetSession();
    return { ok: true };
  });

}
