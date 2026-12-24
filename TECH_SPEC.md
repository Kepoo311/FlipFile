# FlipFile · Spesifikasi teknis V1

Status: **rancangan implementasi**, bukan daftar fitur yang sudah berjalan. Acuan: *Blueprint FlipFile V1* §1–5. Lihat [plan.md](plan.md) untuk urutan kerja dan [PROJECT_STATE.md](PROJECT_STATE.md) untuk bukti aktual.

## 1. Keputusan dan asumsi

**Tetap dari blueprint:** `flipfile`, ID Android dan Electron `app.flipfile.converter`, TypeScript tanpa Rust, Windows sebagai desktop pertama, Android via Expo, pemrosesan lokal tanpa backend. `pdf-lib` hanya di shared. V1 tidak mengonversi DOCX dan tidak mengompresi PDF tingkat lanjut.

**Default rancangan, bukan keputusan eksplisit pemilik:** npm workspaces untuk proyek baru, TypeScript strict, antarmuka Indonesia, kualitas awal 85, kebijakan urutan halaman dan nama di bawah. Bila repo sudah memakai pnpm, pertahankan dan dokumentasikan padanan perintah. Jangan mencampur lockfile. Versi Node, Electron, Expo SDK, batas memori dan engine raster Android harus dipilih berdasarkan uji, bukan diasumsikan tersedia.

## 2. Struktur dan batas tanggung jawab

```text
flipfile/
├── package.json                     # private, workspaces: shared, desktop, mobile
├── package-lock.json                # bila npm dipakai
├── shared/src/                      # @flipfile/shared
│   ├── index.ts                     # API publik
│   ├── types/                       # tipe data, opsi, hasil, kontrak adapter
│   ├── pdf/                         # pdf-lib, operasi halaman, imagesToPdf
│   └── utils/                       # formatBytes, renameBatch, rentang, validasi
├── desktop/src/                     # @flipfile/desktop
│   ├── main/                        # dialog, fs, registry file, sharp, pekerjaan
│   ├── preload/                     # contextBridge dengan metode terbatas
│   └── renderer/                    # React, Vite, Tailwind, Canvas, pdfjs-dist
└── mobile/src/                      # @flipfile/mobile
    ├── screens/                     # React Native: beranda, alat, hasil
    └── services/                    # picker, cache, gambar, raster, simpan, share
```

Kedua aplikasi bergantung pada `@flipfile/shared` melalui ekspor publik. Core tidak mengakses disk, DOM, `Buffer`, URI, React, Expo atau Electron. Gunakan `Uint8Array` untuk operasi PDF. Gunakan ID sementara untuk merujuk file pada UI; lokasi asli hanya diketahui adapter pemilik. Jangan membawa seluruh batch dalam memori sekaligus.

### Kontrak skrip root yang harus dibuat pada Fase 0

| Perintah npm | Hasil yang diwajibkan |
|---|---|
| `npm install` | Instalasi awal dan pembuatan satu lockfile di root. |
| `npm ci` | Instalasi ulang dari lockfile dalam salinan kerja bersih, setelah lockfile dibuat. |
| `npm run lint` | Periksa kode dan larangan impor antarlapisan. |
| `npm run typecheck` | Periksa ketiga workspace tanpa menghasilkan artefak distribusi. |
| `npm test` | Jalankan tes nyata secara noninteraktif, gagal bila ada kegagalan. |
| `npm run dev:desktop` | Jalankan Electron beserta renderer lokal. |
| `npm run dev:android` | Jalankan alur pengembangan Android yang didokumentasikan beserta prasyaratnya. |

Tambahkan `npm run build:desktop` pada F2.4 dan `npm run build:android` pada F3.4 untuk paket yang dapat dijalankan tanpa dev server. Catat langkah build lokal, OS, SDK, dan target arsitektur di README. Instalasi dependensi saat pengembangan berbeda dari kebutuhan jaringan saat aplikasi digunakan.

## 3. Kontrak inti

