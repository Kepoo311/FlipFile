import { formatBytes, type FileItem } from '@flipfile/shared';
import type { ReactNode } from 'react';

import type { RejectedFile } from '../../../common/api';
import { REJECT_LABEL } from '../tools';
import { Icon } from './Icon';

type NoticeProps = {
  rejected: readonly RejectedFile[];
  files: readonly FileItem[];
  message: string | null;
};

export function Notice({ rejected, files, message }: NoticeProps): ReactNode {
  if (!message && rejected.length === 0 && files.length === 0) {
    return null;
  }

  const total = files.reduce((sum, file) => sum + file.sizeBytes, 0);

  return (
    <div className="flex flex-col gap-2" role="status" aria-live="polite">
      {message && (
        <p className="flex items-start gap-2 rounded-md border border-outline-variant bg-surface-low px-4 py-3 text-body-md text-on-surface">
          <Icon name="info" size={18} className="mt-0.5 shrink-0 text-primary" />
          <span>{message}</span>
        </p>
      )}
      {rejected.length > 0 && (
        <div className="flex items-start gap-2 rounded-md border border-error bg-error-container px-4 py-3 text-body-md text-on-error-container">
          <Icon name="circle-alert" size={18} className="mt-0.5 shrink-0 text-error" />
          <div className="min-w-0">
            <p className="text-label-lg font-semibold">Sebagian file tidak ditambahkan:</p>
            <ul className="mt-1 list-disc pl-5 text-body-md">
              {rejected.map((item) => (
                <li key={`${item.name}-${item.reason}`}>
                  {item.name} — {REJECT_LABEL[item.reason] ?? item.reason}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {files.length > 0 && (
        <p className="font-mono text-mono-sm font-medium text-on-surface-variant">
          {files.length} file · total {formatBytes(total)}
        </p>
      )}
    </div>
  );
}
