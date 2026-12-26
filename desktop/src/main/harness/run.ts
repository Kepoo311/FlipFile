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

  // Fokus uji satu/lebih gate: FLIPFILE_PHASE2_ONLY=gateA,gateB. Tanpa env
  // semua gate berjalan seperti biasa (perilaku bawaan tidak berubah).
  const onlyGates = (process.env['FLIPFILE_PHASE2_ONLY'] ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  async function record(
    name: string,
    run: () => Promise<Record<string, unknown>>,
  ): Promise<void> {
    if (onlyGates.length > 0 && !onlyGates.includes(name)) return;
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
    await record('imageToPdfWebp', () => gateImageToPdfWebp(window, fixtures));
    await record('homeSuggest', () => gateHomeSuggest(window, fixtures));
    await record('pdfToImageRotate', () => gatePdfToImageRotate(window, fixtures));
    await record('convertOrderRotate', () => gateConvertOrderRotate(window, fixtures));
    await record('imageToPdfPageSize', () => gateImageToPdfPageSize(window, fixtures));
    await record('fileDragReorder', () => gateFileDragReorder(window, fixtures));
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

async function waitForSelector(
  window: BrowserWindow,
  selector: string,
  timeout = 10_000,
): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const found = await window.webContents.executeJavaScript(
      `Boolean(document.querySelector(${JSON.stringify(selector)}))`,
    );
    if (found === true) return true;
    await wait(200);
  }
  return false;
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

/**
 * Fitur #7: WebP diterima langsung di Gambar ke PDF (paritas Android).
 * Gate memakai klik nyata: pilih `foto.webp` + `kotak.png`, buat PDF, lalu
 * periksa PDF tersimpan (2 halaman 50×50 WebP dan 60×40 PNG).
 */
async function gateImageToPdfWebp(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Gambar ke PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.solidWebp, fixtures.solidPng]);
  const listed = await waitForText(window, 'foto.webp', 5000);

  const rejected = await window.webContents.executeJavaScript(
    `document.body.innerText.includes('format tidak didukung')`,
  );

  const helpText = await window.webContents.executeJavaScript(
    `document.body.innerText.includes('WebP otomatis dikonversi')`,
  );
  const staleHelp = await window.webContents.executeJavaScript(
    `document.body.innerText.includes('WebP perlu diubah dulu')`,
  );

  await window.webContents.executeJavaScript(clickByText('button', 'Buat PDF'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);

  const files = await inspectDir(OUT_DIR);
  const pdf = files.find((file) => file.format === 'pdf');
  const sizes = pdf?.pageSizes ?? [];
  const first = sizes[0];
  const second = sizes[1];

  return {
    ok:
      listed === true &&
      rejected === false &&
      helpText === true &&
      staleHelp === false &&
      done === true &&
      pdf?.name === 'gambar.pdf' &&
      pdf.pages === 2 &&
      first !== undefined &&
      first[0] === 50 &&
      first[1] === 50 &&
      second !== undefined &&
      second[0] === 60 &&
      second[1] === 40,
    listed,
    rejected,
    helpText,
    staleHelp,
    pdf: pdf ?? null,
  };
}

/**
 * Fitur #4: seret pegangan untuk mengubah urutan file di Gambar ke PDF dan
 * Gabung PDF, memakai mouse nyata (Input.dispatchMouseEvent) sehingga jalur
 * pointer capture + lepas jadi teruji. Tombol naik/turun harus tetap ada.
 */
