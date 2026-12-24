/**
 * Penjaga navigasi Electron (F-14): renderer hanya boleh berada di halaman
 * aplikasi (file:// hasil build atau URL dev server electron-vite). Navigasi
 * lain dan jendela baru ditolak.
 */

function normalize(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/**
 * @param targetUrl URL tujuan navigasi
 * @param appUrl URL halaman aplikasi yang sah (dev server atau file index.html)
 */
export function isAllowedNavigation(targetUrl: string, appUrl: string): boolean {
  const target = normalize(targetUrl);
  const app = normalize(appUrl);
  if (!target || !app) return false;
  if (target.protocol !== app.protocol) return false;
  if (app.protocol === 'file:') {
    return target.pathname === app.pathname;
  }
  return target.origin === app.origin;
}

export function shouldDenyWindowOpen(): { action: 'deny' } {
  return { action: 'deny' };
}
