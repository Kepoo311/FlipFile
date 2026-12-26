import {
  OFFLINE_LABEL,
  TAGLINE_ID,
  suggestToolsFor,
  type FileItem,
  type PageRef,
} from '@flipfile/shared';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import type {
  AddResult,
  JobSummary,
  PdfOrientationOption,
  PdfPageSizeOption,
  RejectedFile,
  SaveResult,
  ToolId,
} from '../../common/api';
import { DeviceBadge } from './components/DeviceBadge';
import { DropZone } from './components/DropZone';
import { FileList } from './components/FileList';
import { Icon } from './components/Icon';
import { ImageOptionsPanel } from './components/ImageOptionsPanel';
import { Notice } from './components/Notice';
import { PageGrid } from './components/PageGrid';
import { Preview } from './components/Preview';
import { ResultPanel } from './components/ResultPanel';
import { ThemeToggle } from './components/ThemeToggle';
import { ToolCard } from './components/ToolCard';
import { buildEntries, pageKey, type PageEntry } from './entries';
import { defaultOptionsFor, imageOptionsProblem, toImageOptions, type ImageOptionState } from './image-options';
import { pageRotationMap, resolvePageSelection } from './pages';
import { releasePdfDocument, resetPdfDocuments } from './pdf-preview';
import { retryTargets } from '@flipfile/shared';

import { moveById, moveByIdTo, nextRotation } from './reorder';
import { renderPdfPages } from './render-pdf';
import {
  ALL_TOOLS,
  IMAGE_TOOLS,
  KIND_LABEL,
  PDF_TOOLS,
  REJECT_LABEL,
  TOOL_BY_ID,
  acceptTextFor,
  toolFromId,
} from './tools';

const IMAGE_TOOL_SET: readonly ToolId[] = ['convert', 'compress', 'resize'];
const PDF_ORDER_TOOLS: readonly ToolId[] = ['split', 'rotate-delete', 'pdf-to-image'];

function isPdfTool(tool: ToolId): boolean {
  return tool === 'merge' || PDF_ORDER_TOOLS.includes(tool);
}

const chipLabel = (active: boolean): string =>
  `inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-sm border px-3 text-label-md font-semibold transition-colors duration-[120ms] ${
    active
      ? 'border-primary bg-surface-container text-on-surface'
      : 'border-outline-variant bg-surface-container text-on-surface-variant hover:border-primary hover:text-on-surface'
  }`;

const inputClass =
  'min-h-[40px] rounded-md border border-outline-variant bg-surface-lowest px-3 text-body-md text-on-surface placeholder:text-on-surface-variant';

const panelClass = 'flex flex-col gap-3 rounded-lg border border-outline-variant bg-surface-low p-4';

