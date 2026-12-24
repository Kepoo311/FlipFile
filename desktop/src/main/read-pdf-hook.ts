/**
 * Hook uji untuk `flipfile:read-pdf` tanpa membaca env var di build rilis.
 * Harness (hanya ada di build `--mode harness`) memanggil `setReadPdfHook`
 * untuk menahan pembacaan PDF; `ipc.ts` memanggil `takeReadPdfHook()`.
 * Di build rilis modul ini hanya berisi pointer kosong.
 */
let hook: (() => Promise<void>) | null = null;

export function setReadPdfHook(fn: () => Promise<void>): void {
  hook = fn;
}

export function takeReadPdfHook(): (() => Promise<void>) | null {
  const current = hook;
  hook = null;
  return current;
}
