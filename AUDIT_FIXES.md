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
| F-06 | Medium | Arsitektur/produksi | `desktop/src/main/index.ts:432-1700`; `ipc.ts:297-299` | ±1.100 baris harness uji ikut bundel produksi | Permukaan & ukuran bundel bertambah; env var uji menahan IPC | Pindah harness ke modul `main/harness/*`, muat hanya bila flag uji aktif | M | Belum dikerjakan (rencana dulu, tunggu persetujuan) | — | — |
| F-07 | Medium | Keamanan/privasi Android | `mobile/android/app/src/main/AndroidManifest.xml:2,4` | `INTERNET` + `SYSTEM_ALERT_WINDOW` tidak dipakai kode | Kecurigaan audit; izin sensitif | `app.json` `android.blockedPermissions`, prebuild ulang, verifikasi `aapt2` | S | Selesai | aapt2 release: tanpa INTERNET/SYSTEM_ALERT_WINDOW; debug masih punya INTERNET; prebuild ulang ikon tetap | `1d864d8` |
| F-08 | Medium | Bug/logika UI | `desktop/src/renderer/src/App.tsx:640-653`; `ipc.ts:341-345`; `image/jobs.ts:51-55` | Tombol Batal tampil untuk semua alat `busy`, `cancelJob()` hanya membatalkan batch gambar | Klik Batal di alat PDF tak berpengaruh | Tampilkan Batal hanya untuk `IMAGE_TOOL_SET` | S | Selesai | Batal hanya dirender untuk IMAGE_TOOL_SET; typecheck+lint bersih | `0245a11` |
| F-09 | Medium | Konsistensi unit | `mobile/src/ToolScreen.tsx:167` vs `desktop/src/renderer/src/image-options.ts:55`; `TECH_SPEC.md:90` | Target ukuran Android `kb * 1024`, desktop/spec KB = 1.000 | Batas target Android ~2,4% lebih longgar | Samakan ke `kb * 1000` | S | Selesai | targetMaxBytes (KB=1000) + 2 tes; mobile 38 tes | `16c21e5` |
| F-10 | Medium | Performa/memori | `desktop/src/main/outputs.ts:28,43-57`; `mobile/src/engine.ts:86-131` | Output ditahan di RAM (≤400 MB); `_outputBytes` di mobile tak pernah dibaca | Puncak RAM besar; duplikasi memori | Hapus `_outputBytes`; desktop simpan output ke file temp + cleanup (rencana dulu) | M | Belum dikerjakan (rencana dulu, tunggu persetujuan) | — | — |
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
