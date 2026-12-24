export type ErrorCode =
  | 'UNSUPPORTED'
  | 'INVALID_INPUT'
  | 'BAD_RANGE'
  | 'PDF_LOCKED'
  | 'CORRUPT'
  | 'TARGET_UNMET'
  | 'LIMIT'
  | 'NO_ACCESS'
  | 'NO_SPACE'
  | 'SAVE_FAILED'
  | 'RENDER_FAILED'
  | 'SHARE_UNAVAILABLE'
  | 'INTERNAL';

export type Result<T> = { ok: true; value: T } | { ok: false; code: ErrorCode };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T = never>(code: ErrorCode): Result<T> {
  return { ok: false, code };
}
