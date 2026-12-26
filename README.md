<div align="center">

<img src="desktop/resources/icon.png" alt="FlipFile" width="120" />

# FlipFile

**Ubah file harian, cepat dan tanpa upload.**

Konversi gambar dan PDF langsung di perangkat Anda — tanpa akun, tanpa cloud, tanpa internet.

[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Android-2563eb?style=for-the-badge)](#mulai-cepat)
[![Offline](https://img.shields.io/badge/offline--first-100%25-16a34a?style=for-the-badge)](#tentang-singkat)
[![No Rust](https://img.shields.io/badge/no-rust-0ea5e9?style=for-the-badge)](#teknologi)
[![Version](https://img.shields.io/badge/version-0.1.0-f59e0b?style=for-the-badge)](#status-awal)

[**Fitur**](#fitur-utama) · [**Tampilan**](#tampilan-aplikasi) · [**Mulai Cepat**](#mulai-cepat) · [**Build**](#build--packaging) · [**Batasan**](#batasan--keamanan)

</div>

---

## Tentang Singkat

FlipFile adalah konverter file harian lintas platform: **Windows** (Electron) dan **Android** (Expo). Semua pemrosesan terjadi **100% di perangkat** — file Anda tidak pernah dikirim ke server.

- **Tanpa upload, tanpa backend, tanpa akun** — tidak ada yang perlu didaftar atau login.
- **Tanpa iklan, tanpa telemetri** — tidak ada ponsel rumah yang mengawasi.
- **Bekerja offline** — setelah terpasang, tidak ada panggilan jaringan saat memproses file.
- **File asli aman** — hasil selalu disimpan sebagai file baru, tidak pernah menimpa.

## Fitur Utama

### Gambar

| Alat | Yang dilakukan |
|---|---|
| **Ubah Format** | PNG ↔ JPEG ↔ WebP, termasuk latar untuk transparansi (alfa). |
| **Kompres Gambar** | Turunkan ukuran lewat kualitas atau target KB/MB. |
| **Ubah Ukuran** | Persen, preset (1080p/75%/50%), atau dimensi kustom dengan kunci rasio. |
| **Gambar ke PDF** | Gabungkan banyak gambar jadi satu PDF; atur urutan, putar (90/180/270), ukuran halaman (Sesuai Gambar / A4 / Letter), dan orientasi (Otomatis / Potret / Lanskap). **WebP otomatis dikonversi.** |

### PDF

| Alat | Yang dilakukan |
|---|---|
| **Gabung PDF** | Susun beberapa PDF jadi satu, atur urutan file dan halaman. |
| **Pisah PDF** | Pecah per halaman atau ekstrak rentang halaman tertentu. |
| **Putar & Hapus Halaman** | Rotasi dan buang halaman yang tidak perlu. |
| **PDF ke Gambar** | Ekspor halaman ke PNG/JPEG (skala 1×–3×), putar per halaman. |

**Detail yang membedakan:**

- **Batch & nama otomatis** — proses banyak file sekaligus, hasil bernomor rapi (`hasil_1`, `hasil_2`, …).
- **Deteksi berbasis signature** — jenis file dibaca dari isinya, bukan sekadar ekstensi, jadi `.png` palsu tetap ditolak.
- **Pratinjau langsung** — lihat gambar dan thumbnail halaman PDF sebelum diproses.
- **Tema terang/gelap** — mengikuti preferensi sistem.
- **Seret & lepas** — di desktop, seret file ke Beranda dan FlipFile menyarankan alat yang cocok.

## Tampilan Aplikasi

| Desktop | Android |
|---|---|
| ![Beranda desktop](docs/screenshots/desktop-home.png) | ![Beranda Android](docs/screenshots/android-home.png) |
| **Beranda** — zona seret & kotak *Saran alat* | **Beranda** — tombol *Pilih file* & saran alat |
| ![Ubah Format desktop](docs/screenshots/desktop-tool.png) | ![Ubah Format Android](docs/screenshots/android-tool.png) |
| **Ubah Format** — urutan (seret/panah), putar 90°, pratinjau | **Ubah Format** — kartu file, putar 90°, urutan, *Opsi* |

<sub>Tangkapan layar memakai fixture uji sintetis (`kotak.png`, `foto.jpg`) — tidak ada file pribadi.</sub>

## Teknologi

Monorepo npm workspace dengan core portabel yang dipakai bersama:

```text
flipfile/
├── shared/    @flipfile/shared   TypeScript portabel: tipe, validasi, helper, operasi PDF (pdf-lib)
├── desktop/   @flipfile/desktop  Electron + React + Vite + Tailwind (sharp, pdf-lib, pdfjs-dist)
├── mobile/    @flipfile/mobile   Expo Android (expo-image-manipulator, PdfRenderer native, pdf-lib)
└── scripts/   smoke, packaging, installer, verifikasi bundel
```

- **`@flipfile/shared`** tidak menyentuh platform apa pun — hanya `Uint8Array`. Semua operasi PDF ada di sini.
- **Mesin gambar** tetap di adapter: `sharp` di desktop, `expo-image-manipulator` di Android.
- **Raster PDF**: `pdfjs-dist` di renderer desktop, `PdfRenderer` native di Android.
- **Stack**: TypeScript, Electron 45, React, Vite, Tailwind, Expo, `pdf-lib`, ESLint 10, Vitest 5.

## Mulai Cepat

**Prasyarat:** Node.js `^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0` dan npm 10+. Untuk Android: Android SDK/`adb` dan JDK 17.

```bash
npm install
```

```bash
npm run dev:desktop    # jalankan aplikasi desktop (Electron + Vite)
npm run dev:android    # bangun & pasang build dev Android ke emulator/perangkat
npm run check          # lint + typecheck + seluruh tes (shared, desktop, mobile)
```

Pemeriksaan terpisah:

```bash
npm run lint
npm run typecheck
npm test
```

## Build & Packaging

<details>
<summary><b>Lihat perintah build rilis</b> (desktop, installer, Android)</summary>

<br />

**Paket desktop** (portabel, tanpa harness):

```bash
npm run package:desktop
```

**Installer Windows (NSIS)**:

```bash
npm run installer:desktop
```

**APK Android** (`mobile/android/` hasil prebuild dan tidak di-commit):

```bash
node scripts/with-jdk17.mjs -- 'mobile\android\gradlew.bat' -p 'mobile\android' assembleRelease
```

Hasil ada di `release/` (`release/Android/` untuk APK). Verifikasi uji:

```bash
npm run smoke:desktop:package
npm run smoke:desktop:installer
```

Detail skrip, gate uji, dan bukti verifikasi ada di [`PROJECT_STATE.md`](PROJECT_STATE.md).

</details>

## Batasan & Keamanan

- **Belum mendukung DOCX ↔ PDF** — dan bukan rencana V1.
- **Kompresi PDF lanjutan** belum ada (hanya gabung, pisah, putar, hapus, ekspor).
- **Build belum ditandatangani** — installer desktop *unsigned* (Windows menampilkan peringatan "Penerbit tidak dikenal"), APK memakai debug-signed dan hanya untuk sideload internal.
- **Uji perangkat fisik belum** — Android sejauh ini diverifikasi di emulator.
- **Batas ukuran** — file masukan maks 250 MB, total hasil desktop maks 400 MB.
- **Privasi** — tidak ada jaringan saat memproses file; semua di perangkat.

## Dokumentasi Internal

| Dokumen | Isi |
|---|---|
| [`PROJECT_STATE.md`](PROJECT_STATE.md) | Status terkini, keputusan, bukti uji, catatan sesi |
| [`DESIGN.md`](DESIGN.md) | Sistem desain, teks, perilaku UI |
| [`TECH_SPEC.md`](TECH_SPEC.md) | Kontrak teknis & arsitektur |
| [`plan.md`](plan.md) | Rencana & daftar tugas |

## Status Awal

Versi **0.1.0** — fitur inti selesai dan diuji di kedua platform. Belum dipublikasikan; artefak rilis ada di `release/` (tidak ikut di-commit).

<div align="center">

Dibuat untuk pekerjaan file sehari-hari. Semua di perangkat Anda. 🔒

</div>
