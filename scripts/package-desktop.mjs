import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { access, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, '..');
const desktopDir = join(projectRoot, 'desktop');
const rootModules = join(projectRoot, 'node_modules');
// `--harness`: paket uji berharness (26 langkah) ke release/FlipFile-harness;
// tanpa flag: paket rilis tanpa harness ke release/FlipFile-win32-x64.
const harness = process.argv.includes('--harness');
const projectName = harness ? 'FlipFile-harness' : 'FlipFile';
const stageDir = harness ? join(projectRoot, 'release', 'stage-harness') : join(projectRoot, 'release', 'stage');
const outDir = join(projectRoot, 'release');

const env = { ...process.env };
delete env['ELECTRON_RUN_AS_NODE'];

function run(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', ...options });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

function resolvePackageDir(name, fromDir) {
  let current = fromDir;
  for (;;) {
    const candidate = join(current, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return candidate;
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

const npmCli = process.env['npm_execpath'];
if (!npmCli) {
  console.error('Jalankan lewat `npm run package:desktop` agar lokasi npm diketahui.');
  process.exit(1);
}

const buildCode = await run(
  process.execPath,
  [npmCli, 'run', harness ? 'build:harness' : 'build', '-w', '@flipfile/desktop'],
  { cwd: projectRoot, env },
);
if (buildCode !== 0) {
  console.error(`FLIPFILE_PACKAGE_BUILD_FAIL exit=${buildCode}`);
  process.exit(buildCode);
}

const desktopPkg = JSON.parse(await readFile(join(desktopDir, 'package.json'), 'utf8'));
const electronVersion = String(desktopPkg.devDependencies.electron).replace(/^[^0-9]*/, '');

const bundled = new Set(['electron', 'pako']);
// Chunk relatif hasil code-splitting electron-vite (`./run-xxxx.js`, `./assets/...`)
// bukan dependensi npm: ikut disalin lewat folder `out/`.
const isRelativeChunk = (name) => name.startsWith('.') || name.startsWith('/') || /^[A-Za-z]:/.test(name);
const isRuntimeName = (name) =>
  !name.startsWith('node:') && !bundled.has(name) && !isRelativeChunk(name);

const resolved = new Map();
const queue = [];

const entry = join(desktopDir, 'out', 'main', 'index.js');
const entryCode = await readFile(entry, 'utf8');
for (const match of entryCode.matchAll(/require\((["'])([^"']+)\1\)/g)) {
  const name = match[2];
  if (isRuntimeName(name)) queue.push({ name, from: dirname(entry) });
}

while (queue.length > 0) {
  const next = queue.shift();
  if (!next || resolved.has(next.name)) continue;

  const dir = resolvePackageDir(next.name, next.from);
  if (!dir) {
    console.error(`FLIPFILE_PACKAGE_RESOLVE_FAIL ${next.name} (dari ${next.from})`);
    process.exit(1);
  }

  const pkgJson = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  resolved.set(next.name, { dir, version: pkgJson.version ?? null });

  const optional = Object.entries(pkgJson.optionalDependencies ?? {})
    .filter(([dep]) => dep.includes('win32-x64'))
    .map(([dep]) => dep);

  for (const dep of [...Object.keys(pkgJson.dependencies ?? {}), ...optional]) {
    if (isRuntimeName(dep)) queue.push({ name: dep, from: dir });
  }
}

await rm(stageDir, { recursive: true, force: true });
await mkdir(join(stageDir, 'node_modules'), { recursive: true });
await cp(join(desktopDir, 'out'), join(stageDir, 'out'), { recursive: true });

const copied = [];
for (const [name, pkg] of resolved) {
  const rel = relative(rootModules, pkg.dir);
  if (rel.startsWith('..')) {
    console.error(`FLIPFILE_PACKAGE_OUTSIDE_ROOT ${name} ${pkg.dir}`);
    process.exit(1);
  }
  const target = join(stageDir, 'node_modules', rel);
  await mkdir(dirname(target), { recursive: true });
  await cp(pkg.dir, target, { recursive: true, dereference: true });
  copied.push({ name, version: pkg.version, path: rel.split(sep).join('/') });
}

await writeFile(
  join(stageDir, 'package.json'),
  `${JSON.stringify(
    {
      name: 'flipfile',
      productName: 'FlipFile',
      version: '0.1.0',
      description: 'FlipFile — ubah gambar dan PDF secara lokal.',
      main: 'out/main/index.js',
      author: 'FlipFile',
    },
    null,
    2,
  )}\n`,
);

console.log(`FLIPFILE_PACKAGE_DEPS ${JSON.stringify(copied)}`);

const { packager } = await import('@electron/packager');
const [appPath] = await packager({
  dir: stageDir,
  out: outDir,
  name: projectName,
  platform: 'win32',
  arch: 'x64',
  electronVersion,
  icon: join(desktopDir, 'resources', 'icon.ico'),
  asar: {
    unpack: '{**/node_modules/@img/**,**/*.mjs}',
  },
  prune: false,
  overwrite: true,
  appVersion: '0.1.0',
  win32metadata: {
    CompanyName: 'FlipFile',
    FileDescription: 'FlipFile',
    ProductName: 'FlipFile',
    InternalName: 'FlipFile',
    OriginalFilename: 'FlipFile.exe',
  },
});

const exe = join(appPath, `${projectName}.exe`);
await access(exe);
console.log(`FLIPFILE_PACKAGE_OK ${JSON.stringify({ appPath, exe, electronVersion, harness })}`);
