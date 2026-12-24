import { formatBytes } from '@flipfile/shared';
import type { ReactNode } from 'react';

import type { JobSummary, SaveResult } from '../../../common/api';
import { ERROR_TEXT } from '../errors';

type Props = {
  summary: JobSummary | null;
  save: SaveResult | null;
  saving: boolean;
  onSave: () => void;
  onReveal: () => void;
  onReset: () => void;
  onRetryFailed?: () => void;
};

export function ResultPanel({ summary, save, saving, onSave, onReveal, onReset, onRetryFailed }: Props): ReactNode {
  if (!summary) {
    return (
      <div className="rounded-2xl border border-outline/25 bg-surface p-4 text-sm text-muted">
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
    <section className="flex flex-col gap-3 rounded-2xl border border-outline/25 bg-surface p-4">
      <h3 className="text-sm font-semibold text-text">
        {totalFailed ? 'Proses gagal' : summary.outputs.length > 0 ? 'Siap disimpan' : 'Tidak ada hasil'}
      </h3>

      {summary.canceled && (
        <p className="text-sm text-muted">Proses dibatalkan. Hasil yang sudah jadi tetap tersedia.</p>
      )}

      {summary.outputs.length > 0 && (
        <>
          <ul className="flex flex-col gap-1 text-sm">
            {summary.outputs.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-text" title={item.name}>
                  {item.name}
                </span>
                <span className="shrink-0 text-muted">{formatBytes(item.sizeBytes)}</span>
              </li>
            ))}
          </ul>
          {totalIn > 0 && (
            <p className="text-xs text-muted">
              Total {formatBytes(totalIn)} → {formatBytes(totalOut)}
              {totalOut > totalIn ? ' (hasil lebih besar)' : ''}
            </p>
          )}
        </>
      )}

      {summary.failures.length > 0 && (
        <div className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-sm">
          <p className="font-medium text-text">
            {totalFailed ? 'Tidak ada file yang berhasil diproses:' : 'Sebagian tidak berhasil:'}
          </p>
          <ul className="mt-1 list-disc pl-5 text-muted">
            {summary.failures.map((item, index) => (
              <li key={`${item.name}-${index}`}>
                {item.name} — {ERROR_TEXT[item.code] ?? item.code}
              </li>
            ))}
          </ul>
        </div>
      )}

      {save && (
        <div
          className={`rounded-xl border px-3 py-2 text-sm ${
            allSavesFailed ? 'border-danger/40 bg-danger/5' : 'border-success/40 bg-success/5'
          }`}
        >
          <p className="font-medium text-text">
            {allSavesFailed
              ? 'Gagal menyimpan ke folder'
              : `Tersimpan di folder ${save.folderName ?? '(tidak diketahui)'}`}
          </p>
          {save.saved.length > 0 && (
            <ul className="mt-1 text-muted">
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
                <p className="mt-1 text-xs text-muted">Sebagian file gagal disimpan:</p>
              )}
              <ul className="mt-1 list-disc pl-5 text-danger">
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
          <button
            type="button"
            onClick={onRetryFailed}
            className="rounded-xl border border-outline/40 px-4 py-2 text-sm font-medium text-text hover:border-primary hover:text-primary"
          >
            Ulangi yang gagal
          </button>
        )}
        <button
          type="button"
          onClick={onSave}
          disabled={saving || summary.outputs.length === 0}
          className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary/90 disabled:opacity-50"
        >
          {saving ? 'Menyimpan…' : canRetrySave ? 'Coba simpan lagi' : 'Simpan'}
        </button>
        <button
          type="button"
          onClick={onReveal}
          disabled={!save || save.saved.length === 0}
          className="rounded-xl border border-outline/40 px-4 py-2 text-sm font-medium text-text hover:border-primary hover:text-primary disabled:opacity-50"
        >
          Buka folder
        </button>
        <button
          type="button"
          onClick={onReset}
          className="rounded-xl border border-outline/40 px-4 py-2 text-sm font-medium text-text hover:border-primary hover:text-primary"
        >
          Konversi lagi
        </button>
      </div>
    </section>
  );
}
