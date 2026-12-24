# FlipFile

Ubah file harian, cepat dan tanpa upload. V1 berjalan sepenuhnya lokal di Windows (Electron) dan Android (Expo). Tanpa Rust, backend, akun, iklan, telemetri, unggahan, atau panggilan jaringan saat memproses file. DOCX ↔ PDF dan kompresi PDF lanjutan bukan bagian dari V1.

Status rilis lokal: Fase 0–4 selesai, gate **G4 PASS** (S028, lihat `PROJECT_STATE.md`). Artefak kandidat ada di `release/` dan tidak dipublikasikan otomatis.

## Struktur

```text
flipfile/
├── shared/     @flipfile/shared   core portabel: tipe, validasi, helper, operasi PDF (pdf-lib)
├── desktop/    @flipfile/desktop  Electron + React + Vite + Tailwind (proses utama: sharp, pdf-lib)
├── mobile/     @flipfile/mobile   Expo Android: modul native PdfRenderer (modules/pdf-probe), expo-image-manipulator, pdf-lib
└── scripts/    smoke-desktop.mjs, smoke-package.mjs, smoke-installer.mjs, package-desktop.mjs,
                package-installer.mjs, with-jdk17.mjs, make-icon.mjs,
                build-pdfjs-webview.mjs (warisan pra-D-005, tidak dipakai)
```

## Prasyarat

- Node.js `^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0` (diuji pada v22.19.0)
- npm 10.9.3 (workspace root, satu `package-lock.json`)
- Windows 10/11 dengan sesi desktop interaktif untuk Electron
- Untuk Android: Android Studio/SDK dengan `adb`, emulator atau perangkat fisik, dan JDK 17. Di mesin pengembangan ini SDK terpasang di `C:\android-sdk` (`ANDROID_HOME` user sudah diarahkan ke sana): platform `android-36`, build-tools `36.0.0`, platform-tools, emulator, cmdline-tools, dan image `system-images;android-36;google_apis;x86_64`. AVD: `android36` (API 36, x86_64, 320×640 @160dpi, RAM 2 GB). JDK 17: `C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot` (lihat bagian "JDK 17 hanya untuk proyek ini").

## Instalasi

```powershell
npm install
```

Untuk salinan kerja bersih dari lockfile:

```powershell
npm ci
```

Instalasi dependensi membutuhkan jaringan saat pengembangan. Aplikasi yang sudah berjalan tidak memerlukan jaringan untuk memproses file.

## Pemeriksaan root

```powershell
npm run lint
npm run typecheck
npm test
npm run check
```

- `lint` menjalankan ESLint 10 + typescript-eslint dan aturan batas impor: `shared` tidak boleh memakai Node/DOM/Electron/React Native/Expo, renderer desktop tidak boleh menyentuh `electron`/`node:*`/`fs`/`sharp`, mobile tidak boleh memakai `electron`/`node:*`, dan semua workspace hanya boleh memakai ekspor publik `@flipfile/shared`.
- `typecheck` menjalankan `tsc --noEmit` untuk ketiga workspace.
- `test` menjalankan Vitest 5 di ketiga workspace: **72 tes `shared`** (14 file: helper, signature format, validasi opsi, rentang halaman, `mergePdf`/`splitPdf`/`rotateOrDeletePages`/`imagesToPdf`/`loadPdf`, `renameBatch` per-item, `retryTargets`), **89 tes desktop** (12 file: adapter `sharp` C5/C6, `saveOutputs` C8 tanpa menimpa + batas total 400 MB, kegagalan tulis/rename `storeOutput` + dua `storeOutput` bersamaan, orkestrasi `pdf/jobs` dan `image/jobs` termasuk `autoName` + pembatalan, registry file termasuk batas 250 MB, helper opsi gambar, pemilihan halaman, urutan) dan **38 tes mobile** (11 file: `compact-range`, `disk-error`, `file-registry`, `image-error`, `merge-sources`, `output-store`, `resize-plan`, `result-summary`, `shared-import`, `shared-pdf`, `target-bytes`). Total 199 tes.

