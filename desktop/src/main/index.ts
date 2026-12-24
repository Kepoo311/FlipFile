import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { BrowserWindow, app } from 'electron';

import { allowSender, registerIpcHandlers } from './ipc';
import { isAllowedNavigation } from './navigation-guard';
import { cleanupOutputsSync, cleanupStaleOutputs } from './outputs';

declare const __FLIPFILE_HARNESS__: boolean;

const args = process.argv;
const harnessMode = args.find(
  (arg) => arg === '--smoke-test' || arg === '--flow-test' || arg === '--phase2-test',
);
// Harness hanya ikut di build `--mode harness` (flag build-time). Pada build
// rilis `__FLIPFILE_HARNESS__` bernilai false sehingga cabang ini dibuang Vite
// dan modul harness tidak pernah ter-require.
const isHarness = __FLIPFILE_HARNESS__ && harnessMode !== undefined;
if (isHarness) {
  app.disableHardwareAcceleration();
}

// Single-instance lock per userData (D-020): instance kedua keluar sebelum
// membersihkan temp atau mendaftarkan handler dan memfokuskan jendela pertama.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const window = BrowserWindow.getAllWindows()[0];
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  });
}

function windowIconPath(): string | null {
  const candidates = [
    join(__dirname, '../renderer/icon.png'),
    join(__dirname, '../../resources/icon.png'),
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

function createWindow(): BrowserWindow {
  const icon = windowIconPath();
  const window = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 560,
    minHeight: 520,
    show: false,
    backgroundColor: '#0F172A',
    title: 'FlipFile',
    ...(icon ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  allowSender(window.webContents);

  // F-14: tolak jendela baru dan navigasi keluar dari halaman aplikasi.
  const devServerUrl = process.env['ELECTRON_RENDERER_URL'];
  const appUrl = devServerUrl ?? pathToFileURL(join(__dirname, '../renderer/index.html')).toString();
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url, appUrl)) {
      event.preventDefault();
    }
  });

  window.once('ready-to-show', () => {
    window.show();
  });

  if (devServerUrl) {
    void window.loadURL(devServerUrl);
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'));
  }

  return window;
}

if (gotLock) {
  void app.whenReady().then(async () => {
    app.setAppUserModelId('app.flipfile.converter');
    // Sisa crash sebelumnya dibersihkan sebelum job apa pun (F-10).
    await cleanupStaleOutputs();
    registerIpcHandlers();
    const window = createWindow();

    if (__FLIPFILE_HARNESS__ && harnessMode) {
      const { runHarness } = await import('./harness/run');
      void runHarness(window, harnessMode);
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  // Cleanup sinkron saat keluar (will-quit tidak menunggu operasi async).
  app.on('will-quit', () => {
    cleanupOutputsSync();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