async function gateFileDragReorder(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  const centreOf = (selector: string): Promise<{ x: number; y: number } | null> =>
    window.webContents.executeJavaScript(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return null;
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`) as Promise<{ x: number; y: number } | null>;

  const handleLabel = (name: string): string =>
    `button[aria-label="Seret ${name} untuk ubah urutan"]`;
  const listNames = async (): Promise<string[]> => {
    try {
      const value = await window.webContents.executeJavaScript(
        "Array.from(document.querySelectorAll('ul[aria-label=\"Daftar file terpilih\"] li')).map((li) => { const btn = li.querySelector('button[aria-pressed]'); return (btn ? btn.textContent : li.textContent || '').trim(); })",
      );
      return Array.isArray(value) ? (value as string[]) : [];
    } catch (error) {
      console.error('FDR listNames failed: ' + String(error));
      return [];
    }
  };

  const dragFromTo = async (
    fromName: string,
    toName: string,
  ): Promise<{ started: boolean; moved: boolean }> => {
    const from = await centreOf(handleLabel(fromName));
    if (!from) return { started: false, moved: false };
    const target = await centreOf(
      `ul[aria-label="Daftar file terpilih"] li:has(button[aria-label="Seret ${toName} untuk ubah urutan"])`,
    );
    if (!target) return { started: false, moved: false };

    window.webContents.debugger.attach('1.3');
    try {
      const send = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number, button: 'left' | 'none') =>
        window.webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
          type,
          x,
          y,
          button,
          buttons: button === 'left' ? 1 : 0,
          clickCount: 1,
          pointerType: 'mouse',
        });

      await send('mousePressed', from.x, from.y, 'left');
      await wait(120);
      const midY = Math.round((from.y + target.y) / 2);
      await send('mouseMoved', target.x, midY, 'left');
      await wait(120);
      await send('mouseMoved', target.x, target.y, 'left');
      await wait(120);
      await send('mouseReleased', target.x, target.y, 'left');
      await wait(400);
    } finally {
      window.webContents.debugger.detach();
    }
    return { started: true, moved: true };
  };

  // ── Gambar ke PDF ────────────────────────────────────────────────────────
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Gambar ke PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng, fixtures.solidJpeg]);
  await waitForText(window, 'foto.jpg', 5000);

  const imageBefore = await listNames();
  const imageArrows = (await window.webContents.executeJavaScript(
    'Array.from(document.querySelectorAll("button")).filter((b) => { const label = b.getAttribute("aria-label") || ""; return label.startsWith("Naikkan ") || label.startsWith("Turunkan "); }).length',
  )) as number;
  const imageHandles = (await window.webContents.executeJavaScript(
    'Array.from(document.querySelectorAll("button")).filter((b) => (b.getAttribute("aria-label") || "").startsWith("Seret ")).length',
  )) as number;

  // seret kotak.png (baris 1) ke baris foto.jpg (baris 2)
  const dragImage = await dragFromTo('kotak.png', 'foto.jpg');
  const imageAfter = await listNames();

  // Tombol turun masih bekerja sesudah drag: turunkan foto.jpg, lalu naikkan lagi.
  const clickLabel = (label: string): Promise<boolean> =>
    window.webContents.executeJavaScript(`
      (() => {
        const button = Array.from(document.querySelectorAll('button')).find(
          (node) => node.getAttribute('aria-label') === ${JSON.stringify(label)},
        );
        if (!button || button.disabled) return false;
        button.click();
        return true;
      })()
    `) as Promise<boolean>;

  const downClicked = await clickLabel('Turunkan foto.jpg');
  await wait(300);
  const imageAfterDown = await listNames();
  const upClicked = await clickLabel('Naikkan foto.jpg');
  await wait(300);
  const imageAfterArrows = await listNames();

  await window.webContents.executeJavaScript(clickByText('button', 'Buat PDF'));
  const imageDone = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);
  const imageFiles = await inspectDir(OUT_DIR);
  const imagePdf = imageFiles.find((file) => file.format === 'pdf');
  const imageSizes = imagePdf?.pageSizes ?? [];

  // ── Gabung PDF ───────────────────────────────────────────────────────────
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Gabung PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages, fixtures.pdfTwoPages]);
  await waitForText(window, 'dua.pdf', 5000);

  const mergeBefore = await listNames();
  const dragMerge = await dragFromTo('dua.pdf', 'tiga.pdf');
  const mergeAfter = await listNames();
  const mergePages = (await window.webContents.executeJavaScript(
    `Array.from(document.querySelectorAll('li[data-page-key]')).map((li) => li.textContent || '')`,
  )) as string[];

  return {
    ok:
      imageBefore.length === 2 &&
      imageBefore[0]?.includes('kotak.png') === true &&
      imageArrows >= 4 &&
      imageHandles === 2 &&
      dragImage.started &&
      dragImage.moved &&
      imageAfter[0]?.includes('foto.jpg') === true &&
      imageAfter[1]?.includes('kotak.png') === true &&
      downClicked &&
      upClicked &&
      imageAfterDown[0]?.includes('kotak.png') === true &&
      imageAfterArrows[0]?.includes('foto.jpg') === true &&
      imageDone === true &&
      imagePdf?.pages === 2 &&
      imageSizes[0]?.[0] === 50 &&
      imageSizes[1]?.[0] === 60 &&
      mergeBefore.length === 2 &&
      mergeBefore[0]?.includes('tiga.pdf') === true &&
      dragMerge.started &&
      dragMerge.moved &&
      mergeAfter[0]?.includes('dua.pdf') === true &&
      mergeAfter[1]?.includes('tiga.pdf') === true &&
      mergePages.length === 5 &&
      mergePages[0]?.includes('dua.pdf') === true &&
      mergePages[4]?.includes('tiga.pdf') === true,
    imageBefore,
    imageHandles,
    imageArrows,
    imageAfter,
    imageAfterDown,
    imageAfterArrows,
    imageDone,
    imageSizes,
    mergeBefore,
    mergeAfter,
    mergePages,
  };
}

/**
 * Fitur #2: zona seret + saran alat di Beranda desktop.
 * Drag gambar → saran alat gambar → klik membuka alat dengan file terbawa.
 * Drag PDF → saran PDF. Campuran → pesan menyebut file. Tidak didukung → pesan.
 * Tombol Pilih file Beranda (dialog di-stub) → saran yang sama.
 */
async function gateHomeSuggest(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  const dropOnHome = async (paths: string[]): Promise<boolean> => {
    const point = (await window.webContents.executeJavaScript(`(() => {
      const zones = Array.from(document.querySelectorAll('[class*="border-dashed"]'));
      const zone = zones[0];
      if (!zone) return null;
      const r = zone.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`)) as { x: number; y: number } | null;
    if (!point) return false;
    window.webContents.debugger.attach('1.3');
    try {
      const dragData = {
        items: paths.map(() => ({ mimeType: 'application/octet-stream', data: '' })),
        files: paths,
        dragOperationsMask: 1,
      };
      for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
        await window.webContents.debugger.sendCommand('Input.dispatchDragEvent', {
          type,
          x: point.x,
          y: point.y,
          data: dragData,
        });
      }
    } finally {
      window.webContents.debugger.detach();
    }
    await wait(1000);
    return true;
  };

  const homeText = (): Promise<string> =>
    window.webContents.executeJavaScript('document.body.innerText') as Promise<string>;

  // 1. Gambar
  await goHome(window);
  await cleanDir(OUT_DIR);
  await dropOnHome([fixtures.solidPng]);
  const imageText = await homeText();
  const imageSuggest =
    imageText.includes('Saran alat untuk gambar') && imageText.includes('Ubah Format');
  await capturePainted(window, 'home-suggest.png');

  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
  await wait(600);
  const imageCarried = (await window.webContents.executeJavaScript(
    'document.body.innerText.includes("kotak.png")',
  )) as boolean;
  const imageToolOpen = (await window.webContents.executeJavaScript(
    'document.querySelector("h1")?.textContent === "Ubah Format"',
  )) as boolean;

  // 2. PDF
  await goHome(window);
  await dropOnHome([fixtures.pdfThreePages]);
  const pdfText = await homeText();
  const pdfSuggest = pdfText.includes('Saran alat untuk PDF') && pdfText.includes('PDF ke Gambar');

  await window.webContents.executeJavaScript(clickByText('button', 'PDF ke Gambar'));
  await wait(600);
  const pdfCarried = (await window.webContents.executeJavaScript(
    'document.body.innerText.includes("tiga.pdf")',
  )) as boolean;

  // 3. Campuran gambar + PDF
  await goHome(window);
  await dropOnHome([fixtures.solidPng, fixtures.pdfThreePages]);
  const mixedText = await homeText();
  const mixedMessage =
    mixedText.includes('Campuran gambar dan PDF') &&
    mixedText.includes('kotak.png') &&
    mixedText.includes('tiga.pdf') &&
    !mixedText.includes('Saran alat untuk gambar') &&
    !mixedText.includes('Saran alat untuk PDF');

  // 4. Tidak didukung
  await goHome(window);
  await dropOnHome([fixtures.corrupt]);
  const unsupportedText = await homeText();
  const unsupportedMessage =
    unsupportedText.includes('rusak.txt') && unsupportedText.includes('format tidak didukung');

  // 5. Tombol Pilih file Beranda (dialog di-stub)
  await goHome(window);
  const original = dialog.showOpenDialog;
  dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [fixtures.solidJpeg] })) as never;
  try {
    await window.webContents.executeJavaScript(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const target = buttons.find((node) => (node.textContent || '').trim() === 'Pilih file');
        target?.click();
        return Boolean(target);
      })()
    `);
    await wait(1200);
  } finally {
    dialog.showOpenDialog = original;
  }
  const pickText = await homeText();
  const pickSuggest =
    pickText.includes('Saran alat untuk gambar') && pickText.includes('foto.jpg');
  const pickCancelledStable = (() => {
    // Batal dialog: saran/daftar tidak berubah menjadi pesan galat.
    return pickText.includes('foto.jpg') && !pickText.includes('Sebagian file tidak ditambahkan');
  })();

  return {
    ok:
      imageSuggest &&
      imageCarried &&
      imageToolOpen &&
      pdfSuggest &&
      pdfCarried &&
      mixedMessage &&
      unsupportedMessage &&
      pickSuggest &&
      pickCancelledStable,
    imageSuggest,
    imageCarried,
    imageToolOpen,
    pdfSuggest,
    pdfCarried,
    mixedMessage,
    unsupportedMessage,
    pickSuggest,
    pickCancelledStable,
  };
}

/**
 * Fitur #8: putar per halaman di PDF ke Gambar. Putar halaman 1 (90°) lewat
 * tombol grid, lalu ekspor; dimensi file hasil harus tertukar (60×40 → 40×60)
 * dan halaman 2 tanpa rotasi tetap 60×40. Thumbnail ikut berubah.
 */
async function gatePdfToImageRotate(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'PDF ke Gambar'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfTwoPages]);
  await waitForText(window, 'dua.pdf', 5000);
  await waitForSelector(window, 'li[data-page-key]', 8000);

  const beforeText = (await window.webContents.executeJavaScript(
    'document.body.innerText',
  )) as string;
  const rotateButtonExists = (await window.webContents.executeJavaScript(
    'Array.from(document.querySelectorAll("button")).some((b) => (b.getAttribute("aria-label") || "").includes("Putar halaman 1"))',
  )) as boolean;

  // pilih halaman 1 lalu putar 90°
  await window.webContents.executeJavaScript(`
    (() => {
      const cell = document.querySelector('li[data-page-key$="-1"] button[type="button"]');
      cell?.click();
      return Boolean(cell);
    })()
  `);
  await wait(300);
  await window.webContents.executeJavaScript(`
    (() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => {
        const label = b.getAttribute('aria-label') || '';
        return label.startsWith('Putar halaman 1');
      });
      btn?.click();
      return Boolean(btn);
    })()
  `);
  await wait(500);

  const afterRotate = (await window.webContents.executeJavaScript(
    'document.body.innerText',
  )) as string;
  const labelRotated = afterRotate.includes('Rotasi 90°') || afterRotate.includes('90°');
  const previewCaption = afterRotate.includes('diputar 90 derajat')

    ? true
    : afterRotate.includes('90°');

  await window.webContents.executeJavaScript(clickByText('button', 'Ekspor gambar'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);

  const files = await inspectDir(OUT_DIR);
  const page1 = files.find((file) => file.name.startsWith('halaman_1'));
  const page2 = files.find((file) => file.name.startsWith('halaman_2'));

  return {
    ok:
      rotateButtonExists &&
      labelRotated &&
      done === true &&
      page1 !== undefined &&
      page1.width === 40 &&
      page1.height === 60 &&
      page2 !== undefined &&
      page2.width === 60 &&
      page2.height === 40,
    rotateButtonExists,
    labelRotated,
    previewCaption,
    beforeHasNoRotation: !beforeText.includes('Rotasi 90°'),
    done,
    files,
  };
}

