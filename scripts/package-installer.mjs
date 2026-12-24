import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, '..');
const portableDir = join(projectRoot, 'release', 'FlipFile-win32-x64');
const portableExe = join(portableDir, 'FlipFile.exe');
const workDir = join(projectRoot, 'release', 'installer-work');
const workAppDir = join(workDir, 'FlipFile-win32-x64');
const outDir = join(projectRoot, 'release', 'installer');
const iconPath = join(projectRoot, 'desktop', 'resources', 'icon.png');

const env = { ...process.env };
delete env['ELECTRON_RUN_AS_NODE'];

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', env, ...options });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

async function sha256(file) {
  const hash = createHash('sha256');
  hash.update(await readFile(file));
  return hash.digest('hex');
}

async function authenticodeStatus(file) {
  const script = `$s = Get-AuthenticodeSignature -LiteralPath '${file.replaceAll("'", "''")}'; "$($s.Status)|$($s.SignerCertificate.Subject)"`;
  return new Promise((resolve) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { env, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let out = '';
    child.stdout.on('data', (chunk) => {
      out += chunk;
    });
    child.on('error', () => resolve('UNKNOWN|'));
    child.on('exit', () => resolve(out.trim() || 'UNKNOWN|'));
  });
}

if (!existsSync(iconPath)) {
  console.error(`FLIPFILE_INSTALLER_ICON_MISSING ${iconPath}`);
  process.exit(1);
}

if (!existsSync(portableExe)) {
  console.log('FLIPFILE_INSTALLER_PORTABLE_MISSING menjalankan scripts/package-desktop.mjs');
  const code = await run(process.execPath, [join(here, 'package-desktop.mjs')], { cwd: projectRoot });
  if (code !== 0) {
    console.error(`FLIPFILE_INSTALLER_PORTABLE_FAIL exit=${code}`);
    process.exit(code);
  }
}

const desktopPkg = JSON.parse(await readFile(join(projectRoot, 'desktop', 'package.json'), 'utf8'));
const electronVersion = String(desktopPkg.devDependencies.electron).replace(/^[^0-9]*/, '');
const rootPkg = JSON.parse(await readFile(join(projectRoot, 'package.json'), 'utf8'));
const version = String(rootPkg.version);

await rm(workDir, { recursive: true, force: true });
await mkdir(workDir, { recursive: true });
await cp(portableDir, workAppDir, { recursive: true, dereference: true });

await rm(outDir, { recursive: true, force: true });

const { build, Platform, Arch } = await import('electron-builder');

const targets = new Map([[Platform.WINDOWS, new Map([[Arch.x64, ['nsis']]])]]);

const config = {
  appId: 'app.flipfile.converter',
  productName: 'FlipFile',
  copyright: `Copyright © ${new Date().getFullYear()} FlipFile`,
  electronVersion,
  extraMetadata: {
    name: 'flipfile',
    productName: 'FlipFile',
    version,
    description: 'FlipFile — ubah gambar dan PDF secara lokal.',
    author: 'FlipFile',
  },
  directories: {
    output: 'release/installer',
    buildResources: 'desktop/resources',
  },
  win: {
    target: ['nsis'],
    icon: 'desktop/resources/icon.png',
    signExecutable: false,
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    runAfterFinish: true,
    deleteAppDataOnUninstall: false,
    shortcutName: 'FlipFile',
    uninstallDisplayName: 'FlipFile',
    artifactName: 'FlipFile-Setup-${version}.${ext}',
  },
};

try {
  await build({
    projectDir: projectRoot,
    prepackaged: 'release/installer-work/FlipFile-win32-x64',
    targets,
    config,
  });
} catch (error) {
  console.error(`FLIPFILE_INSTALLER_BUILD_FAIL ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

const installer = join(outDir, `FlipFile-Setup-${version}.exe`);
if (!existsSync(installer)) {
  const files = await readdir(outDir).catch(() => []);
  console.error(`FLIPFILE_INSTALLER_MISSING ${JSON.stringify({ expected: installer, files })}`);
  process.exit(1);
}

const info = await stat(installer);
const signature = await authenticodeStatus(installer);

console.log(
  `FLIPFILE_INSTALLER_OK ${JSON.stringify({
    installer,
    bytes: info.size,
    sha256: await sha256(installer),
    signature,
    electronVersion,
    prepackaged: workAppDir,
  })}`,
);
