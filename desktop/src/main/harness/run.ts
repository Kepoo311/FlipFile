import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { app, dialog, nativeImage, nativeTheme, shell, type BrowserWindow } from 'electron';

import {
  ARTIFACTS_DIR,
  OUT_DIR,
  cleanDir,
  createFixtures,
  inspectDir,
  samplePixel,
  type FixturePaths,
  type SavedEntry,
} from '../fixtures';
import { setReadPdfHook, takeReadPdfHook } from '../read-pdf-hook';

const smokeTimeoutMs = 60_000;
const phase2TimeoutMs = 600_000;

async function waitForLoad(window: BrowserWindow): Promise<void> {
  await new Promise<void>((resolve) => {
    window.webContents.once('did-finish-load', () => resolve());
  });
  window.show();
  await new Promise((resolve) => setTimeout(resolve, 1500));
}

async function capturePainted(window: BrowserWindow, fileName: string): Promise<boolean> {
  await mkdir(ARTIFACTS_DIR, { recursive: true });

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const image = await window.webContents.capturePage();
    await writeFile(join(ARTIFACTS_DIR, fileName), image.toPNG());
    const painted =
      !image.isEmpty() && image.toBitmap().some((value, index) => index % 4 === 0 && value > 24);
    if (painted) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return false;
}

async function measurePreview(window: BrowserWindow): Promise<Record<string, unknown>> {
  const rect = (await window.webContents.executeJavaScript(
    `(() => {
      const box = document.querySelector('[data-testid="preview-box"]');
      if (!box) return null;
      const b = box.getBoundingClientRect();
      return {
        x: Math.round(b.left),
        y: Math.round(b.top),
        width: Math.round(b.width),
        height: Math.round(b.height),
      };
    })()`,
  )) as { x: number; y: number; width: number; height: number } | null;

  if (!rect || rect.width < 20 || rect.height < 20) {
    return { ok: false, reason: 'box-tidak-ada', rect };
  }

  await wait(300);
  const shot = await window.webContents.capturePage(rect);
  const { width, height } = shot.getSize();
  const bitmap = shot.toBitmap();
  let blue = 0;
  let total = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const b = bitmap[offset] ?? 0;
      const g = bitmap[offset + 1] ?? 0;
      const r = bitmap[offset + 2] ?? 0;
      total += 1;
      if (b > r + 60 && b > 120 && g < b) blue += 1;
    }
  }

  const fill = total === 0 ? 0 : Math.round((blue / total) * 1000) / 1000;
  return { ok: fill >= 0.4, rect: [width, height], fill };
}

function clickByText(selector: string, text: string): string {
  return `
    (() => {
      const nodes = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
      const target = nodes.find((node) => (node.textContent || '').includes(${JSON.stringify(text)}));
      if (!target) return false;
      target.click();
      return true;
    })()
  `;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runSmokeTest(window: BrowserWindow): Promise<void> {
  const deadline = setTimeout(() => {
    console.error('FLIPFILE_DESKTOP_SMOKE_FAIL timeout');
    app.exit(1);
  }, smokeTimeoutMs);

  try {
    await waitForLoad(window);

    const text = await window.webContents.executeJavaScript('document.body.innerText');
    const bridge = await window.webContents.executeJavaScript(
      'JSON.stringify({ identity: window.flipfile?.identity, methods: Object.keys(window.flipfile ?? {}) })',
    );

    const expected = [
      'FlipFile',
      'Ubah file harian, cepat dan tanpa upload.',
      'Diproses di perangkat',
      'Ubah Format',
      'Gabung PDF',
    ];
    const missing = expected.filter((label) => !String(text).includes(label));

    let bridgeOk = false;
    let methods: string[] = [];
    try {
      const parsed = JSON.parse(String(bridge)) as {
        identity?: { id?: string };
        methods?: string[];
      } | null;
      methods = parsed?.methods ?? [];
      bridgeOk =
        parsed?.identity?.id === 'app.flipfile.converter' &&
        ['pickFiles', 'addPaths', 'runImageJob', 'saveOutputs', 'runMerge', 'runSplit'].every(
          (name) => methods.includes(name),
        ) &&
        !methods.some((name) => /^(invoke|send|on|require|ipcRenderer)$/.test(name));
    } catch {
      bridgeOk = false;
    }

    const painted = await capturePainted(window, 'desktop-smoke.png');
    const ok = missing.length === 0 && bridgeOk && painted;
    console.log(
      `FLIPFILE_DESKTOP_SMOKE ${JSON.stringify({
        ok,
        missing,
        bridgeOk,
        painted,
        methods,
        size: window.getSize(),
        visible: window.isVisible(),
      })}`,
    );

    clearTimeout(deadline);
    app.exit(ok ? 0 : 1);
  } catch (error) {
    clearTimeout(deadline);
    console.error(`FLIPFILE_DESKTOP_SMOKE_FAIL ${String(error)}`);
    app.exit(1);
  }
}

async function runFlowTest(window: BrowserWindow): Promise<void> {
  const deadline = setTimeout(() => {
    console.error('FLIPFILE_FLOW_FAIL timeout');
    app.exit(1);
  }, smokeTimeoutMs);

  const fixturesDir = join(ARTIFACTS_DIR, 'fixtures');
  const steps: Record<string, unknown> = {};
  const originalDialog = dialog.showOpenDialog;

  try {
    await waitForLoad(window);
    await mkdir(fixturesDir, { recursive: true });

    const pngPath = join(fixturesDir, 'sampel.png');
    const width = 64;
    const height = 64;
    const bitmap = Buffer.alloc(width * height * 4);
    for (let index = 0; index < width * height; index += 1) {
      bitmap[index * 4] = 246;
      bitmap[index * 4 + 1] = 130;
      bitmap[index * 4 + 2] = 59;
      bitmap[index * 4 + 3] = 255;
    }
    await writeFile(pngPath, nativeImage.createFromBitmap(bitmap, { width, height }).toPNG());
    const corruptPath = join(fixturesDir, 'rusak.txt');
    await writeFile(corruptPath, 'bukan gambar');

    steps['openTool'] = await window.webContents.executeJavaScript(
      clickByText('button', 'Ubah Format'),
    );
    await wait(300);

    dialog.showOpenDialog = (async () => ({ canceled: true, filePaths: [] })) as never;
    steps['pickCanceled'] = await window.webContents.executeJavaScript(
      clickByText('button', 'Pilih file'),
    );
    await wait(500);
    steps['afterCancelText'] = await window.webContents.executeJavaScript(
      'document.body.innerText.includes("Belum ada file dipilih.")',
    );

    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [pngPath, corruptPath],
    })) as never;
    await window.webContents.executeJavaScript(clickByText('button', 'Pilih file'));
    await wait(900);

    steps['fileListed'] = await window.webContents.executeJavaScript(
      'document.body.innerText.includes("sampel.png")',
    );
    steps['rejectedShown'] = await window.webContents.executeJavaScript(
      'document.body.innerText.includes("rusak.txt")',
    );
    steps['sizeShown'] = await window.webContents.executeJavaScript(
      '/\\d+ file · total/.test(document.body.innerText)',
    );
    steps['previewShown'] = await window.webContents.executeJavaScript(
      'Boolean(document.querySelector("img[alt^=\\"Pratinjau\\"]"))',
    );
    steps['captureTool'] = await capturePainted(window, 'desktop-flow-tool.png');

    await window.webContents.executeJavaScript(clickByText('button', 'Hapus'));
    await wait(400);
    steps['removed'] = await window.webContents.executeJavaScript(
      '!document.body.innerText.includes("sampel.png")',
    );

    const dropPoint = (await window.webContents.executeJavaScript(
      `(() => {
        const zone = document.querySelector('[class*="border-dashed"]');
        if (!zone) return null;
        const rect = zone.getBoundingClientRect();
        return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
      })()`,
    )) as { x: number; y: number } | null;

    if (dropPoint) {
      window.webContents.debugger.attach('1.3');
      const dragData = {
        items: [{ mimeType: 'application/octet-stream', data: '' }],
        files: [pngPath],
        dragOperationsMask: 1,
      };
      for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
        await window.webContents.debugger.sendCommand('Input.dispatchDragEvent', {
          type,
          x: dropPoint.x,
          y: dropPoint.y,
          data: dragData,
        });
      }
      await wait(900);
      window.webContents.debugger.detach();

      steps['dragDroppedListed'] = await window.webContents.executeJavaScript(
        'document.body.innerText.includes("sampel.png")',
      );
      steps['dragDroppedPreview'] = await window.webContents.executeJavaScript(
        'Boolean(document.querySelector("img[alt^=\\"Pratinjau\\"]"))',
      );
      steps['captureDrop'] = await capturePainted(window, 'desktop-flow-drop.png');
    } else {
      steps['dragDroppedListed'] = false;
    }

    await window.webContents.executeJavaScript(clickByText('button', 'Kembali'));
    await wait(400);
    steps['backHome'] = await window.webContents.executeJavaScript(
      'document.body.innerText.includes("alat tersedia")',
    );

    const ok = Object.entries(steps)
      .filter(([key]) => !key.startsWith('capture'))
      .every(([, value]) => value === true);
    console.log(`FLIPFILE_DESKTOP_FLOW ${JSON.stringify({ ok, steps })}`);

    clearTimeout(deadline);
    app.exit(ok ? 0 : 1);
  } catch (error) {
    clearTimeout(deadline);
    console.error(`FLIPFILE_FLOW_FAIL ${String(error)}`);
    app.exit(1);
  } finally {
    dialog.showOpenDialog = originalDialog;
  }
}

