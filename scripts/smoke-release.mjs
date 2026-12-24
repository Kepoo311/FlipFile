// Smoke ringan untuk PAKET RILIS (tanpa harness): memakai CDP lewat fetch +
// WebSocket bawaan Node 22 (tanpa dependensi baru). Membaca teks beranda,
// memeriksa jembatan preload, memastikan nol permintaan jaringan (selain
// aset lokal file://), dan memastikan argumen `--phase2-test` diabaikan
// karena harness tidak ada di build rilis.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, '..');

const targetArg = process.argv.find((a) => !a.startsWith('--') && a !== process.argv[0] && a !== process.argv[1]);
const exe = targetArg
  ? join(targetArg)
  : join(projectRoot, 'release', 'FlipFile-win32-x64', 'FlipFile.exe');
const artifacts = join(projectRoot, 'release', 'artifacts');

const EXPECTED_TEXT = ['FlipFile', 'Ubah file harian, cepat dan tanpa upload.', 'Diproses di perangkat', 'Ubah Format', 'Gabung PDF'];
const EXPECTED_METHODS = ['pickFiles', 'addPaths', 'runImageJob', 'saveOutputs', 'runMerge', 'runSplit'];
const FORBIDDEN_METHODS = /^(invoke|send|on|require|ipcRenderer)$/;

const env = { ...process.env };
delete env['ELECTRON_RUN_AS_NODE'];

await mkdir(artifacts, { recursive: true });

const child = spawn(
  exe,
  ['--remote-debugging-port=0', '--remote-allow-origins=*', '--disable-gpu', '--phase2-test'],
  { cwd: dirname(exe), env, stdio: ['ignore', 'pipe', 'pipe'] },
);

let stderr = '';
child.stderr.on('data', (chunk) => {
  stderr += chunk;
});
const childExit = new Promise((resolve) => child.on('exit', (code) => resolve(code ?? 1)));

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const result = {
  exe,
  ok: false,
  port: null,
  text: null,
  bridge: null,
  network: [],
  phase2Ignored: null,
  error: null,
};

try {
  const deadline = Date.now() + 30_000;
  let port = null;
  while (Date.now() < deadline) {
    const match = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(stderr);
    if (match) {
      port = Number(match[1]);
      break;
    }
    await wait(250);
  }
  result.port = port;
  if (!port) throw new Error('port DevTools tidak ditemukan dari stderr');
  if (stderr.includes('PHASE2_STEP') || stderr.includes('FLIPFILE_DESKTOP_PHASE2')) {
    throw new Error('output harness muncul dari paket rilis');
  }

  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('target page tidak ditemukan');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('WebSocket CDP gagal'));
  });

  let sequence = 0;
  const pending = new Map();
  const network = [];
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.id && pending.has(data.id)) {
      const { resolve } = pending.get(data.id);
      pending.delete(data.id);
      resolve(data);
      return;
    }
    if (data.method === 'Network.requestWillBeSent') {
      const url = data.params?.request?.url ?? '';
      network.push(url);
    }
  };
  const call = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve });
      ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          reject(new Error(`CDP timeout ${method}`));
        }
      }, 10_000);
    });

  await call('Network.enable');
  await call('Runtime.enable');

  // Tunggu beranda ter-render (sampai ~10 dtk).
  let text = '';
  for (let i = 0; i < 40; i += 1) {
    const evalResult = await call('Runtime.evaluate', {
      expression: 'document.body.innerText',
      returnByValue: true,
    });
    text = String(evalResult.result?.result?.value ?? '');
    if (text.includes('Ubah Format') && text.includes('Gabung PDF')) break;
    await wait(250);
  }
  result.text = text.slice(0, 400);

  const bridgeEval = await call('Runtime.evaluate', {
    expression:
      "JSON.stringify({ identity: window.flipfile?.identity, methods: Object.keys(window.flipfile ?? {}) })",
    returnByValue: true,
  });
  const bridge = JSON.parse(String(bridgeEval.result?.result?.value ?? '{}'));
  const methods = bridge.methods ?? [];
  const missingText = EXPECTED_TEXT.filter((label) => !text.includes(label));
  const bridgeOk =
    bridge.identity?.id === 'app.flipfile.converter' &&
    EXPECTED_METHODS.every((name) => methods.includes(name)) &&
    !methods.some((name) => FORBIDDEN_METHODS.test(name));
  result.bridge = { identity: bridge.identity?.id ?? null, methodCount: methods.length, missingText };

  // Permintaan jaringan: abaikan aset lokal file:// dan devtools itu sendiri.
  const external = network.filter(
    (url) =>
      /^https?:/i.test(url) &&
      !url.includes('/json') &&
      !url.includes('/devtools/') &&
      !url.startsWith(`http://127.0.0.1:${port}`),
  );
  result.network = external;

  // `--phase2-test` diabaikan: aplikasi normal (bukan harness) — tidak ada
  // output PHASE2_STEP, dan beranda tetap tampil.
  result.phase2Ignored = !stderr.includes('PHASE2_STEP') && missingText.length === 0;

  const ok = missingText.length === 0 && bridgeOk && external.length === 0 && result.phase2Ignored === true;
  result.ok = ok;
  await writeFile(join(artifacts, 'release-smoke.json'), `${JSON.stringify(result, null, 2)}\n`);
  ws.close();
} catch (error) {
  result.error = String(error);
  try {
    await writeFile(join(artifacts, 'release-smoke.json'), `${JSON.stringify(result, null, 2)}\n`);
  } catch {
    // biarkan
  }
} finally {
  child.kill();
  await Promise.race([childExit, wait(3000)]);
}

console.log(`FLIPFILE_RELEASE_SMOKE ${JSON.stringify(result)}`);
console.log(result.ok ? 'FLIPFILE_RELEASE_SMOKE_OK' : 'FLIPFILE_RELEASE_SMOKE_FAIL');
process.exit(result.ok ? 0 : 1);
