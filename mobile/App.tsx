import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { APP_NAME, TAGLINE_ID, getAppIdentity } from '@flipfile/shared';

import { Icon, type IconName } from './src/Icon';
import { DeviceBadge, ThemeToggle } from './src/components/Chrome';
import { ToolScreen } from './src/ToolScreen';
import { ThemeProvider, fontFamily, useTheme, type Palette } from './src/theme';
import { IMAGE_TOOLS, PDF_TOOLS, type Tool, type ToolId } from './src/tools';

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

function Home({ onOpen }: { onOpen: (tool: Tool) => void }) {
  const { palette, resolved } = useTheme();
  const identity = getAppIdentity();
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
  const { palette } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: palette.surface }]}>
      {activeTool ? (
        <ToolScreen
          key={activeTool.id}
          tool={activeTool}
          palette={palette}
          onBack={() => setActiveTool(null)}
        />
      ) : (
        <Home onOpen={setActiveTool} />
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