Sketsa tipe untuk menyamakan perilaku, bukan implementasi runtime. Validasi kembali semua nilai dari UI, IPC, dan picker; tipe TypeScript saja tidak memvalidasi data masuk.

```ts
type ImageFormat = 'png' | 'jpeg' | 'webp';
type FileItem = {
  id: string; name: string; kind: ImageFormat | 'pdf'; sizeBytes: number;
};
type PageRef = { fileId: string; page: number }; // berbasis 1 di kontrak publik
type Resize =
  | { mode: 'percent'; value: 50 | 75 }
  | { mode: '1080p' }
  | { mode: 'custom'; width: number; height: number; lockRatio: boolean };
type Compression =
  | { mode: 'quality'; quality: number }
  | { mode: 'target'; maxBytes: number };
type ImageOptions = {
  format: ImageFormat; background?: string;
  resize?: Resize; compression?: Compression;
};
type Output = { id: string; name: string; sizeBytes: number; mime: string };
type PdfImageRotation = 0 | 90 | 180 | 270;
type ErrorCode = 'UNSUPPORTED' | 'INVALID_INPUT' | 'BAD_RANGE' | 'PDF_LOCKED'
  | 'CORRUPT' | 'TARGET_UNMET' | 'LIMIT' | 'NO_ACCESS' | 'NO_SPACE'
  | 'SAVE_FAILED' | 'RENDER_FAILED' | 'SHARE_UNAVAILABLE' | 'INTERNAL';
type Result<T> = { ok: true; value: T } | { ok: false; code: ErrorCode };
interface ImageAdapter {
  convert(id: string, options: ImageOptions): Promise<Result<Output>>;
}
interface PdfRasterAdapter {
  render(ref: PageRef, format: 'png' | 'jpeg'): Promise<Result<Output>>;
}
```

`Output` mengacu ke hasil lokal yang sudah selesai dibuat dan diperiksa, belum tentu disimpan permanen. Catat status simpan terpisah. Operasi core mengembalikan `Promise<Result<Uint8Array>>`, kecuali `splitPdf` yang dapat menghasilkan beberapa dokumen. Adapter mengelola alokasi, file temporer, pembatalan dan pembersihan. Petakan exception ke kode stabil di batas layanan; jangan tampilkan stack trace mentah.

## 4. Aturan konversi gambar

