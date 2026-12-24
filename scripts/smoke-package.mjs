import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, '..');
// Default: paket uji berharness (26 langkah). `--release` memakai paket rilis
// tanpa harness (akan gagal karena harness tidak ada di sana — lihat smoke-release.mjs).
const harnessMode = !process.argv.includes('--release');
const exe = harnessMode
  ? join(projectRoot, 'release', 'FlipFile-harness-win32-x64', 'FlipFile-harness.exe')
  : join(projectRoot, 'release', 'FlipFile-win32-x64', 'FlipFile.exe');
const artifacts = join(projectRoot, 'release', 'artifacts');

const env = { ...process.env };
delete env['ELECTRON_RUN_AS_NODE'];
env['FLIPFILE_ARTIFACTS_DIR'] = artifacts;

await mkdir(artifacts, { recursive: true });

const timeoutMs = 420_000;
const exitCode = await new Promise((resolve, reject) => {
  const child = spawn(exe, ['--phase2-test', '--disable-gpu'], {
    cwd: join(projectRoot, 'release', 'FlipFile-win32-x64'),
    env,
    stdio: 'inherit',
  });

  const timer = setTimeout(() => {
    child.kill('SIGKILL');
    reject(new Error(`Batas waktu ${timeoutMs} ms terlampaui untuk paket Windows.`));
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

if (exitCode !== 0) {
  console.error(`FLIPFILE_PACKAGE_SMOKE_FAIL exit=${exitCode}`);
  process.exit(exitCode);
}

const asarUnpacked = join(
  projectRoot,
  'release',
  'FlipFile-win32-x64',
  'resources',
  'app.asar.unpacked',
  'node_modules',
  '@img',
  'sharp-win32-x64',
  'lib',
);

const nativeFiles = [
  'sharp-win32-x64-0.35.6.node',
  'libvips-42.dll',
  'libvips-cpp-8.18.8.dll',
];

const present = [];
for (const name of nativeFiles) {
  try {
    const bytes = await readFile(join(asarUnpacked, name));
    present.push({ name, size: bytes.length });
  } catch {
    present.push({ name, size: 0 });
  }
}

const missing = present.filter((file) => file.size === 0);
await writeFile(
  join(artifacts, 'package-native-check.json'),
  `${JSON.stringify({ present, missing: missing.map((file) => file.name) }, null, 2)}\n`,
);

if (missing.length > 0) {
  console.error(`FLIPFILE_PACKAGE_NATIVE_MISSING ${JSON.stringify(missing)}`);
  process.exit(1);
}

const outDir = join(artifacts, 'out');
let saved;
try {
  const { readdir } = await import('node:fs/promises');
  saved = (await readdir(outDir)).sort();
} catch {
  saved = [];
}

// Paket rilis (tanpa harness): verifikasi bundel + smoke ringan CDP.
if (harnessMode) {
  const { spawnSync } = await import('node:child_process');
  const verify = spawnSync(
    process.execPath,
    [join(here, 'verify-release-bundle.mjs')],
    { cwd: projectRoot, stdio: 'inherit', env },
  );
  if (verify.status !== 0) {
    console.error('FLIPFILE_PACKAGE_RELEASE_BUNDLE_FAIL');
    process.exit(1);
  }
  const releaseSmoke = spawnSync(
    process.execPath,
    [join(here, 'smoke-release.mjs')],
    { cwd: projectRoot, stdio: 'inherit', env },
  );
  if (releaseSmoke.status !== 0) {
    console.error('FLIPFILE_PACKAGE_RELEASE_SMOKE_FAIL');
    process.exit(1);
  }
}

console.log(
  `FLIPFILE_PACKAGE_SMOKE_OK ${JSON.stringify({ exe, artifacts, saved, present, harness: harnessMode })}`,
);
