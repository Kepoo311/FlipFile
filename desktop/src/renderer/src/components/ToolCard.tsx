import type { ReactNode } from 'react';

import type { ToolId } from '../../../common/api';
import { Icon, type IconName } from './Icon';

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

type ToolCardProps = {
  toolId: ToolId;
  label: string;
  description: string;
  onClick: () => void;
};

export function ToolCard({ toolId, label, description, onClick }: ToolCardProps): ReactNode {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-full min-h-[140px] flex-col gap-4 rounded-lg border border-outline-variant bg-surface-low p-6 text-left transition-colors duration-[120ms] hover:border-primary hover:bg-surface-container focus-visible:border-primary"
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className="flex h-10 w-10 items-center justify-center rounded-md bg-surface-high text-primary">
          <Icon name={TOOL_ICON[toolId]} size={20} />
        </span>
        <Icon name="chevron-right" size={16} className="text-on-surface-variant" />
      </span>
      <span className="flex flex-col gap-1">
        <span className="text-title-md font-semibold text-on-surface">{label}</span>
        <span className="text-body-md text-on-surface-variant">{description}</span>
      </span>
      <span className="mt-auto text-sm font-semibold text-primary">Buka alat</span>
    </button>
  );
}
