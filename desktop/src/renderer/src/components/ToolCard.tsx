import type { ReactNode } from 'react';

type ToolCardProps = {
  label: string;
  description: string;
  onClick: () => void;
};

export function ToolCard({ label, description, onClick }: ToolCardProps): ReactNode {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-full min-h-[120px] flex-col gap-2 rounded-2xl border border-outline/25 bg-surface p-4 text-left transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:border-primary"
    >
      <span className="text-base font-semibold leading-[22px] text-text">{label}</span>
      <span className="text-sm leading-5 text-muted">{description}</span>
      <span className="mt-auto text-sm font-medium text-primary">Buka alat</span>
    </button>
  );
}
