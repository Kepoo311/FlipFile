import type { Result } from '../types/result';
import { err, ok } from '../types/result';

const DIGITS = /^\d+$/;
const RANGE = /^(\d+)\s*-\s*(\d+)$/;

function parsePageNumber(raw: string): number | null {
  if (!DIGITS.test(raw)) {
    return null;
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    return null;
  }
  return value;
}

export function parsePageRange(input: unknown, pageCount: number): Result<number[]> {
  if (typeof input !== 'string' || !Number.isInteger(pageCount) || pageCount < 1) {
    return err('BAD_RANGE');
  }

  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return err('BAD_RANGE');
  }

  const tokens = trimmed.split(',');
  const seen = new Set<number>();
  const pages: number[] = [];

  for (const token of tokens) {
    const part = token.trim();
    if (part.length === 0) {
      return err('BAD_RANGE');
    }

    const rangeMatch = RANGE.exec(part);
    if (rangeMatch) {
      const start = parsePageNumber(rangeMatch[1] ?? '');
      const end = parsePageNumber(rangeMatch[2] ?? '');
      if (start === null || end === null) {
        return err('BAD_RANGE');
      }
      if (end < start || end > pageCount) {
        return err('BAD_RANGE');
      }
      for (let page = start; page <= end; page += 1) {
        if (!seen.has(page)) {
          seen.add(page);
          pages.push(page);
        }
      }
      continue;
    }

    const single = parsePageNumber(part);
    if (single === null || single > pageCount) {
      return err('BAD_RANGE');
    }
    if (!seen.has(single)) {
      seen.add(single);
      pages.push(single);
    }
  }

  if (pages.length === 0) {
    return err('BAD_RANGE');
  }

  return ok(pages);
}
