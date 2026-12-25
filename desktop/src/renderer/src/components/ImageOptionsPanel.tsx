import type { ReactNode } from 'react';

import type { ToolId } from '../../../common/api';
import { imageOptionsProblem, type ImageOptionState } from '../image-options';
import { Icon } from './Icon';

type Props = {
  tool: ToolId;
  state: ImageOptionState;
  onChange: (next: ImageOptionState) => void;
  disabled: boolean;
  sourceInfo: { width: number; height: number; hasAlpha: boolean } | null;
  outputFormat: 'png' | 'jpeg' | 'webp';
};

const FORMAT_LABEL: Record<string, string> = { png: 'PNG', jpeg: 'JPEG', webp: 'WebP' };

function previewSize(
  state: ImageOptionState,
  info: { width: number; height: number } | null,
): string | null {
  if (!info) return null;
  if (state.resize === 'none') return `${info.width} × ${info.height} px`;
  if (state.resize === '50' || state.resize === '75') {
    const factor = Number(state.resize) / 100;
    return `${Math.max(1, Math.round(info.width * factor))} × ${Math.max(1, Math.round(info.height * factor))} px`;
  }
  if (state.resize === '1080p') {
    const landscape = info.width >= info.height;
    const scale = Math.min(
      1,
      (landscape ? 1920 : 1080) / info.width,
      (landscape ? 1080 : 1920) / info.height,
    );
    return `${Math.max(1, Math.round(info.width * scale))} × ${Math.max(1, Math.round(info.height * scale))} px`;
  }
  const width = Number.parseInt(state.customWidth, 10);
  const height = Number.parseInt(state.customHeight, 10);
  if (Number.isInteger(width) && Number.isInteger(height)) return `${width} × ${height} px`;
  return null;
}

const chipClass = (active: boolean): string =>
  `inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-sm border px-3 text-label-md font-semibold transition-colors duration-[120ms] ${
    active
      ? 'border-primary bg-surface-container text-on-surface'
      : 'border-outline-variant bg-surface-container text-on-surface-variant hover:border-primary hover:text-on-surface'
  }`;

const inputClass =
  'min-h-[44px] rounded-md border border-outline-variant bg-surface-lowest px-3 text-body-md text-on-surface placeholder:text-on-surface-variant';

