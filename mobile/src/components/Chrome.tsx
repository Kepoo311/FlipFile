import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { OFFLINE_LABEL } from '@flipfile/shared';

import { Icon } from '../Icon';
import { fontFamily, useTheme } from '../theme';

/** Badge privasi — teal dikhususkan hanya untuk penanda "Diproses di perangkat". */
export function DeviceBadge(): ReactNode {
  const { palette } = useTheme();
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.deviceBadgeContainer, borderColor: palette.deviceBadge },
      ]}
    >
      <Icon name="shield-check" size={14} color={palette.onDeviceBadgeContainer} />
      <Text style={[styles.badgeText, { color: palette.onDeviceBadgeContainer }]}>
        {OFFLINE_LABEL}
      </Text>
    </View>
  );
}

/** Tombol ganti tema 44 dp (matahari saat gelap, bulan saat terang). */
export function ThemeToggle(): ReactNode {
  const { resolved, toggle, palette } = useTheme();
  const label = resolved === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap';
  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [
        styles.toggle,
        {
          backgroundColor: palette.surfaceLow,
          borderColor: palette.outlineVariant,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <Icon name={resolved === 'dark' ? 'sun' : 'moon'} size={20} color={palette.onSurface} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  badgeText: {
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.1,
  },
  toggle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