1. **Masukan:** PNG, JPEG (`.jpg`/`.jpeg`), WebP statis. Cocokkan jenis aktual dari signature dan decoder, bukan ekstensi saja. Tolak animasi yang tidak bisa dipertahankan dengan pesan jelas; jangan diam-diam membuang frame. Terapkan orientasi EXIF sebelum menghitung dimensi. Jangan menjanjikan penghapusan semua metadata tanpa uji.
2. **Format:** dukung semua arah antarformat. Pertahankan alfa untuk PNG/WebP. Untuk JPEG komposisikan piksel transparan di atas warna pilihan, default `#FFFFFF`, sebelum encoding. Uji tepi semitransparan. Jangan bergantung pada default encoder yang bisa berbeda antarplatform.
3. **Resize:** 50% dan 75% dihitung dari dimensi setelah orientasi. Bulatkan ke piksel terdekat, minimal 1 px. `1080p` berarti muat dalam 1920 × 1080 untuk lanskap atau 1080 × 1920 untuk potret, tanpa crop atau pembesaran. Kustom: sisi yang terakhir diubah menentukan sisi lain jika rasio dikunci; bila lepas kunci, kedua dimensi wajib valid. Tolak nol, pecahan pada kolom piksel, serta nilai di atas batas aman.
4. **Kompresi:** kualitas 1–100 untuk JPEG/WebP lossy, default 85. Adapter mengubah skala sesuai API. Untuk PNG gunakan optimasi lossless yang benar-benar didukung; jangan tampilkan slider lossy palsu. Jelaskan pilihan JPEG/WebP bila target butuh kompresi lossy. Jangan mengubah format, dimensi atau transparansi diam-diam.
5. **Target ukuran:** KB = 1.000 byte, MB = 1.000.000 byte. Terima desimal koma atau titik; bulatkan batas ke bawah ke byte positif. Untuk JPEG/WebP coba kualitas tinggi dan rendah lalu sempitkan rentang, maksimum 8 encoding per item dari sumber yang sama. Ukur byte aktual tiap kandidat; simpan kualitas tertinggi yang **teruji** memenuhi batas. Jangan menganggap ukuran selalu monoton. Untuk PNG ukur hasil optimasi yang tersedia. Jika tidak ada kandidat yang sesuai, kembalikan `TARGET_UNMET`, bukan sukses. Sarankan perubahan ukuran atau format yang dipilih pengguna.
6. **Batch:** proses berurutan secara default. Nomor mengikuti urutan pilihan mulai 1, bukan waktu selesai. `renameBatch` menghasilkan `hasil_1.jpg`, `hasil_2.jpg`, dst. Bersihkan nama dari pemisah path, karakter ilegal dan nama perangkat Windows. Konflik tanpa membedakan kapital: gunakan `hasil_1 (2).jpg`, lalu sufiks berikutnya. Pesan nama saat menulis agar konflik serentak tidak menimpa berkas. Ulang item gagal dengan nomor asal.
7. **Ukuran:** `formatBytes` memakai unit desimal yang sama dengan mode target; simpan nilai asli dalam byte. Tampilkan ukuran aktual walau hasil membesar. Bandingkan total input dengan total output untuk operasi gabung/pecah. Pada batch parsial, bandingkan hanya item berhasil dan sebutkan jumlah yang dikecualikan.

## 5. Aturan PDF

Semua pemilihan halaman terlihat sebagai nomor mulai **1**. `parsePageRange` menerima spasi, koma, angka atau rentang inklusif naik. Pertahankan urutan permintaan dan hilangkan duplikasi setelah kemunculan pertama. Contoh `3, 1-2, 3` → `3, 1, 2`. Tolak isian kosong, `0`, `5-2`, `1,,3`, desimal, dan angka di luar dokumen. Periksa batas sebelum mengekspansi rentang. Konversi ke indeks mulai 0 hanya di batas library yang memerlukannya.

| Operasi | Kontrak dan keluaran |
|---|---|
| `mergePdf(sources, order)` | Sedikitnya dua PDF. `sources` memetakan ID ke bytes. Susun daftar `PageRef` sesuai urutan file, lalu izinkan penyusunan ulang halaman lintas file. Validasi semua referensi dan sertakan tiap halaman sekali. Hasil satu PDF baru. |
| `splitPdf(source, mode, pages)` | `extract`: halaman terpilih menjadi satu PDF. `perPage`: satu PDF per halaman, default semua bila opsi “Semua halaman” dipilih. Gunakan nomor asli pada nama, misalnya `halaman_5.pdf`. |
| `rotateOrDeletePages(source, edits)` | Pilih nomor asli sebelum edit. Tambahkan rotasi 90°, 180° atau 270° pada rotasi yang sudah ada, normalisasi satu putaran. Penghapusan mengalahkan rotasi. Jangan izinkan hapus semua. |
| `imagesToPdf(images)` | Satu atau lebih gambar menjadi satu PDF, satu gambar per halaman sesuai urutan. Normalisasi WebP ke PNG/JPEG di adapter terlebih dulu. Pertahankan orientasi dan rasio; default halaman mengikuti dimensi gambar, 1 px = 1 pt, tanpa crop. **Revisi S009:** tiap input boleh membawa `rotation` 0/90/180/270 (default 0); rotasi diterapkan pada piksel gambar sebelum ditanam sehingga halaman memakai dimensi terputar (90°/270° menukar lebar dan tinggi). Nilai selain itu ditolak `INVALID_INPUT`. |
| `PdfRasterAdapter.render` | PDF → gambar bukan tugas `pdf-lib`. Render halaman sesuai pilihan dan rotasi, satu hasil PNG/JPEG per halaman. Default skala 1 piksel per poin PDF, latar putih. Pakai nama `halaman_5.png` untuk halaman asli 5. |