## Mesin bersama (`@flipfile/shared`)

Ekspor publik (`shared/src/index.ts`) saat ini: identitas aplikasi, tipe (`FileItem`, `ImageOptions`, `Result`, `ErrorCode`, `PageEdit`, `PageRef`), helper (`formatBytes`, `sanitizeBaseName`, `renameBatch`, `normalizeExtension`, `parseImageOptions`, `parsePageRange`, `pageKey`, `buildEntries`, `moveItem`, `moveById`, `nextRotation`, `retryTargets`, `detectKind`), dan operasi PDF `loadPdf`, `mergePdf`, `splitPdf`, `rotateOrDeletePages`, `imagesToPdf` berbasis `pdf-lib@1.17.1` (MIT, JS murni). Core hanya memakai `Uint8Array`; tanpa Node/DOM/Electron/React Native/Expo. Engine gambar (`sharp` di desktop, `expo-image-manipulator` di Android) dan raster PDF (`pdfjs-dist` di renderer desktop, `PdfRenderer` native di Android) tetap di adapter platform.

## Desktop

```powershell
npm run dev:desktop
```

`electron-vite dev` membangun main/preload dan menjalankan renderer Vite di `http://localhost:5173`, lalu membuka jendela Electron. Jika sesi tidak memiliki GPU, jalankan Electron dengan `--disable-gpu`. Jika environment memiliki `ELECTRON_RUN_AS_NODE=1` (umum pada terminal agen/IDE), hapus variabel itu untuk shell tersebut sebelum menjalankan Electron:

```powershell
$env:ELECTRON_RUN_AS_NODE = $null
npm run dev:desktop
```

Build tanpa packaging:

```powershell
npm run build -w @flipfile/desktop
```

Uji peluncuran nyata (membangun lalu membuka jendela 1100×760, memeriksa teks beranda dan jembatan preload `window.flipfile`, serta menulis tangkapan layar ke `desktop/artifacts/desktop-smoke.png`):

```powershell
npm run smoke:desktop
```

Keluaran sukses: `FLIPFILE_DESKTOP_SMOKE {"ok":true,...}` dan `desktop/artifacts/desktop-smoke.png`. Skrip ini memakai `--disable-gpu` agar berjalan di sesi remote/VM.

Uji alur nyata F2.1 (membuka alat, membatalkan dialog, memilih file lewat dialog yang di-stub, menolak file asing, pratinjau gambar, menghapus, lalu drag-drop sungguhan via protokol input Chromium dan kembali ke beranda):

```powershell
npm run smoke:desktop:flow
```

Keluaran sukses: `FLIPFILE_DESKTOP_FLOW {"ok":true,...}` dengan tangkapan layar `desktop/artifacts/desktop-flow-tool.png` dan `desktop-flow-drop.png`. Fixture uji sintetis dibuat di `desktop/artifacts/fixtures/`. Mengeluarkan proses dev yang tersisa setelah `dev:desktop` dihentikan: hentikan proses `electron.exe` dan `node.exe` milik proyek ini.

Uji seluruh alur di jendela nyata:

```powershell
npm run smoke:desktop:phase2
```

Build smoke dev memakai `npm run build:harness -w @flipfile/desktop` (`electron-vite build --mode harness`) agar harness ada; `npm run build -w @flipfile/desktop` selalu membangun rilis tanpa harness.

Keluaran sukses: `FLIPFILE_DESKTOP_PHASE2 {"ok":true,...}` dengan baris `PHASE2_STEP <nama> ok=true` untuk tiap langkah (**kini 26**):

