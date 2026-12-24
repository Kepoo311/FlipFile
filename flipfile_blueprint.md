# FlipFile — Blueprint Proyek (V1 Offline-First)

Dokumen ini berisi seluruh struktur awal, identitas merek, cakupan fitur, arsitektur teknis, dan panduan eksekusi berbasis milestone untuk membangun **FlipFile** secara *vibe coding* menggunakan pendekatan **monorepo TypeScript (Electron + Expo)** tanpa Rust dan tanpa backend di versi pertama.

---

## 1. Ide Awal, Konsep Produk & Identitas Merek

* **Nama Produk:** FlipFile
* **Pilihan Tagline:**
  * *"Convert files fast. Stay offline."* (Utama / Inggris)
  * *"Ubah file harian, cepat dan tanpa upload."* (Bahasa Indonesia)
  * *"Drop, flip, done."* (Casual)
* **Value Proposition:** *Simple All-in-One Converter* yang hanya berisi fitur esensial harian — **tanpa fitur sampah**, tanpa wajib login, tanpa iklan, dan **100% offline-first** sehingga file pengguna tetap aman di perangkat.
* **Target Platform:**
  * **Desktop (Windows/Cross-platform via Electron):** fokus pada kecepatan *drag & drop* dan pemrosesan *batch*.
  * **Android (via React Native / Expo):** fokus pada kebutuhan cepat saat mobile (ubah foto, gabung berkas PDF dari HP, kirim langsung via *Share Intent*).
* **Prinsip UI/UX:** 1 layar utama berisi kartu-kartu aksi (*grid*), alur singkat: **Pilih Tool → Pilih File → Atur Opsi Minimal → Convert → Simpan / Bagikan**.

### Identitas Visual & Konsep Ikon
* **Gaya Desain:** *Flat geometric*, sudut *squircle* (standar Android & Windows 11), tanpa teks di dalam ikon agar tetap tajam di ukuran kecil (`16×16` sampai `512×512`).
* **Simbol Utama:** Dua lembar kartu/dokumen yang saling bertumpuk dengan panah lengkung kecil di sudut atas-bawah yang menggambarkan efek *flip* (bolak-balik format).
* **Palet Warna:**
  * Background: **Slate Gelap / Charcoal** (`#0F172A`)
  * Aksen Utama: **Biru Elektrik** (`#3B82F6`) atau **Teal Cerah** (`#14B8A6`)

### Penamaan Teknis (Monorepo)
* **Folder / Repo:** `flipfile`
* **Workspace Package Scope:** `@flipfile/shared`, `@flipfile/desktop`, `@flipfile/mobile`
* **App ID (Android / Electron):** `app.flipfile.converter`

---

## 2. Daftar Fitur

### A. Scope V1 (100% Lokal / Offline — Tanpa Backend)

#### Modul Gambar
* **Convert Format Esensial:** `PNG ↔ JPEG ↔ WebP` (dengan opsi warna *background* default putih ketika gambar transparan diubah ke JPEG).
* **Compress Image:** *slider* kualitas atau mode target ukuran (`KB/MB`) untuk kebutuhan unggah berkas.
* **Resize Cepat:** preset ukuran populer (`50%`, `75%`, `1080p`, atau *custom* px) dengan opsi *lock aspect ratio*.
* **Image(s) → PDF:** gabungkan beberapa foto menjadi 1 file PDF.
* **Batch Convert & Rename Otomatis:** ubah banyak gambar sekaligus dengan pola penamaan sederhana (`hasil_1.jpg`, `hasil_2.jpg`).

#### Modul Dokumen PDF
* **Merge PDF:** gabungkan beberapa file PDF dengan *reorder* urutan file/halaman.
* **Split / Extract PDF:** ambil halaman tertentu (contoh: `1-3, 5`) atau pecah per halaman.
* **Rotate & Delete Pages:** putar halaman miring atau hapus halaman kosong sebelum disimpan.
* **PDF → Gambar:** ekspor halaman PDF tertentu ke `PNG` atau `JPEG`.

#### Fitur Pendukung
* **Preview Mini:** thumbnail file/halaman dan perbandingan ukuran sebelum vs sesudah konversi.
* **Quick Save / Share:** buka folder hasil secara langsung di Desktop atau *Share* native (WhatsApp/Drive) di Android.
* **Dark & Light Mode:** mengikuti tema sistem.

### B. Backlog V2 (Ditunda)
* `Word (.docx) ↔ PDF` (membutuhkan engine berat seperti LibreOffice *headless* atau micro-backend/VPS).
* `Compress PDF` tingkat lanjut (Ghostscript / PyMuPDF).

---

## 3. Arsitektur & Tech Stack (Non-Rust)

Menggunakan **Opsi 1: Monorepo TypeScript (Electron + Expo)** agar logika pemrosesan dokumen dan tipe data cukup ditulis sekali di folder `shared/`.

