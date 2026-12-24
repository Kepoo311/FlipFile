import type { ErrorCode } from '@flipfile/shared';

/** Bedakan ruang habis dari izin ditolak agar UI menampilkan pesan yang tepat. */
export function diskErrorCode(error: unknown): ErrorCode {
  const message = String((error as Error | null)?.message ?? error).toLowerCase();
  if (message.includes('enospc') || message.includes('no space') || message.includes('disk full')) {
    return 'NO_SPACE';
  }
  if (
    message.includes('eacces') ||
    message.includes('permission') ||
    message.includes('denied') ||
    message.includes('no access')
  ) {
    return 'NO_ACCESS';
  }
  return 'SAVE_FAILED';
}
