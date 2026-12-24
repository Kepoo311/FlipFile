import { formatBytes, type FileItem } from '@flipfile/shared';
import type { ReactNode } from 'react';

import type { RejectedFile } from '../../../common/api';
import { REJECT_LABEL } from '../tools';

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
        <p className="rounded-xl border border-outline/25 bg-surface px-3 py-2 text-sm text-text">
          {message}
        </p>
      )}
      {rejected.length > 0 && (
        <div className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-sm text-text">
          <p className="font-medium">Sebagian file tidak ditambahkan:</p>
          <ul className="mt-1 list-disc pl-5 text-muted">
            {rejected.map((item) => (
              <li key={`${item.name}-${item.reason}`}>
                {item.name} — {REJECT_LABEL[item.reason] ?? item.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      {files.length > 0 && (
        <p className="text-sm text-muted">
          {files.length} file · total {formatBytes(total)}
        </p>
      )}
    </div>
  );
}