export function App(): ReactNode {
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rejected, setRejected] = useState<RejectedFile[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [options, setOptions] = useState<ImageOptionState>(defaultOptionsFor('convert'));
  const [imageInfo, setImageInfo] = useState<{ width: number; height: number; hasAlpha: boolean } | null>(null);
  const [summary, setSummary] = useState<JobSummary | null>(null);
  const [save, setSave] = useState<SaveResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [entries, setEntries] = useState<PageEntry[]>([]);
  const [selectedPageKey, setSelectedPageKey] = useState<string | null>(null);
  const [rotations, setRotations] = useState<Record<string, number>>({});
  const [splitMode, setSplitMode] = useState<'extract' | 'perPage'>('perPage');
  const [pagesInput, setPagesInput] = useState('');
  const [renderFormat, setRenderFormat] = useState<'png' | 'jpeg'>('png');
  const [renderScale, setRenderScale] = useState(1);
  const [pdfPageSize, setPdfPageSize] = useState<PdfPageSizeOption>('image');
  const [pdfOrientation, setPdfOrientation] = useState<PdfOrientationOption>('auto');
  const [homeFiles, setHomeFiles] = useState<FileItem[]>([]);
  const [homeRejected, setHomeRejected] = useState<RejectedFile[]>([]);
  const [homeBusy, setHomeBusy] = useState(false);

  const tool = activeTool ? TOOL_BY_ID[activeTool] : null;

  const selectedFile = useMemo(
    () => files.find((file) => file.id === selectedId) ?? files[0] ?? null,
    [files, selectedId],
  );

  const selectedEntry = useMemo(
    () => entries.find((entry) => pageKey(entry) === selectedPageKey) ?? null,
    [entries, selectedPageKey],
  );

  useEffect(() => {
    return window.flipfile.onProgress((event) => {
      setProgress({ done: event.done, total: event.total });
    });
  }, []);

  useEffect(() => {
    if (!selectedFile || selectedFile.kind === 'pdf') {
      setImageInfo(null);
      return;
    }
    let cancelled = false;
    void window.flipfile.readImageInfo(selectedFile.id).then((info) => {
      if (cancelled) return;
      setImageInfo(info.ok ? { width: info.width, height: info.height, hasAlpha: info.hasAlpha } : null);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedFile]);

  const resetVolatile = useCallback(() => {
    setSummary(null);
    setSave(null);
    setProgress(null);
    setEntries([]);
    setSelectedPageKey(null);
    setRotations({});
    resetPdfDocuments();
  }, []);

  const applyResult = useCallback((result: AddResult, toolId: ToolId, canceled = false) => {
    if (canceled) {
      setMessage(null);
      return;
    }
    if (result.added.length > 0) {
      setFiles((current) => {
        const accepted = toolFromId(toolId).accepts;
        const merged = [...current, ...result.added.filter((file) => accepted.includes(file.kind))];
        return toolFromId(toolId).multiple ? merged : merged.slice(-1);
      });
      setSelectedId(result.added[0]?.id ?? null);
    }
    setRejected(result.rejected);
    if (result.added.length === 0 && result.rejected.length === 0) {
      setMessage('Tidak ada file yang ditambahkan.');
    } else {
      setMessage(null);
    }
  }, []);

  useEffect(() => {
    if (!activeTool || !isPdfTool(activeTool) || files.length === 0) {
      setEntries([]);
      setSelectedPageKey(null);
      return;
    }
    setEntries((current) => buildEntries(files, current));
    setPagesInput('');
    setSummary(null);
    setSave(null);
  }, [activeTool, files]);

  useEffect(() => {
    if (entries.length === 0) {
      setSelectedPageKey(null);
      return;
    }
    setSelectedPageKey((current) =>
      current && entries.some((entry) => pageKey(entry) === current) ? current : pageKey(entries[0]!),
    );
  }, [entries]);

  useEffect(() => {
    if (!activeTool) return;
    if (activeTool === 'image-to-pdf') {
      // Default fitur #6 = perilaku lama: Sesuai Gambar + Otomatis.
      setPdfPageSize('image');
      setPdfOrientation('auto');
    }
    if (!IMAGE_TOOL_SET.includes(activeTool)) return;
    setOptions(defaultOptionsFor(activeTool));
  }, [activeTool]);

  const openTool = useCallback(
    (toolId: ToolId) => {
      void window.flipfile.resetSession();
      setActiveTool(toolId);
      setFiles([]);
      setSelectedId(null);
      setRejected([]);
      setMessage(null);
      setBusy(false);
      setSaving(false);
      resetVolatile();
    },
    [resetVolatile],
  );

  const goHome = useCallback(() => {
    setActiveTool(null);
    setMessage(null);
    setBusy(false);
    setSaving(false);
    setHomeFiles([]);
    setHomeRejected([]);
    resetVolatile();
  }, [resetVolatile]);

  // Beranda: file yang dipilih/dijatuhkan dibawa langsung ke alat yang disarankan.
  const handleHomePaths = useCallback(async (paths: string[]) => {
    setHomeBusy(true);
    try {
      await window.flipfile.resetSession();
      const result = await window.flipfile.addPaths(paths);
      setHomeFiles(result.added);
      setHomeRejected(result.rejected);
      setMessage(null);
    } catch {
      setMessage('File yang dijatuhkan gagal dibaca.');
    } finally {
      setHomeBusy(false);
    }
  }, []);

  const handleHomePick = useCallback(async () => {
    setHomeBusy(true);
    try {
      const result = await window.flipfile.pickAnyFiles();
      if (result.canceled) return;
      setHomeFiles(result.added);
      setHomeRejected(result.rejected);
      setMessage(null);
    } catch {
      setMessage('Dialog file gagal dibuka.');
    } finally {
      setHomeBusy(false);
    }
  }, []);

  const openToolWithFiles = useCallback(
    (toolId: ToolId) => {
      const target = TOOL_BY_ID[toolId];
      const kept = homeFiles.filter((file) => target.accepts.includes(file.kind));
      setActiveTool(toolId);
      setFiles(target.multiple ? kept : kept.slice(-1));
      setSelectedId(kept[0]?.id ?? null);
      setRejected([]);
      setMessage(null);
      setBusy(false);
      setSaving(false);
      setHomeFiles([]);
      setHomeRejected([]);
      resetVolatile();
    },
    [homeFiles, resetVolatile],
  );

  const handlePick = useCallback(async () => {
    if (!tool) return;
    setBusy(true);
    try {
      const result = await window.flipfile.pickFiles(tool.id);
      applyResult(result, tool.id, result.canceled);
    } catch {
      setMessage('Dialog file gagal dibuka.');
    } finally {
      setBusy(false);
    }
  }, [applyResult, tool]);

  const handlePaths = useCallback(
    async (paths: string[]) => {
      if (!tool) return;
      setBusy(true);
      try {
        const result = await window.flipfile.addPaths(paths);
        applyResult(result, tool.id);
      } catch {
        setMessage('File yang dijatuhkan gagal dibaca.');
      } finally {
        setBusy(false);
      }
    },
    [applyResult, tool],
  );

  const handleRemove = useCallback(async (id: string) => {
    await window.flipfile.removeFile(id);
    releasePdfDocument(id);
    setRotations((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
    setFiles((current) => current.filter((file) => file.id !== id));
    setSelectedId((current) => (current === id ? null : current));
  }, []);

  const handleMoveFile = useCallback((id: string, direction: -1 | 1) => {
    setFiles((current) => [...moveById(current, id, direction)]);
  }, []);

  const handleReorderFile = useCallback(
    (id: string, toIndex: number) => {
      setFiles((current) => [...moveByIdTo(current, id, toIndex)]);
    },
    [],
  );

  const handleRotateFile = useCallback((id: string) => {
    setRotations((current) => ({ ...current, [id]: nextRotation(current[id] ?? 0) }));
  }, []);

  const handleReset = useCallback(async () => {
    await window.flipfile.resetSession();
    setFiles([]);
    setSelectedId(null);
    setRejected([]);
    setMessage(null);
    setBusy(false);
    setSaving(false);
    resetVolatile();
  }, [resetVolatile]);

  const applySummary = useCallback((next: JobSummary) => {
    setSummary(next);
    setSave(null);
  }, []);

  const handleProcess = useCallback(async () => {
    if (!tool || files.length === 0) return;

    const ids = files.map((file) => file.id);
    setBusy(true);
    setSummary(null);
    setSave(null);

    try {
      let result: JobSummary;
      if (IMAGE_TOOL_SET.includes(tool.id)) {
        const opts = toImageOptions(options);
        const chosenRotations: Record<string, 0 | 90 | 180 | 270> = {};
        for (const id of ids) {
          const rotation = rotations[id] ?? 0;
          if (rotation === 90 || rotation === 180 || rotation === 270) chosenRotations[id] = rotation;
        }
        result = await window.flipfile.runImageJob(
          tool.id as 'convert' | 'compress' | 'resize',
          ids,
          { ...opts, ...(Object.keys(chosenRotations).length > 0 ? { rotations: chosenRotations } : {}) } as never,
        );
      } else if (tool.id === 'image-to-pdf') {
        const chosen: Record<string, 0 | 90 | 180 | 270> = {};
        for (const id of ids) {
          const rotation = rotations[id] ?? 0;
          if (rotation === 90 || rotation === 180 || rotation === 270) chosen[id] = rotation;
        }
        result = await window.flipfile.runImagesToPdf({
          fileIds: ids,
          rotations: chosen,
          pageSize: pdfPageSize,
          orientation: pdfOrientation,
        });
      } else if (tool.id === 'merge') {
        const order: PageRef[] = entries.map((entry) => ({ fileId: entry.fileId, page: entry.page }));
        result = await window.flipfile.runMerge({ fileIds: ids, order });
      } else if (tool.id === 'split') {
        if (pagesInput.trim().length > 0) {
          const selection = resolvePageSelection(pagesInput, entries);
          if (!selection.ok) {
            setMessage(selection.message);
            return;
          }
        }
        result = await window.flipfile.runSplit({
          fileId: ids[0] ?? '',
          mode: splitMode,
          ...(pagesInput.trim().length > 0 ? { pages: pagesInput.trim() } : {}),
        });
      } else if (tool.id === 'rotate-delete') {
        if (entries.length > 0 && entries.every((entry) => entry.deleted)) {
          setMessage('Minimal satu halaman harus tersisa. Urungkan tanda hapus.');
          return;
        }
        const edits = entries.map((entry) => ({
          page: entry.page,
          ...(entry.deleted ? { delete: true } : {}),
          ...(!entry.deleted && entry.rotation !== 0 ? { rotate: entry.rotation as 90 | 180 | 270 } : {}),
        }));
        result = await window.flipfile.runRotate({ fileId: ids[0] ?? '', edits });
      } else {
        const pdf = await window.flipfile.readPdfBytes(ids[0] ?? '');
        if (!pdf.ok) {
          applySummary({ outputs: [], failures: [{ name: files[0]?.name ?? 'pdf', code: pdf.code as never }], canceled: false });
          return;
        }
        const selection = resolvePageSelection(pagesInput, entries);
        if (!selection.ok) {
          setMessage(selection.message);
          return;
        }
        const rendered = await renderPdfPages(
          pdf.bytes,
          selection.pages,
          renderFormat,
          renderScale,
          pageRotationMap(entries),
        );
        result = await window.flipfile.storeRendered({
          fileId: ids[0] ?? '',
          pages: rendered.pages,
        });
      }
      applySummary(result);
    } catch {
      setMessage('Proses gagal dijalankan.');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }, [applySummary, entries, files, options, pagesInput, pdfOrientation, pdfPageSize, renderFormat, renderScale, rotations, splitMode, tool]);

  const handleRetryFailed = useCallback(async () => {
    if (!tool || !summary || !IMAGE_TOOL_SET.includes(tool.id)) return;
    const ids = retryTargets(files, summary.failures).map((file) => file.id);
    if (ids.length === 0) return;
    setBusy(true);
    try {
      const opts = toImageOptions(options);
      const retryRotations: Record<string, 0 | 90 | 180 | 270> = {};
      for (const id of ids) {
        const rotation = rotations[id] ?? 0;
        if (rotation === 90 || rotation === 180 || rotation === 270) retryRotations[id] = rotation;
      }
      const result = await window.flipfile.runImageJob(
        tool.id as 'convert' | 'compress' | 'resize',
        ids,
        {
          ...opts,
          ...(Object.keys(retryRotations).length > 0 ? { rotations: retryRotations } : {}),
        } as never,
      );
      setSummary({
        outputs: [...summary.outputs, ...result.outputs],
        failures: result.failures,
        canceled: result.canceled,
      });
      setSave(null);
    } catch {
      setMessage('Proses gagal dijalankan.');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }, [files, options, rotations, summary, tool]);

  const handleSave = useCallback(async () => {
    if (!summary || summary.outputs.length === 0) return;
    setSaving(true);
    try {
      const result = await window.flipfile.saveOutputs(summary.outputs.map((item) => item.id));
      if (!result.canceled) {
        setSave(result);
      }
    } finally {
      setSaving(false);
    }
  }, [summary]);

  const handleReveal = useCallback(async () => {
    const result = await window.flipfile.revealSaved();
    if (!result.ok) setMessage('Folder belum dapat dibuka.');
  }, []);

  const handleCancel = useCallback(async () => {
    await window.flipfile.cancelJob();
  }, []);

  if (!tool) {
    const suggestion = suggestToolsFor(
      homeFiles.map((file) => ({ name: file.name, kind: file.kind })),
    );
    const suggestedAll: ToolId[] =
      suggestion.primary === null ? [...suggestion.others] : [suggestion.primary, ...suggestion.others];

    return (
      <main className="mx-auto flex min-h-full w-full max-w-[1280px] flex-col gap-6 px-6 py-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-primary-container text-on-primary-container">
              <Icon name="layers" size={24} />
            </span>
            <div className="flex flex-col gap-1">
              <h1 className="text-display-lg-mobile font-bold tracking-[-0.25px] text-on-surface sm:text-headline-lg sm:tracking-[-0.25px]">
                FlipFile
              </h1>
              <p className="text-body-md text-on-surface-variant">{TAGLINE_ID}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <DeviceBadge />
            <ThemeToggle />
          </div>
        </header>

        <DropZone
          onPaths={(paths) => void handleHomePaths(paths)}
          acceptText="Mendukung PNG, JPEG, WebP, dan PDF · semua diproses di perangkat"
          multiple
          onPick={() => void handleHomePick()}
          busy={homeBusy}
        />

        {message && (
          <p className="flex items-start gap-2 rounded-md border border-outline-variant bg-surface-low px-4 py-3 text-body-md text-on-surface">
            <Icon name="info" size={18} className="mt-0.5 shrink-0 text-primary" />
            <span>{message}</span>
          </p>
        )}

        {homeRejected.length > 0 && (
          <div className="flex items-start gap-2 rounded-md border border-error bg-error-container px-4 py-3 text-body-md text-on-error-container" role="alert">
            <Icon name="circle-alert" size={18} className="mt-0.5 shrink-0 text-error" />
            <div className="min-w-0">
              <p className="text-label-lg font-semibold">Sebagian file tidak ditambahkan:</p>
              <ul className="mt-1 list-disc pl-5">
                {homeRejected.map((item) => (
                  <li key={`${item.name}-${item.reason}`}>
                    {item.name} — {REJECT_LABEL[item.reason] ?? item.reason}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {homeFiles.length > 0 && suggestion.status !== 'empty' && (
          <section
            data-testid="home-suggestion"
            aria-label="Saran alat"
            className="flex flex-col gap-3 rounded-md border border-outline-variant bg-surface-container p-4"
          >
            <p className="text-body-md text-on-surface">
              File terdeteksi:{' '}
              <strong className="text-label-lg font-semibold">
                {suggestion.supported.join(', ')}
              </strong>{' '}
              —{' '}
              {suggestion.status === 'image'
                ? 'Saran alat untuk gambar:'
                : suggestion.status === 'pdf'
                  ? 'Saran alat untuk PDF:'
                  : suggestion.status === 'mixed'
                    ? 'Campuran gambar dan PDF:'
                    : 'Format tidak didukung.'}
            </p>
            {suggestion.message && (
              <p className="text-body-md text-on-surface-variant" role="status">
                {suggestion.message}
              </p>
            )}
            {suggestedAll.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {suggestedAll.map((toolId, index) => {
                  const item = TOOL_BY_ID[toolId];
                  return (
                    <button
                      key={toolId}
                      type="button"
                      onClick={() => openToolWithFiles(toolId)}
                      className={
                        index === 0
                          ? 'inline-flex min-h-[40px] items-center rounded-sm bg-primary-container px-4 text-label-md font-semibold text-on-primary-container transition-opacity duration-[120ms] hover:opacity-90'
                          : 'inline-flex min-h-[40px] items-center rounded-sm border border-outline-variant bg-surface-low px-4 text-label-md font-semibold text-on-surface transition-colors duration-[120ms] hover:border-primary'
                      }
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        <div className="flex flex-1 flex-col gap-6">
          <section className="flex flex-col gap-4" aria-labelledby="image-heading">
            <div className="flex items-center gap-2">
              <Icon name="image" size={20} className="text-primary" />
              <h2
                id="image-heading"
                className="text-headline-md font-semibold tracking-[-0.15px] text-on-surface"
              >
                Gambar
              </h2>
            </div>
            <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {IMAGE_TOOLS.map((item) => (
                <ToolCard
                  key={item.id}
                  toolId={item.id}
                  label={item.label}
                  description={item.description}
                  onClick={() => openTool(item.id)}
                />
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-4" aria-labelledby="pdf-heading">
            <div className="flex items-center gap-2">
              <Icon name="file-text" size={20} className="text-primary" />
              <h2
                id="pdf-heading"
                className="text-headline-md font-semibold tracking-[-0.15px] text-on-surface"
              >
                PDF
              </h2>
            </div>
            <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PDF_TOOLS.map((item) => (
                <ToolCard
                  key={item.id}
                  toolId={item.id}
                  label={item.label}
                  description={item.description}
                  onClick={() => openTool(item.id)}
                />
              ))}
            </div>
          </section>
        </div>

        <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-4">
          <p className="text-body-md text-on-surface-variant">
            {ALL_TOOLS.length} alat tersedia · semuanya lokal
          </p>
          <p className="flex flex-wrap items-center gap-2 font-mono text-mono-sm font-medium text-on-surface-variant">
            <span>{window.flipfile?.identity?.id ?? 'app.flipfile.converter'}</span>
            <span aria-hidden="true">·</span>
            <span>V1 lokal — {OFFLINE_LABEL}</span>
          </p>
        </footer>
      </main>
    );
  }

  const isImageTool = IMAGE_TOOL_SET.includes(tool.id);
  const formDisabled = busy || summary !== null;
  const showPageGrid = entries.length > 0;
  const optionProblem = isImageTool ? imageOptionsProblem(options) : null;
  const canProcess =
    files.length > 0 &&
    !busy &&
    optionProblem === null &&
    (tool.id === 'merge'
      ? files.length >= 2 && entries.length >= 2
      : tool.id === 'split' || tool.id === 'rotate-delete' || tool.id === 'pdf-to-image'
        ? entries.some((entry) => !entry.deleted)
        : true);

  const processLabel = tool.id === 'pdf-to-image' ? 'Ekspor gambar' : tool.actionLabel;

  return (
    <main className="mx-auto flex min-h-full w-full max-w-[1280px] flex-col gap-4 px-6 py-6 lg:h-screen lg:min-h-0 lg:overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={goHome}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-outline-variant bg-surface-low px-4 text-label-md font-semibold text-on-surface transition-colors duration-[120ms] hover:border-primary hover:text-primary"
          >
            <Icon name="arrow-left" size={16} />
            Kembali
          </button>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="text-headline-lg font-bold tracking-[-0.25px] text-on-surface">{tool.label}</h1>
            <p className="text-body-md text-on-surface-variant">{tool.hint}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <DeviceBadge />
          <ThemeToggle />
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:items-stretch lg:grid-rows-1">
        <div data-testid="left-column" className="flex min-w-0 flex-col gap-4 lg:col-span-7 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          <DropZone
            onPaths={handlePaths}
            acceptText={acceptTextFor(tool.accepts, tool.multiple)}
            multiple={tool.multiple}
            onPick={handlePick}
            busy={busy}
          />
          <Notice rejected={rejected} files={files} message={message} />
          {(tool.id === 'image-to-pdf' || tool.id === 'merge' || IMAGE_TOOL_SET.includes(tool.id)) &&
            files.length > 1 && (
              <p className="text-label-md text-on-surface-variant">
                Seret pegangan atau gunakan panah untuk mengubah urutan.
              </p>
            )}
          <FileList
            files={files}
            selectedId={selectedFile?.id ?? null}
            onSelect={setSelectedId}
            onRemove={(id) => void handleRemove(id)}
            busy={busy}
            allowReorder={
              tool.id === 'image-to-pdf' ||
              tool.id === 'merge' ||
              IMAGE_TOOL_SET.includes(tool.id)
            }
            onMove={handleMoveFile}
            onReorder={handleReorderFile}
            {...(tool.id === 'image-to-pdf' || IMAGE_TOOL_SET.includes(tool.id)
              ? { rotations, onRotate: handleRotateFile }
              : {})}
          />

          {showPageGrid && isPdfTool(tool.id) && (
            <PageGrid
              entries={entries}
              disabled={formDisabled}
              allowReorder={tool.id === 'merge' || tool.id === 'pdf-to-image'}
              allowRotate={tool.id === 'rotate-delete' || tool.id === 'pdf-to-image'}
              allowDelete={tool.id === 'rotate-delete' || tool.id === 'pdf-to-image'}
              selectedKey={selectedPageKey}
              onSelect={setSelectedPageKey}
              onChange={(next) => setEntries([...next])}
            />
          )}
        </div>

        <aside data-testid="right-column" className="flex min-w-0 flex-col gap-4 lg:col-span-5 lg:min-h-0 lg:overflow-hidden">
          <div data-testid="preview-panel" className="shrink-0">
            <Preview
              file={selectedFile}
              rotation={selectedFile ? (rotations[selectedFile.id] ?? 0) : 0}
              pdfPage={
                selectedEntry
                  ? {
                      fileId: selectedEntry.fileId,
                      page: selectedEntry.page,
                      rotation: selectedEntry.rotation,
                      deleted: selectedEntry.deleted,
                      fileName: selectedEntry.fileName,
                    }
                  : null
              }
            />
          </div>

          <div data-testid="options-scroll" className="relative min-h-0 flex-col gap-4 lg:flex lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          {isImageTool && (
            <ImageOptionsPanel
              tool={tool.id}
              state={options}
              onChange={setOptions}
              disabled={formDisabled}
              sourceInfo={imageInfo}
              outputFormat={options.format}
            />
          )}

          {tool.id === 'image-to-pdf' && (
            <>
              <section className={panelClass}>
                <h3 className="text-label-lg font-semibold text-on-surface">Ukuran halaman</h3>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ['image', 'Sesuai Gambar'],
                      ['a4', 'A4'],
                      ['letter', 'Letter'],
                    ] as const
                  ).map(([value, label]) => (
                    <label key={value} className={chipLabel(pdfPageSize === value)}>
                      <input
                        type="radio"
                        name="pdf-page-size"
                        value={value}
                        className="sr-only"
                        checked={pdfPageSize === value}
                        disabled={formDisabled}
                        onChange={() => setPdfPageSize(value)}
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <h3 className="text-label-lg font-semibold text-on-surface">Orientasi</h3>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ['auto', 'Otomatis'],
                      ['portrait', 'Potret'],
                      ['landscape', 'Lanskap'],
                    ] as const
                  ).map(([value, label]) => (
                    <label key={value} className={chipLabel(pdfOrientation === value)}>
                      <input
                        type="radio"
                        name="pdf-orientation"
                        value={value}
                        className="sr-only"
                        checked={pdfOrientation === value}
                        disabled={formDisabled}
                        onChange={() => setPdfOrientation(value)}
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <p className="text-label-md text-on-surface-variant">
                  Default Sesuai Gambar + Otomatis sama seperti sebelumnya (1 px = 1 pt). A4/Letter
                  menyesuaikan gambar di dalam halaman tanpa memotong.
                </p>
              </section>
              <p className="rounded-lg border border-outline-variant bg-surface-low p-4 text-body-md text-on-surface-variant">
                Urutan gambar di daftar menjadi urutan halaman PDF. Tombol ⟳ 90° memutar gambar searah jarum
                jam (akumulatif). WebP otomatis dikonversi agar kompatibel dengan standar PDF.
              </p>
            </>
          )}

          {tool.id === 'merge' && (
            <p className="rounded-lg border border-outline-variant bg-surface-low p-4 text-body-md text-on-surface-variant">
              Semua halaman dari {files.length} PDF digabung sesuai urutan di atas. Atur urutan file lewat
              daftar ↑/↓; urutan halaman hasil juga bisa disusun di grid bawah.
            </p>
          )}

          {tool.id === 'split' && (
            <section className={panelClass}>
              <h3 className="text-label-lg font-semibold text-on-surface">Mode pisah</h3>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['perPage', 'Pecah per halaman'],
                    ['extract', 'Ekstrak jadi satu PDF'],
                  ] as const
                ).map(([value, label]) => (
                  <label key={value} className={chipLabel(splitMode === value)}>
                    <input
                      type="radio"
                      name="split-mode"
                      className="sr-only"
                      checked={splitMode === value}
                      disabled={formDisabled}
                      onChange={() => setSplitMode(value)}
                    />
                    {label}
                  </label>
                ))}
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-label-md font-semibold text-on-surface-variant">
                  Halaman (kosongkan untuk semua, mis. 1-3, 5)
                </span>
                <input
                  type="text"
                  value={pagesInput}
                  disabled={formDisabled}
                  onChange={(event) => setPagesInput(event.target.value)}
                  className={`${inputClass} font-mono text-mono-sm font-medium`}
                  aria-label="Rentang halaman"
                />
              </label>
            </section>
          )}

          {tool.id === 'pdf-to-image' && (
            <section className={panelClass}>
              <h3 className="text-label-lg font-semibold text-on-surface">Opsi ekspor</h3>
              <label className="flex flex-col gap-1">
                <span className="text-label-md font-semibold text-on-surface-variant">
                  Halaman (kosongkan untuk semua, mis. 1, 3)
                </span>
                <input
                  type="text"
                  value={pagesInput}
                  disabled={formDisabled}
                  onChange={(event) => setPagesInput(event.target.value)}
                  className={`${inputClass} font-mono text-mono-sm font-medium`}
                  aria-label="Halaman yang diekspor"
                />
              </label>
              <div className="grid grid-cols-2 gap-1">
                {(['png', 'jpeg'] as const).map((format) => (
                  <label key={format} className={chipLabel(renderFormat === format)}>
                    <input
                      type="radio"
                      name="render-format"
                      className="sr-only"
                      checked={renderFormat === format}
                      disabled={formDisabled}
                      onChange={() => setRenderFormat(format)}
                    />
                    {format === 'png' ? 'PNG' : 'JPEG'}
                  </label>
                ))}
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-mono text-mono-sm font-medium text-on-surface-variant">
                  Skala: {renderScale}×
                </span>
                <select
                  value={renderScale}
                  disabled={formDisabled}
                  onChange={(event) => setRenderScale(Number(event.target.value))}
                  className={inputClass}
                >
                  <option value={1}>1× (72 dpi)</option>
                  <option value={2}>2× (144 dpi)</option>
                  <option value={3}>3× (216 dpi)</option>
                </select>
              </label>
            </section>
          )}
          </div>

          <div data-testid="action-panel" className="flex flex-col gap-2 rounded-lg border border-outline-variant bg-surface-low p-4 lg:shrink-0">
            <button
              type="button"
              onClick={() => void handleProcess()}
              disabled={!canProcess}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-primary-container px-4 text-label-lg font-semibold text-on-primary-container transition-opacity duration-[120ms] hover:opacity-90 disabled:opacity-50"
            >
              <Icon name="arrow-left-right" size={16} />
              {busy ? 'Memproses…' : processLabel}
            </button>
            {busy && (
              <div className="flex items-center justify-between gap-2 text-label-md font-semibold text-on-surface-variant">
                <span>
                  {progress ? `Memproses ${Math.min(progress.done + 1, progress.total)} dari ${progress.total}` : 'Memproses…'}
                </span>
                {isImageTool && (
                  <button
                    type="button"
                    onClick={() => void handleCancel()}
                    className="inline-flex min-h-[40px] items-center rounded-sm border border-outline-variant bg-surface-container px-3 text-label-md font-semibold text-on-surface transition-colors duration-[120ms] hover:border-error hover:text-error"
                  >
                    Batal
                  </button>
                )}
              </div>
            )}
            {!canProcess && !busy && (
              <p className="text-label-md text-on-surface-variant">
                {tool.id === 'merge'
                  ? 'Pilih minimal dua PDF untuk digabung.'
                  : files.length === 0
                    ? 'Pilih file terlebih dahulu.'
                    : optionProblem ?? 'Lengkapi opsi untuk melanjutkan.'}
              </p>
            )}
          </div>

          <div data-testid="result-panel" className="min-h-0 lg:max-h-[36vh] lg:shrink lg:overflow-y-auto">
            <ResultPanel
              summary={summary}
              save={save}
              saving={saving}
              onSave={() => void handleSave()}
              onReveal={() => void handleReveal()}
              onReset={() => void handleReset()}
              onRetryFailed={() => void handleRetryFailed()}
            />
          </div>
        </aside>
      </div>

      <footer className="mt-auto flex shrink-0 flex-wrap items-center gap-2 border-t border-outline-variant pt-3 font-mono text-mono-sm font-medium text-on-surface-variant">
        <span>{window.flipfile?.identity?.id ?? 'app.flipfile.converter'}</span>
        <span aria-hidden="true">·</span>
        <span>
          {files.length} file · {entries.length > 0 ? `${entries.filter((entry) => !entry.deleted).length} halaman · ` : ''}
          {summary ? 'selesai' : 'siap'}
        </span>
      </footer>
    </main>
  );
}

export { KIND_LABEL };
