import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { APP_NAME, TAGLINE_ID, getAppIdentity } from '@flipfile/shared';

import { Icon, type IconName } from './src/Icon';
import { DeviceBadge, ThemeToggle } from './src/components/Chrome';
import { ToolScreen } from './src/ToolScreen';
import { ThemeProvider, fontFamily, useTheme, type Palette } from './src/theme';
import { IMAGE_TOOLS, PDF_TOOLS, type Tool, type ToolId } from './src/tools';
import { pickForHome, suggestionFor } from './src/services/home-pick';
import { mobileRegistry } from './src/services/file-picker';
import { REJECT_LABEL, type RejectedFile } from './src/services/file-registry';
import type { FileKind } from '@flipfile/shared';

const TOOL_ICON: Record<ToolId, IconName> = {
  convert: 'arrow-left-right',
  compress: 'minimize-2',
  resize: 'maximize-2',
  'image-to-pdf': 'file-plus',
  merge: 'files',
  split: 'scissors',
  'rotate-delete': 'rotate-cw',
  'pdf-to-image': 'file-image',
};

function ToolCard({
  tool,
  palette,
  onPress,
}: {
  tool: Tool;
  palette: Palette;
  onPress: (tool: Tool) => void;
}) {
  return (
    <Pressable
      onPress={() => onPress(tool)}
      accessibilityRole="button"
      accessibilityLabel={`${tool.label}. ${tool.description}`}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: palette.surfaceLow,
          borderColor: pressed ? palette.primary : palette.outlineVariant,
        },
      ]}
    >
      <View style={styles.cardTop}>
        <View style={[styles.cardIcon, { backgroundColor: palette.surfaceHigh }]}>
          <Icon name={TOOL_ICON[tool.id]} size={20} color={palette.primary} />
        </View>
        <Icon name="chevron-right" size={16} color={palette.onSurfaceVariant} />
      </View>
      <Text style={[styles.cardTitle, { color: palette.onSurface }]}>{tool.label}</Text>
      <Text style={[styles.cardBody, { color: palette.onSurfaceVariant }]}>{tool.description}</Text>
      <Text style={[styles.cardLink, { color: palette.primary }]}>Buka alat</Text>
    </Pressable>
  );
}

