import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import {
  APP_NAME,
  OFFLINE_LABEL,
  TAGLINE_ID,
  getAppIdentity,
} from '@flipfile/shared';

import { ToolScreen } from './src/ToolScreen';
import { dark, light, type Palette } from './src/theme';
import { IMAGE_TOOLS, PDF_TOOLS, type Tool } from './src/tools';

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
          backgroundColor: palette.surface,
          borderColor: pressed ? palette.focus : palette.outline,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <Text style={[styles.cardTitle, { color: palette.text }]}>{tool.label}</Text>
      <Text style={[styles.cardBody, { color: palette.muted }]}>{tool.description}</Text>
      <Text style={[styles.cardHint, { color: palette.primary }]}>Pilih file</Text>
    </Pressable>
  );
}

export default function App() {
  const scheme = useColorScheme();
  const palette = scheme === 'dark' ? dark : light;
  const identity = getAppIdentity();
  const [activeTool, setActiveTool] = useState<Tool | null>(null);

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {activeTool ? (
        <ToolScreen
          key={activeTool.id}
          tool={activeTool}
          palette={palette}
          onBack={() => setActiveTool(null)}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: palette.text }]} accessibilityRole="header">
              {APP_NAME}
            </Text>
            <Text style={[styles.badge, { color: palette.success, borderColor: palette.success }]}>
              {OFFLINE_LABEL}
            </Text>
          </View>
          <Text style={[styles.tagline, { color: palette.muted }]}>{TAGLINE_ID}</Text>

          <Text style={[styles.section, { color: palette.text }]}>Gambar</Text>
          <View style={styles.grid}>
            {IMAGE_TOOLS.map((tool) => (
              <ToolCard key={tool.id} tool={tool} palette={palette} onPress={setActiveTool} />
            ))}
          </View>

          <Text style={[styles.section, { color: palette.text }]}>PDF</Text>
          <View style={styles.grid}>
            {PDF_TOOLS.map((tool) => (
              <ToolCard key={tool.id} tool={tool} palette={palette} onPress={setActiveTool} />
            ))}
          </View>

          <Text style={[styles.footer, { color: palette.muted }]}>
            {identity.id} · Pilih alat untuk membuka file lokal
          </Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingTop: 48,
    paddingBottom: 48,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '600',
  },
  badge: {
    fontSize: 13,
    lineHeight: 18,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tagline: {
    fontSize: 16,
    lineHeight: 24,
  },
  section: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600',
    marginTop: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  card: {
    flexGrow: 1,
    flexBasis: 140,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 4,
    minHeight: 120,
  },
  cardTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
  },
  cardBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  cardHint: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 'auto',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  footer: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 12,
  },
});
