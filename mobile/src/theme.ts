export const light = {
  canvas: '#F8FAFC',
  surface: '#FFFFFF',
  text: '#0F172A',
  muted: '#475569',
  brand: '#3B82F6',
  primary: '#1D4ED8',
  onPrimary: '#FFFFFF',
  focus: '#1D4ED8',
  outline: '#64748B',
  success: '#0F766E',
  danger: '#B91C1C',
};

export const dark: typeof light = {
  canvas: '#0F172A',
  surface: '#1E293B',
  text: '#F8FAFC',
  muted: '#CBD5E1',
  brand: '#3B82F6',
  primary: '#3B82F6',
  onPrimary: '#0F172A',
  focus: '#60A5FA',
  outline: '#94A3B8',
  success: '#14B8A6',
  danger: '#FCA5A5',
};

export type Palette = typeof light;