| Lapisan | Desktop | Android | Shared Core |
| :--- | :--- | :--- | :--- |
| **Framework UI** | Electron + React + Vite + Tailwind | React Native (Expo) | — |
| **Bahasa** | TypeScript | TypeScript | TypeScript |
| **PDF Engine** | `pdf-lib` (via `shared/`) | `pdf-lib` (via `shared/`) | `pdf-lib` |
| **PDF → Gambar** | `pdfjs-dist` (Canvas) | WebView/Native Canvas | Interface bersama |
| **Image Engine** | `sharp` (Main Process) / Canvas API | `expo-image-manipulator` | Tipe & opsi bersama |
| **Akses File** | Node.js `fs` & Electron Dialog | `expo-document-picker`, `expo-file-system`, `expo-sharing` | Helper validasi & rename |

---

## 4. Struktur Folder Monorepo

```text
flipfile/
├── PROJECT_STATE.md        # Status fitur, progres milestone, & catatan bug
├── DESIGN.md               # Aturan warna, tipografi, komponen kartu, & alur UI
├── package.json            # Workspace root (npm/pnpm workspaces)
├── shared/                 # Core logic murni TS (@flipfile/shared)
│   └── src/
│       ├── pdf/            # Wrapper pdf-lib (merge, split, rotate, delete, img-to-pdf)
│       ├── types/          # Interface file item, opsi gambar/PDF, dan hasil konversi
│       └── utils/          # Validasi ekstensi, format byte, generator nama batch
├── desktop/                # Electron + React + Vite + Tailwind (@flipfile/desktop)
│   └── src/
│       ├── main/           # Main process (dialog file, fs, sharp)
│       └── renderer/       # UI Desktop + drag & drop
└── mobile/                 # React Native / Expo (@flipfile/mobile)
    └── src/
        ├── screens/        # UI Android (grid menu, file picker, preview, hasil)
        └── services/       # Wrapper expo-image-manipulator, picker, file-system, sharing
```

---

## 5. Alur Eksekusi Berbasis Milestone (Vibe Coding)

Tidak menggunakan jadwal mingguan — cukup kerjakan berurutan per fase. Lanjut ke fase berikutnya hanya jika fase saat ini sudah berjalan dan teruji.

* **Fase 0 — Setup & Konteks**
  * Inisialisasi monorepo (`package.json` workspaces, folder `shared/`, `desktop/`, `mobile/`).
  * Buat `PROJECT_STATE.md` dan `DESIGN.md` agar AI selalu memahami batasan arsitektur.
* **Fase 1 — Core Engine (`shared/`)**
  * Bangun seluruh fungsi `pdf-lib`: `mergePdf`, `splitPdf`, `rotateOrDeletePages`, `imagesToPdf`.
  * Definisikan interface/adapter opsi konversi gambar dan helper `formatBytes` / `renameBatch`.
* **Fase 2 — Desktop App (Electron)**
  * Bangun layar utama (*grid* menu 1 layar) dan komponen *drag & drop*.
  * Hubungkan semua fitur PDF ke `shared/`.
  * Implementasikan modul gambar dengan `sharp` (atau Canvas) dan `PDF → Gambar` dengan `pdfjs-dist`.
* **Fase 3 — Android App (Expo)**
  * Bangun UI mobile yang senada dengan Desktop.
  * Hubungkan fungsi PDF di `shared/` dengan `expo-document-picker` dan `expo-file-system`.
  * Implementasikan modul gambar dengan `expo-image-manipulator` dan tombol *Share* dengan `expo-sharing`.
* **Fase 4 — Polish & Edge Cases**
  * Tambah *batch convert*, *dark mode*, indikator ukuran file sebelum vs sesudah.
  * Tambah penanganan error yang jelas untuk file korup atau PDF yang terkunci password.

---

## 6. Prompt Inisiasi untuk AI Coding Agent

Salin prompt di bawah ini saat memulai sesi *vibe coding* pertama kali:

> Kita akan membangun **FlipFile**, aplikasi konverter file esensial *offline-first* (Desktop + Android) tanpa Rust dan tanpa backend di V1.
>
> **Arsitektur:** Monorepo TypeScript (`npm`/`pnpm` workspaces) berisi `@flipfile/shared` (murni TS + `pdf-lib`), `@flipfile/desktop` (Electron + React + Vite + Tailwind + `sharp`), dan `@flipfile/mobile` (Expo + `expo-image-manipulator` + `expo-document-picker` + `expo-file-system` + `expo-sharing`).
>
> **Aturan Ketat:**
> 1. Jangan membuat fitur `DOCX ↔ PDF` atau backend/API dulu (ditunda ke V2).
> 2. Semua logika `pdf-lib`, tipe data, dan helper umum harus berada di `shared/`.
> 3. UI dibuat minimalis 1 layar utama berbentuk grid kartu aksi dengan palet utama `#0F172A` dan aksen `#3B82F6`.
>
> **Tugas Pertama (Fase 0):** Buatkan struktur folder monorepo `flipfile/`, konfigurasi `package.json` workspace, `PROJECT_STATE.md`, dan `DESIGN.md` awal.