type Phase2 = Record<string, unknown>;

async function pickPaths(window: BrowserWindow, paths: string[]): Promise<void> {
  const original = dialog.showOpenDialog;
  dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: paths })) as never;
  try {
    await window.webContents.executeJavaScript(clickByText('button', 'Pilih file'));
    await wait(1000);
  } finally {
    dialog.showOpenDialog = original;
  }
}

async function chooseFolder(window: BrowserWindow, folder: string): Promise<void> {
  const original = dialog.showOpenDialog;
  dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [folder] })) as never;
  try {
    await window.webContents.executeJavaScript(clickByText('button', 'Simpan'));
    await wait(1200);
  } finally {
    dialog.showOpenDialog = original;
  }
}

async function waitForText(window: BrowserWindow, text: string, timeout = 40_000): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const found = await window.webContents.executeJavaScript(
      `document.body.innerText.includes(${JSON.stringify(text)})`,
    );
    if (found === true) return true;
    await wait(300);
  }
  return false;
}

async function waitForCondition(
  window: BrowserWindow,
  expression: string,
  timeout = 20_000,
): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const found = await window.webContents.executeJavaScript(`Boolean(${expression})`);
    if (found === true) return true;
    await wait(250);
  }
  return false;
}

async function waitForFiles(dir: string, count: number, timeout = 20_000): Promise<SavedEntry[]> {
  const started = Date.now();
  let last: SavedEntry[] = [];
  while (Date.now() - started < timeout) {
    last = await inspectDir(dir);
    if (last.length >= count) return last;
    await wait(250);
  }
  return last;
}

async function runPhase2Test(window: BrowserWindow): Promise<void> {
  const deadline = setTimeout(() => {
    console.error('FLIPFILE_PHASE2_FAIL timeout');
    app.exit(1);
  }, phase2TimeoutMs);

  const steps: Phase2 = {};
  const t0 = Date.now();
  const elapsed = (): number => Math.round((Date.now() - t0) / 100) / 10;

  async function record(
    name: string,
    run: () => Promise<Record<string, unknown>>,
  ): Promise<void> {
    const result = await run();
    if (!result.ok) {
      const text = await window.webContents.executeJavaScript(
        'document.body.innerText.slice(0, 1200)',
      );
      result['text'] = text;
    }
    steps[name] = result;
    console.log(`PHASE2_STEP ${name} ok=${result.ok} t=${elapsed()}`);
    if (!result.ok) {
      console.log(`PHASE2_TEXT ${name} ${JSON.stringify(result['text'] ?? '')}`);
    }
  }

  try {
    await waitForLoad(window);
    await cleanDir(OUT_DIR);
    const fixtures = await createFixtures();

    await record('convert', () => convertPngToJpeg(window, fixtures));
    await record('webp', () => convertToWebp(window, fixtures));
    await record('target', () => targetSize(window, fixtures));
    await record('resize', () => resizeCustom(window, fixtures));
    await record('imageToPdf', () => imageToPdf(window, fixtures));
    await record('merge', () => mergeTool(window, fixtures));
    await record('split', () => splitTool(window, fixtures));
    await record('rotate', () => rotateTool(window, fixtures));
    await record('pdfToImage', () => pdfToImage(window, fixtures));
    await record('previewFill', () => gatePreviewFill(window, fixtures));
    await record('stuckJob', () => gateStuckJob(window, fixtures));
    await record('formatKept', () => gateFormatKept(window, fixtures));
    await record('batchAutoName', () => gateBatchAutoName(window, fixtures));
    await record('retryFailed', () => gateRetryFailed(window, fixtures));
    await record('keyboardNav', () => gateKeyboardNav(window));
    await record('themeMidWork', () => gateThemeMidWork(window, fixtures));
    await record('narrowZoom', () => gateNarrowZoom(window, fixtures));
    await record('badRange', () => gateBadRange(window, fixtures));
    await record('pageReorder', () => gatePageReorder(window, fixtures));
    await record('pdfThumbnails', () => gatePdfThumbnails(window, fixtures));
    await record('imageOrderRotate', () => gateImageOrderRotate(window, fixtures));
    await record('mergeFileOrder', () => gateMergeFileOrder(window, fixtures));
    await record('saveConflict', () => gateSaveConflict(window, fixtures));
    await record('readBack', () => gateReadBack(window, fixtures));
    await record('reveal', () => gateRevealFolder(window));
    await record('offline', () => gateOffline(window, fixtures));
    await record('layout1280', () => gateLayout1280(window, fixtures));
    await record('themeToggle', () => gateThemeToggle(window, fixtures));

    const ok = Object.values(steps).every((value) => {
      if (typeof value === 'object' && value !== null) {
        return (value as { ok?: boolean }).ok === true;
      }
      return value === true;
    });
    console.log(`FLIPFILE_DESKTOP_PHASE2 ${JSON.stringify({ ok, steps })}`);

    clearTimeout(deadline);
    app.exit(ok ? 0 : 1);
  } catch (error) {
    clearTimeout(deadline);
    console.error(`FLIPFILE_PHASE2_FAIL ${String(error)}`);
    app.exit(1);
  }
}