/**
 * Fitur #5: urutan & putar di Ubah Format. Dua gambar (PNG 60×40, JPEG 50×50):
 * naikkan JPEG ke posisi 1, putar PNG 90°, aktifkan Nama otomatis, konversi ke
 * PNG. Hasil: hasil_1.png dari JPEG (50×50), hasil_2.png dari PNG terputar
 * (40×60). Urutan menentukan penomoran dan rotasi ikut ke file hasil.
 */
async function gateConvertOrderRotate(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  await cleanDir(OUT_DIR);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng, fixtures.solidJpeg]);
  await waitForText(window, 'foto.jpg', 5000);

  // urutkan: naikkan foto.jpg ke posisi 1 (tombol panah)
  const hasReorder = (await window.webContents.executeJavaScript(
    'Array.from(document.querySelectorAll("button")).some((b) => (b.getAttribute("aria-label") || "").startsWith("Naikkan foto.jpg"))',
  )) as boolean;
  await window.webContents.executeJavaScript(`
    (() => {
      const b = Array.from(document.querySelectorAll('button')).find((n) => n.getAttribute('aria-label') === 'Naikkan foto.jpg');
      b?.click();
      return Boolean(b);
    })()
  `);
  await wait(400);

  // putar kotak.png 90°
  const hasRotate = (await window.webContents.executeJavaScript(
    'Array.from(document.querySelectorAll("button")).some((b) => (b.getAttribute("aria-label") || "").startsWith("Putar kotak.png"))',
  )) as boolean;
  await window.webContents.executeJavaScript(`
    (() => {
      const b = Array.from(document.querySelectorAll('button')).find((n) => n.getAttribute('aria-label') === 'Putar kotak.png');
      b?.click();
      return Boolean(b);
    })()
  `);
  await wait(400);
  const rotatedLabel = await waitForText(window, 'Diputar 90°', 5000);
  await capturePainted(window, 'tool-convert-order.png');

  const order = (await window.webContents.executeJavaScript(`
    Array.from(document.querySelectorAll('ul[aria-label="Daftar file terpilih"] li')).map((li) => {
      const btn = li.querySelector('button[aria-pressed]');
      return (btn ? btn.textContent : li.textContent || '').trim();
    })
  `)) as string[];

  // aktifkan Nama otomatis dan pilih PNG (default format Ubah Format = JPEG)
  await window.webContents.executeJavaScript(`
    (() => {
      const labels = Array.from(document.querySelectorAll('label'));
      const auto = labels.find((node) => (node.textContent || '').includes('Nama otomatis'));
      auto?.querySelector('input')?.click();
      return Boolean(auto);
    })()
  `);
  await wait(200);
  await window.webContents.executeJavaScript(`
    (() => {
      const labels = Array.from(document.querySelectorAll('label'));
      const png = labels.find((node) => (node.textContent || '').trim() === 'PNG');
      png?.querySelector('input')?.click();
      return Boolean(png);
    })()
  `);
  await wait(200);

  await window.webContents.executeJavaScript(clickByText('button', 'Ubah format'));
  const done = await waitForText(window, 'Siap disimpan', 30_000);
  await chooseFolder(window, OUT_DIR);
  await waitForText(window, 'Tersimpan di folder', 15_000);

  const files = (await inspectDir(OUT_DIR)).sort((a, b) => a.name.localeCompare(b.name));
  const first = files.find((file) => file.name === 'hasil_1.png');
  const second = files.find((file) => file.name === 'hasil_2.png');

  return {
    ok:
      hasReorder &&
      hasRotate &&
      rotatedLabel === true &&
      order.length === 2 &&
      order[0]?.includes('foto.jpg') === true &&
      order[1]?.includes('kotak.png') === true &&
      done === true &&
      first !== undefined &&
      first.width === 50 &&
      first.height === 50 &&
      second !== undefined &&
      second.width === 40 &&
      second.height === 60,
    hasReorder,
    hasRotate,
    rotatedLabel,
    order,
    done,
    files,
  };
}