Buat dokumen baru; jangan memodifikasi sumber. Untuk PDF terenkripsi, kembalikan `PDF_LOCKED` dan minta salinan tanpa sandi. Jangan abaikan enkripsi. PDF tidak terbaca → `CORRUPT`. Tidak ada jaminan pelestarian tanda tangan digital, bookmark, formulir interaktif atau anotasi kompleks; beri peringatan saat relevan. Uji keluaran secara struktural dan visual, bukan dengan menyamakan bytes antar-encoder.

**Revisi S009 — pratinjau dan urutan.** PDF yang dipilih menampilkan thumbnail tiap halaman di grid halaman dan panel Pratinjau menampilkan halaman yang sedang dipilih; semuanya dirender lokal (engine raster platform yang sama dengan PDF → gambar) tanpa jaringan. Thumbnail harus mencerminkan keadaan kerja (rotasi, tanda hapus, urutan hasil) dan dibatasi jumlah render hidupnya dengan pelepasan canvas/objek halaman. Batas jumlah, dampak memori dan waktu render dicatat dari uji, bukan dikarang. Urutan dapat diubah untuk **daftar file** pada alat yang urutannya menentukan hasil (Gambar ke PDF, Gabung PDF, dan alat batch yang nomor hasilnya mengikuti urutan), bukan hanya halaman, dan harus dapat dipakai tanpa menyeret.

**Urutan daftar file pada Gabung PDF (S012).** Mengubah urutan file memindahkan **blok halaman** milik file itu tanpa mengubah urutan halaman di dalam blok, sehingga penyusunan halaman manual (seret, ↑/↓, Tukar) yang sudah dilakukan tetap dipertahankan. Dibangun dari `buildEntries(files, previous)` di `desktop/src/renderer/src/entries.ts` (modul polos, diuji `desktop/test/entries.test.ts`): entri lama dipertahankan beserta rotasi/tanda hapus, halaman baru ditambahkan di akhir blok file-nya, entri file yang dihapus dibuang, dan blok mengikuti urutan `files`. Payload IPC `flipfile:run-merge` tidak berubah (`{ fileIds, order }`) karena urutan hasil tetap ditentukan `order` hasil penyusunan di UI.

**Status implementasi revisi S009 (desktop, S010 — E-035–E-038).** Kontrak `imagesToPdf` berotasi sudah ada di `shared/src/pdf/images-to-pdf.ts` (`PdfImageRotation`, nilai lain → `INVALID_INPUT`, halaman 90°/270° memakai `[tinggi, lebar]`); payload IPC `flipfile:run-images-to-pdf` adalah `{ fileIds, rotations }` dengan `rotationFor` yang hanya meloloskan 90/180/270. Thumbnail PDF memakai `pdfjs-dist` lokal di renderer: satu dokumen di-cache per `fileId`, render diantrekan **per dokumen** (bukan global) dan `task.destroy()` ditunda sampai antrean selesai, canvas di-reset dan `page.cleanup()` dipanggil; thumbnail 150 px, panel Pratinjau 360 px. Urutan daftar file memakai helper modul polos `reorder.ts` (`moveItem`/`moveById`/`nextRotation`) sehingga rotasi bertahan saat urutan berubah. Paritas Android tetap F3.5.

## 6. Adapter platform

### Desktop

