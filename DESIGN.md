# FlipFile · Panduan desain V1

**Janji utama:** “Ubah file harian, cepat dan tanpa upload.” Tagline utama bahasa Inggris: “Convert files fast. Stay offline.” Versi kasual: “Drop, flip, done.” Gunakan satu tagline per konteks, bukan ketiganya sekaligus.

Acuan visual: `design-reference/stitch_flipfile_ui_redesign/flipfile_design_system.md` (token, tipografi, spacing, radius, motion) serta `*/screen.png` untuk susunan desktop dan Android. Perilaku file mengikuti [TECH_SPEC.md](TECH_SPEC.md). Jangan mengorbankan aksesibilitas demi meniru ukuran contoh. Alat demo di referensi (baris “Kondisi: …”, tombol “Simulasi …”, data contoh, kotak warna pengganti thumbnail) tidak ditiru.

## 1. Alur tanpa menu bertingkat

**Beranda → pilih alat → pilih file → atur seperlunya → konversi → simpan atau bagikan.** Semua alat dapat ditemukan dari satu beranda. Tidak ada login, carousel, iklan, promosi V2, sidebar wajib, atau layar sambutan yang menghambat penggunaan.

```text
FlipFile                                      Diproses di perangkat  [tema]
Ubah file harian, cepat dan tanpa upload.

Gambar
[ Ubah Format ]  [ Kompres Gambar ]  [ Ubah Ukuran ]  [ Gambar ke PDF ]

PDF
[ Gabung PDF  ]  [ Pisah PDF      ]  [ Putar & Hapus ] [ PDF ke Gambar ]
```