async function goHome(window: BrowserWindow): Promise<void> {
  await window.webContents.executeJavaScript(clickByText('button', 'Kembali'));
  await wait(400);
}

async function gatePreviewFill(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await goHome(window);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Ukuran'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng]);
  await waitForText(window, 'kotak.png', 5000);
  await wait(700);
  const metrics = await measurePreview(window);
  if (metrics['ok'] === false) {
    await capturePainted(window, 'phase2-preview-fail.png');
  }
  return metrics;
}

async function gateStuckJob(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'PDF ke Gambar'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages]);
  await waitForText(window, 'tiga.pdf', 5000);
  await waitForCondition(
    window,
    `Array.from(document.querySelectorAll('button')).some(
      (node) => (node.textContent || '').trim() === 'Ekspor gambar' && node.disabled === false,
    )`,
    10_000,
  );

  setReadPdfHook(() => new Promise<void>(() => {}));
  let clickedExport: boolean;
  let busyShown: boolean;
  let busyText: boolean;
  try {
    clickedExport = (await window.webContents.executeJavaScript(
      clickByText('button', 'Ekspor gambar'),
    )) as boolean;
    busyShown = await waitForCondition(
      window,
      `(() => {
        const text = document.body.innerText;
        const pick = Array.from(document.querySelectorAll('button')).find(
          (node) => (node.textContent || '').trim() === 'Pilih file',
        );
        return text.includes('Memproses…') && Boolean(pick) && pick.disabled === true;
      })()`,
      10_000,
    );
    busyText = (await window.webContents.executeJavaScript(
      'document.body.innerText.includes("Memproses…")',
    )) as boolean;
  } finally {
    takeReadPdfHook();
  }

  await goHome(window);
  await window.webContents.executeJavaScript(clickByText('button', 'Gabung PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages, fixtures.pdfTwoPages]);
  const afterHangListed = await waitForText(window, 'dua.pdf', 10_000);
  const afterHangThumbs = await waitForCondition(
    window,
    'document.querySelectorAll(\'li[data-page-key] img[data-testid="page-thumb"]\').length === 5',
    30_000,
  );

  await goHome(window);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Ukuran'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng]);
  const listed = await waitForText(window, 'kotak.png', 5000);
  await wait(700);
  const metrics = await measurePreview(window);

  return {
    ok:
      clickedExport === true &&
      busyShown === true &&
      afterHangListed === true &&
      afterHangThumbs === true &&
      listed === true &&
      metrics['ok'] === true,
    clickedExport,
    busyShown,
    busyText,
    afterHangListed,
    afterHangThumbs,
    listed,
    metrics,
  };
}

async function gateFormatKept(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Ukuran'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng, fixtures.solidJpeg]);
  const listed = await waitForText(window, 'foto.jpg', 5000);
  const formatPickerHidden = (await window.webContents.executeJavaScript(
    'document.querySelectorAll(\'input[name="format"]\').length === 0',
  )) as boolean;
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah ukuran'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  const saved = await waitForText(window, 'Tersimpan di folder', 15_000);
  const entries = await waitForFiles(OUT_DIR, 2);
  const byName = new Map(entries.map((entry) => [entry.name, entry]));

  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Kompres Gambar'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng]);
  await waitForText(window, 'kotak.png', 5000);
  const compressPickerHidden = (await window.webContents.executeJavaScript(
    'document.querySelectorAll(\'input[name="format"]\').length === 0',
  )) as boolean;

  return {
    ok:
      listed === true &&
      formatPickerHidden === true &&
      compressPickerHidden === true &&
      done === true &&
      saved === true &&
      byName.get('kotak.png')?.format === 'png' &&
      byName.get('foto.jpg')?.format === 'jpeg',
    formatPickerHidden,
    compressPickerHidden,
    entries,
  };
}

async function gateBadRange(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'PDF ke Gambar'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages]);
  await waitForText(window, 'tiga.pdf', 5000);

  const setPages = (value: string): Promise<unknown> =>
    window.webContents.executeJavaScript(`
      (() => {
        const input = document.querySelector('input[aria-label="Halaman yang diekspor"]');
        if (!input) return false;
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, ${JSON.stringify(value)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()
    `);

  await setPages('9');
  await wait(200);
  await window.webContents.executeJavaScript(clickByText('button', 'Ekspor gambar'));
  const outOfRangeShown = await waitForText(window, 'Rentang tidak valid', 5000);
  const blocked = (await window.webContents.executeJavaScript(
    '!document.body.innerText.includes("Siap disimpan")',
  )) as boolean;

  await window.webContents.executeJavaScript(`
    (() => {
      const button = Array.from(document.querySelectorAll('button')).find(
        (node) => node.getAttribute('aria-label') === 'Hapus halaman 2',
      );
      button?.click();
      return Boolean(button);
    })()
  `);
  await wait(300);
  await setPages('2');
  await wait(200);
  await window.webContents.executeJavaScript(clickByText('button', 'Ekspor gambar'));
  const deletedPageShown = await waitForText(window, 'Halaman 2 sudah dihapus', 5000);

  return {
    ok: outOfRangeShown === true && blocked === true && deletedPageShown === true,
    outOfRangeShown,
    blocked,
    deletedPageShown,
  };
}

