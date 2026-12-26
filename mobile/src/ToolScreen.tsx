import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Image,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import {
  buildEntries,
  formatBytes,
  nextRotation,
  pageKey,
  parseImageOptions,
  renameBatch,
  retryTargets,
  type ErrorCode,
  type FileItem,
  type ImageFormat,
  type ImageOptions,
  type PageEntry,
} from '@flipfile/shared';

import { runProcess, type ProcessFailure, type ProcessOutput, type ProcessResult } from './engine';
import { PageGrid, usePdfThumbs } from './PageGrid';
import { Preview } from './Preview';
import { DragHandle } from './components/DragHandle';
import { dropTargetIndex } from './services/drag-reorder';
import { compactRange } from './services/page-range';
import { cleanupAppCacheNative } from './services/cache-store';
import { backDecision, shouldDeferCleanup } from './services/back-guard';
import { lockedCustomSize } from './services/resize-plan';
import { targetMaxBytes } from './services/target-bytes';
import { sizeComparison } from './services/result-summary';
import { mobileRegistry, pickFiles } from './services/file-picker';
import {
  cacheOutputsUri,
  clearSaveTarget,
  currentSaveTarget,
  pickSaveDirectory,
  saveOutputTo,
  shareOutput,
} from './services/output-store';
import { REJECT_LABEL, type CachedEntry, type RejectedFile } from './services/file-registry';
import { fontFamily, type Palette } from './theme';
import { Icon } from './Icon';
import { KIND_LABEL, acceptTextFor, type Tool } from './tools';
import { DeviceBadge, ThemeToggle } from './components/Chrome';

type Measurable = {
  measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void;
};

const ERROR_LABEL: Record<ErrorCode, string> = {
  UNSUPPORTED: 'Format ini belum didukung. Ganti file.',
  INVALID_INPUT: 'Opsi tidak valid. Periksa kembali pilihan Anda.',
  BAD_RANGE: 'Rentang tidak valid. Gunakan nomor halaman yang tersedia, misalnya 1-3, 5.',
  PDF_LOCKED: 'PDF ini terkunci. Pilih salinan tanpa kata sandi.',
  CORRUPT: 'File tidak dapat dibaca. Ganti file.',
  TARGET_UNMET: 'Ukuran target belum tercapai. Coba naikkan batas atau perkecil dimensi.',
  LIMIT: 'Coba proses lebih sedikit halaman atau file.',
  NO_ACCESS: 'Folder tidak bisa ditulis. Pilih lokasi lain.',
  NO_SPACE: 'Ruang penyimpanan tidak cukup.',
  SAVE_FAILED: 'Hasil masih tersedia di aplikasi. Coba simpan lagi.',
  RENDER_FAILED: 'Coba proses lebih sedikit halaman atau file.',
  SHARE_UNAVAILABLE: 'Hasil masih tersedia di aplikasi.',
  INTERNAL: 'Terjadi kesalahan tak terduga. Coba lagi.',
};