- sembilan alur alat: `convert`, `webp`, `target`, `resize`, `imageToPdf`, `merge`, `split`, `rotate`, `pdfToImage`;
- `previewFill` (kotak pratinjau terisi), `stuckJob` (reset status sibuk setelah job macet), `formatKept` (format asli dipertahankan untuk resize/kompres), `badRange` (rentang tidak valid ditolak), `pageReorder`, `pdfThumbnails` (thumbnail semua halaman + panel Pratinjau), `imageOrderRotate`, `mergeFileOrder` (urutan daftar file di Gabung PDF);
- `batchAutoName` (checkbox *Nama otomatis* → `hasil_1.jpeg`, `hasil_2.jpeg`), `retryFailed` (PNG rusak → gagal sebagian + *Ulangi yang gagal*, keluaran tidak berganda);
- `keyboardNav` (Tab memfokuskan kartu alat, Enter membuka alat), `themeMidWork` (light ↔ dark tanpa kehilangan file), `narrowZoom` (jendela 560×640 + zoom 200%, nama panjang utuh, tanpa overflow);
- `saveConflict` (tanpa menimpa file lama), `readBack` (lewat decoder Chromium), `reveal` (`shell.openPath`), `offline` (nol permintaan jaringan).

Tangkapan `desktop/artifacts/phase2-*.png`, fixture + hasil di `desktop/artifacts/fixtures/` dan `desktop/artifacts/out/`. Dialog folder dijawab otomatis ke `desktop/artifacts/out/`; kedua folder dibersihkan setiap langkah.

> Catatan harness: pada mode uji (`--smoke-test`, `--flow-test`, `--phase2-test`) main memanggil `app.disableHardwareAcceleration()` dan jendela dipaksa tampil (S027) agar rasterisasi canvas tidak menggantung pada run pertama pasca-build. Aplikasi normal tetap memakai GPU.

### Paket Windows (F2.4 / G2)

```powershell
npm run package:desktop
npm run smoke:desktop:package
```

- `package:desktop` menjalankan `scripts/package-desktop.mjs` (build rilis, tanpa harness; `npm run package:desktop:harness` untuk paket uji berharness): build `electron-vite`, menelusuri `require(...)` dari `desktop/out/main/index.js` untuk menemukan dependensi runtime (`sharp`, `@img/colour`, `detect-libc`, `semver`, `@img/sharp-win32-x64`), menyalinnya ke `release/stage/node_modules`, lalu memaket dengan `@electron/packager` 20.3.1 (`win32`/`x64`, Electron 45.8.2, ikon `desktop/resources/icon.ico`, `asar.unpack: '{**/node_modules/@img/**,**/*.mjs}'`; paket ini menjadi masukan installer NSIS, D-015). Hasil: `release/FlipFile-win32-x64/FlipFile.exe` + `resources/app.asar` + `resources/app.asar.unpacked/` (modul native `sharp` dan worker `pdf.worker.min-*.mjs`).
- `smoke:desktop:package` menjalankan `scripts/smoke-package.mjs` terhadap **paket uji berharness** `release/FlipFile-harness-win32-x64/FlipFile-harness.exe` (`npm run package:desktop:harness`, build `--mode harness`): 26/26 langkah `PHASE2_STEP`, memeriksa file native di `app.asar.unpacked` (`release/artifacts/package-native-check.json`), lalu menjalankan **verifikasi bundel rilis** (`npm run verify:release` → `scripts/verify-release-bundle.mjs`: `app.asar` + `app.asar.unpacked` tidak memuat penanda harness) dan **smoke ringan rilis** (`npm run smoke:desktop:release` → `scripts/smoke-release.mjs`, CDP lewat `fetch`+`WebSocket` bawaan Node: teks beranda, jembatan preload `window.flipfile`, nol permintaan jaringan, `--phase2-test` diabaikan). Harness hanya ikut di build `--mode harness` (flag build-time `__FLIPFILE_HARNESS__` di `desktop/electron.vite.config.ts`), jadi paket rilis `release/FlipFile-win32-x64/` tidak memuat `runPhase2Test`, gate*, maupun `FLIPFILE_HANG_READ_PDF`.
- `release/` sudah di-`.gitignore`. Paket memakai ikon FlipFile kustom; penandatanganan kode belum ada (keputusan pemilik S008: dilewati, lihat D-016) sehingga Windows menampilkan peringatan "Penerbit tidak dikenal". Jangan publikasikan paket tanpa keputusan pemilik.