async function gatePageReorder(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Gabung PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages, fixtures.pdfTwoPages]);
  await waitForText(window, 'dua.pdf', 5000);
  const mergeHasReorder = (await window.webContents.executeJavaScript(
    'Array.from(document.querySelectorAll("button")).some((node) => (node.getAttribute("aria-label") || "").startsWith("Naikkan halaman"))',
  )) as boolean;

  await goHome(window);
  await window.webContents.executeJavaScript(clickByText('button', 'Putar & Hapus'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages]);
  await waitForText(window, 'tiga.pdf', 5000);
  const rotateHasReorder = (await window.webContents.executeJavaScript(
    'Array.from(document.querySelectorAll("button")).some((node) => (node.getAttribute("aria-label") || "").startsWith("Naikkan halaman"))',
  )) as boolean;

  return { ok: mergeHasReorder === true && rotateHasReorder === false, mergeHasReorder, rotateHasReorder };
}

async function gatePdfThumbnails(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Gabung PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages, fixtures.pdfTwoPages]);
  await waitForText(window, 'dua.pdf', 5000);

  const countSelector =
    'document.querySelectorAll(\'li[data-page-key] img[data-testid="page-thumb"]\').length === 5';
  const thumbsReady = await waitForCondition(window, countSelector, 30_000);
  const previewReady = await waitForCondition(
    window,
    'Boolean(document.querySelector(\'[data-testid="preview-pdf-image"]\'))',
    20_000,
  );
  const firstCaption = (await window.webContents.executeJavaScript(
    'document.body.innerText.includes("Halaman 1 dari tiga.pdf")',
  )) as boolean;

  const decoded = (await window.webContents.executeJavaScript(`
    (() => {
      const images = Array.from(document.querySelectorAll(
        'li[data-page-key] img[data-testid="page-thumb"]',
      ));
      return images.length === 5 && images.every((node) => node.complete === true && node.naturalWidth > 0);
    })()
  `)) as boolean;

  const clicked = (await window.webContents.executeJavaScript(`
    (() => {
      const button = Array.from(document.querySelectorAll('button')).find(
        (node) => node.getAttribute('aria-label') === 'Pilih halaman 2 dua.pdf',
      );
      button?.click();
      return Boolean(button);
    })()
  `)) as boolean;
  const secondCaption = await waitForText(window, 'Halaman 2 dari dua.pdf', 10_000);

  const clickedOne = (await window.webContents.executeJavaScript(`
    (() => {
      const button = Array.from(document.querySelectorAll('button')).find(
        (node) => node.getAttribute('aria-label') === 'Pilih halaman 1 tiga.pdf',
      );
      button?.click();
      return Boolean(button);
    })()
  `)) as boolean;
  const firstAgain = await waitForText(window, 'Halaman 1 dari tiga.pdf', 10_000);

  await goHome(window);
  await window.webContents.executeJavaScript(clickByText('button', 'PDF ke Gambar'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages]);
  await waitForText(window, 'tiga.pdf', 5000);
  const exportThumbs = await waitForCondition(window, countSelector.replace('=== 5', '=== 3'), 30_000);

  const previewBefore = (await window.webContents.executeJavaScript(
    'document.querySelector(\'[data-testid="preview-pdf-image"]\')?.src ?? ""',
  )) as string;
  const deleted = (await window.webContents.executeJavaScript(`
    (() => {
      const button = Array.from(document.querySelectorAll('button')).find(
        (node) => node.getAttribute('aria-label') === 'Hapus halaman 1',
      );
      button?.click();
      return Boolean(button);
    })()
  `)) as boolean;
  const deletedCaption = await waitForText(window, 'ditandai dihapus', 10_000);
  const deletedMark = await waitForText(window, 'Dihapus', 10_000);
  const previewAfter = await waitForCondition(
    window,
    '(() => { const node = document.querySelector(\'[data-testid="preview-pdf-image"]\'); return Boolean(node) && node.complete === true && node.naturalWidth > 0; })()',
    20_000,
  );
  const deletedDimmed = (await window.webContents.executeJavaScript(
    `Boolean(document.querySelector('[data-testid="preview-pdf-image"]')?.className.includes('opacity-40'))`,
  )) as boolean;
  const previewDiffers = previewBefore.length > 0 && deletedDimmed === true;
  await capturePainted(window, 'phase2-pdf-thumbnails.png');

  return {
    ok:
      thumbsReady === true &&
      previewReady === true &&
      firstCaption === true &&
      decoded === true &&
      clicked === true &&
      secondCaption === true &&
      clickedOne === true &&
      firstAgain === true &&
      exportThumbs === true &&
      deleted === true &&
      deletedCaption === true &&
      deletedMark === true &&
      previewAfter === true &&
      previewDiffers === true,
    thumbsReady,
    previewReady,
    firstCaption,
    decoded,
    clicked,
    secondCaption,
    clickedOne,
    firstAgain,
    exportThumbs,
    deleted,
    deletedCaption,
    deletedMark,
    previewAfter,
    previewDiffers,
  };
}

async function gateImageOrderRotate(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Gambar ke PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng, fixtures.solidJpeg]);
  await waitForText(window, 'foto.jpg', 5000);

  const rotateButton = async (name: string, times: number): Promise<void> => {
    for (let index = 0; index < times; index += 1) {
      await window.webContents.executeJavaScript(`
        (() => {
          const button = Array.from(document.querySelectorAll('button')).find(
            (node) => node.getAttribute('aria-label') === ${JSON.stringify(`Putar ${name}`)},
          );
          button?.click();
          return Boolean(button);
        })()
      `);
      await wait(150);
    }
  };

  await rotateButton('kotak.png', 1);
  await rotateButton('foto.jpg', 3);
  const rotatedShown = await waitForText(window, 'Diputar 270°', 10_000);

  await window.webContents.executeJavaScript(`
    (() => {
      const button = Array.from(document.querySelectorAll('button')).find(
        (node) => node.getAttribute('aria-label') === 'Naikkan foto.jpg',
      );
      button?.click();
      return Boolean(button);
    })()
  `);
  await wait(300);

  const rotatedKept = await waitForText(window, 'Diputar 270°', 5_000);
  await capturePainted(window, 'phase2-image-order.png');
  const order = (await window.webContents.executeJavaScript(`
    (() => {
      const items = Array.from(document.querySelectorAll('ul[aria-label="Daftar file terpilih"] li'));
      return items.map((item) => (item.textContent || '').trim().slice(0, 40));
    })()
  `)) as string[];

  await window.webContents.executeJavaScript(clickByText('button', 'Buat PDF'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);

  const files = await inspectDir(OUT_DIR);
  const pdf = files.find((file) => file.format === 'pdf');
  return {
    ok:
      rotatedShown === true &&
      rotatedKept === true &&
      order.length === 2 &&
      order[0]?.includes('foto.jpg') === true &&
      done === true &&
      savedAndRotated(pdf),
    rotatedShown,
    rotatedKept,
    order,
    pdf: pdf ?? null,
  };
}

