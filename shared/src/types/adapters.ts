import type { Output, PageRef } from './file';
import type { ImageOptions } from './options';
import type { Result } from './result';

export interface ImageAdapter {
  convert(id: string, options: ImageOptions): Promise<Result<Output>>;
}

export interface PdfRasterAdapter {
  render(ref: PageRef, format: 'png' | 'jpeg'): Promise<Result<Output>>;
}