- Main mengelola dialog, `fs`, peta ID → file dan `sharp`. Gunakan operasi asinkron; pindahkan beban CPU berat ke worker lokal bila menghambat UI. Untuk drop gunakan mekanisme Electron yang didukung versi terpasang melalui preload, bukan properti path web nonstandar.
- Aktifkan `contextIsolation` dan sandbox; nonaktifkan `nodeIntegration` di renderer. Preload hanya mengekspos metode seperti `pickFiles`, `startJob`, `cancelJob`, `saveResult`, `revealResult`. Validasi pengirim, argumen, jenis file, kepemilikan ID dan tujuan simpan di main. Jangan mengekspos kanal IPC bebas atau path arbitrer.
- Gunakan `pdfjs-dist` dan Canvas dalam konteks renderer terisolasi, tanpa menjalankan skrip dokumen. Paketkan worker, font dan aset pendukung lokal. Lepas objek halaman, URL temporer, Canvas dan worker setelah selesai. Verifikasi pemuatan `sharp` pada distribusi Windows, bukan hanya saat development.

### Android

- `expo-document-picker` untuk pilihan tunggal/jamak; `expo-file-system` untuk akses URI, penyalinan lokal jika diperlukan, output sementara dan simpan permanen ke tujuan yang diizinkan pengguna. Jangan menganggap `content://` sebagai path. Jangan meminta izin seluruh penyimpanan. Bila file hanya di cloud, minta pengguna memilih salinan lokal.
- `expo-image-manipulator` untuk operasi yang didukung. Buktikan dukungan encode/decode WebP, orientasi dan warna latar JPEG pada versi terpilih. Jika perlu, komposisikan lebih dulu via Canvas lokal atau adapter native yang disetujui. Jangan menjanjikan dukungan hanya dari nama API.
- F3.1: bandingkan WebView terisolasi dengan aset PDF.js lokal dan Canvas/rasterizer native. Pilih berdasarkan hasil visual, dukungan build offline, waktu dan puncak memori. Cegah navigasi eksternal. Jika butuh modul native, sediakan development build; jangan mengandalkan Expo Go sebagai bukti rilis.
- Paritas revisi S009 (F3.5): thumbnail semua halaman + pratinjau halaman terpilih memakai engine raster Android hasil F3.1, rotasi per gambar pada Gambar ke PDF memakai kontrak `imagesToPdf` berotasi dari `shared`, dan pengurutan daftar file/halaman tersedia dengan sentuh dan TalkBack. Jangan menyalin logika urutan atau rotasi ke aplikasi Android.
- Paritas S012 (F3.5): **Gabung PDF** juga harus punya kontrol urutan daftar file di Android, bukan hanya urutan halaman. Pindahkan blok halaman per file dengan perilaku sama seperti `buildEntries` (halaman manual yang sudah disusun tetap dipertahankan, halaman baru masuk di akhir blok filenya), dengan tombol naik/turun yang dapat diakses TalkBack — jangan hanya mengandalkan seret.
- Gunakan `expo-sharing` untuk membagikan satu hasil yang dipilih melalui lembar sistem. Untuk banyak hasil sediakan simpan semua dan bagikan per item. Periksa ketersediaan berbagi. Jangan menghapus cache saat aplikasi penerima masih memerlukan file. Berbagi keluar bukan menerima file dari aplikasi lain; penerimaan intent masuk perlu keputusan terpisah.

## 7. Siklus pekerjaan dan keamanan data

`idle → selecting → ready → running → result → saving → saved`. Cabang: `cancelled`, `failed`, `partial`. Kembali dari dialog batal mempertahankan pilihan terakhir. Bekukan opsi selama pemrosesan; abaikan hasil terlambat dari pekerjaan yang dibatalkan. Jangan menampilkan persentase rekaan.

