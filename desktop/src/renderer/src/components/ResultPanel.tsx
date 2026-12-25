import { formatBytes } from '@flipfile/shared';
import type { ReactNode } from 'react';

import type { JobSummary, SaveResult } from '../../../common/api';
import { ERROR_TEXT } from '../errors';
import { Icon } from './Icon';

type Props = {
  summary: JobSummary | null;
  save: SaveResult | null;
  saving: boolean;
  onSave: () => void;
  onReveal: () => void;
  onReset: () => void;
  onRetryFailed?: () => void;
};

const secondaryButton =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-outline-variant bg-surface-container px-4 text-label-md font-semibold text-on-surface transition-colors duration-[120ms] hover:border-primary hover:text-primary disabled:opacity-50';

export function ResultPanel({ summary, save, saving, onSave, onReveal, onReset, onRetryFailed }: Props): ReactNode {
  if (!summary) {
    return (
      <div className="rounded-lg border border-outline-variant bg-surface-low p-4 text-body-md text-on-surface-variant">
        Hasil muncul di sini setelah proses selesai.
      </div>
    );
  }

  const totalOut = summary.outputs.reduce((sum, item) => sum + item.sizeBytes, 0);
  const totalIn = summary.outputs.reduce((sum, item) => sum + (item.originalSizeBytes ?? 0), 0);
  const totalFailed = summary.outputs.length === 0 && summary.failures.length > 0;
  const failedSaves = save ? save.failed.length : 0;
  const allSavesFailed = save !== null && save.saved.length === 0 && failedSaves > 0;
  const canRetrySave = save !== null && failedSaves > 0 && summary.outputs.length > 0;

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-outline-variant bg-surface-low p-4">
      <h3 className="flex items-center gap-2 text-title-lg font-semibold text-on-surface">
        <Icon
          name={totalFailed ? 'circle-alert' : 'check'}
          size={18}
          className={totalFailed ? 'text-error' : 'text-success'}
        />
        {totalFailed ? 'Proses gagal' : summary.outputs.length > 0 ? 'Siap disimpan' : 'Tidak ada hasil'}
      </h3>

      {summary.canceled && (
        <p className="text-body-md text-on-surface-variant">
          Proses dibatalkan. Hasil yang sudah jadi tetap tersedia.
        </p>
      )}

      {summary.outputs.length > 0 && (
        <>
          <ul className="flex flex-col gap-1 text-body-md">
            {summary.outputs.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-on-surface" title={item.name}>
                  {item.name}
                </span>
                <span className="shrink-0 font-mono text-mono-sm font-medium text-on-surface-variant">
                  {formatBytes(item.sizeBytes)}
                </span>
              </li>
            ))}
          </ul>
          {totalIn > 0 && (
            <p className="font-mono text-mono-sm font-medium text-on-surface-variant">
              Total {formatBytes(totalIn)} → {formatBytes(totalOut)}
              {totalOut > totalIn ? ' (hasil lebih besar)' : ''}
            </p>
          )}
        </>
      )}

      {summary.failures.length > 0 && (
        <div className="flex items-start gap-2 rounded-md border border-error bg-error-container px-3 py-2 text-body-md text-on-error-container">
          <Icon name="circle-alert" size={18} className="mt-0.5 shrink-0 text-error" />
          <div className="min-w-0">
            <p className="text-label-lg font-semibold">
              {totalFailed ? 'Tidak ada file yang berhasil diproses:' : 'Sebagian tidak berhasil:'}
            </p>
            <ul className="mt-1 list-disc pl-5">
              {summary.failures.map((item, index) => (
                <li key={`${item.name}-${index}`}>
                  {item.name} — {ERROR_TEXT[item.code] ?? item.code}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {save && (
        <div
          className={`rounded-md border px-3 py-2 text-body-md ${
            allSavesFailed
              ? 'border-error bg-error-container text-on-error-container'
              : 'border-success bg-success-container text-on-success-container'
          }`}
        >
          <p className="text-label-lg font-semibold">
            {allSavesFailed
              ? 'Gagal menyimpan ke folder'
              : `Tersimpan di folder ${save.folderName ?? '(tidak diketahui)'}`}
          </p>
          {save.saved.length > 0 && (
            <ul className="mt-1">
              {save.saved.map((file) => (
                <li key={file.name}>
                  {file.name} · {formatBytes(file.sizeBytes)}
                </li>
              ))}
            </ul>
          )}
          {save.failed.length > 0 && (
            <>
              {save.saved.length > 0 && (
                <p className="mt-1 text-label-sm">Sebagian file gagal disimpan:</p>
              )}
              <ul className="mt-1 list-disc pl-5">
                {save.failed.map((file) => (
                  <li key={file.name}>
                    {file.name} — {ERROR_TEXT[file.code] ?? file.code}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {onRetryFailed && summary.failures.some((item) => item.fileId) && (
          <button type="button" onClick={onRetryFailed} className={secondaryButton}>
            Ulangi yang gagal
          </button>
        )}
        <button
          type="button"
          onClick={onSave}
          disabled={saving || summary.outputs.length === 0}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-md bg-primary-container px-4 text-label-lg font-semibold text-on-primary-container transition-opacity duration-[120ms] hover:opacity-90 disabled:opacity-50"
        >
          <Icon name="check" size={16} />
          {saving ? 'Menyimpan…' : canRetrySave ? 'Coba simpan lagi' : 'Simpan'}
        </button>
        <button
          type="button"
          onClick={onReveal}
          disabled={!save || save.saved.length === 0}
          className={secondaryButton}
        >
          <Icon name="folder-open" size={16} />
          Buka folder
        </button>
        <button type="button" onClick={onReset} className={secondaryButton}>
          Konversi lagi
        </button>
      </div>
    </section>
  );
}