### Installer Windows (NSIS)

```powershell
npm run installer:desktop
npm run smoke:desktop:installer
```

- `installer:desktop` menjalankan `scripts/package-installer.mjs`: memakai paket portabel yang ada (atau membangunnya lebih dulu), menyalinnya ke `release/installer-work/`, lalu memanggil API `build()` `electron-builder` 26.18 dengan `prepackaged` dan target `nsis` x64 (`oneClick: false`, `perMachine: false`, direktori instalasi dapat diubah, shortcut desktop + start menu). Hasil: `release/installer/FlipFile-Setup-0.1.0.exe` beserta ukuran, sha256 dan status Authenticode (`NotSigned`). Kandidat terakhir (S029): 129.115.520 B, sha256 `5f0243edf972c024966843c234a8d6de5b42ea19b474998b1c62ba2bfe1c4fcc`.
- `smoke:desktop:installer` menjalankan `scripts/smoke-installer.mjs`: instal senyap (`/S /D=...`) ke `release/installer-test/app`, verifikasi `FlipFile.exe` + `sharp` native, verifikasi bundel rilis (`verify-release-bundle.mjs`) + smoke ringan CDP (`smoke-release.mjs`) pada aplikasi terpasang, lalu uninstall senyap dan pastikan tidak ada sisa file/shortcut. Laporan JSON: `release/installer-test/installer-smoke.json`.
- Ikon `desktop/resources/icon.png` (512×512) dan `desktop/resources/icon.ico` (multi-size 16–256, DIB) dibuat oleh `scripts/make-icon.mjs`; keduanya dipakai installer dan exe aplikasi.

### Alur desktop yang tersedia

Beranda menampilkan 8 kartu alat dalam dua kelompok (Gambar, PDF). Setelah kartu diklik: zona seret-lepas + tombol **Pilih file** (dialog native dengan filter per jenis alat), daftar file dengan jenis, ukuran (`formatBytes`), jumlah halaman PDF, tombol **Hapus**; pratinjau gambar PNG/JPEG/WebP dan pratinjau PDF semua halaman (grid thumbnail + panel Pratinjau halaman terpilih, render `pdfjs-dist` lokal dengan worker yang dibundel). File dideteksi dari signature, bukan ekstensi; PDF terkunci (`LOCKED`), file rusak, format asing, duplikat dan file >250 MB ditolak dengan daftar alasan. Membatalkan dialog mempertahankan daftar.

Kedelapan alat: **Ubah Format / Kompres Gambar / Ubah Ukuran** lewat `sharp` di proses utama (latar alfa PNG/JPEG/WebP, kualitas atau target KB/MB, preset 50%/75%/1080p/kustom dengan kunci rasio), **Gambar ke PDF** (rotasi per gambar 0/90/180/270), **Gabung PDF** (urutan halaman dan urutan file), **Pisah PDF** (per halaman atau ekstrak rentang), **Putar & Hapus** (rotasi + tandai hapus, tolak hapus semua), dan **PDF ke Gambar** (PNG/JPEG via `pdfjs-dist`, skala 1×–3×). Untuk **Kompres** dan **Ubah Ukuran**, format keluaran tiap file mengikuti format aslinya (pemilih format hanya ada di Ubah Format). Opsi divalidasi sebelum proses: dimensi kustom atau batas target yang kosong/nol memblokir tombol dan menampilkan pesan. Rentang halaman yang tidak valid ditolak dengan pesan dan tidak diam-diam diganti "semua halaman". Tombol **Batal** menghentikan batch gambar di antara item (hasil yang sudah jadi tetap ada). Hasil muncul di panel "Siap disimpan" dengan nama baru, ukuran dan baris `Total sebelum → sesudah`; **Simpan** menulis ke folder pilihan lewat `open(path,'wx')` sehingga file asli/lama tidak pernah ditimpa (konflik mendapat sufiks ` (2)`), lalu tersedia **Buka folder** (`shell.openPath`) dan **Konversi lagi**; kegagalan sebagian menampilkan daftar item + tombol **Ulangi yang gagal**. Kembali ke beranda membuang sesi di main.

