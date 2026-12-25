import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';

/**
 * Ikon garis Lucide (ISC) untuk Android — font ikon lokal `LucideIcons.ttf`
 * (subset 30 glif dari lucide-static 0.469.0) dimuat lewat config plugin
 * `mobile/plugins/with-fonts.js`, tanpa paket npm tambahan.
 */

const CODEPOINT: Record<string, string> = {
  'arrow-left': '\ue04c',
  'arrow-left-right': '\ue249',
  'minimize-2': '\ue11e',
  'maximize-2': '\ue116',
  'file-plus': '\ue0cd',
  files: '\ue0d3',
  scissors: '\ue151',
  'rotate-cw': '\ue14c',
  'file-image': '\ue31c',
  image: '\ue0f9',
  'file-text': '\ue0d0',
  'shield-check': '\ue1fe',
  sun: '\ue17b',
  moon: '\ue121',
  'chevron-right': '\ue073',
  'chevron-down': '\ue071',
  'sliders-horizontal': '\ue299',
  'trash-2': '\ue18d',
  'arrow-up': '\ue04e',
  'arrow-down': '\ue046',
  'cloud-upload': '\ue095',
  'folder-open': '\ue246',
  check: '\ue070',
  'circle-alert': '\ue07b',
  info: '\ue0fe',
  layers: '\ue52d',
  plus: '\ue140',
  x: '\ue1b1',
  'file-stack': '\ue4a5',
  images: '\ue5c8',
};

export type IconName = keyof typeof CODEPOINT;

export const ICON_FONT_FAMILY = 'LucideIcons';

export function Icon({
  name,
  size = 20,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}): ReactNode {
  return (
    <Text
      accessible={false}
      allowFontScaling={false}
      style={[styles.icon, { fontSize: size, lineHeight: size * 1.15, color }]}
    >
      {CODEPOINT[name]}
    </Text>
  );
}

const styles = StyleSheet.create({
  icon: {
    fontFamily: ICON_FONT_FAMILY,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
