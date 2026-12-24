import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const rootDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(rootDir, '..');
const desktopDir = join(projectRoot, 'desktop');
const electronBinary = require('electron');

const env = { ...process.env };
delete env['ELECTRON_RUN_AS_NODE'];

function run(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', ...options });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

const npmCli = process.env['npm_execpath'];
if (!npmCli) {
  console.error('Jalankan lewat `npm run smoke:desktop` agar lokasi npm diketahui.');
  process.exit(1);
}

// Smoke dev memakai build berharness (`--mode harness`): flag build-time
// __FLIPFILE_HARNESS__ = true. Build rilis (`npm run build`) tidak memuat harness.
const buildCode = await run(
  process.execPath,
  [npmCli, 'run', 'build:harness', '-w', '@flipfile/desktop'],
  { cwd: projectRoot, env },
);

if (buildCode !== 0) {
  console.error(`FLIPFILE_SMOKE_BUILD_FAIL exit=${buildCode}`);
  process.exit(buildCode);
}

const extraArgs = process.argv.slice(2).filter((arg) => arg.startsWith('--'));
const timeoutMs = extraArgs.includes('--phase2-test') ? 420_000 : 60_000;
const exitCode = await new Promise((resolve, reject) => {
  const child = spawn(
    electronBinary,
    ['.', ...(extraArgs.length > 0 ? extraArgs : ['--smoke-test']), '--disable-gpu'],
    {
      cwd: desktopDir,
      env,
      stdio: 'inherit',
    },
  );

  const timer = setTimeout(() => {
    child.kill('SIGKILL');
    reject(new Error(`Batas waktu ${timeoutMs} ms terlampaui.`));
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

process.exit(exitCode);
