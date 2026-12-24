# AUDIT_FIXES · Rencana dan status perbaikan temuan audit (S029)

Sumber: laporan audit teknis S029 (baca-saja, `PROJECT_STATE.md` §S029). Aturan: satu commit per temuan dengan ID temuan; perubahan sekecil mungkin; tanpa menambah/meng-upgrade dependensi tanpa persetujuan; status "Selesai" hanya dengan bukti perintah nyata.

Status yang dipakai: `Belum dikerjakan` · `Sedang dikerjakan` · `Selesai` · `Sebagian` · `Dilewati` · `Belum diverifikasi` · `Ditutup kebijakan`.

## Tabel temuan

| ID | Tingkat | Area | Lokasi | Masalah | Dampak | Rekomendasi | Usaha | Status | Bukti | Commit |
|---|---|---|---|---|---|---|---|---|---|---|
| F-01 | High | Bug/logika Android | `mobile/src/adapters/image-native.ts:72-73`; pembanding `desktop/src/main/image/convert.ts:61-70`; spec `TECH_SPEC.md:88` | Preset 1080p memaksa tepat 1920×1080, tanpa skala muat-dalam dan tanpa orientasi | Foto 4:3 → 16:9 terdistorsi; potret jadi lanskap gepeng; gambar kecil ikut diperbesar | Hitung skala `min(1, maxW/w, maxH/h)` lalu kirim sisi proporsional; tambah tes unit | S | Selesai (diverifikasi di emulator) | resizeAction; uji emulator: big.png 4000×3000 → 1440×1080, potret 1080×3840 → 540×1920; tes 12 kasus | `7a94d64` |
| F-02 | High | Bug/logika Android | `mobile/src/ToolScreen.tsx:918-926` vs `156`; `image-native.ts:75` | Chip "Kunci rasio" hanya toggle state; `onChange` lebar/tinggi tidak menghitung sisi lain, `lockRatio` tak pernah dibaca | Gambar tetap meregang saat kunci rasio aktif | Hitung sisi lain seperti `ImageOptionsPanel.tsx:57-80`, atau hapus chip | S | Selesai | lockedCustomSize + handler di ToolScreen.tsx; uji emulator: lebar 270 → tinggi 960; hasil potret kustom 270×960 | `e783ceb` |
| F-03 | High | Rilis | `mobile/android/app/build.gradle:115` | APK release ditandatangani debug keystore | Tidak relevan karena **tidak didistribusikan** (D-019) | Tidak ada aksi | — | Ditutup kebijakan (D-019) | Kebijakan pemilik S029; D-019 di `PROJECT_STATE.md` | — |
| F-04 | Medium | Bug/logika Android | `mobile/src/engine.ts:406-416` | Jalur Gabung PDF melewati file cache yang hilang (`catch { skip }`) | Halaman hilang diam-diam; melanggar `TECH_SPEC.md:137` | Kembalikan `NO_ACCESS` per file seperti jalur desktop (`ipc.ts:69-77`) | S | Selesai | collectMergeSources() + 3 tes; engine merge melaporkan NO_ACCESS per file | `dd325e9` |
| F-05 | Medium | Keamanan | `desktop/src/main/ipc.ts:319-332`; `outputs.ts:141-151`; `rename.ts:45` | `name`/`mime` keluaran dari renderer tidak divalidasi; `saveOutputs` tanpa `basename()`; `sanitizeBaseName` tak dipakai di jalur simpan | Nama `../../x` lewat IPC bisa menulis di luar folder pilihan | Validasi nama satu segmen tersanitasi; tolak `..`, `/`, `\`, NUL sebelum `storeOutput`; sanitasi di `saveOutputs` | S | Selesai | sanitizeOutputName/validateRenderedOutput + tes 10 (../../x, absolut, backslash, NUL) | `6cb6e66` |
| F-06 | Medium | Arsitektur/produksi | `desktop/src/main/index.ts:432-1700`; `ipc.ts:297-299` | ±1.100 baris harness uji ikut bundel produksi | Permukaan & ukuran bundel bertambah; env var uji menahan IPC | Pindah harness ke modul `main/harness/*`, muat hanya bila flag uji aktif | M | Selesai | harness pindah ke `desktop/src/main/harness/run.ts` (dinamis, build-time `__FLIPFILE_HARNESS__`), `read-pdf-hook.ts` ganti env var; build rilis tanpa harness (grep 0 pada `out/main/index.js`: runPhase2Test/PHASE2_STEP/gatePreviewFill); `package:desktop:harness` 26/26; `verify:release` gagal di paket harness, lolos di rilis; smoke ringan rilis + installer OK; `npm run check` 72/76/38 | lakukan commit F-06 |
| F-07 | Medium | Keamanan/privasi Android | `mobile/android/app/src/main/AndroidManifest.xml:2,4` | `INTERNET` + `SYSTEM_ALERT_WINDOW` tidak dipakai kode | Kecurigaan audit; izin sensitif | `app.json` `android.blockedPermissions`, prebuild ulang, verifikasi `aapt2` | S | Selesai | aapt2 release: tanpa INTERNET/SYSTEM_ALERT_WINDOW; debug masih punya INTERNET; prebuild ulang ikon tetap | `1d864d8` |
| F-08 | Medium | Bug/logika UI | `desktop/src/renderer/src/App.tsx:640-653`; `ipc.ts:341-345`; `image/jobs.ts:51-55` | Tombol Batal tampil untuk semua alat `busy`, `cancelJob()` hanya membatalkan batch gambar | Klik Batal di alat PDF tak berpengaruh | Tampilkan Batal hanya untuk `IMAGE_TOOL_SET` | S | Selesai | Batal hanya dirender untuk IMAGE_TOOL_SET; typecheck+lint bersih | `0245a11` |
| F-09 | Medium | Konsistensi unit | `mobile/src/ToolScreen.tsx:167` vs `desktop/src/renderer/src/image-options.ts:55`; `TECH_SPEC.md:90` | Target ukuran Android `kb * 1024`, desktop/spec KB = 1.000 | Batas target Android ~2,4% lebih longgar | Samakan ke `kb * 1000` | S | Selesai | targetMaxBytes (KB=1000) + 2 tes; mobile 38 tes | `16c21e5` |
| F-10 | Medium | Performa/memori | `desktop/src/main/outputs.ts:28,43-57`; `mobile/src/engine.ts:86-131` | Output ditahan di RAM (≤400 MB); `_outputBytes` di mobile tak pernah dibaca | Puncak RAM besar; duplikasi memori | Hapus `_outputBytes`; desktop simpan output ke file temp + cleanup (rencana dulu) | M | Selesai | output ditulis ke file temp per userData (`flipfile-out-<hash>-<acak>`, nama ID acak), kuota 400 MB dicek sebelum tulis + rollback, generation counter, single-instance lock, cleanup start + will-quit rmSync, copyFile COPYFILE_EXCL dengan sanitasi F-05, mobile `_outputBytes` dihapus, `.part`/file dibersihkan saat write/rename gagal (S036). Tes 19 `save-outputs.test.ts` + 4 `outputs-failure.test.ts` (ENOSPC write/rename, EPERM, dua storeOutput bersamaan di dekat 400 MB); smoke paket/installer, `smoke:desktop:phase2` 26/26, `npm run check` 72/89/38; uji aplikasi terpaket: stale dihapus, prefix lain tetap, instance kedua exit 0, folder temp hilang saat keluar; retensi buffer 10×20 MB: dulu +200 MB di RAM → kini +0,4 MB RSS (bukan puncak RAM konversi nyata, dikoreksi S036) | `808befe` + S036 |
| F-11 | Medium | Testing | `mobile/test/*` — tak ada tes untuk logika resize mobile | Satu-satunya tes resize ada di `shared` dan desktop | F-01 dan F-02 lolos ke "G4 PASS" | Ekstrak `resizeActions(opts, sourceSize)` fungsi murni + tes unit | M | Selesai | `mobile/src/services/resize-plan.ts` (`resizeAction`, `lockedCustomSize`, `resizeActionFor`) + `mobile/test/resize-plan.test.ts` 12 tes; RED dulu pada implementasi lama 5 tes gagal; mobile 9 file / **33 tes** | `159f817` |
| F-12 | Low | Kualitas kode | `mobile/src/engine.ts:470-482`; `shared/src/utils/batch.ts:25`; `shared/src/types/adapters.ts`; `ipc.ts:399` | Kode mati: `loadEntriesBytes`, `canRetryFailed`, `ImageAdapter`/`PdfRasterAdapter`, `void app;` | Kebisingan | Hapus setelah verifikasi tidak dipakai | S | Belum dikerjakan | — | — |
| F-13 | Low | Cache Android | `mobile/src/adapters/image-native.ts:42`; `engine.ts:93-102` | `flatten-*.jpg` dan output manipulator di `Paths.cache` tak dibersihkan | Cache tumbuh tiap batch | Bersihkan hanya file berpola milik aplikasi di `cache/` saat reset | S | Belum dikerjakan | — | — |
| F-14 | Low | Keamanan Electron | `desktop/src/main/index.ts:35-50`; `desktop/src/renderer/index.html:8` | Tanpa `will-navigate`/`setWindowOpenHandler`; CSP `connect-src ws://localhost:*` | Pertahanan berlapis belum ada | Deny jendela baru + guard navigasi; persempit CSP produksi | S | Belum dikerjakan | — | — |
| F-15 | Low | DevOps | `scripts/build-pdfjs-webview.mjs:6` | `esbuild` dipakai tanpa deklarasi; skrip warisan pra-D-005 | Bisa gagal di instalasi bersih | Hapus skrip atau deklarasikan devDependency | S | Belum dikerjakan | — | — |
| F-16 | Low | Dependensi | `npm audit`: 1 high (`tar`), 9 moderate | Hanya toolchain build/dev | Risiko rantai pasok saat build | Laporan opsi upgrade saja, tidak dieksekusi | S | Belum dikerjakan (lapor opsi di BATCH 4) | — | — |
| F-17 | Low | Dokumen vs kode | `DESIGN.md:38` vs `mobile/assets/icon.png` | Spec ikon menyebut "panah kecil melengkung"; ikon aktual dua kartu + segel | Ketidaksesuaian visual | Perbarui `DESIGN.md` agar sesuai ikon | S | Belum dikerjakan | — | — |
| F-18 | Low | Kebersihan repo | root: `installer.log`, `package.log`, `package-smoke.log`, `phase2.log`, `installer-smoke.log` | Log lokal di root | Kebisingan | Hapus atau pindah ke `artifacts/` | S | Belum dikerjakan | — | — |

## Log verifikasi

- **Baseline PERSIAPAN (S029)**: `npm run check` → lint bersih, typecheck bersih, **72 shared / 73 desktop / 21 mobile** (166 tes) PASS. `git` belum ada (bukan repo) — usul `git init` + commit baseline menunggu persetujuan. `.gitignore` sudah mengecualikan `node_modules/`, `out/`, `dist/`, `artifacts/`, `.expo/`, `mobile/android/` (termasuk `debug.keystore`), `release/`, `*.log`, `npm-debug.*`, `.env*.local`; usul tambahan pola `*.keystore`, `*.jks`, `*.p12`, `*.pem`, `.env`, `.env.*` (kecuali `.env.example`) untuk berjaga-jaga.

## Log per batch

### BATCH 1 — Bug resize Android (F-11, F-01, F-02) · Selesai

- Repo Git dibuat: `git init -b main`; commit baseline `199eaaa`; remote publik `https://github.com/Kepoo311/FlipFile` (`gh repo create FlipFile --public --source=. --remote=origin --push`).
- `.gitignore` ditambah: `*.keystore`, `*.jks`, `*.p12`, `*.pem`, `.env`, `.env.*`, `!.env.example`; `mobile/modules/*/android/{build,.cxx,.gradle}/` (build Gradle modul native sebelumnya ikut terdeteksi dan menggagalkan `git add` karena nama file panjang). Terverifikasi `git ls-files` tidak memuat keystore/`.env`/log.
- Commit:
  - `159f817` `test(F-11)` — `mobile/src/services/resize-plan.ts` + `mobile/test/resize-plan.test.ts` (12 tes)
  - `7a94d64` `fix(F-01)` — `mobile/src/adapters/image-native.ts` memakai `resizeAction`
  - `e783ceb` `fix(F-02)` — `mobile/src/ToolScreen.tsx` menghitung sisi lain saat kunci rasio
- Verifikasi: `npm run check` EXIT=0 — lint bersih, typecheck 3 workspace bersih, **72 shared / 73 desktop / 33 mobile**. RED terbukti: implementasi lama menggagalkan 5 tes `resize-plan.test.ts`.
- Belum diverifikasi di perangkat/emulator: perilaku UI `Kunci rasio` dan hasil 1080p nyata perlu build APK baru (belum dilakukan; menunggu batch berikutnya/permintaan).

### BATCH 2 — Keamanan dan kebenaran data (F-05, F-04, F-08, F-09, F-07) · Selesai

- Commit:
  - `6cb6e66` **F-05** — `desktop/src/main/outputs.ts`: `sanitizeOutputName()` + `validateRenderedOutput()` (hanya `image/png|jpeg|webp`), `storeOutput()` menolak nama tak tersanitasi, `saveOutputs()` sanitasi kandidat; `ipc.ts` jalur `store-rendered` memvalidasi nama+mime; tes `save-outputs.test.ts` 10 (termasuk `../../luar.pdf`, `C:\...`, backslash, NUL). RED terbukti sebelum perbaikan.
  - `dd325e9` **F-04** — `mobile/src/services/merge-sources.ts` (`collectMergeSources`) + `mobile/test/merge-sources.test.ts` 3 tes; `engine.ts` jalur merge mengembalikan `NO_ACCESS` per file yang gagal dibaca (tidak ada halaman hilang diam-diam).
  - `0245a11` **F-08** — `desktop/src/renderer/src/App.tsx`: tombol **Batal** hanya dirender untuk `IMAGE_TOOL_SET` (sama dengan Android).
  - `16c21e5` **F-09** — `mobile/src/services/target-bytes.ts` (`targetMaxBytes`, KB = 1.000 byte sesuai TECH_SPEC §6.5) + 2 tes; `ToolScreen.tsx` memakainya.
  - `1d864d8` **F-07** — `mobile/app.json` `android.blockedPermissions = [INTERNET, SYSTEM_ALERT_WINDOW]` + plugin lokal `mobile/plugins/with-android-permissions.js` (manifest debug/debugOptimized tetap punya INTERNET untuk Metro).
  - `47c8c1e` lint: `mobile/plugins/**/*.js` ikut aturan CommonJS.
- Verifikasi batch: `npm run check` EXIT=0 — lint bersih, typecheck bersih, **72 shared / 76 desktop / 38 mobile**.
- **Verifikasi F-07 (build nyata):** `npx expo prebuild --platform android --no-install`; `assembleRelease` 4m41s; `aapt2 dump badging` APK release → **tidak ada** `INTERNET`/`SYSTEM_ALERT_WINDOW` (tersisa: READ_EXTERNAL_STORAGE+WRITE_EXTERNAL_STORAGE maxSdk 32, VIBRATE, DYNAMIC_RECEIVER); `assembleDebug` 2m → APK debug **punya** `INTERNET`; ikon kustom di `mipmap-*` tetap setelah prebuild (ic_launcher 48–192 webp, terlihat dua kartu + segel).
- **Uji manual di emulator `android36` (APK release baru, mode pesawat):**
  - F-01: Ubah Ukuran → 1080p pada `big.png` (4000×3000) → hasil disimpan `big.png` 7.139 B, dimensi **1440×1080** (bukan 1920×1080); potret `potret.jpg` (1080×3840) → `potret.jpeg` 6.881 B, dimensi **540×1920**.
  - F-02: Kustom + "Kunci rasio" pada `potret.jpg`; isi Lebar 270 → Tinggi otomatis **960**; hasil tersimpan `potret (2).jpeg` → dimensi **270×960**.
  - F-09 tidak bisa dibedakan visual di emulator (selisih 2,4% di bawah resolusi tampilan); dicakup tes unit `targetMaxBytes`.
  - F-04 tidak diuji ulang di emulator (file cache hilang sulit direproduksi dari UI); dicakup tes unit `collectMergeSources`.
- File artefak sementara `artifacts-check/` dihapus setelah pemeriksaan. APK release baru di `mobile/android/app/build/outputs/apk/release/app-release.apk` (67.345.081 B); `release/Android/FlipFile-0.1.0.apk` masih salinan lama (belum disalin ulang).

### Verifikasi susulan BATCH 2 (S033, 2026-12-24)

- `npm run smoke:desktop:phase2` → **26/26**; `npm run smoke:desktop:package` → **26/26** (`FLIPFILE_PACKAGE_SMOKE_OK`); `npm run installer:desktop` → `FLIPFILE_INSTALLER_OK` (129.115.806 B); `npm run smoke:desktop:installer` → **OK** (`stepCount 26`).
- **F-04 di emulator (ADB root):** Gabung PDF dengan `sample-doc.pdf` + `tiga.pdf`; file cache `tiga.pdf` dihapus dari `/data/data/app.flipfile.converter/cache/DocumentPicker/` sebelum menekan Gabungkan → hasil `Sebagian gagal` + `tiga.pdf: Folder tidak bisa ditulis. Pilih lokasi lain.` — dilaporkan per file, tidak ada penggabungan diam-diam. Catatan kecil: teks `NO_ACCESS` berorientasi folder (sebenarnya file sumber hilang).
- **F-09:** tetap hanya lewat tes unit `targetMaxBytes` (selisih 2,4% tidak terlihat di tampilan).
- Temuan sampingan dari perangkat (masuk F-13): 5 file `flatten-*.jpg` menumpuk di cache aplikasi dari sesi sebelumnya.

## Rencana BATCH 3 (disetujui + koreksi pemilik, S034)

Keputusan: **(b)** paket uji berharness menjalankan 26 langkah + smoke ringan pada paket & installer rilis. `storeOutput` async disetujui. Urutan: **F-06 dulu**, berhenti untuk dicek, lalu F-10.

### F-06 — harness keluar dari bundel rilis

- Flag **build-time**: `electron.vite.config.ts` fungsi `defineConfig(({ mode }) => …)`; `main.define = { __FLIPFILE_HARNESS__: JSON.stringify(mode === 'harness') }`. `index.ts` hanya `if (__FLIPFILE_HARNESS__) { const { runHarness } = await import('./harness/run'); … }` → dengan `false` Vite membuang cabang dan chunk harness tidak ikut ter-require.
- Dua build: `build` (default rilis) dan `build:harness` (`electron-vite build --mode harness`). `smoke-desktop.mjs` membangun dengan mode harness (26/26 di dev); `package-desktop.mjs` membangun rilis.
- **Paket uji berharness** (keputusan b): `scripts/package-desktop.mjs --harness` → build mode harness, paket ke `release/FlipFile-harness/`; `smoke:desktop:package` menjalankan 26 langkah pada paket harness itu.
- **Smoke ringan rilis** (`scripts/smoke-release.mjs` tanpa dependensi baru): spawn `FlipFile.exe --remote-debugging-port=0 --remote-allow-origins=* --disable-gpu`; baca port `DevTools listening on ws://127.0.0.1:<port>/` dari stderr; `fetch /json` → target `page` → `WebSocket` (bawaan Node 22) `Runtime.evaluate`:
  - teks beranda (`FlipFile`, tagline, `Diproses di perangkat`),
  - preload `window.flipfile`: `identity.id === 'app.flipfile.converter'`, metode yang diharapkan ada, tidak ada `invoke/send/on/require/ipcRenderer`,
  - jaringan: `performance.getEntriesByType('resource')` kosong (selain aset local file://) + hitung via CDP `Network.enable`/requestWillBeSent; `--phase2-test` harus diabaikan (aplikasi tetap normal = tidak ada harness).
  - Yang **tidak** teruji oleh smoke ringan ini (dicatat): 26 alur UI interaktif (dijamin oleh `smoke:desktop:phase2` mode harness dan smoke paket-harness), modul native `sharp` hanya dicek keberadaan file di `app.asar.unpacked`, tidak ada eksekusi konversi nyata.
- **Vertifikasi asar** (`scripts/verify-release-bundle.mjs` memakai `@electron/asar` 4.3.4 yang sudah ada): baca semua entri `app.asar` + folder `out/` + `app.asar.unpacked`; gagal bila ada nama **persis** dari penanda harness: `runPhase2Test`, `runSmokeTest`, `runFlowTest`, `runHarness`, `FLIPFILE_HANG_READ_PDF`, `FLIPFILE_DESKTOP_PHASE2`, `PHASE2_STEP`, atau file `harness/*`. **Bukan** regex `gate[A-Z]` (salah cocok `navigateTo`/`AggregateError`); untuk gate pakai nama persis yang terdaftar di array `HARNESS_MARKERS` (mis. `'gatePreviewFill'`, `'gateStuckJob'`, …). Dicek juga gagal pada build harness (sanity).
- **Hook `ipc.ts` tanpa env var**: modul baru `desktop/src/main/read-pdf-hook.ts`: `let hook: (() => Promise<void>) | null`; `export function setReadPdfHook(fn)` / `export function takeReadPdfHook()`. `ipc.ts` `flipfile:read-pdf` memanggil `const hook = takeReadPdfHook(); if (hook) await hook();`. `index.ts` tidak mengimpor harness; harness (`harness/run.ts`) mengimpor `setReadPdfHook` + `fixtures` + `ipc` helpers. Tidak ada circular: `index.ts → harness/run.ts → read-pdf-hook.ts/ipc.ts/fixtures.ts`; harness tidak mengimpor `index.ts` (menerima `window`, `createWindow` tidak dibutuhkan di dalam gate).
- Tes: `smoke:desktop:phase2` 26/26 (mode harness, baseline sama), `verify-release-bundle` gagal di build harness & lolos di build rilis, smoke ringan rilis lulus di paket + installer, `npm run check`.

### F-10 — output ke disk (disetujui dengan koreksi)

- Folder temp `fs.mkdtemp(join(app.getPath('temp'), `flipfile-out-${userDataKey}-`))` dengan **prefix unik per userData** (hash pendek dari `app.getPath('userData')`) — build dev dan paket tidak saling hapus.
- **Single-instance lock** per userData: `requestSingleInstanceLock()`; instance kedua `app.quit()` sebelum cleanup/register, dan `second-instance` memfokuskan jendela pertama (`window.show(); window.focus()`). Dicatat di README + TECH_SPEC sebagai perubahan perilaku.
- Pembersihan saat start: hapus folder `flipfile-out-<prefix>-*` milik prefix sendiri (lock tunggal menjamin tidak ada instance lain); sisa crash dibersihkan di sini. Saat keluar cukup hitung **`rmSync` di `will-quit`** (sinkron, tanpa `preventDefault` di `before-quit`).
- `storeOutput` async: tulis ke `.part` lalu `rename` (tanpa file setengah jadi); kuota 400 MB **dicek sebelum menulis** dan kuota dikembalikan bila tulis gagal (`reservedBytes`/rollback). Error per file: `NO_SPACE` (disk penuh saat tulis) / `SAVE_FAILED` (gagal lain); kode-kode ini sudah ada di `ErrorCode` shared (`shared/src/types/file.ts`/`options` — dicek sebelum menulis).
- Reset saat job berjalan: **generation counter** — `resetOutputs()` menambah generasi; hasil `storeOutput` dari generasi lama dihapus dan **tidak** dimasukkan ke daftar.
- `saveOutputs`: baca byte dari file temp (bukan RAM) dengan `copyFile(tempPath, dest, COPYFILE_EXCL)` + fallback sufiks `(2)`; **sanitasi nama F-05 tetap dipakai** (`sanitizeOutputName`/`validateRenderedOutput`); file temp hilang → `SAVE_FAILED` per file.
- Daftar pembaca byte sudah diperiksa: hanya `saveOutputs` (tidak ada pemakai `getOutput`/`listOutputs` lain). Renderer tetap menerima hasil lewat `readPdfBytes` untuk pratinjau PDF (bukan byte output).
- Dokumen: README batas "ditahan di memori" → diganti (folder temp, 400 MB, dihapus saat reset/keluar); TECH_SPEC §6 tentang hasil temporer + single-instance; catat D-020 keputusan penyimpanan temp.
- Tes: cleanup (start + will-quit), reset (hapus file + kuota pulih), gagal tulis (folder read-only → `SAVE_FAILED`/`NO_SPACE`), file temp hilang → `SAVE_FAILED`, batas 400 MB setelah reset, generation (reset di tengah job membuang hasil lama), ukur puncak RAM dengan batch beberapa file (mis. 10×20 MB) sebelum/sesudah dan catat di state.
- Mobile: hapus `_outputBytes` (sudah diverifikasi tidak dibaca: 3 kemunculan = deklarasi, reset, set) + `npm run typecheck`.

### F-10 selesai (S035, 2026-12-24)

Semua koreksi pemilik diterapkan: prefix folder unik per userData (`flipfile-out-<sha1(userData)[0:8]>-`), single-instance lock per userData (instance kedua keluar sebelum cleanup + `second-instance` fokus jendela pertama, dicatat di README/TECH_SPEC/state sebagai D-020), kuota dicek sebelum menulis dan rollback bila gagal, generation counter untuk reset saat job berjalan, cleanup hanya `rmSync` di `will-quit` (tanpa `preventDefault` di `before-quit`), sanitasi nama F-05 dipakai di `saveOutputs` (`copyFile` + `COPYFILE_EXCL`), kode `NO_SPACE`/`SAVE_FAILED` sudah ada di `ErrorCode` shared, puncak RAM diukur dengan batch 10×20 MB (200 MB → 0 MB).

Bukti:
- `npm run check` EXIT=0 — **72 shared / 85 desktop / 38 mobile** (19 tes `save-outputs.test.ts`: cleanup start/keluar, reset + kuota pulih, file temp hilang → SAVE_FAILED, generasi lama ditolak, nama ID acak, sanitasi nama, validateRenderedOutput).
- `smoke:desktop:phase2` (mode harness) 26/26; `package:desktop` + `verify:release` lolos (156 entri asar) + `smoke:desktop:release` OK; `package:desktop:harness` + `verify:release` gagal sesuai harapan; `installer:desktop` + `smoke:desktop:installer` OK.
- Uji aplikasi terpaket (CDP): folder stale prefix sendiri dihapus saat start, folder prefix lain (instance dev) tetap; instance kedua keluar `exit 0` dalam <8 dtk; `Browser.close` → folder temp aktif terhapus (will-quit).
- RSS batch 10×20 MB di vm test: byte tidak lagi ditahan di RAM (dulu +200 MB dari 10 buffer yang disimpan); kini store 10×20 MB menambah RSS nyata 0,4 MB pada pengukuran dengan buffer sumber yang dipakai ulang (nilai 200 MB → 0 MB adalah ukuran data yang tidak lagi ditahan, bukan puncak RAM konversi nyata). **Koreksi S036:** angka itu hanya mengukur retensi buffer output, bukan puncak RAM konversi nyata (sharp/pdf-lib tetap memuat sumber di RAM). Kegagalan tulis/rename kini membersihkan `.part`/file (sebelumnya bocor) dan diuji dengan `outputs-failure.test.ts` (4 tes: writeFile ENOSPC → NO_SPACE, rename ENOSPC → NO_SPACE, rename EPERM → SAVE_FAILED, dua storeOutput bersamaan di dekat batas 400 MB → satu sukses satu LIMIT).
- **NOT_RUN:** disk penuh nyata (ENOSPC disimulasikan lewat mock `node:fs/promises`); reset di tengah job nyata (generation diuji via unit: id generasi berbeda + daftar hanya generasi baru).

### F-10 celah pengujian ditutup (S036, 2026-12-24)

- `.part` bocor: `storeOutput` tidak menghapus file `.part` (atau file target) bila `writeFile`/`rename` gagal. Tes baru `desktop/test/outputs-failure.test.ts` (mock `node:fs/promises` + `electron.app.getPath` ke folder tes sendiri) gagal di kode lama: `existsSync(.part)` tetap `true`. Diperbaiki dengan membersihkan `partPath`/`filePath` di blok `catch` (kuota rollback sudah ada). Setelah perbaikan: writeFile ENOSPC → `NO_SPACE`, rename ENOSPC → `NO_SPACE`, rename EPERM → `SAVE_FAILED`, `.part` dan `.bin` tidak tersisa, `storedBytes()` kembali 0.
- Dua `storeOutput` bersamaan di dekat batas 400 MB (200 MB + 200 MB + 1 B): hanya satu yang masuk, yang lain `LIMIT`, kuota tidak berkurang. Tes awalnya flaky di suite penuh karena `cleanup-stale` di berkas tes lain menghapus `flipfile-out-local-*` di tmpdir OS; tes kini memakai folder temp sendiri via mock `electron.app.getPath`.
- Klaim RAM dikoreksi: pengukuran ulang retensi buffer output 10×20 MB dengan buffer sumber dipakai ulang → RSS naik 0,4 MB (dulu 10 buffer disimpan di RAM). Angka "200 MB → 0 MB" adalah ukuran data yang tidak lagi ditahan, **bukan** puncak RAM konversi nyata (sharp/pdf-lib tetap memuat sumber di RAM). Kalimat di tabel dan log S035 dikoreksi.

Bukti S036: `npm run check` EXIT=0 — **72 shared / 89 desktop / 38 mobile** (3× `vitest run` desktop berturut-turut 89/89).

### BATCH 4 (S036, 2026-12-24)

- **F-12** (`2c0578f`): kode mati dihapus setelah dicek tanpa pemakai — `loadEntriesBytes` (mobile/engine.ts), `canRetryFailed` (shared/utils/batch.ts + ekspor), `ImageAdapter`/`PdfRasterAdapter` (shared/types/adapters.ts dihapus), `void app` + import `app` di ipc.ts. Tes `batch.test.ts` tetap menguji `retryTargets`; README ekspor publik disinkronkan.
- **F-13** (`7bdbe79`): `mobile/src/services/cache-cleanup.ts` (`isAppCacheArtifact`, `cleanupAppCache`, murni) + `cache-store.ts` (`cleanupAppCacheNative` via `Paths.cache.list()`), dipanggil saat layar alat ditutup. Hanya `flatten-<angka>-<angka>.jpg` dan folder `ImageManipulator` yang dihapus; `DocumentPicker`, `outputs`, `thumbs` tidak disentuh. 4 tes `cache-cleanup.test.ts`.
- **F-14** (`c755cf3`): `desktop/src/main/navigation-guard.ts` (`isAllowedNavigation` — path file sama atau origin dev server sama); `index.ts` memasang `setWindowOpenHandler(() => ({ action: 'deny' }))` dan `will-navigate` guard; `csp.ts` + plugin `flipfile-csp` di `electron.vite.config.ts` (build: `connect-src 'self'`, tanpa `ws://localhost:*`; dev: `script-src 'self' 'unsafe-inline'` + `ws://localhost:*`). `index.html` statis memakai CSP produksi. 7 tes `navigation-guard.test.ts`. Bukti: build rilis `desktop/out/renderer/index.html` → `connect-src 'self'`, `script-src 'self'`, 0 kemunculan `ws://localhost`; `electron-vite dev` → HTTP 5173 mengembalikan CSP dev dengan `ws://localhost:*` + `'unsafe-inline'`, jendela Electron terbuka tanpa error; `npm run smoke:desktop` OK.
- **F-15** (`2073f1a`): `scripts/build-pdfjs-webview.mjs` dihapus (tidak dirujuk skrip npm/manifest; menulis `mobile/assets/pdf-probe.html` yang tidak ada; memakai `esbuild` tanpa deklarasi). README daftar scripts dirapikan.
- **F-17** (`5addef6`): `DESIGN.md:38` diganti sesuai ikon aktual (dua kartu bertumpuk, latar `#0F172A`, segel lingkaran biru berisi dua panah putih melengkung; tanpa roda gigi). Diverifikasi: `desktop/resources/icon.png` identik byte-per-byte dengan render SVG `scripts/make-icon.mjs`; `mobile/assets/icon.png` sama dengan SVG yang sama (mean delta 0,36/255).
- **F-18**: lima log lokal di root (`installer.log`, `installer-smoke.log`, `package.log`, `package-smoke.log`, `phase2.log`) dipindah ke `artifacts/logs/` (gitignored, tidak ada perubahan ter-track). Root bersih.

### F-16 — laporan opsi upgrade dependensi (tidak dieksekusi)

Keadaan `npm audit` (2026-12-24, `npm audit --json`): **1 high + 9 moderate**, semuanya di rantai build/dev, **tidak ada paket runtime aplikasi yang terdampak** (`npm audit --omit=dev` hanya menyisakan 3 moderate dari `expo → @expo/fingerprint → minimatch`).

| Jalur | Advisory | Versi terpasang | Perbaikan tersedia |
|---|---|---|---|
| `tar` (high) | 22 advisory node-tar (symlink escape, PAX injection, OOM/DoS) berlaku untuk `<=8.0.1` | `tar@7.5.24` via `electron-builder@26.18.0 → app-builder-lib → tar` dan `@electron/rebuild → node-gyp → tar` | `npm audit fix` (bukan breaking) — menaikkan `tar` ke `>=8.0.2`. Tersedia `tar@8.2.0` di registry. `app-builder-lib` meminta `^7.5.7` dan `node-gyp` `^7.5.4`, jadi perbaikan non-breaking hanya lewat override resolusi ke `8.x` (perlu uji ulang `installer:desktop` + `smoke:desktop:installer`). |
| `minimatch` (moderate) | 2 advisory (globparts amplification; `escape()` mismatch) untuk `7.0.0–11.0.7` | 3 salinan: `app-builder-lib` (10.2.6), `@expo/fingerprint` (10.2.6), `@electron/universal → minimatch` | `minimatch@11.0.22` tersedia. Perlu override ke `>=11.0.8` untuk 3 salinan itu (perubahan mayor dalam rantai build). |
| `semver` (moderate) | ReDoS parsing rentang `7.0.0–7.8.5` | `app-builder-lib → semver` (di bawah 7.8.6) | `semver@7.8.6` sudah terpasang di banyak tempat; cukup naikkan resolusi `app-builder-lib → semver` ke `7.8.6`. |
| `@electron/universal` (moderate) | transitif `minimatch` | `3.0.6` (minta `1.5.0 || 2.0.0–3.0.3`) | `@electron/universal@3.0.6` sudah versi terbaru; advisory hanya tertutup bila `minimatch` di dalamnya naik. |
| `@expo/fingerprint` / `expo` (moderate) | transitif `minimatch` 10.2.6 (`expo@58.1.4 → @expo/fingerprint@0.22.0`) | `expo 58.1.4` | `expo@58.1.5` masih meminta `@expo/fingerprint ^0.22.0`; `@expo/fingerprint@0.22.0` meminta `minimatch ^10.2.6` sehingga advisory `<=11.0.7` tetap kena sampai `minimatch` di-override ke `>=11.0.8` atau rilis Expo baru menaikkan batasnya. |
| `electron-builder`, `app-builder-lib`, `dmg-builder`, `electron-builder-squirrel-windows` (moderate) | agregat dari advisory transitif di atas | `26.18.0` | `26.18.1` tersedia tetapi dependensinya (`tar ^7.5.7`, `minimatch ^10.2.5`, `semver ~7.7.3`) belum menutup advisory; `npm audit fix --force` menyarankan `electron-builder@26.0.20` (downgrade, bukan pilihan). |

**Opsi yang bisa dipilih pemilik (belum ada yang dieksekusi):**

1. **Biarkan (status quo)** — semua temuan ada di toolchain build/dev (packager/installer Expo CLI), bukan di aplikasi yang berjalan; tidak ada kode aplikasi yang memanggil `tar`/`minimatch`/`semver`. Risiko hanya saat menjalankan `npm install`/`package`/`installer` dengan masukan yang tidak tepercaya. Usaha: 0. Konsekuensi: `npm audit` tetap 1 high + 9 moderate.
2. **Override selektif tanpa ubah manifest** — tambah blok `overrides` di root `package.json`: `"tar": "^8.2.0"`, `"minimatch": "^11.0.8"`, `"semver": "^7.8.6"`, lalu `npm install` + `npm run check` + `package:desktop` + `installer:desktop` + `smoke:desktop:package` + `smoke:desktop:installer`. Usaha: S–M (±1 sesi verifikasi). Risiko: `tar` 8 adalah mayor baru untuk `app-builder-lib`/`node-gyp` (API `tar` bisa berubah); `minimatch` 11 mengubah perilaku `escape()`; butuh uji ulang build penuh. Hasil: semua 10 advisory tertutup kecuali `@expo/fingerprint`/`expo` bila rilisnya masih meminta `^10.2.6` (override tetap menutup karena resolusi paksa).
3. **Tunggu upstream** — `electron-builder` 26.18.1 dan `expo` 58.1.5 sudah dirilis tetapi belum menaikkan `tar`/`minimatch`. Usaha: 0 sekarang; cek ulang saat rilis berikutnya. Tidak menutup `tar` 7.5.24 yang tetap kena daftar advisory `<=8.0.1`.
4. **Hapus `electron-builder`** — tidak realistis tanpa mengganti pembuat installer NSIS (D-015), jadi tidak disarankan.

Rekomendasi: **opsi 2** (override selektif) bila pemilik ingin `npm audit` bersih, dijalankan sebagai sesi terpisah dengan uji paket/installer penuh; selain itu **opsi 1/3** dapat diterima karena seluruh temuan hanya ada di toolchain dev dan aplikasi tidak memanggil paket tersebut saat berjalan.
