/**
 * CSP renderer (F-14): produksi/rilis hanya `'self'`; mode dev menambah
 * `'unsafe-inline'` untuk preamble React Refresh dan `ws://localhost:*` untuk
 * HMR Vite. Nilai ini ditanam di meta `Content-Security-Policy` index.html.
 */
export const PRODUCTION_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

export const DEV_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ws://localhost:*; object-src 'none'; base-uri 'none'; form-action 'none'";

/** Ganti CSP meta pada HTML: dev memakai DEV_CSP, build memakai PRODUCTION_CSP. */
export function applyCsp(html: string, mode: 'dev' | 'build'): string {
  const csp = mode === 'dev' ? DEV_CSP : PRODUCTION_CSP;
  return html.replace(
    /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")[^"]*(")/,
    `$1${csp}$2`,
  );
}
