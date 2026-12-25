import type { ReactNode } from 'react';

import { useTheme } from '../theme';
import { Icon } from './Icon';

/** Tombol ganti tema 44 px (matahari saat gelap, bulan saat terang). */
export function ThemeToggle(): ReactNode {
  const { resolved, toggle } = useTheme();
  const label = resolved === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-outline-variant bg-surface-low text-on-surface transition-colors duration-[120ms] hover:border-primary hover:text-primary"
    >
      <Icon name={resolved === 'dark' ? 'sun' : 'moon'} size={20} />
    </button>
  );
}