Batas keamanan: preload hanya mengekspos metode tetap (`pickFiles`, `addPaths`, `removeFile`, `readPreview`, `readImageInfo`, `getPathForFile`, `runImageJob`, `runImagesToPdf`, `runMerge`, `runSplit`, `runRotate`, `cancelJob`, `storeRendered`, `saveOutputs`, `revealSaved`, `resetSession`, `readPdfBytes`, `onProgress`); IPC memeriksa pengirim (ID `webContents` yang terdaftar), memakai kanal tetap (tanpa kanal generik), `contextIsolation` + `sandbox` aktif, `nodeIntegration` mati. Registry file dan path tetap di proses utama; renderer tidak pernah menerima path absolut. CSP renderer tetap `default-src 'self'` tanpa `unsafe-eval`; worker `pdf.worker.min-*.mjs` ikut ke `out/renderer/assets/`.

## JDK 17 hanya untuk proyek ini

JDK 17 (Temurin) dipakai untuk build native Android/Gradle tanpa mengubah `JAVA_HOME` global. Letaknya dideteksi otomatis oleh `scripts/with-jdk17.mjs`:

1. env `FLIPFILE_JDK17` bila diisi,
2. `C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot` (mesin ini),
3. folder `jdk-17*` terbaru di `Eclipse Adoptium` atau `Microsoft`.

```powershell
npm run jdk:check
```

Keluaran: `JAVA_HOME=<folder JDK 17>` dan versi `17.0.21.1`. `JAVA_HOME` user/mesin tidak diubah. Untuk menjalankan perintah lain dengan JDK itu, tambahkan setelah `--`:

```powershell
node scripts/with-jdk17.mjs -- npx expo prebuild --platform android
node scripts/with-jdk17.mjs -- cmd /c "cd /d mobile\android && gradlew.bat assembleRelease"
```

Environment yang dihasilkan skrip hanya berlaku untuk proses anak tersebut (tidak persisten).

## Android

```powershell
npm run dev:android
```

Perintah ini menjalankan `expo run:android` di workspace mobile: membangun dev build native (modul `modules/pdf-probe` ikut) lalu memasangnya ke emulator/perangkat yang terhubung. Nyalakan emulator lebih dulu bila belum berjalan:

```powershell
& "C:\android-sdk\emulator\emulator.exe" -avd android36 -gpu swiftshader_indirect
```

Aplikasi memakai `app.flipfile.converter`, `userInterfaceStyle: automatic` (tema terang/gelap mengikuti sistem lewat `useColorScheme()`), `newArchEnabled: true`, `orientation: portrait`, ikon dari `mobile/assets/icon.png` dan `android.adaptiveIcon` di `mobile/app.json`.

Kedelapan alat Android memakai mesin yang sama dengan desktop untuk operasi PDF (`@flipfile/shared` + `pdf-lib`), gambar lewat `expo-image-manipulator` + `flattenImage` native (JPEG latar), dan raster PDF lewat `PdfRenderer` + `Bitmap`/`Canvas` di modul native `mobile/modules/pdf-probe` (D-005). Layar: `mobile/src/ToolScreen.tsx`; adapter: `mobile/src/adapters/image-native.ts`, `mobile/modules/pdf-native.ts`; layanan: `mobile/src/services/*` (registry file, output-store + SAF, page-range, result-summary, image-error, disk-error). Fitur batch: chip **Nama otomatis**, progres per item, **Batalkan proses** (kooperatif di antara item), pesan kegagalan sebagian, **Ulangi yang gagal**, **Simpan**/**Simpan semua**/**Bagikan** (SAF + lembar sistem; menyimpan tanpa menimpa).

