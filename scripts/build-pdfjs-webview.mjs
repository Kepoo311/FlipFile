import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

import { build } from 'esbuild';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, '..');
const outDir = join(projectRoot, 'mobile', 'assets');
const pdfjsRoot = join(projectRoot, 'node_modules', 'pdfjs-dist', 'legacy', 'build');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function encodePng(width, height, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    pixels.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function alphaFixturePng() {
  const width = 32;
  const height = 8;
  const pixels = Buffer.alloc(width * height * 4);
  const blocks = [
    [255, 0, 0, 0],
    [255, 0, 0, 128],
    [255, 0, 0, 255],
    [0, 0, 255, 255],
  ];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const block = blocks[Math.min(3, Math.floor(x / 8))];
      const offset = (y * width + x) * 4;
      pixels[offset] = block[0];
      pixels[offset + 1] = block[1];
      pixels[offset + 2] = block[2];
      pixels[offset + 3] = block[3];
    }
  }
  return encodePng(width, height, pixels);
}

async function fixturePdf() {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const palette = [
    [0.85, 0.2, 0.2],
    [0.2, 0.4, 0.85],
    [0.2, 0.7, 0.4],
    [0.75, 0.6, 0.1],
    [0.5, 0.2, 0.7],
    [0.1, 0.6, 0.7],
  ];
  const pages = Array.from({ length: 8 }, (_, index) => {
    const landscape = index % 3 === 1;
    return {
      size: landscape ? [842, 595] : [595, 842],
      color: rgb(...palette[index % palette.length]),
      label: `Halaman ${index + 1}`,
    };
  });
  for (const spec of pages) {
    const page = document.addPage(spec.size);
    page.drawRectangle({
      x: 20,
      y: 20,
      width: spec.size[0] - 40,
      height: spec.size[1] - 40,
      color: spec.color,
    });
    page.drawText(spec.label, {
      x: 40,
      y: spec.size[1] - 60,
      size: 22,
      font,
      color: rgb(1, 1, 1),
    });
  }
  return Buffer.from(await document.save());
}

async function bundle(entry, globalName) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    format: 'iife',
    globalName,
    platform: 'browser',
    target: ['chrome90'],
    minify: true,
    write: false,
    legalComments: 'none',
    define: { 'import.meta.url': '""' },
  });
  return result.outputFiles[0].text;
}

const main = await bundle(join(pdfjsRoot, 'pdf.min.mjs'), 'pdfjsLib');
const worker = await bundle(join(pdfjsRoot, 'pdf.worker.min.mjs'), 'pdfjsWorkerBundle');

