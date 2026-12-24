import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { BrowserWindow, app } from 'electron';

import { allowSender, registerIpcHandlers } from './ipc';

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

  window.once('ready-to-show', () => {
    window.show();
  });

  const devServerUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devServerUrl) {
    void window.loadURL(devServerUrl);
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'));
  }

  return window;
}

void app.whenReady().then(async () => {
  app.setAppUserModelId('app.flipfile.converter');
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

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
