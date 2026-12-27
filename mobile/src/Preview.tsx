import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import type { FileItem } from '@flipfile/shared';

import { renderPdfToFiles } from '../modules/pdf-native';
import { Icon } from './Icon';
import { pdfPreviewCacheKey } from './services/pdf-preview-key';
import { fontFamily, type Palette } from './theme';

export type PdfPageSelection = {
  fileId: string;
  page: number;
  rotation: number;
  deleted: boolean;
  fileName: string;
};

/**
 * Nama file hasil render pratinjau yang unik per (file, halaman, rotasi).
 * Sebelumnya nama hanya `halaman_<page>` sehingga dua PDF berbeda yang
 * sama-sama punya Hal. 1 berebut path cache yang sama, dan `<Image>` Android
 * (cache per URI) menampilkan gambar file lain.
 */
function pdfPreviewName(pdf: PdfPageSelection, pdfUri: string): string {
  return pdfPreviewCacheKey({
    uri: pdfUri,
    page: pdf.page,
    rotation: pdf.rotation,
    sizeBytes: undefined,
  });
}

type PreviewProps = {
  file: FileItem | null;
  fileUri?: string | null;
  pdfPage?: PdfPageSelection | null;
  pdfUri?: string | null;
  rotation?: number;
  thumbsDir: string;
  palette: Palette;
};

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; uri: string }
  | { status: 'error'; message: string };

// Sama dengan desktop: pratinjau dibatasi 20 MB.
const MAX_PREVIEW_BYTES = 20 * 1024 * 1024;

