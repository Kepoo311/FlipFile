# AUDIT_FIXES · Rencana dan status perbaikan temuan audit (S029)

Sumber: laporan audit teknis S029 (baca-saja, `PROJECT_STATE.md` §S029). Aturan: satu commit per temuan dengan ID temuan; perubahan sekecil mungkin; tanpa menambah/meng-upgrade dependensi tanpa persetujuan; status "Selesai" hanya dengan bukti perintah nyata.

Status yang dipakai: `Belum dikerjakan` · `Sedang dikerjakan` · `Selesai` · `Sebagian` · `Dilewati` · `Belum diverifikasi` · `Ditutup kebijakan`.

## Tabel temuan

| ID | Tingkat | Area | Lokasi | Masalah | Dampak | Rekomendasi | Usaha | Status | Bukti | Commit |
|---|---|---|---|---|---|---|---|---|---|---|
| F-01 | High | Bug/logika Android | `mobile/src/adapters/image-native.ts:72-73`; pembanding `desktop/src/main/image/convert.ts:61-70`; spec `TECH_SPEC.md:88` | Preset 1080p memaksa tepat 1920×1080, tanpa skala muat-dalam dan tanpa orientasi | Foto 4:3 → 16:9 terdistorsi; potret jadi lanskap gepeng; gambar kecil ikut diperbesar | Hitung skala `min(1, maxW/w, maxH/h)` lalu kirim sisi proporsional; tambah tes unit | S | Selesai | `npm run check` EXIT=0: **72 shared / 73 desktop / 33 mobile**; `mobile/test/resize-plan.test.ts` 12 tes lulus; RED terbukti pada implementasi lama (5 tes gagal: 1080p 4000×3000 → 1920×1080, potret, no-upscale, kunci rasio) | `7a94d64` |
| F-02 | High | Bug/logika Android | `mobile/src/ToolScreen.tsx:918-926` vs `156`; `image-native.ts:75` | Chip "Kunci rasio" hanya toggle state; `onChange` lebar/tinggi tidak menghitung sisi lain, `lockRatio` tak pernah dibaca | Gambar tetap meregang saat kunci rasio aktif | Hitung sisi lain seperti `ImageOptionsPanel.tsx:57-80`, atau hapus chip | S | Selesai (logika; visual perlu cek di perangkat) | `lockedCustomSize` + handler `handleWidthChange`/`handleHeightChange`/`handleToggleLockRatio` di `ToolScreen.tsx`; ukuran sumber dari `Image.getSize(selectedFileUri)`; tes `lockedCustomSize` 4 kasus lulus; `npm run typecheck -w @flipfile/mobile` bersih; `npm run lint` bersih | `e783ceb` |
| F-03 | High | Rilis | `mobile/android/app/build.gradle:115` | APK release ditandatangani debug keystore | Tidak relevan karena **tidak didistribusikan** (D-019) | Tidak ada aksi | — | Ditutup kebijakan (D-019) | Kebijakan pemilik S029; D-019 di `PROJECT_STATE.md` | — |
| F-04 | Medium | Bug/logika Android | `mobile/src/engine.ts:406-416` | Jalur Gabung PDF melewati file cache yang hilang (`catch { skip }`) | Halaman hilang diam-diam; melanggar `TECH_SPEC.md:137` | Kembalikan `NO_ACCESS` per file seperti jalur desktop (`ipc.ts:69-77`) | S | Belum dikerjakan | — | — |
| F-05 | Medium | Keamanan | `desktop/src/main/ipc.ts:319-332`; `outputs.ts:141-151`; `rename.ts:45` | `name`/`mime` keluaran dari renderer tidak divalidasi; `saveOutputs` tanpa `basename()`; `sanitizeBaseName` tak dipakai di jalur simpan | Nama `../../x` lewat IPC bisa menulis di luar folder pilihan | Validasi nama satu segmen tersanitasi; tolak `..`, `/`, `\`, NUL sebelum `storeOutput`; sanitasi di `saveOutputs` | S | Belum dikerjakan | — | — |
| F-06 | Medium | Arsitektur/produksi | `desktop/src/main/index.ts:432-1700`; `ipc.ts:297-299` | ±1.100 baris harness uji ikut bundel produksi | Permukaan & ukuran bundel bertambah; env var uji menahan IPC | Pindah harness ke modul `main/harness/*`, muat hanya bila flag uji aktif | M | Belum dikerjakan (rencana dulu, tunggu persetujuan) | — | — |
| F-07 | Medium | Keamanan/privasi Android | `mobile/android/app/src/main/AndroidManifest.xml:2,4` | `INTERNET` + `SYSTEM_ALERT_WINDOW` tidak dipakai kode | Kecurigaan audit; izin sensitif | `app.json` `android.blockedPermissions`, prebuild ulang, verifikasi `aapt2` | S | Belum dikerjakan | — | — |
| F-08 | Medium | Bug/logika UI | `desktop/src/renderer/src/App.tsx:640-653`; `ipc.ts:341-345`; `image/jobs.ts:51-55` | Tombol Batal tampil untuk semua alat `busy`, `cancelJob()` hanya membatalkan batch gambar | Klik Batal di alat PDF tak berpengaruh | Tampilkan Batal hanya untuk `IMAGE_TOOL_SET` | S | Belum dikerjakan | — | — |
| F-09 | Medium | Konsistensi unit | `mobile/src/ToolScreen.tsx:167` vs `desktop/src/renderer/src/image-options.ts:55`; `TECH_SPEC.md:90` | Target ukuran Android `kb * 1024`, desktop/spec KB = 1.000 | Batas target Android ~2,4% lebih longgar | Samakan ke `kb * 1000` | S | Belum dikerjakan | — | — |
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