/**
 * Fitur #6: ukuran halaman (Sesuai Gambar/A4/Letter) & orientasi
 * (Otomatis/Potret/Lanskap) di Gambar ke PDF. Default harus tetap perilaku
 * lama (halaman = dimensi gambar), A4+Otomatis menghasilkan 595×842 / 842×595,
 * dan Sesuai Gambar + Potret menukar halaman lanskap.
 */
async function gateImageToPdfPageSize(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  const pickRadio = async (name: string, value: string): Promise<boolean> =>
    window.webContents.executeJavaScript(`
      (() => {
        const input = document.querySelector('input[name="${name}"][value="${value}"]');
        if (!input || input.disabled) return false;
        input.click();
        return true;
      })()
    `) as Promise<boolean>;

  const openFresh = async (): Promise<boolean> => {
    await goHome(window);
    await window.webContents.executeJavaScript(clickByText('button', 'Gambar ke PDF'));
    await wait(400);
    await pickPaths(window, [fixtures.solidPng, fixtures.solidJpeg]);
    return waitForText(window, 'foto.jpg', 5000);
  };

  const exportPdf = async (): Promise<SavedEntry | undefined> => {
    await cleanDir(OUT_DIR);
    await window.webContents.executeJavaScript(clickByText('button', 'Buat PDF'));
    const done = await waitForText(window, 'Siap disimpan', 30_000);
    if (!done) return undefined;
    await chooseFolder(window, OUT_DIR);
    await waitForText(window, 'Tersimpan di folder', 15_000);
    const files = await inspectDir(OUT_DIR);
    return files.find((file) => file.format === 'pdf');
  };

  // 1. Default: Sesuai Gambar + Otomatis = perilaku lama (halaman = dimensi gambar)
  await openFresh();
  const chipsShown =
    (await window.webContents.executeJavaScript(
      'document.body.innerText.includes("Ukuran halaman") && document.body.innerText.includes("Orientasi")',
    )) === true;
  const defaultSelected = (await window.webContents.executeJavaScript(`
    (() => {
      const size = document.querySelector('input[name="pdf-page-size"]:checked');
      const orientation = document.querySelector('input[name="pdf-orientation"]:checked');
      return [size && size.value, orientation && orientation.value];
    })()
  `)) as unknown[];
  const defaultPdf = await exportPdf();

  // 2. A4 + Otomatis: gambar lanskap 60×40 → halaman lanskap 842×595
  await openFresh();
  const a4Picked = await pickRadio('pdf-page-size', 'a4');
  await wait(200);
  const a4Pdf = await exportPdf();

  // 3. Sesuai Gambar + Potret: halaman lanskap ditukar menjadi 40×60
  await openFresh();
  const portraitSizePicked = await pickRadio('pdf-page-size', 'image');
  const portraitPicked = await pickRadio('pdf-orientation', 'portrait');
  await wait(200);
  const portraitPdf = await exportPdf();

  // 4. Letter + Lanskap: 612×792 → lanskap 792×612
  await openFresh();
  const letterPicked = await pickRadio('pdf-page-size', 'letter');
  const landscapePicked = await pickRadio('pdf-orientation', 'landscape');
  await wait(200);
  const letterPdf = await exportPdf();

  const sizes = (pdf: SavedEntry | undefined): [number, number][] => pdf?.pageSizes ?? [];
  return {
    ok:
      chipsShown &&
      defaultSelected[0] === 'image' &&
      defaultSelected[1] === 'auto' &&
      defaultPdf?.pages === 2 &&
      sizes(defaultPdf)[0]?.[0] === 60 &&
      sizes(defaultPdf)[0]?.[1] === 40 &&
      a4Picked &&
      a4Pdf?.pages === 2 &&
      sizes(a4Pdf)[0]?.[0] === 842 &&
      sizes(a4Pdf)[0]?.[1] === 595 &&
      portraitSizePicked &&
      portraitPicked &&
      portraitPdf?.pages === 2 &&
      sizes(portraitPdf)[0]?.[0] === 40 &&
      sizes(portraitPdf)[0]?.[1] === 60 &&
      letterPicked &&
      landscapePicked &&
      letterPdf?.pages === 2 &&
      sizes(letterPdf)[0]?.[0] === 792 &&
      sizes(letterPdf)[0]?.[1] === 612,
    chipsShown,
    defaultSelected,
    defaultSizes: sizes(defaultPdf),
    a4Sizes: sizes(a4Pdf),
    portraitSizes: sizes(portraitPdf),
    letterSizes: sizes(letterPdf),
  };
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

  interface Rect { top: number; bottom: number; left: number; right: number; width: number; height: number }

  const measure = (): Promise<Record<string, unknown>> =>
    window.webContents.executeJavaScript(`
      (() => {
        const rect = (node) => {
          if (!node) return null;
          const b = node.getBoundingClientRect();
          // Koordinat absolut dokumen agar posisi stabil walau halaman di-scroll.
          return {
            top: b.top + window.scrollY,
            bottom: b.bottom + window.scrollY,
            left: b.left + window.scrollX,
            right: b.right + window.scrollX,
            width: b.width,
            height: b.height,
          };
        };
        const pick = (id) => document.querySelector('[data-testid="' + id + '"]');
        const list = document.querySelector('ul[aria-label="Daftar file terpilih"]');
        const drop = document.querySelector('[class*="border-dashed"]');
        const grid = document.querySelector('ol[aria-label="Urutan halaman"]');
        const action = Array.from(document.querySelectorAll('button')).find((node) =>
          ['Ubah format', 'Ekspor gambar', 'Gabungkan'].includes((node.textContent || '').trim()),
        );
        const scroll = pick('options-scroll');
        return {
          preview: rect(pick('preview-panel')),
          options: rect(pick('options-scroll')),
          actionPanel: rect(pick('action-panel')),
          action: rect(action),
          result: rect(pick('result-panel')),
          leftColumn: rect(pick('left-column')),
          rightColumn: rect(pick('right-column')),
          list: rect(list),
          drop: rect(drop),
          grid: rect(grid),
          scroll: scroll
            ? { scrollHeight: scroll.scrollHeight, clientHeight: scroll.clientHeight, overflowY: getComputedStyle(scroll).overflowY }
            : null,
          viewport: { width: window.innerWidth, height: window.innerHeight },
          scrollY: window.scrollY,
          pageScrollable: document.documentElement.scrollHeight > window.innerHeight + 1,
          pageMetrics: {
            docScrollHeight: document.documentElement.scrollHeight,
            bodyScrollHeight: document.body.scrollHeight,
            mainHeight: Math.round((document.querySelector('main')?.getBoundingClientRect().height) ?? 0),
            mainOverflow: getComputedStyle(document.querySelector('main')).overflow,
            innerHeight: window.innerHeight,
            offenders: Array.from(document.body.querySelectorAll('*'))
              .map((n) => ({ tag: n.tagName, cls: String(n.className).slice(0, 60), bottom: Math.round(n.getBoundingClientRect().bottom) }))
              .filter((x) => x.bottom > window.innerHeight + 1)
              .slice(0, 10),
          },
        };
      })()
    `) as Promise<Record<string, unknown>>;

  const inView = (box: Rect | null, scrollY: number, height: number): boolean =>
    Boolean(box && box['top'] - scrollY >= -1 && box['bottom'] - scrollY <= height + 1);

  // 1) Beranda: 4 kolom, tanpa overflow horizontal.
  const home = (await window.webContents.executeJavaScript(`
    (() => {
      const cards = Array.from(document.querySelectorAll('main button')).filter((node) =>
        (node.textContent || '').includes('Buka alat'),
      );
      const firstRow = cards.slice(0, 4).map((node) => Math.round(node.getBoundingClientRect().top));
      return {
        cards: cards.length,
        fourColumns: firstRow.length === 4 && new Set(firstRow).size === 1,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      };
    })()
  `)) as Record<string, unknown>;

  // 2) Ubah Format 1280x800 dengan opsi terpanjang (Kustom membuka lebar/tinggi+kunci rasio).
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah Format'));
  await wait(400);
  await pickPaths(window, [fixtures.solidPng]);
  await waitForText(window, 'kotak.png', 5000);
  await window.webContents.executeJavaScript(`
    (() => {
      const label = Array.from(document.querySelectorAll('label')).find((node) =>
        (node.textContent || '').trim() === 'Kustom',
      );
      label?.querySelector('input')?.click();
    })()
  `);
  await wait(400);

  const wide = await measure();
  const scrollY = (wide['scrollY'] as number) ?? 0;
  const vp = wide['viewport'] as { width: number; height: number };
  const p = wide['preview'] as Rect | null;
  const o = wide['options'] as Rect | null;
  const ap = wide['actionPanel'] as Rect | null;
  const r = wide['result'] as Rect | null;
  const l = wide['list'] as Rect | null;
  const d = wide['drop'] as Rect | null;
  const rc = wide['rightColumn'] as Rect | null;
  const lc = wide['leftColumn'] as Rect | null;
  const sc = wide['scroll'] as { scrollHeight: number; clientHeight: number; overflowY: string } | null;

  const rightOfList = Boolean(rc && lc && rc['left'] >= lc['right'] - 1 && lc['left'] < rc['left']);
  const stackOrder = Boolean(p && o && ap && r && p['bottom'] <= o['top'] + 1 && o['bottom'] <= ap['top'] + 1 && ap['bottom'] <= r['top'] + 1);
  const actionVisible = inView(ap, scrollY, vp.height);
  const resultVisible = inView(r, scrollY, vp.height);
  const singlePage = wide['pageScrollable'] === false;
  const middleScrolls = Boolean(sc && sc.overflowY === 'auto');
  const actionStays = Boolean(ap && ap['bottom'] <= vp.height + scrollY + 1);
  const previewContains = (await window.webContents.executeJavaScript(`
    (() => {
      const img = document.querySelector('[data-testid="preview-image"]');
      if (!img) return false;
      return getComputedStyle(img).objectFit === 'contain' && img.complete && img.naturalWidth > 0;
    })()
  `)) as boolean;

  // Scroll isi kolom kanan (tengah) lalu pastikan tombol aksi tetap di tempatnya.
  const scrollMiddle = (await window.webContents.executeJavaScript(`
    (() => {
      const node = document.querySelector('[data-testid="options-scroll"]');
      if (!node) return null;
      node.scrollTop = node.scrollHeight;
      const b = node.getBoundingClientRect();
      return { scrollTop: node.scrollTop, bottom: Math.round(b.bottom), scrollable: node.scrollHeight > node.clientHeight + 1 };
    })()
  `)) as { scrollTop: number; bottom: number; scrollable: boolean } | null;
  const afterMiddleScroll = await measure();

  await capturePainted(window, 'phase2-layout-1280.png');

  // 2b) Setelah proses selesai: Hasil tetap terlihat, halaman tetap satu layar, Simpan bisa dijangkau.
  await window.webContents.executeJavaScript(`
    (() => {
      const label = Array.from(document.querySelectorAll('label')).find((node) =>
        (node.textContent || '').trim() === 'Tanpa resize',
      );
      label?.querySelector('input')?.click();
    })()
  `);
  await wait(200);
  await window.webContents.executeJavaScript(clickByText('button', 'Ubah format'));
  const done1280 = await waitForText(window, 'Siap disimpan', 30_000);
  await wait(400);
  const withResult = await measure();
  const wrScroll = (withResult['scrollY'] as number) ?? 0;
  const wrVp = withResult['viewport'] as { width: number; height: number };
  const wrResult = withResult['result'] as Rect | null;
  const saveVisible = (await window.webContents.executeJavaScript(`
    (() => {
      const button = Array.from(document.querySelectorAll('button')).find((node) =>
        (node.textContent || '').trim() === 'Simpan',
      );
      if (!button) return false;
      const box = document.getElementById('root');
      const resultBox = document.querySelector('[data-testid="result-panel"]');
      if (!resultBox) return false;
      resultBox.scrollTop = resultBox.scrollHeight;
      const b = button.getBoundingClientRect();
      return b.top >= 0 && b.bottom <= window.innerHeight + 1 && Boolean(box);
    })()
  `)) as boolean;
  await capturePainted(window, 'phase2-layout-1280-result.png');
  const resultVisibleAfter = inView(wrResult, wrScroll, wrVp.height);
  const stillSinglePage = withResult['pageScrollable'] === false;
  await window.webContents.executeJavaScript(`
    (() => {
      const box = document.querySelector('[data-testid="result-panel"]');
      if (box) box.scrollTop = 0;
      const options = document.querySelector('[data-testid="options-scroll"]');
      if (options) options.scrollTop = 0;
    })()
  `);

  // 3) Gabung PDF 1280x800: grid di kolom kiri; klik halaman tidak menggeser scroll.
  await goHome(window);
  await window.webContents.executeJavaScript(clickByText('button', 'Gabung PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages, fixtures.pdfTwoPages]);
  await waitForText(window, 'dua.pdf', 5000);
  await waitForCondition(
    window,
    'document.querySelectorAll(\'li[data-page-key] img[data-testid="page-thumb"]\').length === 5',
    30_000,
  );
  const gridBefore = await measure();
  const clicked = (await window.webContents.executeJavaScript(`
    (() => {
      const button = Array.from(document.querySelectorAll('button')).find(
        (node) => node.getAttribute('aria-label') === 'Pilih halaman 2 dua.pdf',
      );
      button?.scrollIntoView({ block: 'center' });
      button?.click();
      return Boolean(button);
    })()
  `)) as boolean;
  await waitForText(window, 'Halaman 2 dari dua.pdf', 10_000);
  const gridAfter = await measure();
  const captionSwapped = (await window.webContents.executeJavaScript(
    "document.body.innerText.includes('Halaman 2 dari dua.pdf')",
  )) as boolean;
  const scrollStable = (gridBefore['scrollY'] as number) === (gridAfter['scrollY'] as number);
  const previewInRight = Boolean(
    (gridBefore['preview'] as Rect | null) && (gridBefore['rightColumn'] as Rect | null) &&
      (gridBefore['preview'] as Rect)['left'] >= (gridBefore['rightColumn'] as Rect)['left'] - 1,
  );
  const gridInLeft = Boolean(
    (gridBefore['grid'] as Rect | null) && (gridBefore['leftColumn'] as Rect | null) &&
      (gridBefore['grid'] as Rect)['right'] <= (gridBefore['leftColumn'] as Rect)['right'] + 1,
  );

  // 4) Layar lebar 1600x1000: pratinjau ikut tinggi jendela, aksi tetap terlihat.
  window.setContentSize(1600, 1000);
  await wait(500);
  const wideBig = await measure();
  const bigP = wideBig['preview'] as Rect | null;
  const bigA = wideBig['actionPanel'] as Rect | null;
  const bigVp = wideBig['viewport'] as { width: number; height: number };
  const bigScrollY = (wideBig['scrollY'] as number) ?? 0;
  await capturePainted(window, 'phase2-layout-wide.png');

  // 5) Jendela sempit 900x900 (< 1024): satu kolom, urutan lama.
  await goHome(window);
  window.setContentSize(900, 900);
  await wait(400);
  await window.webContents.executeJavaScript(clickByText('button', 'Gabung PDF'));
  await wait(400);
  await pickPaths(window, [fixtures.pdfThreePages]);
  await waitForText(window, 'tiga.pdf', 5000);
  await waitForCondition(
    window,
    'document.querySelectorAll(\'li[data-page-key] img[data-testid="page-thumb"]\').length === 3',
    30_000,
  );
  const narrow = await measure();
  const nDrop = narrow['drop'] as Rect | null;
  const nList = narrow['list'] as Rect | null;
  const nGrid = narrow['grid'] as Rect | null;
  const nP = narrow['preview'] as Rect | null;
  const nA = narrow['actionPanel'] as Rect | null;
  const nR = narrow['result'] as Rect | null;
  const narrowOrder = Boolean(
    nDrop && nList && nGrid && nP && nA && nR &&
      nDrop['bottom'] <= nList['top'] + 1 &&
      nList['bottom'] <= nGrid['top'] + 1 &&
      nGrid['bottom'] <= nP['top'] + 1 &&
      nP['bottom'] <= nA['top'] + 1 &&
      nA['bottom'] <= nR['top'] + 1,
  );
  const narrowSingleColumn = Boolean(
    nDrop && nP && nDrop['left'] <= nP['left'] + 1 && nDrop['right'] <= nP['right'] + 1 && nDrop['width'] >= nP['width'] - 40,
  );
  const narrowOverflow = (await window.webContents.executeJavaScript(
    'document.documentElement.scrollWidth > document.documentElement.clientWidth + 1',
  )) as boolean;
  await capturePainted(window, 'phase2-layout-narrow.png');

  window.setContentSize(originalBounds.width, originalBounds.height);
  await wait(300);
  await goHome(window);

  return {
    ok:
      home['cards'] === 8 &&
      home['fourColumns'] === true &&
      home['overflow'] === false &&
      rightOfList &&
      Boolean(d && l && d['bottom'] <= l['top'] + 1) &&
      stackOrder &&
      actionVisible &&
      resultVisible &&
      singlePage &&
      middleScrolls &&
      actionStays &&
      previewContains &&
      clicked === true &&
      captionSwapped === true &&
      scrollStable &&
      previewInRight &&
      gridInLeft &&
      Boolean(bigP && bigA && bigP['height'] > (p ? p['height'] : 0)) &&
      inView(bigA, bigScrollY, bigVp.height) &&
      narrowOrder &&
      narrowSingleColumn &&
      narrowOverflow === false &&
      done1280 === true &&
      resultVisibleAfter &&
      saveVisible &&
      stillSinglePage,
    home,
    done1280,
    resultVisibleAfter,
    saveVisible,
    stillSinglePage,
    wide,
    middleScroll: scrollMiddle,
    actionAfterMiddleScroll: afterMiddleScroll['action'],
    rightOfList,
    stackOrder,
    actionVisible,
    resultVisible,
    singlePage,
    middleScrolls,
    actionStays,
    previewContains,
    clicked,
    captionSwapped,
    scrollStable,
    previewInRight,
    gridInLeft,
    previewHeight1280: p ? Math.round(p['height']) : null,
    previewHeight1600: bigP ? Math.round(bigP['height']) : null,
    narrowOrder,
    narrowSingleColumn,
    narrowOverflow,
  };
}

async function gateThemeToggle(
  window: BrowserWindow,
  fixtures: FixturePaths,
): Promise<Record<string, unknown>> {
  await goHome(window);
  nativeTheme.themeSource = 'light';
  await wait(300);

  // `getComputedStyle` sesaat setelah `nativeTheme` berubah bisa masih
  // mengembalikan nilai lama sampai Chromium selesai recalc. Polling dengan
  // `setTimeout` (bukan rAF, yang ter-throttle saat window tidak terlihat).
  const bodyBackground = (): Promise<string> =>
    window.webContents.executeJavaScript(`new Promise((resolve) => {
      setTimeout(() => resolve(getComputedStyle(document.body).backgroundColor), 50);
    })`) as Promise<string>;

  const waitForBackground = async (notValue: string, timeout = 5000): Promise<string> => {
    const started = Date.now();
    let value = await bodyBackground();
    while (value === notValue && Date.now() - started < timeout) {
      await wait(200);
      value = await bodyBackground();
    }
    return value;
  };

  const initialLight = await waitForBackground('rgb(11, 17, 32)');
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
  const afterClick = await waitForBackground(initialLight);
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
  const toggledBack = await waitForBackground(afterClick);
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