function savedAndRotated(pdf: SavedEntry | undefined): boolean {
  if (!pdf || pdf.pages !== 2 || !pdf.pageSizes) return false;
  const [first, second] = pdf.pageSizes;
  return (
    pdf.name === 'gambar.pdf' &&
    first !== undefined &&
    second !== undefined &&
    first[0] === 50 &&
    first[1] === 50 &&
    second[0] === 40 &&
    second[1] === 60
  );
}

async function gateMergeFileOrder(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Gabung PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages, fixtures.pdfTwoPages]);
  await waitForText(window, 'dua.pdf', 5000);

  const hasFileReorder = (await window.webContents.executeJavaScript(
    'Array.from(document.querySelectorAll("button")).some((node) => (node.getAttribute("aria-label") || "").startsWith("Naikkan dua.pdf"))',
  )) as boolean;

  const raised = (await window.webContents.executeJavaScript(`
    (() => {
      const button = Array.from(document.querySelectorAll('button')).find(
        (node) => node.getAttribute('aria-label') === 'Naikkan dua.pdf',
      );
      button?.click();
      return Boolean(button);
    })()
  `)) as boolean;
  await wait(400);

  const fileOrder = (await window.webContents.executeJavaScript(`
    (() => {
      const items = Array.from(document.querySelectorAll('ul[aria-label="Daftar file terpilih"] li'));
      return items.map((item) => (item.textContent || '').trim().slice(0, 30));
    })()
  `)) as string[];
  const pageOrder = (await window.webContents.executeJavaScript(`
    (() => {
      const items = Array.from(document.querySelectorAll('li[data-page-key]'));
      return items.map((item) => (item.textContent || '').trim().slice(0, 40));
    })()
  `)) as string[];

  await window.webContents.executeJavaScript(clickByText('button', 'Gabungkan'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);

  const files = await inspectDir(OUT_DIR);
  const pdf = files.find((file) => file.format === 'pdf');
  const sizes = pdf?.pageSizes ?? [];
  return {
    ok:
      hasFileReorder === true &&
      raised === true &&
      fileOrder.length === 2 &&
      fileOrder[0]?.includes('dua.pdf') === true &&
      pageOrder.length === 5 &&
      pageOrder[0]?.includes('dua.pdf') === true &&
      pageOrder[4]?.includes('tiga.pdf') === true &&
      done === true &&
      pdf?.pages === 5 &&
      sizes[0]?.[0] === 60 &&
      sizes[1]?.[0] === 60 &&
      sizes[2]?.[0] === 40 &&
      sizes[4]?.[0] === 40,
    hasFileReorder,
    raised,
    fileOrder,
    pageOrder,
    pdf: pdf ?? null,
  };
}

async function gateSaveConflict(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  const existingPath = join(OUT_DIR, 'kotak.png');
  const sentinel = Buffer.from('file-lama-tidak-boleh-berubah');
  await writeFile(existingPath, sentinel);

  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Ukuran'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng]);
  await waitForText(window, 'kotak.png', 5000);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah ukuran'));
  const ready = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  const saved = await waitForText(window, 'Tersimpan di folder', 15_000);
  const entries = await waitForFiles(OUT_DIR, 2);

  const original = await readFile(existingPath);
  const conflict = entries.find((entry) => entry.name !== 'kotak.png');
  const text = String(await window.webContents.executeJavaScript('document.body.innerText'));
  const revealEnabled = (await window.webContents.executeJavaScript(
    `Array.from(document.querySelectorAll('button')).some(
      (node) => node.textContent && node.textContent.includes('Buka folder') && node.disabled === false,
    )`,
  )) as boolean;

  return {
    ok:
      ready === true &&
      saved === true &&
      Buffer.compare(original, sentinel) === 0 &&
      conflict?.name === 'kotak (2).png' &&
      text.includes('kotak (2).png') &&
      revealEnabled === true,
    originalIntact: Buffer.compare(original, sentinel) === 0,
    conflictName: conflict?.name ?? null,
    revealEnabled,
    entries,
  };
}

async function gateReadBack(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
  await wait(400);
  await pickPaths(window, [fixtures.transparentPng, fixtures.solidJpeg]);
  await waitForText(window, 'transparan.png', 5000);
  await window.webContents.executeJavaScript(`
    (() => {
      const labels = Array.from(document.querySelectorAll('label'));
      const jpeg = labels.find((node) => (node.textContent || '').trim() === 'JPEG');
      jpeg?.querySelector('input')?.click();
    })()
  `);
  await wait(200);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah format'));
  const ready = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  const saved = await waitForText(window, 'Tersimpan di folder', 15_000);
  const entries = await waitForFiles(OUT_DIR, 2);

  const decoded = entries.map((entry) => {
    const image = nativeImage.createFromPath(join(OUT_DIR, entry.name));
    const size = image.getSize();
    return {
      name: entry.name,
      empty: image.isEmpty(),
      width: size.width,
      height: size.height,
      expectedWidth: entry.width ?? null,
      expectedHeight: entry.height ?? null,
    };
  });

  const allDecoded = decoded.every(
    (item) =>
      item.empty === false &&
      item.width === item.expectedWidth &&
      item.height === item.expectedHeight &&
      item.width > 0,
  );

  return { ok: ready === true && saved === true && entries.length === 2 && allDecoded, decoded };
}

async function gateRevealFolder(window: BrowserWindow): Promise<Record<string, unknown>> {
  const calls: string[] = [];
  const originalOpenPath = shell.openPath;
  shell.openPath = (async (target: string) => {
    calls.push(target);
    return '';
  }) as typeof shell.openPath;

  try {
    const clicked = (await window.webContents.executeJavaScript(
      `(() => {
        const button = Array.from(document.querySelectorAll('button')).find(
          (node) => node.textContent && node.textContent.includes('Buka folder'),
        );
        if (!button || button.disabled) return false;
        button.click();
        return true;
      })()`,
    )) as boolean;
    await wait(800);
    return {
      ok: clicked === true && calls.length === 1 && calls[0] === OUT_DIR,
      clicked,
      target: calls[0] ?? null,
    };
  } finally {
    shell.openPath = originalOpenPath;
  }
}

async function gateOffline(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  const requests: string[] = [];
  const debug = window.webContents.debugger;
  let attached = false;

  try {
    debug.attach('1.3');
    attached = true;
    debug.on('message', (_event, method, params) => {
      if (method !== 'Network.requestWillBeSent') return;
      const url = String((params as { request?: { url?: string } }).request?.url ?? '');
      if (!url.startsWith('file://') && !url.startsWith('data:')) requests.push(url);
    });
    await debug.sendCommand('Network.enable');

    await goHome(window);
    await cleanDir(OUT_DIR);
    await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
    await wait(400);
    await pickPaths(window, [fixtures.solidPng]);
    await waitForText(window, 'kotak.png', 5000);
    await window.webContents.executeJavaScript(clickByText('button', 'Ubah format'));
    const done = await waitForText(window, 'Siap disimpan', 30_000);
    await chooseFolder(window, OUT_DIR);
    const saved = await waitForText(window, 'Tersimpan di folder', 15_000);
    const entries = await waitForFiles(OUT_DIR, 1);

    return {
      ok: done === true && saved === true && entries.length === 1 && requests.length === 0,
      requests,
      entries,
    };
  } finally {
    if (attached) {
      try {
        debug.detach();
      } catch {
        // debugger sudah dilepas
      }
    }
  }
}

