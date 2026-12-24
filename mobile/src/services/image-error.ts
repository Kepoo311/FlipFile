import type { ErrorCode } from '@flipfile/shared';

/**
 * Petakan kegagalan adapter gambar ke kode aplikasi.
 * Pesan `expo-image-manipulator`: "Could not load the image: …" (decode gagal),
 * "Writing image data to the file has failed: …" (tulis gagal), batas dimensi.
 */
export function imageErrorCode(error: unknown): ErrorCode {
  const message = String((error as Error | null)?.message ?? error).toLowerCase();

  if (message.includes('could not load') || message.includes('load the image')) {
    return 'CORRUPT';
  }
  if (/writing image data|file has failed/.test(message)) {
    return message.includes('no space') ? 'NO_SPACE' : 'SAVE_FAILED';
  }
  if (message.includes('limit') || message.includes('dimension')) return 'LIMIT';
  if (message.includes('corrupt') || message.includes('decode') || message.includes('invalid')) {
    return 'CORRUPT';
  }
  if (message.includes('no space') || message.includes('enospc')) return 'NO_SPACE';
  if (message.includes('permission') || message.includes('eacces')) return 'NO_ACCESS';
  return 'INTERNAL';
}