### Build APK release

`mobile/android/` adalah hasil prebuild dan di-`.gitignore`. Bila folder itu belum ada, buat dulu dengan `npx expo prebuild --platform android` (JDK 17), lalu build dari root dengan path gradle Windows (backslash):

```powershell
$env:ANDROID_HOME = "C:\android-sdk"
node scripts/with-jdk17.mjs -- 'mobile\android\gradlew.bat' -p 'mobile\android' assembleRelease
```

Keluaran: `mobile/android/app/build/outputs/apk/release/app-release.apk`. Salinan kandidat terakhir ada di **`release/Android/FlipFile-0.1.0.apk`** (67.279.356 B, sha256 `338c3af5b3c2e1266c383ff7fd71e95d327460f30392067f2f59943a8d8c7377`, `versionName 0.1.0`, `versionCode 1`). APK ini **mock/debug-signed** dan hanya untuk sideload internal — bukan untuk distribusi (lihat D-019). Verifikasi sampul/izin: `C:\android-sdk\build-tools\36.0.0\aapt2.exe dump badging release\Android\FlipFile-0.1.0.apk`.

Setelah `expo prebuild` ulang, periksa lagi `mobile/android/app/src/main/res/mipmap-*/ic_launcher*.webp` masih menampilkan ikon FlipFile (sumber: `mobile/assets/icon.png`, `mobile/assets/adaptive-icon.png`).

Memeriksa bundel JavaScript tanpa perangkat (bukan bukti aplikasi terbuka):

```powershell
cd mobile
npx expo export --platform android --output-dir dist-android-check
```

Hapus `mobile/dist-android-check` setelah pemeriksaan.

## Batas saat ini

- Semua fase F0–F4 selesai dan gate G0–G4 dinilai PASS (rincian + bukti E-001…E-060 di `PROJECT_STATE.md`); F4.4/G4 lulus S028. TalkBack di-drop dari cakupan (D-018).
- Android hanya diuji di emulator `android36` mode pesawat; perangkat fisik belum. Tidak ada code signing (desktop) dan APK memakai debug keystore (Android, tidak didistribusikan — D-019).
- Hasil desktop ditulis ke folder temp aplikasi (`%TEMP%\flipfile-out-<hash userData>-<acak>\`, nama file ID acak, bukan nama output) — tidak di RAM; total dibatasi 400 MB (`desktop/src/main/outputs.ts`, diuji di `save-outputs.test.ts`), file masukan dibatasi 250 MB. Folder dibersihkan saat keluar normal (`will-quit`) dan sisa crash dibersihkan saat start berikutnya. **Satu instance per userData** (`requestSingleInstanceLock`, D-020): meluncurkan aplikasi lagi saat sudah terbuka akan memfokuskan jendela yang ada, bukan membuka jendela baru. Cache aplikasi Android bisa dibersihkan sistem; simpan ke folder agar file tetap ada.
- `AndroidManifest.xml` (hasil prebuild) masih mendeklarasikan `android.permission.INTERNET` dan `SYSTEM_ALERT_WINDOW` dari template Expo; tidak ada pemanggilan jaringan di kode aplikasi (gate `offline` desktop; grep `fetch|XMLHttpRequest|axios` di `mobile/src` dan `desktop/src` kosong).
- Tidak ada commit/rilis otomatis: repo ini bukan repo Git, dan "siap rilis lokal" tidak berarti publikasi (lihat `plan.md`).