async function gateLayout1280(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  const originalBounds = window.getBounds();
  window.setContentSize(1280, 800);
  await wait(500);

  const home = (await window.webContents.executeJavaScript(`
    (() => {
      const cards = Array.from(document.querySelectorAll('main button')).filter((node) =>
        (node.textContent || '').includes('Buka alat'),
      );
      const widths = cards.map((node) => Math.round(node.getBoundingClientRect().width));
      const firstRow = cards.slice(0, 4).map((node) => Math.round(node.getBoundingClientRect().top));
      const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      return {
        cards: cards.length,
        minWidth: widths.length ? Math.min(...widths) : 0,
        fourColumns: firstRow.length === 4 && new Set(firstRow).size === 1,
        overflow,
      };
    })()
  `)) as Record<string, unknown>;

  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng]);
  await waitForText(window, 'kotak.png', 5000);
  await wait(500);

  const toolLayout = (await window.webContents.executeJavaScript(`
    (() => {
      const preview = Array.from(document.querySelectorAll('h3')).find((node) =>
        (node.textContent || '').includes('Pratinjau'),
      );
      const options = Array.from(document.querySelectorAll('h3')).find((node) =>
        (node.textContent || '').trim() === 'Opsi',
      );
      const list = document.querySelector('ul[aria-label="Daftar file terpilih"]');
      const drop = document.querySelector('[class*="border-dashed"]');
      const action = Array.from(document.querySelectorAll('button')).find((node) =>
        (node.textContent || '').includes('Ubah format'),
      );
      const rect = (node) => (node ? node.getBoundingClientRect() : null);
      const previewPanel = preview ? preview.closest('section') : null;
      const optionsPanel = options ? options.closest('section') : null;
      const pr = rect(previewPanel);
      const or = rect(optionsPanel);
      const lr = rect(list);
      const dr = rect(drop);
      const ar = rect(action);
      return {
        previewLeftOfOptions: Boolean(pr && or && pr.right <= or.left + 1),
        previewBelowList: Boolean(pr && lr && pr.top >= lr.bottom - 1),
        dropAboveList: Boolean(dr && lr && dr.bottom <= lr.top + 1),
        gridTwoColumns: Boolean(pr && or && Math.abs(pr.top - (dr ? dr.top : pr.top)) < 400),
        actionInViewport: Boolean(ar && ar.top >= 0 && ar.bottom <= window.innerHeight + 1),
        optionsInViewport: Boolean(or && or.top >= 0 && or.top <= window.innerHeight),
        actionBottom: ar ? Math.round(ar.bottom) : null,
        viewportHeight: window.innerHeight,
        optionsTop: or ? Math.round(or.top) : null,
      };
    })()
  `)) as Record<string, unknown>;

  await capturePainted(window, 'phase2-layout-1280.png');
  window.setContentSize(originalBounds.width, originalBounds.height);
  await wait(300);
  await goHome(window);

  return {
    ok:
      home['cards'] === 8 &&
      home['fourColumns'] === true &&
      home['overflow'] === false &&
      toolLayout['previewLeftOfOptions'] === true &&
      toolLayout['previewBelowList'] === true &&
      toolLayout['dropAboveList'] === true &&
      toolLayout['actionInViewport'] === true,
    home,
    tool: toolLayout,
  };
}

async function gateThemeToggle(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  nativeTheme.themeSource = 'light';
  await wait(300);

  const bodyBackground = (): Promise<string> =>
    window.webContents.executeJavaScript('getComputedStyle(document.body).backgroundColor') as Promise<string>;

  const initialLight = await bodyBackground();
  await capturePainted(window, 'phase2-theme-light.png');
  const toggle = (await window.webContents.executeJavaScript(`
    (() => {
      const button = document.querySelector('button[aria-label="Ganti ke tema gelap"], button[aria-label="Ganti ke tema terang"]');
      if (!button) return null;
      const label = button.getAttribute('aria-label');
      button.click();
      return label;
    })()
  `)) as string | null;
  await wait(300);
  const afterClick = await bodyBackground();
  const stored = (await window.webContents.executeJavaScript(
    "window.localStorage.getItem('flipfile.theme')",
  )) as string | null;

  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng]);
  await waitForText(window, 'kotak.png', 5000);
  const keptOnTool = (await window.webContents.executeJavaScript(
    "document.body.innerText.includes('kotak.png')",
  )) as boolean;
  const toolBackground = await bodyBackground();
  await capturePainted(window, 'phase2-theme-dark.png');

  await window.webContents.executeJavaScript(`
    (() => {
      const button = document.querySelector('button[aria-label="Ganti ke tema gelap"], button[aria-label="Ganti ke tema terang"]');
      button?.click();
    })()
  `);
  await wait(300);
  const toggledBack = await bodyBackground();
  const storedBack = (await window.webContents.executeJavaScript(
    "window.localStorage.getItem('flipfile.theme')",
  )) as string | null;

  await window.webContents.executeJavaScript(`window.localStorage.removeItem('flipfile.theme')`);
  await window.webContents.executeJavaScript(`document.documentElement.removeAttribute('data-theme')`);
  nativeTheme.themeSource = 'system';
  await wait(200);
  await goHome(window);

  return {
    ok:
      toggle !== null &&
      afterClick !== initialLight &&
      stored === 'dark' &&
      keptOnTool === true &&
      toolBackground === afterClick &&
      toggledBack === initialLight &&
      storedBack === 'light',
    initialLight,
    toggle,
    afterClick,
    stored,
    keptOnTool,
    toolBackground,
    toggledBack,
    storedBack,
  };
}

async function gateBatchAutoName(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng, fixtures.solidJpeg]);
  await waitForText(window, 'foto.jpg', 5000);

  const toggled = (await window.webContents.executeJavaScript(`
    (() => {
      const label = Array.from(document.querySelectorAll('label')).find((node) =>
        (node.textContent || '').includes('Nama otomatis'),
      );
      const box = label?.querySelector('input[type="checkbox"]');
      if (!box) return false;
      if (!box.checked) box.click();
      return box.checked === true;
    })()
  `)) as boolean;

  await window.webContents.executeJavaScript(clickByText('button', 'Ubah format'));
  const ready = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  const saved = await waitForText(window, 'Tersimpan di folder', 15_000);
  const entries = await waitForFiles(OUT_DIR, 2);
  const names = entries.map((entry) => entry.name).sort();

  return {
    ok:
      toggled === true &&
      ready === true &&
      saved === true &&
      names.length === 2 &&
      names[0] === 'hasil_1.jpeg' &&
      names[1] === 'hasil_2.jpeg',
    toggled,
    names,
  };
}