export function ImageOptionsPanel({
  tool,
  state,
  onChange,
  disabled,
  sourceInfo,
  outputFormat,
}: Props): ReactNode {
  function patch(next: Partial<ImageOptionState>): void {
    onChange({ ...state, ...next });
  }

  const ratio =
    sourceInfo && sourceInfo.height > 0 ? sourceInfo.width / sourceInfo.height : null;

  function handleWidth(value: string): void {
    if (state.lockRatio && ratio && /^\d+$/.test(value)) {
      const width = Number.parseInt(value, 10);
      patch({
        customWidth: value,
        customHeight: String(Math.max(1, Math.round(width / ratio))),
      });
      return;
    }
    patch({ customWidth: value });
  }

  function handleHeight(value: string): void {
    if (state.lockRatio && ratio && /^\d+$/.test(value)) {
      const height = Number.parseInt(value, 10);
      patch({
        customHeight: value,
        customWidth: String(Math.max(1, Math.round(height * ratio))),
      });
      return;
    }
    patch({ customHeight: value });
  }

  const size = previewSize(state, sourceInfo);
  const showFormat = tool === 'convert';
  const keepFormat = tool === 'resize' || tool === 'compress';
  const showCompression = tool === 'convert' || tool === 'compress';
  const problem = imageOptionsProblem(state);

  return (
    <section className="relative flex flex-col gap-4 rounded-lg border border-outline-variant bg-surface-low p-6">
      <h3 className="flex items-center gap-2 text-title-lg font-semibold text-on-surface">
        <Icon name="sliders-horizontal" size={18} className="text-primary" />
        Opsi
      </h3>

      {showFormat && (
        <fieldset className="flex flex-col gap-2" disabled={disabled}>
          <legend className="mb-1 text-label-md font-semibold text-on-surface-variant">Format</legend>
          <div className="grid grid-cols-3 gap-1">
            {(['png', 'jpeg', 'webp'] as const).map((format) => (
              <label key={format} className={chipClass(state.format === format)}>
                <input
                  type="radio"
                  name="format"
                  className="sr-only"
                  checked={state.format === format}
                  disabled={disabled}
                  onChange={() => patch({ format })}
                />
                {FORMAT_LABEL[format]}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {keepFormat && (
        <p className="text-body-md text-on-surface-variant">
          Format keluaran mengikuti format asli tiap file; konversi format tersedia di Ubah Format.
        </p>
      )}

      {state.format === 'jpeg' && showFormat && (
        <label className="flex flex-col gap-1">
          <span className="text-label-md font-semibold text-on-surface-variant">
            Latar untuk area transparan
          </span>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={state.background}
              disabled={disabled}
              onChange={(event) => patch({ background: event.target.value.toUpperCase() })}
              className="h-11 w-12 cursor-pointer rounded-md border border-outline-variant bg-surface-lowest"
              aria-label="Warna latar JPEG"
            />
            <input
              type="text"
              value={state.background}
              disabled={disabled}
              onChange={(event) => patch({ background: event.target.value.toUpperCase() })}
              className={`${inputClass} w-28 font-mono text-mono-sm font-medium`}
              aria-label="Kode warna latar"
            />
          </div>
          {sourceInfo && !sourceInfo.hasAlpha && (
            <span className="text-label-sm text-on-surface-variant">
              Gambar ini tidak memiliki transparansi.
            </span>
          )}
        </label>
      )}

      <fieldset className="flex flex-col gap-2" disabled={disabled}>
        <legend className="mb-1 text-label-md font-semibold text-on-surface-variant">
          {tool === 'resize' ? 'Ukuran' : 'Resize'}
        </legend>
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['none', 'Tanpa resize'],
              ['50', '50%'],
              ['75', '75%'],
              ['1080p', '1080p'],
              ['custom', 'Kustom'],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className={chipClass(state.resize === value)}>
              <input
                type="radio"
                name="resize"
                className="sr-only"
                checked={state.resize === value}
                disabled={disabled}
                onChange={() => patch({ resize: value })}
              />
              {label}
            </label>
          ))}
        </div>

        {state.resize === 'custom' && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-label-md font-semibold text-on-surface-variant">Lebar (px)</span>
              <input
                type="number"
                min={1}
                value={state.customWidth}
                disabled={disabled}
                onChange={(event) => handleWidth(event.target.value)}
                aria-label="Lebar kustom"
                className={`${inputClass} w-28`}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-label-md font-semibold text-on-surface-variant">Tinggi (px)</span>
              <input
                type="number"
                min={1}
                value={state.customHeight}
                disabled={disabled}
                onChange={(event) => handleHeight(event.target.value)}
                aria-label="Tinggi kustom"
                className={`${inputClass} w-28`}
              />
            </label>
            <label className="flex min-h-[44px] items-center gap-2 text-label-lg font-semibold text-on-surface">
              <input
                type="checkbox"
                checked={state.lockRatio}
                disabled={disabled}
                onChange={(event) => patch({ lockRatio: event.target.checked })}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              Kunci rasio
            </label>
          </div>
        )}

        {size && (
          <p className="font-mono text-mono-sm font-medium text-on-surface-variant">
            Perkiraan hasil: {size}
          </p>
        )}
      </fieldset>

      {showCompression && (
        <fieldset className="flex flex-col gap-2" disabled={disabled}>
          <legend className="mb-1 text-label-md font-semibold text-on-surface-variant">
            Kompresi
          </legend>
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['quality', 'Kualitas'],
                ['target', 'Target ukuran'],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className={chipClass(state.compression === value)}>
                <input
                  type="radio"
                  name="compression"
                  className="sr-only"
                  checked={state.compression === value}
                  disabled={disabled}
                  onChange={() => patch({ compression: value })}
                />
                {label}
              </label>
            ))}
          </div>

          {state.compression === 'quality' && (
            <label className="flex flex-col gap-1">
              <span className="font-mono text-mono-sm font-medium text-on-surface-variant">
                Kualitas: {state.quality}
              </span>
              <input
                type="range"
                min={1}
                max={100}
                value={state.quality}
                disabled={disabled}
                onChange={(event) => patch({ quality: Number(event.target.value) })}
                className="accent-[var(--primary)]"
              />
            </label>
          )}

          {state.compression === 'quality' && (tool === 'compress' || outputFormat === 'png') && (
            <p className="text-label-sm text-on-surface-variant">
              PNG memakai optimasi lossless; slider kualitas hanya berlaku untuk JPEG/WebP.
            </p>
          )}

          {state.compression === 'target' && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-label-md font-semibold text-on-surface-variant">Batas</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={state.targetValue}
                  disabled={disabled}
                  placeholder="mis. 200"
                  onChange={(event) => patch({ targetValue: event.target.value })}
                  aria-label="Batas ukuran target"
                  className={`${inputClass} w-28`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-label-md font-semibold text-on-surface-variant">Satuan</span>
                <select
                  value={state.targetUnit}
                  disabled={disabled}
                  onChange={(event) => patch({ targetUnit: event.target.value as 'KB' | 'MB' })}
                  aria-label="Satuan target"
                  className={inputClass}
                >
                  <option value="KB">KB</option>
                  <option value="MB">MB</option>
                </select>
              </label>
              {(tool === 'compress' || outputFormat === 'png') && (
                <p className="w-full text-label-sm text-on-surface-variant">
                  PNG tidak punya kualitas lossy. Bila target mustahil, pilih JPEG/WebP.
                </p>
              )}
            </div>
          )}
        </fieldset>
      )}

      <label className="flex min-h-[44px] items-center gap-2 text-body-md text-on-surface">
        <input
          type="checkbox"
          checked={state.autoName}
          disabled={disabled}
          onChange={(event) => patch({ autoName: event.target.checked })}
          className="h-4 w-4 accent-[var(--primary)]"
        />
        <span>Nama otomatis (hasil_1, hasil_2, …)</span>
      </label>

      {problem && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-md border border-error bg-error-container px-3 py-2 text-label-md font-semibold text-on-error-container"
        >
          <Icon name="circle-alert" size={16} className="mt-0.5 shrink-0 text-error" />
          <span>{problem}</span>
        </p>
      )}
    </section>
  );
}