function Chip({
  label,
  active,
  palette,
  onPress,
}: {
  label: string;
  active: boolean;
  palette: Palette;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? palette.primaryContainer : palette.surfaceContainer,
          borderColor: active ? palette.primaryContainer : palette.outlineVariant,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Text style={[styles.chipText, { color: active ? palette.onPrimaryContainer : palette.onSurface }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Field({
  label,
  value,
  onChange,
  palette,
  placeholder,
  keyboardType = 'default',
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  palette: Palette;
  placeholder?: string;
  keyboardType?: 'default' | 'number-pad';
}) {
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: palette.onSurfaceVariant }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={palette.onSurfaceVariant}
        keyboardType={keyboardType}
        accessibilityLabel={label}
        style={[
          styles.input,
          { color: palette.onSurface, borderColor: palette.outlineVariant, backgroundColor: palette.surfaceLowest },
        ]}
      />
    </View>
  );
}

const FORMAT_LABEL: Record<ImageFormat, string> = { png: 'PNG', jpeg: 'JPEG', webp: 'WebP' };

function cacheRoot(): string {
  return cacheOutputsUri().replace(/\/outputs$/, '');
}

type ImageChoice = {
  format: ImageFormat;
  resize: 'none' | '50' | '75' | '1080p' | 'custom';
  width: string;
  height: string;
  lockRatio: boolean;
  quality: '85' | '70' | '50';
  compressMode: 'quality' | 'target';
  targetKb: string;
  background: string;
};

function buildOptions(choice: ImageChoice, format: ImageFormat): ImageOptions | null {
  const raw: Record<string, unknown> = { format };

  if (choice.resize === '50' || choice.resize === '75') {
    raw['resize'] = { mode: 'percent', value: Number(choice.resize) };
  } else if (choice.resize === '1080p') {
    raw['resize'] = { mode: '1080p' };
  } else if (choice.resize === 'custom') {
    const width = Number(choice.width);
    const height = Number(choice.height);
    if (!Number.isInteger(width) || !Number.isInteger(height)) return null;
    raw['resize'] = { mode: 'custom', width, height, lockRatio: choice.lockRatio };
  }

  if (format === 'jpeg') {
    raw['background'] = choice.background;
  }

  if (choice.compressMode === 'target') {
    // Target ukuran berlaku untuk semua format (PNG lossless akan melaporkan TARGET_UNMET).
    const maxBytes = targetMaxBytes(Number(choice.targetKb));
    if (maxBytes === null) return null;
    // SPEC §6 poin 5: KB = 1.000 byte (sama dengan desktop dan formatBytes).
    raw['compression'] = { mode: 'target', maxBytes };
  } else if (format !== 'png') {
    raw['compression'] = { mode: 'quality', quality: Number(choice.quality) };
  }

  const parsed = parseImageOptions(raw);
  return parsed.ok ? parsed.value : null;
}

export function ToolScreen({
  tool,
  palette,
  onBack,
}: {
  tool: Tool;
  palette: Palette;
  onBack: () => void;
}) {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [rejected, setRejected] = useState<RejectedFile[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [autoName, setAutoName] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragTarget, setDragTarget] = useState<number | null>(null);
  const rowLayouts = useRef<Record<string, { top: number; bottom: number }>>({});
  const rowRefs = useRef<Record<string, Measurable | null>>({});
  const cancelRef = useRef({ canceled: false });
  const namePlanRef = useRef<Record<string, string>>({});
  // Status job/simpan untuk penjaga Kembali (F-19) dan penundaan cleanup.
  const jobStateRef = useRef({ busy: false, saving: false });
  const pendingCleanupRef = useRef(false);
  const mountedRef = useRef(true);
  const setBusyFlag = useCallback((value: boolean) => {
    jobStateRef.current.busy = value;
    setBusy(value);
  }, []);
  const setSavingFlag = useCallback((value: boolean) => {
    jobStateRef.current.saving = value;
    setSaveBusy(value);
  }, []);
  const [outputs, setOutputs] = useState<ProcessOutput[]>([]);
  const [failures, setFailures] = useState<ProcessFailure[]>([]);
  const [saveDir, setSaveDir] = useState<string | null>(null);
  const [savedUris, setSavedUris] = useState<Record<string, string>>({});
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [choice, setChoice] = useState<ImageChoice>({
    format: 'png',
    resize: 'none',
    width: '',
    height: '',
    lockRatio: true,
    quality: '85',
    compressMode: 'quality',
    targetKb: '',
    background: '#FFFFFF',
  });
  const [pdfFormat, setPdfFormat] = useState<'png' | 'jpeg'>('jpeg');
  const [pdfScale, setPdfScale] = useState<1 | 2 | 3>(1);
  const [pdfPageSize, setPdfPageSize] = useState<'image' | 'a4' | 'letter'>('image');
  const [pdfOrientation, setPdfOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [range, setRange] = useState('');
  const [splitMode, setSplitMode] = useState<'perPage' | 'extract'>('perPage');
  const [rotations, setRotations] = useState<Record<string, 0 | 90 | 180 | 270>>({});
  const [pageEntries, setPageEntries] = useState<PageEntry[]>([]);
  const [selectedPageKey, setSelectedPageKey] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sourceSize, setSourceSize] = useState<{ width: number; height: number } | null>(null);

  // Gambar ke PDF tidak memakai grid halaman (desktop pun tidak): setiap gambar
  // hanya punya satu "halaman", sehingga label nomor halaman akan berulang "1".
  // Rotasi per gambar diatur di baris daftar file.
  const usesPageGrid =
    tool.id === 'merge' ||
    tool.id === 'split' ||
    tool.id === 'rotate-delete' ||
    tool.id === 'pdf-to-image';

  const firstPdfUri = useMemo(() => {
    const entry = mobileRegistry.listEntries().find((e) => e.item.kind === 'pdf');
    return entry?.cacheUri ?? null;
  }, [files]);

  const selectedFile = useMemo<FileItem | null>(
    () => files.find((file) => file.id === selectedId) ?? files[0] ?? null,
    [files, selectedId],
  );

  const selectedFileUri = useMemo(() => {
    if (!selectedFile) return null;
    return mobileRegistry.getEntry(selectedFile.id)?.cacheUri ?? null;
  }, [selectedFile, files]);

  useEffect(() => {
    // Dimensi sumber gambar terpilih untuk menghitung sisi lain saat "Kunci rasio"
    // aktif (F-02). Dibatalkan bila pilihan berganti sebelum selesai.
    let cancelled = false;
    setSourceSize(null);
    if (!selectedFileUri || selectedFile?.kind === 'pdf') return;
    const load = Image.getSize(selectedFileUri);
    if (load && typeof (load as Promise<{ width: number; height: number }>).then === 'function') {
      void (load as Promise<{ width: number; height: number }>)
        .then((size) => {
          if (!cancelled) setSourceSize({ width: size.width, height: size.height });
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
  }, [selectedFile?.kind, selectedFileUri]);

  const selectedEntry = useMemo<PageEntry | null>(
    () => pageEntries.find((entry) => pageKey(entry) === selectedPageKey) ?? null,
    [pageEntries, selectedPageKey],
  );

  const selectedPdfUri = useMemo(() => {
    if (!selectedEntry) return null;
    return mobileRegistry.getEntry(selectedEntry.fileId)?.cacheUri ?? null;
  }, [selectedEntry]);

  const thumbPages = useMemo(
    () => Array.from(new Set(pageEntries.map((entry) => entry.page))).sort((a, b) => a - b),
    [pageEntries],
  );

  const thumbs = usePdfThumbs(
    tool.id === 'pdf-to-image' || tool.id === 'split' || tool.id === 'rotate-delete'
      ? firstPdfUri
      : null,
    thumbPages,
    `${cacheRoot()}/thumbs`,
    usesPageGrid,
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // F-19: jangan bersihkan cache/registry saat job atau simpan masih aktif.
      if (shouldDeferCleanup(jobStateRef.current)) {
        pendingCleanupRef.current = true;
        return;
      }
      mobileRegistry.clear();
      clearSaveTarget();
      // Artefak cache milik aplikasi (flatten-*.jpg, ImageManipulator) sudah
      // tidak ditampilkan setelah layar alat ditutup (F-13).
      cleanupAppCacheNative();
    };
  }, [tool.id]);

  // Selesaikan pembersihan yang tertunda setelah job/simpan berakhir.
  const flushPendingCleanup = useCallback(() => {
    if (!pendingCleanupRef.current || mountedRef.current) return;
    if (shouldDeferCleanup(jobStateRef.current)) return;
    pendingCleanupRef.current = false;
    mobileRegistry.clear();
    clearSaveTarget();
    cleanupAppCacheNative();
  }, []);

  // Penjaga tombol Kembali (F-19): selama proses/simpan berjalan, tombol
  // ← Kembali dan tombol back Android tidak menutup layar; tampilkan pesan.
  // "tekan Batal" hanya disertakan untuk alat yang benar-benar punya tombol Batal
  // (batch gambar: tombol dirender saat `busy && isImageBatch`).
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const cancellableRef = useRef(false);
  const handleBack = useCallback(() => {
    const decision = backDecision({
      ...jobStateRef.current,
      cancellable: cancellableRef.current,
    });
    if (decision.allow) {
      onBackRef.current();
      return;
    }
    if (decision.message) setMessage(decision.message);
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => subscription.remove();
  }, [handleBack]);

  const refresh = useCallback(() => {
    const list = mobileRegistry.list();
    setFiles(list);
    // Gambar tidak punya pageCount; untuk keperluan halaman dihitung 1 per file.
    const asPages = list.map((item) =>
      item.kind === 'pdf' ? item : { ...item, pageCount: 1 },
    );
    setPageEntries((previous) => buildEntries(asPages, previous));
  }, []);

  // File yang dipilih di Beranda sudah ada di registry sebelum alat dibuka:
  // muat daftar awal agar file terbawa (tanpa memilih ulang).
  useEffect(() => {
    const list = mobileRegistry.list();
    if (list.length === 0) return;
    setFiles(list);
    const asPages = list.map((item) => (item.kind === 'pdf' ? item : { ...item, pageCount: 1 }));
    setPageEntries((previous) => buildEntries(asPages, previous));
  }, []);

  const handlePick = useCallback(async () => {
    if (busy) return;
    setBusyFlag(true);
    setMessage(null);
    setOutputs([]);
    setFailures([]);
    try {
      const picked = await pickFiles(tool.mimeTypes, tool.multiple);
      if (!picked.ok) {
        setRejected([{ name: tool.label, reason: picked.reason }]);
        return;
      }
      if (picked.canceled) {
        setMessage('Pemilihan dibatalkan. Daftar file tidak berubah.');
        return;
      }
      const result = await mobileRegistry.ingest(picked.assets, tool.accepts, tool.multiple);
      refresh();
      setRejected(result.rejected);
      if (result.added.length === 0 && result.rejected.length === 0) {
        setMessage('Tidak ada file yang ditambahkan.');
      }
    } finally {
      setBusyFlag(false);
      flushPendingCleanup();
    }
  }, [busy, tool, refresh, setBusyFlag, flushPendingCleanup]);

  const handleRemove = useCallback(
    (id: string) => {
      mobileRegistry.remove(id);
      refresh();
      setMessage(null);
    },
    [refresh],
  );

  const handleRotateFile = useCallback((id: string) => {
    setRotations((current) => {
      const next = nextRotation(current[id] ?? 0);
      const updated = { ...current };
      if (next === 0) delete updated[id];
      else updated[id] = next;
      return updated;
    });
  }, []);

  const handleMoveFile = useCallback(
    (id: string, direction: -1 | 1) => {
      if (mobileRegistry.moveFile(id, direction)) {
        refresh();
        setMessage(null);
      }
    },
    [refresh],
  );

  const measureRows = useCallback((): Promise<void> => {
    const items = mobileRegistry.list();
    return new Promise((resolve) => {
      let pending = items.length;
      if (pending === 0) {
        resolve();
        return;
      }
      for (const item of items) {
        const node = rowRefs.current[item.id];
        if (!node) {
          pending -= 1;
          continue;
        }
        node.measureInWindow((_x: number, y: number, _w: number, height: number) => {
          rowLayouts.current[item.id] = { top: y, bottom: y + height };
          pending -= 1;
          if (pending <= 0) resolve();
        });
      }
      if (pending <= 0) resolve();
    });
  }, []);

  const handleDragStart = useCallback(
    (id: string) => {
      setDragId(id);
      setDragTarget(null);
      void measureRows();
    },
    [measureRows],
  );

  const handleDragMove = useCallback((pageY: number) => {
    const rows = mobileRegistry.list().map((item) => rowLayouts.current[item.id]);
    if (rows.some((row) => !row)) return;
    setDragTarget(dropTargetIndex(rows as { top: number; bottom: number }[], pageY));
  }, []);

  const handleDragEnd = useCallback(
    (id: string, pageY: number, canceled: boolean) => {
      const rows = mobileRegistry.list().map((item) => rowLayouts.current[item.id]);
      setDragId(null);
      setDragTarget(null);
      if (canceled || rows.length === 0 || rows.some((row) => !row)) return;
      const to = dropTargetIndex(rows as { top: number; bottom: number }[], pageY);
      if (to === null) return;
      const from = mobileRegistry.list().findIndex((item) => item.id === id);
      if (from === to) return;
      if (mobileRegistry.moveFileTo(id, to)) {
        refresh();
        setMessage(null);
      }
    },
    [refresh],
  );

  const handleVerify = useCallback(() => {
    const checked = mobileRegistry.verifyAll();
    setFiles(checked.valid);
    if (checked.missing.length > 0) {
      setRejected(checked.missing);
      setMessage('Sebagian file cache tidak tersedia. Pilih ulang file yang hilang.');
    } else {
      setRejected([]);
      setMessage('Semua file lokal siap di cache aplikasi.');
    }
  }, []);

  const reorderable =
    tool.id === 'image-to-pdf' ||
    tool.id === 'merge' ||
    tool.id === 'convert' ||
    tool.id === 'compress' ||
    tool.id === 'resize';
  const rotatable = tool.id === 'image-to-pdf' || tool.id === 'convert';
  const isImageBatch =
    tool.id === 'convert' || tool.id === 'compress' || tool.id === 'resize';
  cancellableRef.current = isImageBatch;
  const sizeLine = sizeComparison(outputs);

  const handleWidthChange = useCallback(
    (value: string) => {
      setChoice((c) => {
        if (!c.lockRatio || !sourceSize || !/^\d+$/.test(value)) return { ...c, width: value };
        const next = lockedCustomSize(sourceSize, 'width', Number(value));
        return { ...c, width: value, height: String(next.height) };
      });
    },
    [sourceSize],
  );

  const handleHeightChange = useCallback(
    (value: string) => {
      setChoice((c) => {
        if (!c.lockRatio || !sourceSize || !/^\d+$/.test(value)) return { ...c, height: value };
        const next = lockedCustomSize(sourceSize, 'height', Number(value));
        return { ...c, width: String(next.width), height: value };
      });
    },
    [sourceSize],
  );

  const handleToggleLockRatio = useCallback(() => {
    setChoice((c) => {
      const next = { ...c, lockRatio: !c.lockRatio };
      // Saat kunci diaktifkan, tinggi diselaraskan dengan lebar yang sudah ada.
      if (next.lockRatio && sourceSize && /^\d+$/.test(c.width)) {
        next.height = String(lockedCustomSize(sourceSize, 'width', Number(c.width)).height);
      }
      return next;
    });
  }, [sourceSize]);
  const canRun = files.length > 0 && !busy && (tool.id !== 'merge' || files.length >= 2);

  const runJob = useCallback(
    async (targets?: readonly CachedEntry[]) => {
      const entries = targets ?? mobileRegistry.listEntries();
      const isRetry = targets !== undefined;
      if (!isRetry) {
        if (!canRun) return;
        setOutputs([]);
        setFailures([]);
        setSavedUris({});
        setSaveMessage(null);
        namePlanRef.current = {};
      }
      setBusyFlag(true);
      setMessage(null);
      cancelRef.current = { canceled: false };
      setProgress('Memproses…');
      try {
        const id = tool.id;
        let result: ProcessResult;

        if (id === 'convert' || id === 'compress' || id === 'resize') {
          const perFileOptions: Record<string, ImageOptions> = {};
          const fallback = buildOptions(choice, choice.format);
          if (!fallback) {
            setMessage('Opsi tidak valid. Periksa dimensi kustom.');
            return;
          }
          const formats: ImageFormat[] = [];
          for (const entry of entries) {
            const kind = entry.item.kind;
            const format: ImageFormat =
              id === 'convert' ? choice.format : kind === 'pdf' ? 'jpeg' : kind;
            const opts = buildOptions({ ...choice, format }, format);
            if (!opts) {
              setMessage('Opsi tidak valid. Periksa dimensi kustom.');
              return;
            }
            const rotation = rotations[entry.item.id] ?? 0;
            perFileOptions[entry.item.id] =
              rotation === 0 ? opts : { ...opts, rotation };
            formats.push(format);
          }

          // Nama otomatis (hasil_1.png, ...) mengikuti urutan pilihan; peta nama
          // disimpan agar "Ulangi yang gagal" memakai nomor asli.
          if (autoName) {
            if (Object.keys(namePlanRef.current).length === 0) {
              const names = renameBatch({ count: entries.length, extension: formats });
              entries.forEach((entry, index) => {
                const name = names[index];
                if (name) namePlanRef.current[entry.item.id] = name;
              });
            }
          }

          result = await runProcess(
            {
              tool: id,
              entries,
              options: fallback,
              perFileOptions,
              ...(autoName ? { outputNames: namePlanRef.current } : {}),
            },
            (p) => setProgress(`Memproses ${p.done + 1} dari ${p.total}${p.name ? ` · ${p.name}` : ''}`),
            { isCanceled: () => cancelRef.current.canceled },
          );
        } else if (id === 'image-to-pdf') {
          // Urutan daftar file = urutan halaman; rotasi per gambar ikut dikirim.
          const active: Record<string, 0 | 90 | 180 | 270> = {};
          for (const entry of entries) {
            const rot = rotations[entry.item.id];
            if (rot) active[entry.item.id] = rot;
          }
          result = await runProcess({
            tool: id,
            entries,
            imageRotations: active,
            pdfPageSize,
            pdfOrientation,
          });
        } else if (id === 'merge') {
          const order = pageEntries
            .filter((entry) => !entry.deleted)
            .map((entry) => ({ fileId: entry.fileId, page: entry.page }));
          if (order.length === 0) {
            setMessage('Tidak ada halaman yang tersisa. Urungkan tanda hapus.');
            return;
          }
          result = await runProcess({ tool: id, entries, mergeOrder: order });
        } else if (id === 'split') {
          const kept = pageEntries.filter((entry) => !entry.deleted).map((entry) => entry.page);
          const pages = range.trim() || (kept.length > 0 ? compactRange(kept) : undefined);
          result = await runProcess({ tool: id, entries, splitMode, splitPages: pages });
        } else if (id === 'rotate-delete') {
          const remaining = pageEntries.filter((entry) => !entry.deleted).length;
          if (remaining === 0) {
            setMessage('Minimal satu halaman harus tersisa. Urungkan tanda hapus.');
            return;
          }
          const edits = pageEntries
            .map((entry) =>
              entry.deleted
                ? { page: entry.page, delete: true as const }
                : entry.rotation
                  ? { page: entry.page, rotate: (entry.rotation % 360) as 90 | 180 | 270 }
                  : null,
            )
            .filter((edit): edit is { page: number; delete: true } | { page: number; rotate: 90 | 180 | 270 } => edit !== null);
          if (edits.length === 0) {
            setMessage('Belum ada perubahan halaman. Putar atau tandai hapus dulu.');
            return;
          }
          result = await runProcess({ tool: id, entries, pageEdits: edits });
        } else if (id === 'pdf-to-image') {
          const kept = pageEntries.filter((entry) => !entry.deleted).map((entry) => entry.page);
          const pageRotations: Record<number, number> = {};
          for (const entry of pageEntries) {
            if (entry.rotation !== 0 && !entry.deleted) pageRotations[entry.page] = entry.rotation;
          }
          result = await runProcess({
            tool: id,
            entries,
            pdfRange: range.trim() || (kept.length > 0 ? compactRange(kept) : undefined),
            pdfFormat,
            pdfScale,
            pageRotations,
          });
        } else {
          result = { ok: false, outputs: [], failures: [], canceled: false };
        }

        const retriedIds = new Set(entries.map((entry) => entry.item.id));
        setOutputs((previous) => (isRetry ? [...previous, ...result.outputs] : result.outputs));
        setFailures((previous) => {
          if (!isRetry) return result.failures;
          const remaining = previous.filter(
            (failure) => !failure.fileId || !retriedIds.has(failure.fileId),
          );
          return [...remaining, ...result.failures];
        });

        const totalOut = (isRetry ? outputs.length : 0) + result.outputs.length;
        const totalFail = result.failures.length;
        if (result.canceled) {
          setMessage(
            totalOut > 0
              ? `Proses dibatalkan. ${totalOut} file yang sudah jadi tetap tersedia.`
              : 'Proses dibatalkan.',
          );
        } else if (totalOut > 0 && totalFail > 0) {
          setMessage(`${totalOut} file siap disimpan. ${totalFail} file tidak dapat dibaca.`);
        } else if (totalOut > 0) {
          setMessage(
            totalOut === 1
              ? 'Satu file siap. Tersimpan sementara di cache aplikasi.'
              : `${totalOut} file siap. Tersimpan sementara di cache aplikasi.`,
          );
        } else if (totalFail > 0) {
          setMessage(`${totalFail} file tidak dapat diproses.`);
        } else {
          setMessage('Tidak ada hasil yang dibuat.');
        }
      } catch {
        setMessage('Proses gagal. Coba lagi.');
      } finally {
        setBusyFlag(false);
        setProgress(null);
        flushPendingCleanup();
      }
    },
    [canRun, tool, choice, splitMode, range, pageEntries, pdfFormat, pdfScale, pdfPageSize, pdfOrientation, rotations, autoName, outputs.length, setBusyFlag, flushPendingCleanup],
  );

  const handleRun = useCallback(() => {
    void runJob();
  }, [runJob]);

  const handleCancel = useCallback(() => {
    cancelRef.current.canceled = true;
    setProgress('Membatalkan…');
  }, []);

  const handleRetryFailed = useCallback(() => {
    if (!isImageBatch) return;
    const entries = mobileRegistry.listEntries();
    const targets = retryTargets(
      entries.map((entry) => entry.item),
      failures,
    );
    const targetIds = new Set(targets.map((item) => item.id));
    const retryEntries = entries.filter((entry) => targetIds.has(entry.item.id));
    if (retryEntries.length === 0) {
      setMessage('Tidak ada item gagal yang bisa diulang.');
      return;
    }
    void runJob(retryEntries);
  }, [failures, isImageBatch, runJob]);

  const handlePickFolder = useCallback(async () => {
    const picked = await pickSaveDirectory();
    if (picked.ok) {
      setSaveDir(picked.value.uri);
      setSaveMessage(`Folder tujuan: ${picked.value.name}`);
    } else if (picked.code === 'INVALID_INPUT') {
      setSaveMessage('Pemilihan folder dibatalkan.');
    } else {
      setSaveMessage('Folder tidak bisa diakses. Coba folder lain.');
    }
  }, []);

  const handleSaveAll = useCallback(async () => {
    const dir = currentSaveTarget();
    if (!dir || saveBusy) return;
    setSavingFlag(true);
    setSaveMessage(null);
    const nextSaved: Record<string, string> = {};
    let okCount = 0;
    let failed = 0;
    let failureCode: string | null = null;
    for (const output of outputs) {
      if (!output.fileUri) {
        failed += 1;
        continue;
      }
      const result = await saveOutputTo(dir, output.fileUri, output.name);
      if (result.ok) {
        okCount += 1;
        nextSaved[output.fileUri] = result.value.uri;
      } else {
        failed += 1;
        failureCode = result.code;
      }
    }
    setSavedUris((prev) => ({ ...prev, ...nextSaved }));
    const failureReason =
      failed === 0
        ? null
        : failureCode === 'NO_SPACE'
          ? 'Ruang penyimpanan tidak cukup.'
          : failureCode === 'NO_ACCESS'
            ? 'Folder tidak bisa ditulis.'
            : null;
    setSaveMessage(
      failed === 0
        ? `${okCount} file tersimpan di folder tujuan.`
        : failureReason
          ? `${okCount} file tersimpan, ${failed} gagal. ${failureReason} Hasil tetap ada di cache aplikasi.`
          : `${okCount} file tersimpan, ${failed} gagal. Hasil tetap ada di cache aplikasi.`,
    );
    setSavingFlag(false);
    flushPendingCleanup();
  }, [outputs, saveBusy, setSavingFlag, flushPendingCleanup]);

  const handleShare = useCallback(async (output: ProcessOutput) => {
    if (!output.fileUri) {
      setSaveMessage('Hasil tidak tersedia untuk dibagikan.');
      return;
    }
    const shared = await shareOutput(output.fileUri, output.name);
    setSaveMessage(
      shared.ok
        ? 'Lembar Bagikan dibuka. Belum tentu terkirim.'
        : 'Lembar Bagikan tidak tersedia. Hasil tetap ada di cache aplikasi.',
    );
  }, []);

  const [sheetOpen, setSheetOpen] = useState(false);
  // Android edge-to-edge tidak mengecilkan jendela saat keyboard muncul; bottom
  // sheet digeser sebesar tinggi keyboard agar kolom input tidak tertutup.
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const { height: windowHeight } = useWindowDimensions();
  // Sisakan ruang untuk status bar/judul layar agar sheet tidak terpotong di atas
  // saat keyboard menekan sheet dari bawah.
  const sheetMaxHeight = Math.max(
    240,
    Math.min(windowHeight * 0.85, windowHeight - keyboardHeight - 96),
  );

  useEffect(() => {
    if (!sheetOpen) {
      setKeyboardHeight(0);
      return;
    }
    const show = Keyboard.addListener('keyboardDidShow', (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [sheetOpen]);

  return (
    <View style={[styles.screen, { backgroundColor: palette.surface }]}>
      <View style={[styles.topBar, { borderColor: palette.outlineVariant, backgroundColor: palette.surface }]}>
        <Pressable
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Kembali ke beranda"
          style={({ pressed }) => [
            styles.backButton,
            { borderColor: palette.outlineVariant, backgroundColor: palette.surfaceLow, opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <Icon name="arrow-left" size={16} color={palette.onSurface} />
          <Text style={[styles.backText, { color: palette.onSurface }]}>Kembali</Text>
        </Pressable>
        <View style={styles.topRight}>
          <DeviceBadge />
          <ThemeToggle />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={dragId === null}
      >
        <View style={styles.titleBlock}>
          <Text style={[styles.title, { color: palette.onSurface }]} accessibilityRole="header">
            {tool.label}
          </Text>
          <Text style={[styles.tagline, { color: palette.onSurfaceVariant }]}>{tool.hint}</Text>
        </View>

        <View
          style={[
            styles.pickerBox,
            { backgroundColor: palette.surfaceLow, borderColor: palette.outlineVariant },
          ]}
        >
          <View style={styles.pickerRow}>
            <View style={[styles.pickerIcon, { backgroundColor: palette.surfaceContainer }]}>
              <Icon name="cloud-upload" size={20} color={palette.primary} />
            </View>
            <Text style={[styles.cardBody, { color: palette.onSurfaceVariant, flex: 1 }]}>
              {acceptTextFor(tool.accepts, tool.multiple)}
            </Text>
          </View>
          <Pressable
            onPress={handlePick}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`Pilih file untuk ${tool.label}`}
            style={({ pressed }) => [
              styles.primaryButton,
              {
                backgroundColor: palette.primaryContainer,
                opacity: busy ? 0.6 : pressed ? 0.88 : 1,
              },
            ]}
          >
            <Icon name="folder-open" size={16} color={palette.onPrimaryContainer} />
            <Text style={[styles.primaryButtonText, { color: palette.onPrimaryContainer }]}>
              {busy ? 'Bekerja…' : files.length > 0 && tool.multiple ? 'Tambah file' : 'Pilih file'}
            </Text>
          </Pressable>
        </View>

        {message ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.notice,
              { backgroundColor: palette.surfaceLow, borderColor: palette.outlineVariant },
            ]}
          >
            <Icon name="info" size={18} color={palette.primary} />
            <Text style={[styles.noticeText, { color: palette.onSurface, flex: 1 }]}>{message}</Text>
          </View>
        ) : null}

        {rejected.length > 0 ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.notice,
              { backgroundColor: palette.errorContainer, borderColor: palette.error },
            ]}
          >
            <Icon name="circle-alert" size={18} color={palette.error} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.noticeTitle, { color: palette.onErrorContainer }]}>
                Sebagian file ditolak
              </Text>
              {rejected.map((item, idx) => (
                <Text key={`${item.name}-${idx}`} style={[styles.noticeText, { color: palette.onErrorContainer }]}>
                  {item.name}: {REJECT_LABEL[item.reason]}
                </Text>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.listHeader}>
          <Text style={[styles.section, { color: palette.onSurface, marginTop: 0 }]}>
            File dipilih ({files.length})
          </Text>
          {files.length > 0 ? (
            <Pressable
              onPress={handleVerify}
              accessibilityRole="button"
              accessibilityLabel="Periksa ketersediaan file di cache"
              style={styles.textButton}
            >
              <Text style={[styles.textButtonLabel, { color: palette.primary }]}>Cek file</Text>
            </Pressable>
          ) : null}
        </View>

        {files.length === 0 ? (
          <Text style={[styles.emptyText, { color: palette.onSurfaceVariant }]}>
            Belum ada file. File disimpan sementara di cache aplikasi tanpa menimpa file asli.
          </Text>
        ) : (
          <View style={styles.fileList}>
            {files.map((file, index) => (
              <Pressable
                key={file.id}
                onPress={() => setSelectedId(file.id)}
                ref={(node) => {
                  rowRefs.current[file.id] = node as unknown as Measurable | null;
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedFile?.id === file.id }}
                accessibilityLabel={`Pilih ${file.name} untuk pratinjau`}
                style={[
                  styles.fileRow,
                  {
                    backgroundColor:
                      dragTarget === index && dragId !== file.id
                        ? palette.primaryContainer
                        : selectedFile?.id === file.id
                          ? palette.surfaceContainer
                          : palette.surfaceLow,
                    borderColor:
                      dragTarget === index && dragId !== file.id
                        ? palette.primary
                        : selectedFile?.id === file.id
                          ? palette.primary
                          : palette.outlineVariant,
                    opacity: dragId === file.id ? 0.6 : 1,
                  },
                ]}
              >
                <View style={styles.fileTop}>
                  {reorderable ? (
                    <DragHandle
                      label={`Seret ${file.name} untuk ubah urutan`}
                      color={palette.onSurfaceVariant}
                      disabled={busy}
                      onStart={() => handleDragStart(file.id)}
                      onMove={handleDragMove}
                      onEnd={(pageY, canceled) => handleDragEnd(file.id, pageY, canceled)}
                    />
                  ) : null}
                  <Text style={[styles.fileIndex, { color: palette.onSurfaceVariant }]}>
                    {index + 1}
                  </Text>
                  <FileThumb
                    uri={mobileRegistry.getEntry(file.id)?.cacheUri ?? null}
                    kind={file.kind}
                    palette={palette}
                  />
                  <View style={styles.fileMeta}>
                    <Text style={[styles.fileName, { color: palette.onSurface }]} numberOfLines={2}>
                      {file.name}
                    </Text>
                    <Text style={[styles.monoText, { color: palette.onSurfaceVariant }]}>
                      {KIND_LABEL[file.kind]} · {formatBytes(file.sizeBytes)}
                      {file.pageCount !== undefined ? ` · ${file.pageCount} halaman` : ''}
                      {rotatable && rotations[file.id]
                        ? ` · Diputar ${rotations[file.id]}°`
                        : ''}
                    </Text>
                  </View>
                </View>
                <View style={styles.fileActions}>
                  {rotatable ? (
                    <Pressable
                      onPress={() => handleRotateFile(file.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Putar ${file.name} 90 derajat`}
                      style={({ pressed }) => [
                        styles.iconButton,
                        { borderColor: palette.outlineVariant, backgroundColor: palette.surfaceContainer, opacity: pressed ? 0.7 : 1 },
                      ]}
                    >
                      <Icon name="rotate-cw" size={14} color={palette.onSurface} />
                      <Text style={[styles.iconButtonText, { color: palette.onSurface }]}>90°</Text>
                    </Pressable>
                  ) : null}
                  {reorderable ? (
                    <>
                      <Pressable
                        onPress={() => handleMoveFile(file.id, -1)}
                        disabled={index === 0}
                        accessibilityRole="button"
                        accessibilityLabel={`Naikkan ${file.name}`}
                        style={({ pressed }) => [
                          styles.iconOnly,
                          {
                            borderColor: palette.outlineVariant,
                            backgroundColor: palette.surfaceContainer,
                            opacity: index === 0 ? 0.4 : pressed ? 0.7 : 1,
                          },
                        ]}
                      >
                        <Icon name="arrow-up" size={16} color={palette.onSurface} />
                      </Pressable>
                      <Pressable
                        onPress={() => handleMoveFile(file.id, 1)}
                        disabled={index === files.length - 1}
                        accessibilityRole="button"
                        accessibilityLabel={`Turunkan ${file.name}`}
                        style={({ pressed }) => [
                          styles.iconOnly,
                          {
                            borderColor: palette.outlineVariant,
                            backgroundColor: palette.surfaceContainer,
                            opacity: index === files.length - 1 ? 0.4 : pressed ? 0.7 : 1,
                          },
                        ]}
                      >
                        <Icon name="arrow-down" size={16} color={palette.onSurface} />
                      </Pressable>
                    </>
                  ) : null}
                  <Pressable
                    onPress={() => handleRemove(file.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Hapus ${file.name} dari daftar`}
                    style={({ pressed }) => [
                      styles.removeButton,
                      { borderColor: palette.error, backgroundColor: palette.errorContainer, opacity: pressed ? 0.7 : 1 },
                    ]}
                  >
                    <Icon name="trash-2" size={14} color={palette.error} />
                    <Text style={[styles.removeText, { color: palette.onErrorContainer }]}>Hapus</Text>
                  </Pressable>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {files.length > 0 ? (
          <Preview
            file={selectedFile}
            fileUri={selectedFileUri}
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
            pdfUri={selectedPdfUri}
            rotation={
              selectedFile
                ? selectedEntry?.rotation ?? (rotations[selectedFile.id] ?? 0)
                : 0
            }
            thumbsDir={`${cacheRoot()}/thumbs`}
            palette={palette}
          />
        ) : null}

        {files.length > 0 && usesPageGrid && pageEntries.length > 0 ? (
          <View style={styles.options}>
            <Text style={[styles.section, { color: palette.onSurface, marginTop: 0 }]}>
              Halaman ({pageEntries.length})
            </Text>
            <PageGrid
              entries={pageEntries}
              palette={palette}
              thumbs={Object.fromEntries(
                pageEntries.map((entry) => [pageKey(entry), thumbs[entry.page] ?? '']),
              )}
              selectedKey={selectedPageKey}
              onSelect={setSelectedPageKey}
              onChange={setPageEntries}
              allowReorder={tool.id !== 'split' && tool.id !== 'rotate-delete' && tool.id !== 'pdf-to-image'}
              allowDelete={tool.id === 'merge' || tool.id === 'rotate-delete' || tool.id === 'pdf-to-image'}
            />
          </View>
        ) : null}

        {outputs.length > 0 ? (
          <View style={[styles.resultBox, { borderColor: palette.outlineVariant, backgroundColor: palette.surfaceLow }]}>
            <Text style={[styles.section, { color: palette.onSurface, marginTop: 0 }]}>Hasil</Text>
            <Text style={[styles.cardBody, { color: palette.onSurfaceVariant }]}>
              Siap disimpan di cache aplikasi.
            </Text>
            {outputs.map((output, idx) => {
              const saved = output.fileUri ? savedUris[output.fileUri] : undefined;
              return (
                <View
                  key={`${output.name}-${idx}`}
                  style={[
                    styles.fileRow,
                    { backgroundColor: palette.surfaceContainer, borderColor: palette.outlineVariant },
                  ]}
                >
                  <View style={styles.fileMeta}>
                    <Text style={[styles.fileName, { color: palette.onSurface }]} numberOfLines={2}>
                      {output.name}
                    </Text>
                    <Text style={[styles.monoText, { color: palette.onSurfaceVariant }]}>
                      {formatBytes(output.sizeBytes)} · {output.uri ? 'tersedia' : 'gagal ditulis'}
                      {saved ? ' · tersimpan' : ''}
                    </Text>
                  </View>
                </View>
              );
            })}

            {sizeLine ? (
              <Text style={[styles.monoText, { color: palette.onSurfaceVariant }]}>{sizeLine}</Text>
            ) : null}

            <View style={styles.chipRow}>
              <Pressable
                onPress={() => void handlePickFolder()}
                accessibilityRole="button"
                accessibilityLabel="Pilih folder tujuan simpan"
                style={({ pressed }) => [
                  styles.secondaryButton,
                  {
                    borderColor: palette.outlineVariant,
                    backgroundColor: palette.surfaceContainer,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text style={[styles.secondaryButtonText, { color: palette.onSurface }]}>
                  {saveDir ? 'Ganti folder' : 'Pilih folder'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void handleSaveAll()}
                disabled={!saveDir || saveBusy}
                accessibilityRole="button"
                accessibilityLabel="Simpan semua hasil ke folder tujuan"
                style={({ pressed }) => [
                  styles.primaryButton,
                  {
                    flex: 1,
                    backgroundColor: palette.primaryContainer,
                    opacity: !saveDir || saveBusy ? 0.5 : pressed ? 0.88 : 1,
                  },
                ]}
              >
                <Text style={[styles.primaryButtonText, { color: palette.onPrimaryContainer }]}>
                  {saveBusy ? 'Menyimpan…' : outputs.length > 1 ? 'Simpan semua' : 'Simpan'}
                </Text>
              </Pressable>
            </View>

            {outputs.map((output, idx) => (
              <Pressable
                key={`share-${output.name}-${idx}`}
                onPress={() => void handleShare(output)}
                accessibilityRole="button"
                accessibilityLabel={`Bagikan ${output.name}`}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  {
                    borderColor: palette.outlineVariant,
                    backgroundColor: palette.surfaceContainer,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text style={[styles.secondaryButtonText, { color: palette.onSurface }]}>
                  Bagikan {output.name}
                </Text>
              </Pressable>
            ))}

            <Text style={[styles.cardBody, { color: palette.onSurfaceVariant }]}>
              {saveMessage ??
                'Cache aplikasi bisa dibersihkan sistem. Simpan ke folder agar file tetap ada. Aplikasi penerima Bagikan dapat mengirim file lewat internet.'}
            </Text>
          </View>
        ) : null}

        {failures.length > 0 ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.notice,
              { backgroundColor: palette.errorContainer, borderColor: palette.error },
            ]}
          >
            <Icon name="circle-alert" size={18} color={palette.error} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.noticeTitle, { color: palette.onErrorContainer }]}>Sebagian gagal</Text>
              {failures.map((failure, idx) => (
                <Text key={`${failure.name}-${idx}`} style={[styles.noticeText, { color: palette.onErrorContainer }]}>
                  {failure.name}: {ERROR_LABEL[failure.code]}
                </Text>
              ))}
              {isImageBatch && failures.some((failure) => failure.fileId) ? (
                <Pressable
                  onPress={handleRetryFailed}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel="Ulangi hanya item yang gagal"
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    {
                      borderColor: palette.outlineVariant,
                      backgroundColor: palette.surfaceContainer,
                      opacity: busy ? 0.5 : pressed ? 0.75 : 1,
                      marginTop: 8,
                    },
                  ]}
                >
                  <Text style={[styles.secondaryButtonText, { color: palette.onSurface }]}>
                    Ulangi yang gagal
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {files.length > 0 ? (
        <View
          style={[
            styles.bottomBar,
            { backgroundColor: palette.surfaceLow, borderColor: palette.outlineVariant },
          ]}
        >
          {busy ? (
            <View style={styles.bottomBusy}>
              <Text style={[styles.bottomBusyText, { color: palette.onSurfaceVariant }]} numberOfLines={2}>
                {progress ?? 'Memproses…'}
              </Text>
              {isImageBatch ? (
                <Pressable
                  onPress={handleCancel}
                  accessibilityRole="button"
                  accessibilityLabel="Batalkan proses"
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    {
                      borderColor: palette.outlineVariant,
                      backgroundColor: palette.surfaceContainer,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.secondaryButtonText, { color: palette.error }]}>Batal</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <View style={styles.bottomRow}>
            <Pressable
              onPress={() => setSheetOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Buka opsi"
              style={({ pressed }) => [
                styles.optionsButton,
                {
                  backgroundColor: palette.surfaceContainer,
                  borderColor: palette.outlineVariant,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Icon name="sliders-horizontal" size={16} color={palette.onSurface} />
              <Text style={[styles.optionsButtonText, { color: palette.onSurface }]}>Opsi</Text>
            </Pressable>
            <Pressable
              onPress={handleRun}
              disabled={!canRun}
              accessibilityRole="button"
              accessibilityLabel={tool.actionLabel}
              style={({ pressed }) => [
                styles.actionButton,
                {
                  backgroundColor: palette.primaryContainer,
                  opacity: !canRun ? 0.5 : pressed ? 0.88 : 1,
                },
              ]}
            >
              <Icon name="arrow-left-right" size={16} color={palette.onPrimaryContainer} />
              <Text style={[styles.actionButtonText, { color: palette.onPrimaryContainer }]} numberOfLines={1}>
                {busy ? (progress ?? 'Memproses…') : tool.actionLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Modal
        visible={sheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSheetOpen(false)}
      >
        <View style={styles.sheetBackdropWrap}>
          <Pressable
            style={[styles.sheetBackdrop, { backgroundColor: 'rgba(7,11,20,0.6)' }]}
            onPress={() => setSheetOpen(false)}
            accessibilityLabel="Tutup opsi"
          />
          <View style={[styles.sheetKeyboardWrap, { paddingBottom: keyboardHeight }]}>
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: palette.surfaceLow,
                borderColor: palette.outlineVariant,
                maxHeight: sheetMaxHeight,
              },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: palette.onSurface }]}>Opsi</Text>
              <Pressable
                onPress={() => setSheetOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Tutup opsi"
                style={({ pressed }) => [
                  styles.sheetClose,
                  { backgroundColor: palette.surfaceContainer, opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <Icon name="chevron-down" size={20} color={palette.onSurface} />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={styles.sheetContent}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.options}>
          {isImageBatch && files.length > 1 ? (
            <View style={styles.chipRow}>
              <Chip
                label="Nama otomatis (hasil_1, hasil_2, …)"
                active={autoName}
                palette={palette}
                onPress={() => setAutoName((value) => !value)}
              />
            </View>
          ) : null}

          {tool.id === 'convert' ? (
            <>
              <View style={styles.chipRow}>
                {(['png', 'jpeg', 'webp'] as ImageFormat[]).map((fmt) => (
                  <Chip
                    key={fmt}
                    label={FORMAT_LABEL[fmt]}
                    active={choice.format === fmt}
                    palette={palette}
                    onPress={() => setChoice((c) => ({ ...c, format: fmt }))}
                  />
                ))}
              </View>
              {choice.format === 'jpeg' ? (
                <View style={styles.chipRow}>
                  {(['#FFFFFF', '#000000', '#3B82F6'] as const).map((color) => (
                    <Chip
                      key={color}
                      label={color === '#FFFFFF' ? 'Latar putih' : color === '#000000' ? 'Latar hitam' : 'Latar biru'}
                      active={choice.background === color}
                      palette={palette}
                      onPress={() => setChoice((c) => ({ ...c, background: color }))}
                    />
                  ))}
                </View>
              ) : null}
            </>
          ) : null}

          {tool.id === 'compress' ? (
            <>
              <View style={styles.chipRow}>
                <Chip
                  label="Kualitas"
                  active={choice.compressMode === 'quality'}
                  palette={palette}
                  onPress={() => setChoice((c) => ({ ...c, compressMode: 'quality' }))}
                />
                <Chip
                  label="Target ukuran"
                  active={choice.compressMode === 'target'}
                  palette={palette}
                  onPress={() => setChoice((c) => ({ ...c, compressMode: 'target' }))}
                />
              </View>
              {choice.compressMode === 'target' ? (
                <Field
                  label="Target maksimum (KB)"
                  value={choice.targetKb}
                  onChange={(targetKb) => setChoice((c) => ({ ...c, targetKb }))}
                  palette={palette}
                  keyboardType="number-pad"
                  placeholder="200"
                />
              ) : null}
            </>
          ) : null}

          {tool.id === 'compress' && choice.compressMode === 'quality' ? (
            <View style={styles.chipRow}>
              {(['85', '70', '50'] as const).map((q) => (
                <Chip
                  key={q}
                  label={`Kualitas ${q}`}
                  active={choice.quality === q}
                  palette={palette}
                  onPress={() => setChoice((c) => ({ ...c, quality: q }))}
                />
              ))}
            </View>
          ) : null}

          {tool.id === 'resize' ? (
            <>
              <View style={styles.chipRow}>
                {(
                  [
                    ['none', 'Tanpa ubah'],
                    ['50', '50%'],
                    ['75', '75%'],
                    ['1080p', '1080p'],
                    ['custom', 'Kustom'],
                  ] as const
                ).map(([value, label]) => (
                  <Chip
                    key={value}
                    label={label}
                    active={choice.resize === value}
                    palette={palette}
                    onPress={() => setChoice((c) => ({ ...c, resize: value }))}
                  />
                ))}
              </View>
              {choice.resize === 'custom' ? (
                <>
                  <View style={styles.customDims}>
                    <Field
                      label="Lebar (px)"
                      value={choice.width}
                      onChange={handleWidthChange}
                      palette={palette}
                      keyboardType="number-pad"
                    />
                    <Field
                      label="Tinggi (px)"
                      value={choice.height}
                      onChange={handleHeightChange}
                      palette={palette}
                      keyboardType="number-pad"
                    />
                  </View>
                  <Chip
                    label="Kunci rasio"
                    active={choice.lockRatio}
                    palette={palette}
                    onPress={handleToggleLockRatio}
                  />
                </>
              ) : null}
            </>
          ) : null}

          {tool.id === 'split' ? (
            <>
              <View style={styles.chipRow}>
                <Chip
                  label="Satu file per halaman"
                  active={splitMode === 'perPage'}
                  palette={palette}
                  onPress={() => setSplitMode('perPage')}
                />
                <Chip
                  label="Ekstrak ke satu PDF"
                  active={splitMode === 'extract'}
                  palette={palette}
                  onPress={() => setSplitMode('extract')}
                />
              </View>
              <Field
                label="Halaman (kosong = semua), mis. 1-3, 5"
                value={range}
                onChange={setRange}
                palette={palette}
                placeholder="1-3, 5"
              />
            </>
          ) : null}

          {tool.id === 'image-to-pdf' ? (
            <>
              <Text style={[styles.sectionLabel, { color: palette.onSurface }]}>Ukuran halaman</Text>
              <View style={styles.chipRow}>
                {(
                  [
                    ['image', 'Sesuai Gambar'],
                    ['a4', 'A4'],
                    ['letter', 'Letter'],
                  ] as const
                ).map(([value, label]) => (
                  <Chip
                    key={value}
                    label={label}
                    active={pdfPageSize === value}
                    palette={palette}
                    onPress={() => setPdfPageSize(value)}
                  />
                ))}
              </View>
              <Text style={[styles.sectionLabel, { color: palette.onSurface }]}>Orientasi</Text>
              <View style={styles.chipRow}>
                {(
                  [
                    ['auto', 'Otomatis'],
                    ['portrait', 'Potret'],
                    ['landscape', 'Lanskap'],
                  ] as const
                ).map(([value, label]) => (
                  <Chip
                    key={value}
                    label={label}
                    active={pdfOrientation === value}
                    palette={palette}
                    onPress={() => setPdfOrientation(value)}
                  />
                ))}
              </View>
              <Text style={[styles.cardBody, { color: palette.muted }]}>
                Default Sesuai Gambar + Otomatis sama seperti sebelumnya (1 px = 1 pt).
              </Text>
            </>
          ) : null}

          {tool.id === 'rotate-delete' ? (
            <Text style={[styles.cardBody, { color: palette.muted }]}>
              Pilih halaman, lalu putar atau tandai hapus. Minimal satu halaman harus tersisa.
            </Text>
          ) : null}

          {tool.id === 'pdf-to-image' ? (
            <>
              <View style={styles.chipRow}>
                {(['jpeg', 'png'] as const).map((fmt) => (
                  <Chip
                    key={fmt}
                    label={FORMAT_LABEL[fmt]}
                    active={pdfFormat === fmt}
                    palette={palette}
                    onPress={() => setPdfFormat(fmt)}
                  />
                ))}
              </View>
              <View style={styles.chipRow}>
                {([1, 2, 3] as const).map((s) => (
                  <Chip
                    key={s}
                    label={`${s}× (${s * 72} dpi)`}
                    active={pdfScale === s}
                    palette={palette}
                    onPress={() => setPdfScale(s)}
                  />
                ))}
              </View>
              <Field
                label="Halaman (kosong = semua), mis. 1-3, 5"
                value={range}
                onChange={setRange}
                palette={palette}
                placeholder="1-3"
              />
            </>
          ) : null}

          {tool.id === 'merge' && files.length < 2 ? (
            <Text style={[styles.emptyText, { color: palette.muted }]}>
              Gabung PDF membutuhkan minimal dua file.
            </Text>
          ) : null}
              </View>
            </ScrollView>
          </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function FileThumb({
  uri,
  kind,
  palette,
}: {
  uri: string | null;
  kind: 'png' | 'jpeg' | 'webp' | 'pdf';
  palette: Palette;
}) {
  const showImage = kind !== 'pdf' && uri !== null;
  return (
    <View
      style={[
        styles.thumb,
        { backgroundColor: palette.surfaceContainer, borderColor: palette.outlineVariant },
      ]}
    >
      {showImage ? (
        <Image
          source={{ uri }}
          accessibilityIgnoresInvertColors
          resizeMode="cover"
          style={styles.thumbImage}
        />
      ) : (
        <Icon
          name={kind === 'pdf' ? 'file-text' : 'image'}
          size={20}
          color={kind === 'pdf' ? palette.onSurfaceVariant : palette.primary}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 44,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 12,
  },
  titleBlock: {
    gap: 2,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: -0.25,
  },
  tagline: {
    fontFamily: fontFamily.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  section: {
    fontFamily: fontFamily.semibold,
    fontSize: 20,
    lineHeight: 28,
    letterSpacing: -0.15,
    marginTop: 8,
  },
  cardBody: {
    fontFamily: fontFamily.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  monoText: {
    fontFamily: fontFamily.mono,
    fontSize: 12,
    lineHeight: 16,
  },
  backButton: {
    minHeight: 44,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 12,
  },
  backText: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    lineHeight: 20,
  },
  pickerBox: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pickerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    minHeight: 44,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    lineHeight: 20,
  },
  notice: {
    flexDirection: 'row',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  noticeTitle: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    lineHeight: 20,
  },
  noticeText: {
    fontFamily: fontFamily.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  textButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  textButtonLabel: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    lineHeight: 20,
  },
  emptyText: {
    fontFamily: fontFamily.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  fileList: {
    gap: 8,
  },
  fileRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
    gap: 8,
  },
  fileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fileIndex: {
    fontFamily: fontFamily.mono,
    fontSize: 12,
    lineHeight: 16,
    width: 18,
    textAlign: 'center',
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  fileMeta: {
    flex: 1,
    gap: 2,
  },
  fileName: {
    fontFamily: fontFamily.semibold,
    fontSize: 16,
    lineHeight: 22,
  },
  fileActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  iconButton: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonText: {
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    lineHeight: 16,
  },
  iconOnly: {
    minHeight: 44,
    minWidth: 44,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeButton: {
    minHeight: 44,
    minWidth: 64,
    flexDirection: 'row',
    gap: 4,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  removeText: {
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    lineHeight: 16,
  },
  options: {
    gap: 10,
  },
  sectionLabel: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    lineHeight: 20,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  chipText: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    lineHeight: 20,
  },
  customDims: {
    flexDirection: 'row',
    gap: 10,
  },
  field: {
    flex: 1,
    gap: 4,
  },
  fieldLabel: {
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.1,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontFamily: fontFamily.regular,
    fontSize: 15,
  },
  resultBox: {
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginTop: 4,
  },
  bottomBar: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  bottomBusy: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bottomBusyText: {
    flex: 1,
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    lineHeight: 16,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionsButton: {
    minHeight: 44,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 12,
  },
  optionsButtonText: {
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    lineHeight: 16,
  },
  actionButton: {
    minHeight: 48,
    flex: 1,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  actionButtonText: {
    fontFamily: fontFamily.semibold,
    fontSize: 15,
    lineHeight: 20,
  },
  secondaryButton: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  secondaryButtonText: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    lineHeight: 20,
  },
  sheetBackdropWrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetKeyboardWrap: {
    width: '100%',
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    paddingBottom: 24,
  },

  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  sheetTitle: {
    fontFamily: fontFamily.semibold,
    fontSize: 18,
    lineHeight: 24,
  },
  sheetClose: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetContent: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
});