async function gateRetryFailed(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng, fixtures.corruptPng]);
  await waitForText(window, 'rusak.png', 5000);

  await window.webContents.executeJavaScript(clickByText('button', 'Ubah format'));
  const partial = await waitForText(window, 'Sebagian tidak berhasil', 30_000);
  const before = String(await window.webContents.executeJavaScript('document.body.innerText'));
  const count = (text: string): number => text.split('kotak.jpg').length - 1;
  const outputCountBefore = count(before);

  const retryClicked = (await window.webContents.executeJavaScript(
    clickByText('button', 'Ulangi yang gagal'),
  )) as boolean;
  const stillPartial = await waitForText(window, 'Sebagian tidak berhasil', 30_000);
  await wait(300);
  const after = String(await window.webContents.executeJavaScript('document.body.innerText'));
  const outputCountAfter = count(after);

  return {
    ok:
      partial === true &&
      retryClicked === true &&
      stillPartial === true &&
      outputCountBefore === 1 &&
      outputCountAfter === 1 &&
      before.includes('rusak.png') &&
      after.includes('rusak.png') &&
      after.toLowerCase().includes('file tidak dapat dibaca'),
    partial,
    retryClicked,
    stillPartial,
    outputCountBefore,
    outputCountAfter,
    failureText: after.toLowerCase().includes('file tidak dapat dibaca'),
  };
}

async function gateKeyboardNav(window: BrowserWindow): Promise<Record<string, unknown>> {
  await goHome(window);
  await wait(300);

  const focused = (): Promise<string> =>
    window.webContents.executeJavaScript(`
      (() => {
        const element = document.activeElement;
        if (!element || element === document.body) return '';
        return (element.getAttribute('aria-label') || element.textContent || element.tagName)
          .trim()
          .replace(/\\s+/g, ' ')
          .slice(0, 60);
      })()
    `) as Promise<string>;

  await window.webContents.executeJavaScript('document.activeElement?.blur?.()');
  await wait(100);
  const trail: string[] = [];
  for (let index = 0; index < 3; index += 1) {
    window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Tab' });
    window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Tab' });
    await wait(120);
    trail.push(await focused());
  }

  const cardFocused = (await window.webContents.executeJavaScript(`
    (() => {
      const button = Array.from(document.querySelectorAll('button')).find((node) =>
        (node.textContent || '').includes('Ubah Format'),
      );
      if (!button) return false;
      button.focus();
      return document.activeElement === button;
    })()
  `)) as boolean;

  window.focus();
  window.webContents.focus();
  window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
  window.webContents.sendInputEvent({ type: 'char', keyCode: '\r' });
  window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
  const opened = await waitForText(window, 'Pilih file', 3000);

  await goHome(window);
  return {
    ok: cardFocused === true && opened === true && trail.every((entry) => entry.length > 0),
    trail,
    cardFocused,
    opened,
  };
}

async function gateThemeMidWork(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  nativeTheme.themeSource = 'light';
  await wait(200);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng]);
  await waitForText(window, 'kotak.png', 5000);

  const bodyBackground = (): Promise<string> =>
    window.webContents.executeJavaScript('getComputedStyle(document.body).backgroundColor') as Promise<string>;

  const lightBg = await bodyBackground();
  nativeTheme.themeSource = 'dark';
  await wait(500);
  const darkBg = await bodyBackground();
  const kept = (await window.webContents.executeJavaScript(
    "document.body.innerText.includes('kotak.png')",
  )) as boolean;
  nativeTheme.themeSource = 'light';
  await wait(400);
  const lightAgain = await bodyBackground();
  nativeTheme.themeSource = 'system';
  await wait(200);

  await goHome(window);
  return {
    ok: lightBg !== darkBg && kept === true && lightAgain === lightBg,
    lightBg,
    darkBg,
    kept,
  };
}

async function gateNarrowZoom(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  const originalBounds = window.getBounds();
  window.setSize(560, 640);
  window.webContents.setZoomFactor(2);
  await wait(400);

  const longName = 'laporan-keuangan-tahunan-perusahaan-nusantara-2026-final-revisi.png';
  const longPath = join(ARTIFACTS_DIR, 'fixtures', longName);
  await writeFile(longPath, await readFile(fixtures.solidPng));

  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
  await wait(400);
  await pickPaths(window, [longPath]);
  await waitForText(window, 'laporan-keuangan', 5000);

  const layout = (await window.webContents.executeJavaScript(`
    (() => {
      const root = document.documentElement;
      const overflow = root.scrollWidth > root.clientWidth + 1;
      const button = Array.from(document.querySelectorAll('button')).find((node) =>
        (node.textContent || '').includes('Ubah format'),
      );
      const rect = button ? button.getBoundingClientRect() : null;
      return {
        overflow,
        buttonVisible: Boolean(rect && rect.width > 0 && rect.right <= window.innerWidth + 1),
        fileNameShown: document.body.innerText.includes('laporan-keuangan-tahunan-perusahaan'),
        extensionShown: document.body.innerText.includes('.png'),
      };
    })()
  `)) as Record<string, unknown>;

  await window.webContents.executeJavaScript(clickByText('button', 'Ubah format'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);

  window.webContents.setZoomFactor(1);
  window.setSize(originalBounds.width, originalBounds.height);
  await wait(300);
  await goHome(window);

  return {
    ok:
      layout['overflow'] === false &&
      layout['buttonVisible'] === true &&
      layout['fileNameShown'] === true &&
      layout['extensionShown'] === true &&
      done === true,
    layout,
    done,
  };
}

async function convertPngToJpeg(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
  await wait(400);
  await pickPaths(window, [fixtures.transparentPng]);

  const listed = await waitForText(window, 'transparan.png', 5000);
  await window.webContents.executeJavaScript(`
    (() => {
      const labels = Array.from(document.querySelectorAll('label'));
      const jpeg = labels.find((node) => (node.textContent || '').trim() === 'JPEG');
      jpeg?.querySelector('input')?.click();
    })()
  `);
  await wait(200);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah format'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await capturePainted(window, 'phase2-convert.png');

  await chooseFolder(window, OUT_DIR);
  const saved = await waitForText(window, 'Tersimpan di folder', 15_000);
  const files = await inspectDir(OUT_DIR);
  const jpeg = files.find((file) => file.format === 'jpeg');
  const pixel = jpeg ? await samplePixel(join(OUT_DIR, jpeg.name), 2, 2) : null;

  return {
    ok:
      listed === true &&
      done === true &&
      saved === true &&
      jpeg !== undefined &&
      pixel !== null &&
      pixel.r > 240 &&
      pixel.g > 240 &&
      pixel.b > 240 &&
      jpeg.width === 48 &&
      jpeg.height === 32,
    files,
    pixel,
  };
}

async function convertToWebp(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng]);
  await waitForText(window, 'kotak.png', 5000);

  await window.webContents.executeJavaScript(`
    (() => {
      const labels = Array.from(document.querySelectorAll('label'));
      const webp = labels.find((node) => (node.textContent || '').trim() === 'WebP');
      webp?.querySelector('input')?.click();
    })()
  `);
  await wait(200);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah format'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);

  const files = await inspectDir(OUT_DIR);
  const webp = files.find((file) => file.format === 'webp');
  return { ok: done === true && webp !== undefined, files };
}