- Hitung jumlah item, ukuran, dimensi piksel dan halaman sebelum alokasi besar bila memungkinkan. Batasi jumlah pratinjau hidup; render per halaman. Tentukan batas nyata melalui uji memori F2–F4. `pdf-lib` dapat memuat dokumen utuh; jangan mengklaim streaming. Bila melampaui batas, hentikan dengan `LIMIT` dan sarankan kelompok lebih kecil.
- Tulis ke lokasi sementara milik aplikasi, validasi hasil, lalu salin/pindahkan secara aman ke tujuan baru. **Desktop (D-020):** hasil disimpan sebagai file di folder temp `flipfile-out-<hash userData>-<acak>` (nama ID acak, kuota 400 MB dicek sebelum menulis dan dikembalikan bila gagal); folder dibersihkan di `will-quit` dan sisa crash saat start; single-instance lock per userData — instance kedua keluar dan memfokuskan jendela pertama. Gunakan operasi eksklusif/atomik bila tersedia. Pada penyedia Android yang tidak mendukungnya, periksa hasil tulis sebelum status `saved`; jangan menghapus file yang bukan dibuat pekerjaan ini.
- Batal menghentikan antrean dan membersihkan keluaran sementara yang tidak dipakai; pertahankan hasil tersimpan. Item gagal independen tidak membatalkan item sukses. Gabung menjadi satu dokumen bersifat utuh: bila satu input gagal, jangan menghilangkannya diam-diam.
- Simpan hasil temporer saat dialog simpan gagal agar bisa dicoba lagi. Bersihkan sisa cache milik aplikasi saat aman, termasuk setelah crash. Jangan menyimpan riwayat file permanen tanpa kebutuhan. Tidak ada pengiriman otomatis, analitik, font jarak jauh atau pemeriksaan pembaruan yang membutuhkan jaringan saat runtime.

## 8. Matriks penerimaan

Gunakan fixture sintetis, bukan dokumen pengguna. Catat perintah/langkah, versi build, perangkat, hasil yang diamati dan status per skenario di state. C1–C4 berlaku untuk core; C5–C10 untuk setiap platform terkait.

| ID | Uji | Hasil yang harus terlihat |
|---|---|---|
| C1 | `1-3, 5` pada 5 halaman; `3,1-2,3`; `0`, `4-2`, `6` | Urutan 1,2,3,5 dan 3,1,2; tiga input terakhir ditolak. |
| C2 | Gabung A1,A2 dan B1 menjadi B1,A2,A1, lalu extract dan pecah | Urutan tepat berdasarkan isi halaman; jumlah, nama dan konten setiap hasil benar saat dibuka ulang. |
| C3 | Rotasi awal 90° ditambah 270°, hapus satu, lalu coba hapus semua; gambar ke PDF | Rotasi kembali 0°, hapus semua ditolak; jumlah, urutan, orientasi dan rasio halaman gambar terjaga. |
| C4 | PDF terkunci, PDF rusak, `formatBytes(0)`, nama konflik | Kode berbeda sesuai sebab; `0 B`; nama baru aman dan sumber tetap utuh. |
| C5 | Semua arah PNG/JPEG/WebP, transparansi, warna latar khusus dan foto berorientasi EXIF | Jenis file aktual, dimensi, orientasi dan warna latar sesuai opsi; bandingkan dengan toleransi untuk lossy. |
| C6 | Preset dan kustom dengan rasio aktif/nonaktif, kualitas, target layak dan mustahil | Dimensi benar. Target sukses tidak melebihi batas byte; kegagalan menawarkan tindakan lain. |
| C7 | Seluruh operasi PDF lewat UI; raster halaman 1 dan 3 ke PNG dan JPEG | Hasil dapat dibuka, halaman 2 tidak ikut, urutan dan rotasi sesuai; WebP → PDF lewat normalisasi lokal. |
| C8 | Pilih/batal, simpan, konflik, akses ditolak, ruang habis, buka folder atau bagikan | Tidak menimpa file; dapat mencoba kembali; “tersimpan” hanya sesudah tulis berhasil. |
| C9 | Batch valid–rusak–valid, batal, ulang item gagal, ganti tema, keyboard/TalkBack | Status tiap item akurat, nomor konsisten, hasil sukses aman dan kontrol dapat diakses. |
| C10 | Mulai paket tanpa jaringan dan tanpa dev server; pantau koneksi aplikasi saat proses; uji file besar dan cache | Aset lokal lengkap, tidak ada koneksi aplikasi yang diperlukan/dicoba; hasil valid atau batas jelas tanpa crash; cache dibersihkan saat aman. |
