import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { moveItem, pageKey, type PageEntry } from '@flipfile/shared';

import { renderPdfToFiles } from '../modules/pdf-native';
import { pdfPreviewCacheKey } from './services/pdf-preview-key';
import { fontFamily, type Palette } from './theme';

const THUMB_WIDTH = 150;

export function PageGrid({
  entries,
  palette,
  thumbs,
  selectedKey,
  onSelect,
  onChange,
  allowReorder = true,
  allowDelete = true,
}: {
  entries: readonly PageEntry[];
  palette: Palette;
  thumbs: Readonly<Record<string, string>>;
  selectedKey: string | null;
  onSelect: (key: string) => void;
  onChange: (next: PageEntry[]) => void;
  allowReorder?: boolean;
  allowDelete?: boolean;
}) {
  const selectedIndex = entries.findIndex((entry) => pageKey(entry) === selectedKey);
  const selected = selectedIndex >= 0 ? entries[selectedIndex] : undefined;

  const update = useCallback(
    (index: number, patch: Partial<PageEntry>) => {
      const next = entries.map((entry, i) => (i === index ? { ...entry, ...patch } : entry));
      onChange(next);
    },
    [entries, onChange],
  );

  const move = useCallback(
    (index: number, direction: -1 | 1) => {
      onChange([...moveItem(entries, index, index + direction)]);
    },
    [entries, onChange],
  );

  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {entries.map((entry) => {
          const key = pageKey(entry);
          const active = key === selectedKey;
          const thumb = thumbs[key];
          return (
            <Pressable
              key={key}
              onPress={() => onSelect(key)}
              accessibilityRole="button"
              accessibilityLabel={`Halaman ${entry.page} dari ${entry.fileName}${
                entry.rotation ? `, diputar ${entry.rotation} derajat` : ''
              }${entry.deleted ? ', ditandai dihapus' : ''}`}
              accessibilityState={{ selected: active }}
              style={[
                styles.cell,
                {
                  borderColor: active ? palette.primary : palette.outlineVariant,
                  backgroundColor: palette.surfaceContainer,
                  opacity: entry.deleted ? 0.4 : 1,
                },
              ]}
            >
              {thumb ? (
                <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="contain" />
              ) : (
                <View style={styles.thumbPlaceholder}>
                  <Text style={[styles.cellCaption, { color: palette.onSurfaceVariant }]}>Hal. {entry.page}</Text>
                </View>
              )}
              <Text style={[styles.cellCaption, { color: palette.onSurface }]} numberOfLines={1}>
                {entry.page}
                {entry.rotation ? ` · ${entry.rotation}°` : ''}
                {entry.deleted ? ' · hapus' : ''}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {selected ? (
        <View style={styles.controls}>
          <Text style={[styles.caption, { color: palette.onSurfaceVariant }]} numberOfLines={2}>
            Halaman {selected.page} dari {selected.fileName} · posisi {selectedIndex + 1}/{entries.length}
            {selected.deleted ? ' · ditandai dihapus' : ''}
          </Text>
          <View style={styles.controlRow}>
            {allowReorder ? (
              <>
                <SmallButton
                  label="Naik"
                  palette={palette}
                  disabled={selectedIndex <= 0}
                  onPress={() => move(selectedIndex, -1)}
                />
                <SmallButton
                  label="Turun"
                  palette={palette}
                  disabled={selectedIndex >= entries.length - 1}
                  onPress={() => move(selectedIndex, 1)}
                />
              </>
            ) : null}
            <SmallButton
              label="Putar 90°"
              palette={palette}
              onPress={() => update(selectedIndex, { rotation: (selected.rotation + 90) % 360 })}
            />
            {allowDelete ? (
              <SmallButton
                label={selected.deleted ? 'Urungkan' : 'Hapus'}
                palette={palette}
                onPress={() => update(selectedIndex, { deleted: !selected.deleted })}
              />
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function SmallButton({
  label,
  palette,
  onPress,
  disabled = false,
}: {
  label: string;
  palette: Palette;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.smallButton,
        {
          borderColor: palette.outlineVariant,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text style={[styles.smallButtonText, { color: palette.onSurface }]}>{label}</Text>
    </Pressable>
  );
}

/** Render thumbnail halaman PDF lokal ke cache lalu kembalikan peta `page` → URI. */
export function usePdfThumbs(
  pdfUri: string | null,
  pages: readonly number[],
  outDir: string,
  enabled: boolean,
): Record<number, string> {
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const signature = `${pdfUri ?? ''}|${pages.join(',')}|${enabled ? '1' : '0'}`;

  useEffect(() => {
    let cancelled = false;
    const [uri, list, on] = [pdfUri, pages, enabled] as const;
    if (!on || !uri || list.length === 0) {
      setThumbs({});
      return;
    }
    const requests = list.map((page) => ({
      page,
      rotation: 0,
      width: THUMB_WIDTH,
      // Kunci per file + halaman: tanpa ini dua PDF dengan halaman sama
      // berbagi path `halaman_N` dan `<Image>` Android memakai cache URI lama.
      name: pdfPreviewCacheKey({ uri, page, rotation: 0 }),
    }));
    void (async () => {
      const result = await renderPdfToFiles(uri, requests, THUMB_WIDTH, 'jpeg', outDir);
      if (cancelled || !result.ok) return;
      const next: Record<number, string> = {};
      for (const page of result.pages ?? []) {
        if (page.path) next[page.page] = `file://${page.path}`;
      }
      setThumbs(next);
    })();
    return () => {
      cancelled = true;
    };
    // signature merangkum uri, daftar halaman dan enabled agar efek tidak berjalan tiap render.
  }, [signature, outDir]);

  return thumbs;
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  row: { gap: 10, paddingVertical: 2 },
  cell: {
    width: 92,
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
    gap: 4,
    alignItems: 'center',
  },
  thumb: { width: 76, height: 96, borderRadius: 8 },
  thumbPlaceholder: { width: 76, height: 96, alignItems: 'center', justifyContent: 'center' },
  cellCaption: { fontFamily: fontFamily.mono, fontSize: 12, lineHeight: 16 },
  controls: { gap: 6 },
  caption: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 16 },
  controlRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  smallButton: {
    minHeight: 44,
    minWidth: 64,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  smallButtonText: { fontFamily: fontFamily.semibold, fontSize: 12, lineHeight: 16 },
});