async function targetSize(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Kompres Gambar'));
  await wait(400);
  await pickPaths(window, [fixtures.solidJpeg]);
  await waitForText(window, 'foto.jpg', 5000);

  await window.webContents.executeJavaScript(`
    (() => {
      const labels = Array.from(document.querySelectorAll('label'));
      const target = labels.find((node) => (node.textContent || '').includes('Target ukuran'));
      target?.querySelector('input')?.click();
    })()
  `);
  await wait(200);
  await window.webContents.executeJavaScript(`
    (() => {
      const input = document.querySelector('input[aria-label="Batas ukuran target"]');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, '2');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()
  `);
  await wait(200);
  await window.webContents.executeJavaScript(clickByText('button', 'Kompres'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);

  const files = await inspectDir(OUT_DIR);
  const jpeg = files.find((file) => file.format === 'jpeg');
  return { ok: done === true && jpeg !== undefined && jpeg.size <= 2000, files };
}

async function resizeCustom(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Ukuran'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng]);
  await waitForText(window, 'kotak.png', 5000);

  await window.webContents.executeJavaScript(`
    (() => {
      const labels = Array.from(document.querySelectorAll('label'));
      const custom = labels.find((node) => (node.textContent || '').trim() === 'Kustom');
      custom?.querySelector('input')?.click();
    })()
  `);
  await wait(200);
  await window.webContents.executeJavaScript(`
    (() => {
      const input = document.querySelector('input[aria-label="Lebar kustom"]');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, '30');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()
  `);
  await wait(300);
  const ratioLocked = await window.webContents.executeJavaScript(`
    (() => {
      const input = document.querySelector('input[aria-label="Tinggi kustom"]');
      return input ? input.value : null;
    })()
  `);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah ukuran'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);

  const files = await inspectDir(OUT_DIR);
  const png = files.find((file) => file.format === 'png');
  return {
    ok: done === true && png !== undefined && png.width === 30 && png.height === 20,
    ratioLocked,
    files,
  };
}

async function imageToPdf(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Gambar ke PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng, fixtures.solidJpeg]);
  await waitForText(window, 'kotak.png', 5000);
  await window.webContents.executeJavaScript(clickByText('button', 'Buat PDF'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);

  const files = await inspectDir(OUT_DIR);
  const pdf = files.find((file) => file.format === 'pdf');
  return { ok: done === true && pdf !== undefined && pdf.pages === 2, files };
}

async function mergeTool(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Gabung PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages, fixtures.pdfTwoPages]);
  await waitForText(window, 'tiga.pdf', 5000);
  await window.webContents.executeJavaScript(clickByText('button', 'Gabungkan'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);

  const files = await inspectDir(OUT_DIR);
  const pdf = files.find((file) => file.format === 'pdf');
  return { ok: done === true && pdf !== undefined && pdf.pages === 5, files };
}

async function splitTool(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Pisah PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages]);
  await waitForText(window, 'tiga.pdf', 5000);

  await window.webContents.executeJavaScript(`
    (() => {
      const input = document.querySelector('input[aria-label="Rentang halaman"]');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, '3, 1');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()
  `);
  await wait(200);
  await window.webContents.executeJavaScript(clickByText('button', 'Pisahkan'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);

  const files = await inspectDir(OUT_DIR);
  return {
    ok: done === true && files.length === 2 && files.every((file) => file.pages === 1),
    files,
  };
}

async function rotateTool(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Putar & Hapus'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages]);
  await waitForText(window, 'tiga.pdf', 5000);

  await window.webContents.executeJavaScript(`
    (() => {
      const button = Array.from(document.querySelectorAll('button')).find(
        (node) => node.getAttribute('aria-label') === 'Putar halaman 1',
      );
      button?.click();
      return Boolean(button);
    })()
  `);
  await wait(200);
  await window.webContents.executeJavaScript(`
    (() => {
      const button = Array.from(document.querySelectorAll('button')).find(
        (node) => node.getAttribute('aria-label') === 'Hapus halaman 2',
      );
      button?.click();
      return Boolean(button);
    })()
  `);
  await wait(200);
  await window.webContents.executeJavaScript(clickByText('button', 'Terapkan perubahan'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);

  const files = await inspectDir(OUT_DIR);
  const pdf = files.find((file) => file.format === 'pdf');
  return {
    ok: done === true && pdf !== undefined && pdf.pages === 2 && pdf.rotation === 90,
    files,
  };
}

async function pdfToImage(window: BrowserWindow, fixtures: FixturePaths): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'PDF ke Gambar'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages]);
  await waitForText(window, 'tiga.pdf', 5000);

  await window.webContents.executeJavaScript(`
    (() => {
      const input = document.querySelector('input[aria-label="Halaman yang diekspor"]');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, '1, 3');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()
  `);
  await wait(200);
  await window.webContents.executeJavaScript(clickByText('button', 'Ekspor gambar'));
  const done = await waitForText(window, 'Siap disimpan', 60_000);
  await capturePainted(window, 'phase2-render.png');
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 20_000);

  const files = await inspectDir(OUT_DIR);
  const names = files.map((file) => file.name).sort();
  return {
    ok:
      done === true &&
      names.length === 2 &&
      names.includes('halaman_1.png') &&
      names.includes('halaman_3.png') &&
      files.every((file) => file.format === 'png' && (file.width ?? 0) > 0),
    files,
  };
}

export type HarnessMode = '--smoke-test' | '--flow-test' | '--phase2-test';

export async function runHarness(window: BrowserWindow, mode: HarnessMode): Promise<void> {
  if (mode === '--smoke-test') {
    await runSmokeTest(window);
  } else if (mode === '--flow-test') {
    await runFlowTest(window);
  } else {
    await runPhase2Test(window);
  }
}
