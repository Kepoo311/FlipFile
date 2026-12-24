import { MAX_CUSTOM_DIMENSION, parseImageOptions } from '@flipfile/shared';

import type { ToolId } from '../../common/api';

export type ImageOptionState = {
  format: 'png' | 'jpeg' | 'webp';
  background: string;
  compression: 'quality' | 'target';
  quality: number;
  targetUnit: 'KB' | 'MB';
  targetValue: string;
  resize: 'none' | '50' | '75' | '1080p' | 'custom';
  customWidth: string;
  customHeight: string;
  lockRatio: boolean;
  autoName: boolean;
};

export const DEFAULT_IMAGE_OPTIONS: ImageOptionState = {
  format: 'jpeg',
  background: '#FFFFFF',
  compression: 'quality',
  quality: 85,
  targetUnit: 'KB',
  targetValue: '',
  resize: 'none',
  customWidth: '',
  customHeight: '',
  lockRatio: true,
  autoName: false,
};

export function defaultOptionsFor(tool: ToolId): ImageOptionState {
  if (tool === 'resize') {
    return { ...DEFAULT_IMAGE_OPTIONS, format: 'png' };
  }
  return { ...DEFAULT_IMAGE_OPTIONS };
}

function parsePositive(raw: string): number | null {
  const parsed = Number.parseFloat(raw.replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function toImageOptions(state: ImageOptionState): Record<string, unknown> {
  const options: Record<string, unknown> = { format: state.format };

  if (state.format === 'jpeg') {
    options['background'] = state.background;
  }

  if (state.compression === 'target') {
    const parsed = parsePositive(state.targetValue);
    if (parsed !== null) {
      const multiplier = state.targetUnit === 'MB' ? 1_000_000 : 1000;
      options['compression'] = {
        mode: 'target',
        maxBytes: Math.max(1, Math.floor(parsed * multiplier)),
      };
    }
  } else if (state.format !== 'png') {
    options['compression'] = { mode: 'quality', quality: state.quality };
  }

  if (state.resize === '50' || state.resize === '75') {
    options['resize'] = { mode: 'percent', value: Number(state.resize) };
  } else if (state.resize === '1080p') {
    options['resize'] = { mode: '1080p' };
  } else if (state.resize === 'custom') {
    const width = Number.parseInt(state.customWidth, 10);
    const height = Number.parseInt(state.customHeight, 10);
    if (Number.isInteger(width) && Number.isInteger(height)) {
      options['resize'] = { mode: 'custom', width, height, lockRatio: state.lockRatio };
    }
  }

  if (state.autoName) {
    options['autoName'] = true;
  }

  return options;
}

export function imageOptionsProblem(state: ImageOptionState): string | null {
  if (state.resize === 'custom') {
    const width = Number.parseInt(state.customWidth, 10);
    const height = Number.parseInt(state.customHeight, 10);
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
      return 'Isi lebar dan tinggi kustom lebih dari 0.';
    }
    if (width > MAX_CUSTOM_DIMENSION || height > MAX_CUSTOM_DIMENSION) {
      return `Dimensi kustom maksimal ${MAX_CUSTOM_DIMENSION} px.`;
    }
  }

  if (state.compression === 'target' && parsePositive(state.targetValue) === null) {
    return 'Isi batas ukuran target lebih dari 0.';
  }

  const parsed = parseImageOptions(toImageOptions(state));
  if (!parsed.ok) {
    return 'Opsi belum lengkap atau tidak valid.';
  }

  return null;
}