const runtime = `;(function () {
  var workerText = ${JSON.stringify(worker)};
  var workerUrl = null;
  var handles = new Map();
  var nextHandle = 1;

  function post(message) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }

  function ensureWorker() {
    if (!workerUrl) {
      workerUrl = URL.createObjectURL(new Blob([workerText], { type: 'text/javascript' }));
    }
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
  }

  function toBytes(base64) {
    var raw = atob(base64);
    var bytes = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    return bytes;
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var image = new Image();
      image.onload = function () { resolve(image); };
      image.onerror = function () { reject(new Error('IMAGE_DECODE_FAILED')); };
      image.src = src;
    });
  }

  function samplePixels(context, width, height) {
    var data = context.getImageData(0, 0, width, height).data;
    var out = [];
    for (var i = 0; i < data.length; i += 4) {
      out.push(data[i], data[i + 1], data[i + 2], data[i + 3]);
    }
    return out;
  }

  window.FlipFilePdf = {
    load: async function (base64) {
      ensureWorker();
      var started = Date.now();
      var task = pdfjsLib.getDocument({
        data: toBytes(base64),
        disableAutoFetch: true,
        disableStream: true,
      });
      var document = await task.promise;
      var id = nextHandle++;
      handles.set(id, { task: task, document: document });
      return { id: id, pages: document.numPages, ms: Date.now() - started };
    },
    render: async function (handleId, pageNumber, rotation, targetWidth) {
      var handle = handles.get(handleId);
      if (!handle) throw new Error('HANDLE_MISSING');
      var started = Date.now();
      var page = await handle.document.getPage(pageNumber);
      try {
        var base = page.getViewport({ scale: 1 });
        var scale = Math.min(2, Math.max(0.05, targetWidth / Math.max(1, base.width)));
        var viewport = page.getViewport({
          scale: scale,
          rotation: ((page.rotate + rotation) % 360 + 360) % 360,
        });
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        var context = canvas.getContext('2d');
        context.fillStyle = '#FFFFFF';
        context.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas: canvas, canvasContext: context, viewport: viewport }).promise;
        var dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        var result = {
          dataUrl: dataUrl,
          width: Math.round(viewport.width),
          height: Math.round(viewport.height),
          ms: Date.now() - started,
        };
        canvas.width = 0;
        canvas.height = 0;
        return result;
      } finally {
        page.cleanup();
      }
    },
    dispose: async function (handleId) {
      var handle = handles.get(handleId);
      if (!handle) return false;
      handles.delete(handleId);
      try {
        await handle.task.destroy();
      } catch (error) {
        return false;
      }
      return true;
    },
    stats: function () {
      return { handles: handles.size, workerReady: workerUrl !== null };
    },
  };

  window.__flipfileProbe = async function (request) {
    var started = Date.now();
    try {
      var loaded = await window.FlipFilePdf.load(request.base64);
      var pages = [];
      for (var i = 0; i < request.pages.length; i += 1) {
        var page = request.pages[i];
        var rendered = await window.FlipFilePdf.render(loaded.id, page.page, page.rotation, page.width);
        pages.push({
          page: page.page,
          rotation: page.rotation,
          targetWidth: page.width,
          width: rendered.width,
          height: rendered.height,
          ms: rendered.ms,
          bytes: rendered.dataUrl.length,
          head: rendered.dataUrl.slice(0, 32),
        });
      }
      var statsBefore = window.FlipFilePdf.stats();
      var disposed = await window.FlipFilePdf.dispose(loaded.id);
      post({
        type: 'probe',
        id: request.id,
        ok: true,
        loadMs: loaded.ms,
        pageCount: loaded.pages,
        totalMs: Date.now() - started,
        pages: pages,
        disposed: disposed,
        statsBefore: statsBefore,
        statsAfter: window.FlipFilePdf.stats(),
      });
    } catch (error) {
      post({
        type: 'probe',
        id: request.id,
        ok: false,
        error: String((error && error.message) || error),
        totalMs: Date.now() - started,
      });
    }
  };

  window.__flipfileAlpha = async function (request) {
    var started = Date.now();
    try {
      var image = await loadImage('data:image/png;base64,' + request.pngBase64);
      var canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      var context = canvas.getContext('2d');
      context.fillStyle = request.background;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0);
      var composited = samplePixels(context, canvas.width, canvas.height);
      var jpegUrl = canvas.toDataURL('image/jpeg', 0.92);
      canvas.width = 0;
      canvas.height = 0;
      var back = await loadImage(jpegUrl);
      var verify = document.createElement('canvas');
      verify.width = back.width;
      verify.height = back.height;
      var verifyContext = verify.getContext('2d');
      verifyContext.drawImage(back, 0, 0);
      var jpegPixels = samplePixels(verifyContext, verify.width, verify.height);
      verify.width = 0;
      verify.height = 0;
      post({
        type: 'alpha',
        id: request.id,
        ok: true,
        width: image.width,
        height: image.height,
        composited: composited,
        jpegPixels: jpegPixels,
        jpegBytes: jpegUrl.length,
        jpegHead: jpegUrl.slice(0, 32),
        totalMs: Date.now() - started,
      });
    } catch (error) {
      post({
        type: 'alpha',
        id: request.id,
        ok: false,
        error: String((error && error.message) || error),
        totalMs: Date.now() - started,
      });
    }
  };

  post({ type: 'ready' });

  window.addEventListener('error', function (event) {
    post({ type: 'page-error', message: String((event && event.message) || 'ERROR') });
  });
  window.addEventListener('unhandledrejection', function (event) {
    var reason = event && event.reason;
    post({ type: 'page-error', message: String((reason && reason.message) || reason || 'REJECTION') });
  });
})();
`;

const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>FlipFile PDF raster probe</title>
<style>html,body{margin:0;padding:0;background:#fff}canvas{display:block}</style>
</head>
<body>
<script>${main}
${runtime}</script>
</body>
</html>
`;

const pdf = await fixturePdf();
const alphaPng = alphaFixturePng();

const fixture = {
  pdfBase64: pdf.toString('base64'),
  pdfBytes: pdf.length,
  alphaPngBase64: alphaPng.toString('base64'),
  alphaPngBytes: alphaPng.length,
  alphaSamples: [
    { label: 'transparan', x: 4, y: 4, expected: [255, 255, 255] },
    { label: 'alfa 50%', x: 12, y: 4, expected: [255, 128, 128] },
    { label: 'opaque merah', x: 20, y: 4, expected: [255, 0, 0] },
    { label: 'opaque biru', x: 28, y: 4, expected: [0, 0, 255] },
  ],
};

await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'pdf-probe.html'), html);
await writeFile(join(outDir, 'probe-fixture.json'), `${JSON.stringify(fixture, null, 2)}\n`);
await rm(join(outDir, 'pdf-renderer.js'), { force: true });

console.log(
  `FLIPFILE_PDFJS_BUNDLE ${JSON.stringify({
    mainBytes: main.length,
    workerBytes: worker.length,
    htmlBytes: html.length,
    pdfBytes: pdf.length,
    alphaPngBytes: alphaPng.length,
    out: join(outDir, 'pdf-probe.html'),
    fixture: join(outDir, 'probe-fixture.json'),
  })}`,
);