**Batch bukan kartu kesembilan.** Pilih beberapa gambar pada alat yang sama untuk menampilkan jumlah file dan opsi penamaan. “Gambar ke PDF” membuat satu dokumen, bukan satu dokumen per foto. Pengguna yang menjatuhkan file di beranda desktop melihat alat yang sesuai; jangan memilih alat atau memulai konversi secara diam-diam. Jika kombinasi file tidak cocok, sebutkan file yang perlu dikeluarkan. **Beranda (fitur #2, S048):** zona seret + **Pilih file** di atas kategori. Setelah file masuk, Beranda menampilkan kotak **Saran alat** berisi nama file dan tombol alat sesuai jenis (gambar → Ubah Format/Kompres Gambar/Ubah Ukuran/Gambar ke PDF; PDF → PDF ke Gambar/Gabung PDF/Pisah PDF/Putar & Hapus). Menekan tombol saran membuka alat itu **dengan file yang tadi dipilih sudah terdaftar**; tidak ada konversi otomatis. Campuran gambar+PDF tidak diberi saran dan pesannya menyebut file yang perlu dikeluarkan; file tak didukung dilaporkan dengan nama file. Android memakai tombol **Pilih file** (tanpa seret).

### Desktop

- Konten beranda maksimal 1280 px, padding halaman 24 px, jarak vertikal 24 px. Empat kolom kartu alat pada lebar konten ≥ 960 px, dua kolom mulai 560 px, satu kolom di bawahnya. Jarak kartu 16 px. Utamakan semua kartu terlihat pada jendela normal, tetapi izinkan scroll pada zoom tinggi. Header berisi ikon aplikasi, judul `FlipFile`, tagline, badge teal **Diproses di perangkat** (teal dikhususkan hanya untuk badge ini), dan tombol ganti tema.
- Halaman alat: header berisi tombol `← Kembali`, judul alat, petunjuk, badge, dan tombol ganti tema. Tata letak dua kolom (7:5) setinggi jendela pada desktop (≥ 1024 px; `main` setinggi viewport, tanpa scroll halaman): **kolom kiri** (`data-testid="left-column"`, scroll sendiri) berisi area seret, pemberitahuan, daftar file (thumbnail + kontrol), dan grid halaman (bila ada). **Kolom kanan** (`right-column`, tinggi viewport) berisi, dari atas: **Pratinjau** (tinggi kotak mengikuti tinggi jendela, `clamp(140px, 28vh, 520px)`, gambar `object-fit: contain`), lalu **bagian tengah yang dapat di-scroll** berisi panel Opsi (plus teks bantuan/kontrol khusus alat), lalu **tombol aksi + progres/Batal** (menempel, tidak ikut scroll), lalu panel **Hasil** (ResultPanel, menempel di bawah, isi panjang dapat di-scroll sendiri `max-h-[36vh]`). Dengan begitu tombol aksi selalu terlihat tanpa scroll pada 1280×800 bahkan saat semua opsi Ubah Format terbuka; yang di-scroll hanya isi Opsi. Klik halaman di grid langsung mengganti Pratinjau tanpa menggeser posisi scroll. Di jendela sempit (< 1024 px) tata letak kembali satu kolom dengan urutan lama: area seret → daftar file → grid halaman → Pratinjau → Opsi → tombol aksi → Hasil (halaman menggulir biasa). Selalu sediakan **Pilih file** sebagai alternatif drag & drop. Klik halaman untuk memilihnya; thumbnail dan panel pratinjau mengikuti rotasi kerja, tanda hapus (`opacity-40` + teks "ditandai dihapus"), dan urutan hasil.
- Setelah penyimpanan berhasil, tampilkan **Buka folder** dan **Konversi lagi**. Jangan membuka folder otomatis. Tampilkan nama hasil, bukan path sensitif penuh.

### Android

- Ikuti safe area dan ukuran font sistem. Padding 16 dp, gap 12 dp, dua kolom bila tiap kartu bisa memuat label lengkap. Turun ke satu kolom pada layar kecil atau teks besar. Beranda tetap satu halaman yang bisa digulir. Header berisi ikon aplikasi, judul, tagline, badge, tombol ganti tema.
- Layar alat: tombol kembali, nama alat, kotak pemilih file, daftar file, **Pratinjau**, grid halaman, lalu opsi di dalam **bottom sheet** (semua kontrol opsi yang ada tetap lengkap, termasuk input, chip, validasi) dengan tombol aksi utama **menempel di bawah layar**. Sisakan ruang agar tombol tidak menutup konten, keyboard, atau navigasi sistem. Tombol Back dan tombol kembali di UI memiliki perilaku sama. Semua target sentuh minimal 44 dp. Saat keyboard terbuka di bottom sheet, pembungkus sheet diberi `paddingBottom` setinggi keyboard dan `maxHeight` sheet dihitung ulang (`min(jendela × 0.85, jendela − tinggi keyboard − 96)`) agar kolom input dan chip di atasnya tetap terlihat utuh.
- Di hasil, **Simpan** dan **Bagikan** tersedia saat file lokal siap. Untuk banyak hasil: **Simpan semua** dan aksi Bagikan per item. Jangan menganggap penerima atau aplikasi tertentu terpasang.

## 2. Sistem visual

**Ikon aplikasi:** dua lembar dokumen bertumpuk — lembar belakang biru sedikit miring ke kiri, lembar depan putih berisi tiga garis teks biru — di atas latar slate gelap (`#0F172A`) berbentuk squircle. Di sudut kanan bawah lembar depan ada segel lingkaran biru berisi dua panah putih melengkung yang membentuk lingkaran (simbol tukar/putar). Tanpa huruf atau teks; tanpa roda gigi. Versi Android (`mobile/assets/icon.png` 1024×1024, `adaptive-icon.png`) dan desktop (`desktop/resources/icon.png` 512×512, `icon.ico`) memakai desain yang sama (sumber `scripts/make-icon.mjs`). Sederhanakan detail pada 16×16; tinjau hingga 512×512 serta dalam mask ikon adaptif Android. Gunakan ikon garis Lucide (disalin inline sebagai SVG lokal, ISC) yang konsisten untuk alat dan kontrol; label teks tetap terlihat.

**Tema:** mode gelap adalah tampilan utama menurut design system, tetapi aplikasi **mengikuti tema sistem saat dibuka** (`prefers-color-scheme` / `useColorScheme`). Tombol ganti tema (matahari/bulan) di header Beranda dan layar alat memungkinkan pengguna memilih terang/gelap; pilihan disimpan lokal (`localStorage` di desktop, preferensi aplikasi di Android). Bila belum ada pilihan, tema mengikuti perubahan sistem. Jangan mereset pekerjaan saat tema berubah. Satu sumber token: `desktop/src/renderer/src/styles.css` memetakan token ke variabel CSS + `@theme inline` Tailwind; Android memakai `mobile/src/theme.ts` dengan nama token yang sama.

| Token | Gelap (utama) | Terang | Penggunaan |
|---|---|---|---|
| `primary` | `#60A5FA` | `#004AC6` | Teks/ikon aksen, fokus |
| `on-primary` | `#081C3E` | `#FFFFFF` | Teks di atas `primary` |
| `primary-container` | `#2563EB` | `#2563EB` | Latar tombol utama, tab aktif |
| `on-primary-container` | `#FFFFFF` | `#FFFFFF` | Teks tombol utama |
| `secondary` / `on-secondary` | `#94A3B8` / `#0F172A` | `#475569` / `#FFFFFF` | Aksen sekunder |
| `secondary-container` / `on-secondary-container` | `#1E2945` / `#E2E8F0` | `#E2E8F0` / `#1E293B` | Kontrol sekunder |
| `surface` | `#0B1120` | `#F8FAFC` | Latar layar |
| `surface-dim` | `#070B14` | `#E2E8F0` | Latar paling gelap |
| `surface-bright` | `#1E2945` | `#FFFFFF` | Permukaan terang |
| `surface-container-lowest` | `#070B14` | `#FFFFFF` | Input, kolom teks |
| `surface-container-low` | `#111A2E` | `#F1F5F9` | Kartu, panel |
| `surface-container` | `#162038` | `#E9EFF6` | Kontrol, chip tidak aktif |
| `surface-container-high` | `#1E2945` | `#E2E8F0` | Kotak ikon, kontrol aktif |
| `surface-container-highest` | `#263456` | `#CBD5E1` | Batas paling tegas pada permukaan |
| `on-surface` | `#F1F5F9` | `#0F172A` | Judul dan isi |
| `on-surface-variant` | `#94A3B8` | `#475569` | Keterangan, ukuran |
| `outline` | `#64748B` | `#64748B` | Batas input penting, ikon |
| `outline-variant` | `#263456` | `#CBD5E1` | Garis tepi kartu/panel 1 px |
| `error` / `on-error` | `#F87171` / `#450A0A` | `#BA1A1A` / `#FFFFFF` | Pesan galat, aksi hapus |
| `error-container` / `on-error-container` | `#7F1D1D` / `#FEE2E2` | `#FEE2E2` / `#991B1B` | Latar pesan galat, tombol Hapus |
| `device-badge` / `on-device-badge` | `#2DD4BF` / `#042F2E` | `#0F766E` / `#FFFFFF` | **Khusus** badge “Diproses di perangkat” |
| `device-badge-container` / `on-device-badge-container` | `#0D2B30` / `#5EEAD4` | `#CCFBF1` / `#115E59` | Latar dan teks badge privasi |
| `success` / `on-success` | `#4ADE80` / `#052E16` | `#15803D` / `#FFFFFF` | Status berhasil, simpan |
| `success-container` / `on-success-container` | `#14532D` / `#DCFCE7` | `#DCFCE7` / `#14532D` | Latar pesan berhasil |

Kontras yang sudah dihitung (WCAG 2.1): `on-surface` pada `surface` 17,2:1 (gelap) / 17,1:1 (terang); `on-surface-variant` pada `surface-container-low` 6,8:1 / 6,9:1; `on-primary-container` pada `primary-container` 5,2:1 keduanya; `on-device-badge-container` pada `device-badge-container` 10,1:1 / 6,7:1; `on-error-container` pada `error-container` 8,2:1 / 6,8:1; `error` pada `surface-container-low` 6,3:1 / 5,9:1. Merah dipakai eksklusif untuk hapus dan galat, teal eksklusif untuk badge privasi. Target minimum teks biasa 4,5:1, teks besar dan komponen penting 3:1. Uji juga keadaan hover, fokus, dan aktif.

- **Tipografi:** **Plus Jakarta Sans** (variabel, dibundel lokal di `desktop/src/renderer/src/assets/fonts/`) untuk seluruh judul dan isi; **Source Code Pro** 500 untuk ukuran file, resolusi, skala, dan kode warna hex. Di Android font yang sama dibundel lokal di `mobile/assets/fonts/` (Plus Jakarta Sans 4 bobot + Source Code Pro Medium, subset TTF) dan dimuat lewat config plugin `mobile/plugins/with-fonts.js` — **tanpa** `expo-font`/paket npm baru. Ikon di Android memakai font ikon lokal `LucideIcons.ttf` (subset Lucide, ISC) lewat `mobile/src/Icon.tsx`. Skala: `display-lg` 36/44 700, `display-lg-mobile` 28/36 700, `headline-lg` 24/32 700, `headline-md` 20/28 600, `title-lg` 18/24 600, `title-md` 16/22 600, `body-lg` 15/22 400, `body-md` 14/20 400, `label-lg` 14/20 600, `label-md` 12/16 600, `label-sm` 12/16 500, `mono-sm` 12/16 500 (Source Code Pro). Hormati pengaturan skala teks pengguna di Android. Bila font belum tersedia, fallback sistem lokal (`system-ui`/`monospace`).
- **Ruang:** grid 8 px dengan langkah mikro 4 px — 4, 8, 16, 24, 32, 40 px; margin halaman 24 px desktop, 16 px Android; jarak kartu 16 px. Radius: kontrol kecil/chip 8 px, kartu/panel/area seret/tombol utama 12 px, kartu besar 16 px, lencana penuh (9999 px). Gunakan lapisan tonal datar (`surface` → `surface-container-low` → `surface-container`) dan garis tepi tipis 1 px (`outline-variant`); hindari gradasi, bayangan berat, atau *backdrop-blur*.
- **Motion:** perubahan status/hover/fokus 120 ms `ease-out`; permukaan masuk 200 ms `cubic-bezier(0.2, 0, 0, 1)`; keluar 150 ms `cubic-bezier(0.3, 0, 1, 1)`. Jangan menggeser tata letak saat hover/tekan; gunakan perubahan garis atau latar. Hormati `prefers-reduced-motion`.
- **Akses:** sasaran sentuh minimal 48 × 48 dp di Android dan per design system minimal 44 px untuk kontrol utama/chip/input di mobile; kontrol desktop minimal 40 px tinggi (kontrol padat grid halaman 36 px mengikuti referensi). Fokus keyboard terlihat dengan garis 2 px berjarak 2 px (`focus-visible`). Gunakan ikon dan teks, bukan warna saja.

## 3. Komponen dan perilaku

| Komponen | Isi dan interaksi |
|---|---|
| `ToolCard` | Kotak ikon garis, ikon chevron, judul, satu deskripsi singkat, teks `Buka alat`. Seluruh kartu satu target, dapat diaktifkan dengan Enter/Spasi. |
| `Preview` | Di kolom kanan desktop (di atas Opsi), tinggi kotak mengikuti jendela; di jendela sempit tetap setelah grid halaman. Isi: judul `Pratinjau`, caption halaman/rotasi, kotak pratinjau `object-fit: contain`, pesan kosong/memuat/galat, peringatan halaman ditandai dihapus. |
| `ThemeToggle` | Tombol ikon 44 px (matahari di tema gelap, bulan di tema terang) di header Beranda dan layar alat; menyimpan pilihan tema lokal. |
| `FilePicker` / `DropZone` | Area seret garis putus-putus dengan teks diterima/ditolak, tombol `Pilih file`. Batal tidak menghapus daftar. Di Beranda desktop menerima gambar + PDF sekaligus (kanal `flipfile:pick-any`), lalu memunculkan kotak saran alat. |
| `FileRow` | Nomor urut, thumbnail gambar (atau ikon berkas untuk PDF), nama dengan ekstensi tetap terlihat, ukuran, status, hapus dari daftar, dan kontrol urutan untuk alat yang urutannya menentukan hasil — Gambar ke PDF dan Gabung PDF. Desktop: pegangan seret (`grip-vertical`) di kiri baris + tombol naik/turun; baris tujuan disorot saat seret dan baris yang diseret diredupkan. Android: pegangan 6 titik (PanResponder bawaan) + tombol Naik/Turun; `ScrollView` dinonaktifkan sementara saat menyeret. Tombol naik/turun tetap jadi jalur alternatif tanpa menyeret; teks petunjuk "Seret pegangan atau gunakan panah untuk mengubah urutan." muncul saat ada > 1 file. Sediakan akses ke nama lengkap untuk pembaca layar. |
| `PageGrid` | Nomor halaman asli dan penanda file sumber. Thumbnail tiap halaman (dirender lokal, mengikuti rotasi dan tanda hapus), panel pratinjau menampilkan halaman terpilih. Pindah naik/turun dan Tukar. Umumkan posisi baru. Rotasi terlihat sebelum simpan. |
| `OptionsPanel` | Hanya opsi relevan. Validasi di sebelah kolom, berikan contoh perbaikan. Opsi batch terlihat hanya saat perlu. Di Android semua kontrol opsi sama lengkap di dalam bottom sheet. |
| `JobProgress` | Teks “Memproses 2 dari 5” bila diketahui; indikator tak tentu bila belum. Cegah submit ganda. Sediakan Batal dan jelaskan hasil yang telah disimpan tetap ada. |
| `ResultPanel` | Bedakan “Siap disimpan” dari “Tersimpan”. Tampilkan ukuran awal → hasil, jumlah item sukses/gagal, dan tindakan berikutnya. Bila hasil lebih besar, tampilkan apa adanya. |

### Opsi awal per kartu

| Kartu | Opsi yang tampil | Tombol utama |
|---|---|---|
| Ubah Format | PNG/JPEG/WebP; jika JPEG dan ada alfa, tampilkan latar putih yang bisa diubah. **Urutan file** bisa diubah (seret pegangan / panah) dan urutan itu menentukan penomoran **Nama otomatis** (`hasil_1`, `hasil_2`, …); tombol **Putar** per file (0/90/180/270) ikut ke file hasil dan pratinjau. | Ubah format |
| Kompres Gambar | Kualitas 85 untuk JPEG/WebP atau Target ukuran dengan KB/MB. PNG: hanya opsi yang benar-benar didukung. | Kompres |
| Ubah Ukuran | 50%, 75%, 1080p atau piksel kustom. Kunci rasio aktif. Tampilkan dimensi hasil. | Ubah ukuran |
| Gambar ke PDF | Urutan foto (naik/turun per item, urutan daftar = urutan halaman hasil), putar `⟳ 90°` per foto dengan label `Diputar N°` (akumulatif 0/90/180/270, bertahan saat urutan berubah), pratinjau ikut berputar, jumlah halaman. **Ukuran halaman** Sesuai Gambar/A4/Letter dan **orientasi** Otomatis/Potret/Lanskap; default **Sesuai Gambar + Otomatis** = perilaku lama (1 px = 1 pt), A4/Letter memuat gambar tanpa memotong. **WebP diterima langsung** dan ditranscode lokal ke PNG sebelum ditanam ke PDF (alfanya dipertahankan); pengguna tidak perlu mengubah format dulu. | Buat PDF |
| Gabung PDF | Minimal dua PDF; susun **urutan file** (naik/turun) maupun urutan halaman. | Gabungkan |
| Pisah PDF | Ekstrak ke satu PDF atau satu file per halaman. “Semua halaman” atau rentang seperti `1-3, 5`. | Pisahkan |
| Putar & Hapus | Pilih halaman, putar, tandai hapus dan urungkan. Minimal satu halaman tersisa. | Terapkan perubahan |
| PDF ke Gambar | Semua halaman atau rentang; PNG/JPEG; skala 1×/2×/3×; **putar per halaman** lewat tombol Putar di grid (0/90/180/270 — thumbnail, pratinjau, dan file hasil ikut berputar; nama file tetap `halaman_N`). Tampilkan jumlah file yang akan dibuat. | Ekspor gambar |

Fitur referensi yang **sudah disetujui dan diimplementasikan** (S046–S050): konversi WebP otomatis di Gambar ke PDF (#7), seret file di Beranda + saran alat otomatis (#2), seret untuk ubah urutan file (#4), urutan & putar di Ubah Format (#5), putar per halaman PDF ke Gambar (#8). Yang masih ditunda: tidak ada lagi dari daftar fitur referensi; Ukuran Halaman & Orientasi (#6) selesai di S051. Label yang ada dipertahankan seperti sekarang.

## 4. Keadaan layar dan teks pemulihan

- **Kosong:** “Pilih gambar PNG, JPEG, atau WebP.” Tombol proses belum aktif; jelaskan prasyarat yang kurang.
- **Siap:** perlihatkan jumlah file dan ringkasan opsi. Jangan menyimpan atau membagikan otomatis.
- **Sedang berjalan:** kunci opsi, bukan navigasi aksesibilitas. Jika keluar akan membuang pekerjaan, minta konfirmasi. Pembatalan biasa bukan error.
- **Sebagian berhasil:** “2 file siap disimpan. 1 file tidak dapat dibaca.” Beri pilihan **Simpan yang berhasil** dan **Ulangi yang gagal**.
- **Bagikan:** “Aplikasi yang Anda pilih dapat mengirim file melalui internet.” Jangan mengklaim “Terkirim” hanya karena lembar sistem dibuka.

| Kondisi | Pesan dan tindakan |
|---|---|
| `BAD_RANGE` | “Rentang tidak valid. Gunakan nomor halaman yang tersedia, misalnya 1-3, 5.” Sesuaikan contoh dengan jumlah halaman aktual. |
| `PDF_LOCKED` | “PDF ini terkunci. Pilih salinan tanpa kata sandi.” → Pilih file lain |
| `CORRUPT` / `UNSUPPORTED` | “File tidak dapat dibaca.” atau “Format ini belum didukung.” → Ganti file |
| `TARGET_UNMET` | “Ukuran target belum tercapai. Coba naikkan batas atau perkecil dimensi.” → Ubah opsi |
| `NO_ACCESS` / `NO_SPACE` | “Folder tidak bisa ditulis.” atau “Ruang penyimpanan tidak cukup.” → Pilih lokasi lain |
| `LIMIT` / `RENDER_FAILED` | “Coba proses lebih sedikit halaman atau file.” → Ubah pilihan |
| `SAVE_FAILED` / `SHARE_UNAVAILABLE` | “Hasil masih tersedia di aplikasi.” → Coba simpan lagi, bila hasil memang masih tersedia |

## 5. Pemeriksaan sebelum rilis

- [ ] Uji jendela sempit, zoom desktop 200%, Android potret/lanskap dan font besar. Nama panjang tidak menutupi tombol atau ekstensi.
- [ ] Selesaikan alur tanpa mouse, termasuk reorder, error rentang, dialog batal, dan pemulihan fokus. **TalkBack di-drop** (D-018, S023): cukup alur tanpa mouse; kode aksesibilitas yang ada dibiarkan.
- [ ] Beralih tema di tengah pekerjaan tanpa kehilangan file, opsi atau progres. Periksa kontras kedua tema (WCAG AA) dan simpan pilihan tema.
- [ ] Verifikasi thumbnail, nomor halaman sumber, rasio foto, ukuran hasil lebih besar dan kegagalan sebagian.
- [ ] Uji tanpa internet. Pastikan ikon, font dan pratinjau tetap tampil; tidak ada klaim tersimpan/terkirim sebelum waktunya.
- [ ] Desktop 1280×800: Pratinjau di kolom kanan di atas Opsi, tinggi mengikuti jendela; tombol aksi + progres + Hasil menempel terlihat tanpa scroll, hanya isi Opsi yang di-scroll; jendela sempit (< 1024 px) tetap satu kolom dengan urutan lama. Android 390×844: bottom sheet Opsi lengkap dan tombol aksi menempel; target sentuh ≥ 44 px; skala PDF ke Gambar 1×/2×/3× = 72/144/216 dpi (default 1× = 1 px/poin); saat keyboard terbuka, kolom input dan chip tetap terlihat penuh.
