// Verifikasi bundel rilis TIDAK memuat harness.
// Memakai nama penanda PERSIS (bukan regex `gate[A-Z]` yang salah cocok dengan
// `navigateTo`/`AggregateError`) + deskripsi file harness.
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, '..');

const target = process.argv[2] ?? join(projectRoot, 'release', 'FlipFile-win32-x64');
const asarPath = join(target, 'resources', 'app.asar');
const unpackedDir = join(target, 'resources', 'app.asar.unpacked');

// Nama penanda persis dari harness (semua 26 gate + runner + env var lama).
const MARKERS = [
  'runPhase2Test',
  'runSmokeTest',
  'runFlowTest',
  'runHarness',
  'FLIPFILE_DESKTOP_PHASE2',
  'FLIPFILE_DESKTOP_SMOKE',
  'FLIPFILE_DESKTOP_FLOW',
  'PHASE2_STEP',
  'FLIPFILE_HANG_READ_PDF',
  'gatePreviewFill',
  'gateStuckJob',
  'gateFormatKept',
  'gateBadRange',
  'gatePageReorder',
  'gatePdfThumbnails',
  'gateImageOrderRotate',
  'gateMergeFileOrder',
  'gateSaveConflict',
  'gateReadBack',
  'gateRevealFolder',
  'gateOffline',
  'gateBatchAutoName',
  'gateRetryFailed',
  'gateKeyboardNav',
  'gateThemeMidWork',
  'gateNarrowZoom',
];

function findMarkers(text) {
  return MARKERS.filter((marker) => text.includes(marker));
}

let failures = [];
const seen = [];

if (!existsSync(asarPath)) {
  failures.push(`app.asar tidak ada: ${asarPath}`);
} else {
  const { listPackage, extractFile } = await import('@electron/asar');
  const entries = listPackage(asarPath);
  seen.push(`asar entries: ${entries.length}`);

  // 1) Nama file harness tidak boleh ada di dalam asar.
  for (const entry of entries) {
    if (/[\\/]harness[\\/]/i.test(entry) || /[\\/]run-[A-Za-z0-9_-]+\.js$/.test(entry)) {
      failures.push(`entri harness di asar: ${entry}`);
    }
  }

  // 2) Isi file JS di asar tidak boleh memuat penanda.
  for (const entry of entries) {
    if (!/\.(js|mjs|cjs|ts)$/i.test(entry)) continue;
    const buf = extractFile(asarPath, entry.replace(/^[\\/]+/, ''));
    const text = buf.toString('utf8');
    const hits = findMarkers(text);
    if (hits.length > 0) {
      failures.push(`penanda harness di ${entry}: ${hits.join(', ')}`);
    }
  }
}

// 3) Folder unpacked.
if (existsSync(unpackedDir)) {
  const walk = async (dir) => {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, item.name);
      if (item.isDirectory()) {
        await walk(full);
      } else if (/\.(js|mjs|cjs)$/i.test(item.name)) {
        const hits = findMarkers(await readFile(full, 'utf8'));
        if (hits.length > 0) failures.push(`penanda harness di unpacked ${full}: ${hits.join(', ')}`);
      }
    }
  };
  await walk(unpackedDir);
}

const summary = { target, ok: failures.length === 0, failures, seen };
console.log(`FLIPFILE_RELEASE_BUNDLE ${JSON.stringify(summary)}`);
process.exit(failures.length === 0 ? 0 : 1);
