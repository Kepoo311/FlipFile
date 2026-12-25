import { OFFLINE_LABEL } from '@flipfile/shared';
import type { ReactNode } from 'react';

import { Icon } from './Icon';

/** Badge privasi — teal dikhususkan hanya untuk penanda "Diproses di perangkat". */
export function DeviceBadge(): ReactNode {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-device-badge bg-device-badge-container px-4 py-1 text-label-md font-semibold text-on-device-badge-container">
      <Icon name="shield-check" size={16} />
      <span>{OFFLINE_LABEL}</span>
    </span>
  );
}