function Home({ onOpen }: { onOpen: (tool: Tool, keepRegistry?: boolean) => void }) {
  const { palette, resolved } = useTheme();
  const identity = getAppIdentity();
  const [picked, setPicked] = useState<{ name: string; kind: FileKind }[]>([]);
  const [rejected, setRejected] = useState<RejectedFile[]>([]);
  const [homeMessage, setHomeMessage] = useState<string | null>(null);
  const [homeBusy, setHomeBusy] = useState(false);

  const suggestion = suggestionFor(picked, rejected);
  const suggestedTools: ToolId[] =
    suggestion.primary === null ? [...suggestion.others] : [suggestion.primary, ...suggestion.others];
  const toolById = (id: ToolId): Tool | undefined =>
    [...IMAGE_TOOLS, ...PDF_TOOLS].find((item) => item.id === id);

  const handleHomePick = async (): Promise<void> => {
    if (homeBusy) return;
    setHomeBusy(true);
    try {
      const outcome = await pickForHome();
      if (outcome.status === 'canceled') {
        setHomeMessage('Pemilihan dibatalkan.');
        return;
      }
      if (outcome.status === 'error') {
        setRejected([{ name: 'File', reason: outcome.reason }]);
        setPicked([]);
        return;
      }
      setPicked(outcome.added);
      setRejected(outcome.rejected);
      setHomeMessage(null);
    } finally {
      setHomeBusy(false);
    }
  };
  return (
    <ScrollView
      style={{ backgroundColor: palette.surface }}
      contentContainerStyle={styles.content}
    >
      <StatusBar style={resolved === 'dark' ? 'light' : 'dark'} />
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={[styles.logo, { backgroundColor: palette.primaryContainer }]}>
            <Icon name="layers" size={20} color={palette.onPrimaryContainer} />
          </View>
          <Text
            style={[styles.title, { color: palette.onSurface }]}
            accessibilityRole="header"
          >
            {APP_NAME}
          </Text>
        </View>
        <ThemeToggle />
      </View>
      <Text style={[styles.tagline, { color: palette.onSurfaceVariant }]}>{TAGLINE_ID}</Text>
      <View style={styles.badgeRow}>
        <DeviceBadge />
      </View>

      <View
        style={[
          styles.homePicker,
          { backgroundColor: palette.surfaceLow, borderColor: palette.outlineVariant },
        ]}
      >
        <View style={styles.homePickerRow}>
          <View style={[styles.homePickerIcon, { backgroundColor: palette.surfaceContainer }]}>
            <Icon name="cloud-upload" size={20} color={palette.primary} />
          </View>
          <Text style={[styles.cardBody, { color: palette.onSurfaceVariant, flex: 1 }]}>
            Pilih gambar atau PDF untuk saran alat otomatis.
          </Text>
        </View>
        <Pressable
          onPress={() => void handleHomePick()}
          disabled={homeBusy}
          accessibilityRole="button"
          accessibilityLabel="Pilih file di beranda"
          style={({ pressed }) => [
            styles.homePickButton,
            {
              backgroundColor: palette.primaryContainer,
              opacity: homeBusy ? 0.6 : pressed ? 0.88 : 1,
            },
          ]}
        >
          <Icon name="folder-open" size={16} color={palette.onPrimaryContainer} />
          <Text style={[styles.homePickLabel, { color: palette.onPrimaryContainer }]}>
            {homeBusy ? 'Membuka…' : 'Pilih file'}
          </Text>
        </Pressable>
      </View>

      {homeMessage ? (
        <Text style={[styles.cardBody, { color: palette.onSurfaceVariant }]}>{homeMessage}</Text>
      ) : null}

      {rejected.length > 0 ? (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.homeNotice,
            { backgroundColor: palette.errorContainer, borderColor: palette.error },
          ]}
        >
          <Icon name="circle-alert" size={18} color={palette.error} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.homeNoticeTitle, { color: palette.onErrorContainer }]}>
              Sebagian file ditolak
            </Text>
            {rejected.map((item, idx) => (
              <Text key={`${item.name}-${idx}`} style={[styles.cardBody, { color: palette.onErrorContainer }]}>
                {item.name}: {REJECT_LABEL[item.reason]}
              </Text>
            ))}
          </View>
        </View>
      ) : null}

      {picked.length > 0 ? (
        <View
          accessibilityLabel="Saran alat"
          style={[
            styles.homeSuggestion,
            { backgroundColor: palette.surfaceContainer, borderColor: palette.outlineVariant },
          ]}
        >
          <Text style={[styles.homeSuggestionTitle, { color: palette.onSurface }]}>
            {suggestion.status === 'image'
              ? `Saran alat untuk gambar: ${suggestion.supported.join(', ')}`
              : suggestion.status === 'pdf'
                ? `Saran alat untuk PDF: ${suggestion.supported.join(', ')}`
                : suggestion.status === 'mixed'
                  ? 'Campuran gambar dan PDF'
                  : 'Format tidak didukung'}
          </Text>
          {suggestion.message ? (
            <Text style={[styles.cardBody, { color: palette.onSurfaceVariant }]}>
              {suggestion.message}
            </Text>
          ) : null}
          {suggestedTools.length > 0 ? (
            <View style={styles.homeSuggestionRow}>
              {suggestedTools.map((toolId, index) => {
                const item = toolById(toolId);
                if (!item) return null;
                return (
                  <Pressable
                    key={toolId}
                    onPress={() => onOpen(item, true)}
                    accessibilityRole="button"
                    accessibilityLabel={`Buka ${item.label} dengan file terpilih`}
                    style={({ pressed }) => [
                      styles.homeSuggestChip,
                      index === 0
                        ? { backgroundColor: palette.primaryContainer, borderColor: palette.primaryContainer }
                        : { backgroundColor: palette.surfaceLow, borderColor: palette.outlineVariant },
                      { opacity: pressed ? 0.85 : 1 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.homeSuggestLabel,
                        {
                          color:
                            index === 0 ? palette.onPrimaryContainer : palette.onSurface,
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.sectionRow}>
        <Icon name="image" size={18} color={palette.primary} />
        <Text style={[styles.section, { color: palette.onSurface }]}>Gambar</Text>
      </View>
      <View style={styles.grid}>
        {IMAGE_TOOLS.map((tool) => (
          <ToolCard key={tool.id} tool={tool} palette={palette} onPress={onOpen} />
        ))}
      </View>

      <View style={styles.sectionRow}>
        <Icon name="file-text" size={18} color={palette.primary} />
        <Text style={[styles.section, { color: palette.onSurface }]}>PDF</Text>
      </View>
      <View style={styles.grid}>
        {PDF_TOOLS.map((tool) => (
          <ToolCard key={tool.id} tool={tool} palette={palette} onPress={onOpen} />
        ))}
      </View>

      <View style={[styles.footerDivider, { borderColor: palette.outlineVariant }]}>
        <Text style={[styles.footer, { color: palette.onSurfaceVariant }]}>
          {identity.id} · Pilih alat untuk membuka file lokal
        </Text>
      </View>
    </ScrollView>
  );
}

function Root() {
  const [activeTool, setActiveTool] = useState<Tool | null>(null);
  const [homeKey, setHomeKey] = useState(0);
  const { palette } = useTheme();
  const openFromHome = (tool: Tool, keepRegistry = false): void => {
    if (!keepRegistry) mobileRegistry.clear();
    setActiveTool(tool);
  };
  return (
    <View style={[styles.screen, { backgroundColor: palette.surface }]}>
      {activeTool ? (
        <ToolScreen
          key={activeTool.id}
          tool={activeTool}
          palette={palette}
          onBack={() => {
            setActiveTool(null);
            setHomeKey((value) => value + 1);
          }}
        />
      ) : (
        <Home key={homeKey} onOpen={openFromHome} />
      )}
    </View>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <Root />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 44,
    paddingBottom: 32,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.25,
  },
  tagline: {
    fontFamily: fontFamily.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  badgeRow: {
    flexDirection: 'row',
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  section: {
    fontFamily: fontFamily.semibold,
    fontSize: 20,
    lineHeight: 28,
    letterSpacing: -0.15,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  card: {
    flexGrow: 1,
    flexBasis: 150,
    minHeight: 148,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 4,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontFamily: fontFamily.semibold,
    fontSize: 16,
    lineHeight: 22,
  },
  cardBody: {
    fontFamily: fontFamily.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  cardLink: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 'auto',
    paddingTop: 8,
  },
  homePicker: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  homePickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  homePickerIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homePickButton: {
    minHeight: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
  },
  homePickLabel: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    lineHeight: 20,
  },
  homeNotice: {
    flexDirection: 'row',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  homeNoticeTitle: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    lineHeight: 20,
  },
  homeSuggestion: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  homeSuggestionTitle: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    lineHeight: 20,
  },
  homeSuggestionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  homeSuggestChip: {
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeSuggestLabel: {
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    lineHeight: 16,
  },
  footerDivider: {
    marginTop: 12,
    borderTopWidth: 1,
    paddingTop: 12,
  },
  footer: {
    fontFamily: fontFamily.mono,
    fontSize: 12,
    lineHeight: 16,
  },
});