export function Preview({
  file,
  fileUri = null,
  pdfPage = null,
  pdfUri = null,
  rotation = 0,
  thumbsDir,
  palette,
}: PreviewProps) {
  const [image, setImage] = useState<State>({ status: 'idle' });
  const [page, setPage] = useState<State>({ status: 'idle' });

  const pdf = file?.kind === 'pdf' ? pdfPage : null;
  const imageRotation = ((rotation % 360) + 360) % 360;

  // Gambar: pakai file cache langsung (desktop memakai data URL lewat IPC).
  useEffect(() => {
    if (!file) {
      setImage({ status: 'idle' });
      return;
    }
    if (file.kind === 'pdf') {
      setImage({ status: 'idle' });
      return;
    }
    if (file.sizeBytes > MAX_PREVIEW_BYTES) {
      setImage({ status: 'error', message: 'File terlalu besar untuk dipratinjau.' });
      return;
    }
    if (!fileUri) {
      setImage({ status: 'error', message: 'File tidak dapat dibaca.' });
      return;
    }
    setImage({ status: 'ready', uri: fileUri });
  }, [file, fileUri]);

  // PDF: render halaman terpilih lewat modul native.
  useEffect(() => {
    if (!pdf || !pdfUri) {
      setPage({ status: 'idle' });
      return;
    }
    let cancelled = false;
    setPage({ status: 'loading' });
    // Nama file per (URI file, halaman, rotasi): dua PDF berbeda dengan
    // nomor halaman sama tidak lagi berbagi path cache yang sama.
    const name = pdfPreviewName(pdf, pdfUri);
    void (async () => {
      const result = await renderPdfToFiles(
        pdfUri,
        [{ page: pdf.page, rotation: pdf.rotation, width: 360, name }],
        360,
        'jpeg',
        `${thumbsDir}/preview`,
      );
      if (cancelled) return;
      const path = result.ok ? result.pages?.[0]?.path : undefined;
      if (path) {
        setPage({ status: 'ready', uri: `file://${path}` });
      } else {
        setPage({ status: 'error', message: 'Halaman ini gagal dirender.' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf, pdfUri, thumbsDir]);

  const caption = pdf ? `Halaman ${pdf.page} dari ${pdf.fileName}` : null;

  return (
    <View style={[styles.panel, { borderColor: palette.outlineVariant, backgroundColor: palette.surfaceLow }]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Icon name="image" size={18} color={palette.primary} />
          <Text style={[styles.title, { color: palette.onSurface }]}>Pratinjau</Text>
        </View>
        <Text style={[styles.caption, { color: palette.onSurfaceVariant }]}>
          {caption ?? (imageRotation === 0 ? '' : `Diputar ${imageRotation}°`)}
        </Text>
      </View>

      {!file ? (
        <Text style={[styles.message, { color: palette.onSurfaceVariant }]}>Belum ada file dipilih.</Text>
      ) : null}

      {file && file.kind !== 'pdf' && image.status === 'loading' ? (
        <Text style={[styles.message, { color: palette.onSurfaceVariant }]}>Memuat pratinjau…</Text>
      ) : null}
      {file && file.kind !== 'pdf' && image.status === 'error' ? (
        <Text style={[styles.message, { color: palette.onSurfaceVariant }]}>{image.message}</Text>
      ) : null}
      {file && file.kind !== 'pdf' && image.status === 'ready' ? (
        <View style={[styles.box, { borderColor: palette.outlineVariant }]}>
          <Checker />
          <View
            style={
              imageRotation === 90 || imageRotation === 270
                ? styles.squareWrap
                : styles.fullWrap
            }
          >
            <Image
              source={{ uri: image.uri }}
              accessibilityLabel={`Pratinjau ${file.name}`}
              resizeMode="contain"
              style={[
                styles.image,
                imageRotation === 0 ? null : { transform: [{ rotate: `${imageRotation}deg` }] },
              ]}
            />
          </View>
        </View>
      ) : null}

      {file && file.kind === 'pdf' && !pdf ? (
        <Text style={[styles.message, { color: palette.onSurfaceVariant }]}>
          Pilih halaman di daftar halaman untuk melihat pratinjaunya.
        </Text>
      ) : null}

      {file && pdf && page.status === 'loading' ? (
        <Text style={[styles.message, { color: palette.onSurfaceVariant }]}>Memuat halaman {pdf.page}…</Text>
      ) : null}
      {file && pdf && page.status === 'error' ? (
        <Text style={[styles.message, { color: palette.onSurfaceVariant }]}>{page.message}</Text>
      ) : null}
      {file && pdf && page.status === 'ready' ? (
        <View style={[styles.box, styles.whiteBox, { borderColor: palette.outlineVariant }]}>
          <Image
            source={{ uri: page.uri }}
            accessibilityLabel={`Pratinjau halaman ${pdf.page} ${pdf.fileName}`}
            resizeMode="contain"
            style={[styles.image, pdf.deleted ? styles.deleted : null]}
          />
        </View>
      ) : null}
      {file && pdf?.deleted ? (
        <View style={styles.deletedRow}>
          <Icon name="circle-alert" size={16} color={palette.error} />
          <Text style={[styles.caption, { color: palette.onErrorContainer, flex: 1 }]}>
            Halaman ini ditandai dihapus dan tidak akan ikut hasil.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Papan catur pengganti `repeating-conic-gradient` desktop (RN tidak mendukungnya). */
function Checker() {
  const rows = 15;
  const cols = 20;
  return (
    <View style={styles.checker} pointerEvents="none">
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={styles.checkerRow}>
          {Array.from({ length: cols }, (_, col) => (
            <View
              key={col}
              style={[
                styles.checkerCell,
                { backgroundColor: (row + col) % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'transparent' },
              ]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deletedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
  },
  title: { fontFamily: fontFamily.semibold, fontSize: 16, lineHeight: 22 },
  caption: { fontFamily: fontFamily.mono, fontSize: 12, lineHeight: 16 },
  message: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20 },
  box: {
    height: 200,
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  whiteBox: { backgroundColor: '#FFFFFF' },
  fullWrap: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  squareWrap: { aspectRatio: 1, height: '100%', alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  deleted: { opacity: 0.4 },
  checker: { ...StyleSheet.absoluteFill },
  checkerRow: { flexDirection: 'row', flex: 1 },
  checkerCell: { width: 16, height: 16 },
});
