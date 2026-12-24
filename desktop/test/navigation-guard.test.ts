import { describe, expect, it } from 'vitest';

import { DEV_CSP, PRODUCTION_CSP, applyCsp } from '../src/main/csp';
import { isAllowedNavigation } from '../src/main/navigation-guard';

const HTML = `<!doctype html>
<html>
  <head>
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; connect-src 'self' ws://localhost:*"
    />
  </head>
</html>`;

describe('CSP renderer (F-14)', () => {
  it('produksi tanpa ws dan tanpa unsafe-inline pada script-src', () => {
    expect(PRODUCTION_CSP).toContain("script-src 'self'");
    expect(PRODUCTION_CSP).toContain("connect-src 'self'");
    expect(PRODUCTION_CSP).not.toContain('unsafe-inline\'; connect');
    expect(PRODUCTION_CSP).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(PRODUCTION_CSP).not.toContain('ws://');
  });

  it('dev mengizinkan preamble inline React Refresh dan HMR Vite', () => {
    expect(DEV_CSP).toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(DEV_CSP).toContain('ws://localhost:*');
  });

  it('applyCsp mengganti meta CSP sesuai mode', () => {
    const built = applyCsp(HTML, 'build');
    expect(built).toContain(`content="${PRODUCTION_CSP}"`);
    expect(built).not.toContain('ws://localhost');

    const dev = applyCsp(HTML, 'dev');
    expect(dev).toContain(`content="${DEV_CSP}"`);
    expect(dev).toContain('ws://localhost:*');
  });
});

describe('penjaga navigasi Electron (F-14)', () => {
  it('mengizinkan halaman aplikasi sendiri (file index.html)', () => {
    const app = 'file:///C:/app/out/renderer/index.html';
    expect(isAllowedNavigation(app, app)).toBe(true);
    expect(isAllowedNavigation('file:///C:/app/out/renderer/index.html#bagian', app)).toBe(true);
  });

  it('menolak file lain dan skema lain', () => {
    const app = 'file:///C:/app/out/renderer/index.html';
    expect(isAllowedNavigation('file:///C:/Windows/win.ini', app)).toBe(false);
    expect(isAllowedNavigation('https://contoh.test/', app)).toBe(false);
    expect(isAllowedNavigation('javascript:alert(1)', app)).toBe(false);
    expect(isAllowedNavigation('about:blank', app)).toBe(false);
  });

  it('mode dev: origin sama diizinkan, origin lain ditolak', () => {
    const app = 'http://localhost:5173/';
    expect(isAllowedNavigation('http://localhost:5173/?x=1', app)).toBe(true);
    expect(isAllowedNavigation('http://localhost:5173/index.html', app)).toBe(true);
    expect(isAllowedNavigation('http://evil.test/', app)).toBe(false);
    expect(isAllowedNavigation('https://localhost:5173/', app)).toBe(false);
  });

  it('URL kosong atau tidak valid ditolak', () => {
    expect(isAllowedNavigation('', 'file:///C:/app/index.html')).toBe(false);
    expect(isAllowedNavigation('bukan url', 'file:///C:/app/index.html')).toBe(false);
  });
});
