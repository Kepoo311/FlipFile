import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, '..');
const version = JSON.parse(await readFile(join(projectRoot, 'package.json'), 'utf8')).version;
const installer = join(projectRoot, 'release', 'installer', `FlipFile-Setup-${version}.exe`);
const testRoot = join(projectRoot, 'release', 'installer-test');
const installDir = join(testRoot, 'app');
const artifacts = join(projectRoot, 'release', 'artifacts-installer');
const reportPath = join(testRoot, 'installer-smoke.json');

const env = { ...process.env };
delete env['ELECTRON_RUN_AS_NODE'];
env['FLIPFILE_ARTIFACTS_DIR'] = artifacts;

if (!existsSync(installer)) {
  console.error(`FLIPFILE_INSTALLER_SMOKE_FAIL installer tidak ada: ${installer}. Jalankan npm run installer:desktop.`);
  process.exit(1);
}

function waitExit(child, timeoutMs, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`${label} melewati batas ${timeoutMs} ms`));
    }, timeoutMs);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve(code ?? 1);
    });
  });
}

function runDetached(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, ...options });
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('exit', (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

async function sha256(file) {
  const hash = createHash('sha256');
  hash.update(await readFile(file));
  return hash.digest('hex');
}

const result = {
  installer,
  installDir,
  installed: false,
  launchOk: false,
  steps: {},
  shortcutDesktop: false,
  uninstallOk: false,
  leftovers: [],
};

await rm(testRoot, { recursive: true, force: true });
await mkdir(installDir, { recursive: true });
await mkdir(artifacts, { recursive: true });

result.installerBytes = (await stat(installer)).size;
result.installerSha256 = await sha256(installer);

const install = await runDetached(installer, ['/S', `/D=${installDir}`], { cwd: testRoot });
result.installExit = install.code;

const installedExe = join(installDir, 'FlipFile.exe');
result.installed = existsSync(installedExe);

const desktopShortcut = join(process.env['USERPROFILE'] ?? '', 'Desktop', 'FlipFile.lnk');
result.shortcutDesktop = existsSync(desktopShortcut);

if (result.installed) {
  const unpacked = join(installDir, 'resources', 'app.asar.unpacked', 'node_modules', '@img', 'sharp-win32-x64', 'lib');
  result.native = {};
  for (const name of ['sharp-win32-x64-0.35.6.node', 'libvips-42.dll', 'libvips-cpp-8.18.8.dll']) {
    try {
      result.native[name] = (await stat(join(unpacked, name))).size;
    } catch {
      result.native[name] = 0;
    }
  }

  const run = await new Promise((resolve, reject) => {
    const child = spawn(installedExe, ['--phase2-test', '--disable-gpu'], {
      cwd: installDir,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    waitExit(child, 420_000, 'phase2 dari installer')
      .then((code) => resolve({ code, stdout, stderr }))
      .catch(reject);
  });

  result.launchExit = run.code;
  result.launchOk = run.code === 0;

  for (const line of run.stdout.split(/\r?\n/)) {
    const step = /^PHASE2_STEP (\S+) ok=(true|false) t=([\d.]+)/.exec(line.trim());
    if (step) {
      result.steps[step[1]] = { ok: step[2] === 'true', t: Number(step[3]) };
    }
    if (line.includes('FLIPFILE_DESKTOP_PHASE2')) {
      result.phase2Line = line.trim().slice(0, 2000);
    }
  }

  result.stepsFailed = Object.entries(result.steps)
    .filter(([, value]) => !value.ok)
    .map(([name]) => name);
  result.stepCount = Object.keys(result.steps).length;

  result.saved = await readdir(join(artifacts, 'out')).catch(() => []);
}

async function waitFor(check, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await check()) return true;
    if (Date.now() > deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

const uninstaller = join(installDir, 'Uninstall FlipFile.exe');
if (existsSync(uninstaller)) {
  const uninstall = await runDetached(uninstaller, ['/S'], { cwd: testRoot });
  result.uninstallExit = uninstall.code;
  result.uninstallOk = await waitFor(() => Promise.resolve(!existsSync(installedExe)), 30_000);
  result.shortcutRemoved = await waitFor(() => Promise.resolve(!existsSync(desktopShortcut)), 30_000);
  try {
    result.leftovers = await readdir(installDir);
  } catch {
    result.leftovers = [];
  }
}

await writeFile(reportPath, `${JSON.stringify(result, null, 2)}\n`);

const ok =
  result.installExit === 0 &&
  result.installed &&
  result.launchOk === true &&
  result.stepCount >= 21 &&
  result.stepsFailed.length === 0 &&
  result.uninstallOk === true &&
  result.shortcutRemoved === true;

console.log(`FLIPFILE_INSTALLER_SMOKE ${JSON.stringify(result)}`);
console.log(ok ? 'FLIPFILE_INSTALLER_SMOKE_OK' : 'FLIPFILE_INSTALLER_SMOKE_FAIL');
process.exit(ok ? 0 : 1);
