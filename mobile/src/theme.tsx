import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { File, Paths } from 'expo-file-system';

/**
 * Token desain FlipFile untuk Android — sumber tunggal mode gelap (utama) dan
 * terang, nama token sama dengan `desktop/src/renderer/src/styles.css`
 * (design-reference/stitch_flipfile_ui_redesign/flipfile_design_system.md).
 */

export type Palette = {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  surface: string;
  surfaceDim: string;
  surfaceBright: string;
  surfaceLowest: string;
  surfaceLow: string;
  surfaceContainer: string;
  surfaceHigh: string;
  surfaceHighest: string;
  onSurface: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  deviceBadge: string;
  onDeviceBadge: string;
  deviceBadgeContainer: string;
  onDeviceBadgeContainer: string;
  success: string;
  onSuccess: string;
  successContainer: string;
  onSuccessContainer: string;
  /** Alias lama agar konsumen yang belum dimigrasikan tetap terbaca. */
  canvas: string;
  text: string;
  muted: string;
  brand: string;
  focus: string;
  danger: string;
};

const darkBase = {
  primary: '#60A5FA',
  onPrimary: '#081C3E',
  primaryContainer: '#2563EB',
  onPrimaryContainer: '#FFFFFF',
  secondary: '#94A3B8',
  onSecondary: '#0F172A',
  secondaryContainer: '#1E2945',
  onSecondaryContainer: '#E2E8F0',
  surface: '#0B1120',
  surfaceDim: '#070B14',
  surfaceBright: '#1E2945',
  surfaceLowest: '#070B14',
  surfaceLow: '#111A2E',
  surfaceContainer: '#162038',
  surfaceHigh: '#1E2945',
  surfaceHighest: '#263456',
  onSurface: '#F1F5F9',
  onSurfaceVariant: '#94A3B8',
  outline: '#64748B',
  outlineVariant: '#263456',
  error: '#F87171',
  onError: '#450A0A',
  errorContainer: '#7F1D1D',
  onErrorContainer: '#FEE2E2',
  deviceBadge: '#2DD4BF',
  onDeviceBadge: '#042F2E',
  deviceBadgeContainer: '#0D2B30',
  onDeviceBadgeContainer: '#5EEAD4',
  success: '#4ADE80',
  onSuccess: '#052E16',
  successContainer: '#14532D',
  onSuccessContainer: '#DCFCE7',
};

const lightBase: typeof darkBase = {
  primary: '#004AC6',
  onPrimary: '#FFFFFF',
  primaryContainer: '#2563EB',
  onPrimaryContainer: '#FFFFFF',
  secondary: '#475569',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#E2E8F0',
  onSecondaryContainer: '#1E293B',
  surface: '#F8FAFC',
  surfaceDim: '#E2E8F0',
  surfaceBright: '#FFFFFF',
  surfaceLowest: '#FFFFFF',
  surfaceLow: '#F1F5F9',
  surfaceContainer: '#E9EFF6',
  surfaceHigh: '#E2E8F0',
  surfaceHighest: '#CBD5E1',
  onSurface: '#0F172A',
  onSurfaceVariant: '#475569',
  outline: '#64748B',
  outlineVariant: '#CBD5E1',
  error: '#BA1A1A',
  onError: '#FFFFFF',
  errorContainer: '#FEE2E2',
  onErrorContainer: '#991B1B',
  deviceBadge: '#0F766E',
  onDeviceBadge: '#FFFFFF',
  deviceBadgeContainer: '#CCFBF1',
  onDeviceBadgeContainer: '#115E59',
  success: '#15803D',
  onSuccess: '#FFFFFF',
  successContainer: '#DCFCE7',
  onSuccessContainer: '#14532D',
};

function withAliases(base: typeof darkBase): Palette {
  return {
    ...base,
    canvas: base.surface,
    text: base.onSurface,
    muted: base.onSurfaceVariant,
    brand: base.primary,
    focus: base.primary,
    danger: base.error,
  };
}

export const dark: Palette = withAliases(darkBase);
export const light: Palette = withAliases(lightBase);

/** Tipografi: Plus Jakarta Sans (dibundel lokal) + Source Code Pro untuk angka. */
export const fontFamily = {
  regular: 'PlusJakartaSansRegular',
  medium: 'PlusJakartaSansMedium',
  semibold: 'PlusJakartaSansSemiBold',
  bold: 'PlusJakartaSansBold',
  mono: 'SourceCodeProMedium',
} as const;

export type ThemeChoice = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const THEME_FILE = 'flipfile-theme.txt';

function themeFile(): File | null {
  try {
    return new File(Paths.document, THEME_FILE);
  } catch {
    return null;
  }
}

export function readStoredTheme(): ThemeChoice {
  try {
    const file = themeFile();
    if (!file || !file.exists) return 'system';
    const value = file.textSync().trim();
    return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
  } catch {
    return 'system';
  }
}

function writeStoredTheme(choice: ThemeChoice): void {
  try {
    const file = themeFile();
    if (!file) return;
    if (!file.exists) file.create({ intermediates: true, overwrite: true });
    file.write(choice);
  } catch {
    // penyimpanan tidak tersedia: tema tetap berganti untuk sesi ini
  }
}

type ThemeContextValue = {
  choice: ThemeChoice;
  resolved: ResolvedTheme;
  palette: Palette;
  toggle: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }): ReactNode {
  const system = useColorScheme() === 'light' ? 'light' : 'dark';
  const [choice, setChoice] = useState<ThemeChoice>(() => readStoredTheme());
  const resolved: ResolvedTheme = choice === 'system' ? system : choice;
  const palette = resolved === 'dark' ? dark : light;

  // Tema awal mengikuti sistem; bila pengguna belum memilih, perubahan sistem ikut berlaku.
  useEffect(() => {
    if (choice !== 'system') return;
    setChoice('system');
  }, [choice, system]);

  const toggle = useCallback(() => {
    setChoice((current) => {
      const active: ResolvedTheme = current === 'system' ? system : current;
      const next: ThemeChoice = active === 'dark' ? 'light' : 'dark';
      writeStoredTheme(next);
      return next;
    });
  }, [system]);

  const value = useMemo<ThemeContextValue>(() => ({ choice, resolved, palette, toggle }), [choice, resolved, palette, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error('useTheme harus dipakai di dalam ThemeProvider.');
  }
  return value;
}
