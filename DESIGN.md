# FlipFile · Panduan desain V1

**Janji utama:** “Ubah file harian, cepat dan tanpa upload.” Tagline utama bahasa Inggris: “Convert files fast. Stay offline.” Versi kasual: “Drop, flip, done.” Gunakan satu tagline per konteks, bukan ketiganya sekaligus.

Acuan: *Blueprint FlipFile V1* §1–2. Nilai ukuran, tata letak, teks Indonesia dan token turunan di bawah adalah default desain. Perilaku file mengikuti [TECH_SPEC.md](TECH_SPEC.md). Jangan mengorbankan aksesibilitas demi meniru ukuran contoh.

## 1. Alur tanpa menu bertingkat

**Beranda → pilih alat → pilih file → atur seperlunya → konversi → simpan atau bagikan.** Semua alat dapat ditemukan dari satu beranda. Tidak ada login, carousel, iklan, promosi V2, sidebar wajib, atau layar sambutan yang menghambat penggunaan.

```text
FlipFile                                      Diproses di perangkat
Ubah file harian, cepat dan tanpa upload.

Gambar
[ Ubah Format ]  [ Kompres Gambar ]  [ Ubah Ukuran ]  [ Gambar ke PDF ]

PDF
[ Gabung PDF  ]  [ Pisah PDF      ]  [ Putar & Hapus ] [ PDF ke Gambar ]
```

**Batch bukan kartu kesembilan.** Pilih beberapa gambar pada alat yang sama untuk menampilkan jumlah file dan opsi penamaan. “Gambar ke PDF” membuat satu dokumen, bukan satu dokumen per foto. Pengguna yang menjatuhkan file di beranda desktop melihat alat yang sesuai; jangan memilih alat atau memulai konversi secara diam-diam. Jika kombinasi file tidak cocok, sebutkan file yang perlu dikeluarkan.

### Desktop

- Konten beranda maksimal 1120 px, padding 32 px. Empat kolom bila lebar konten ≥ 960 px, dua kolom mulai 560 px, satu kolom di bawahnya. Jarak kartu 16 px. Utamakan semua kartu terlihat pada jendela normal, tetapi izinkan scroll pada zoom tinggi.
- Halaman alat: judul dan tombol Kembali di atas. Sebelah kiri area drop, daftar file atau grid halaman berisi thumbnail tiap halaman (150 px) beserta panel **Pratinjau** halaman terpilih (360 px). Sebelah kanan opsi serta tombol aksi. Pada lebar konten kurang dari 800 px, tumpuk panel. Selalu sediakan **Pilih file** sebagai alternatif drag & drop. Klik halaman untuk memilihnya; thumbnail dan panel pratinjau mengikuti rotasi kerja, tanda hapus (`opacity-40` + teks "ditandai dihapus"), dan urutan hasil.
- Setelah penyimpanan berhasil, tampilkan **Buka folder** dan **Konversi lagi**. Jangan membuka folder otomatis. Tampilkan nama hasil, bukan path sensitif penuh.

### Android

- Ikuti safe area dan ukuran font sistem. Padding 16 dp, gap 12 dp, dua kolom bila tiap kartu bisa memuat label lengkap. Turun ke satu kolom pada layar kecil atau teks besar. Beranda tetap satu halaman yang bisa digulir.
- Layar alat: tombol kembali, nama alat, file, opsi, lalu tombol utama di bawah. Sisakan ruang agar tombol tidak menutup konten, keyboard atau navigasi sistem. Tombol Back dan tombol kembali di UI memiliki perilaku sama.
- Di hasil, **Simpan** dan **Bagikan** tersedia saat file lokal siap. Untuk banyak hasil: **Simpan semua** dan aksi Bagikan per item. Jangan menganggap penerima atau aplikasi tertentu terpasang.

## 2. Sistem visual

**Ikon aplikasi:** dua lembar dokumen bertumpuk — lembar belakang biru sedikit miring ke kiri, lembar depan putih berisi tiga garis teks biru — di atas latar slate gelap (`#0F172A`) berbentuk squircle. Di sudut kanan bawah lembar depan ada segel lingkaran biru berisi dua panah putih melengkung yang membentuk lingkaran (simbol tukar/putar). Tanpa huruf atau teks; tanpa roda gigi. Versi Android (`mobile/assets/icon.png` 1024×1024, `adaptive-icon.png`) dan desktop (`desktop/resources/icon.png` 512×512, `icon.ico`) memakai desain yang sama (sumber `scripts/make-icon.mjs`). Sederhanakan detail pada 16×16; tinjau hingga 512×512 serta dalam mask ikon adaptif Android. Gunakan ikon garis konsisten untuk alat; label teks tetap terlihat.

Ikuti tema sistem sejak aplikasi dibuka dan ketika sistem beralih tema. Jangan mereset pekerjaan saat tema berubah. Nama token sama di Tailwind dan React Native; nilai dapat dipetakan ke implementasi masing-masing.

| Token | Gelap | Terang | Penggunaan |
|---|---|---|---|
| `canvas` | `#0F172A` | `#F8FAFC` | Latar layar |
| `surface` | `#1E293B` | `#FFFFFF` | Kartu, panel, dialog |
| `text` | `#F8FAFC` | `#0F172A` | Judul dan isi |
| `muted` | `#CBD5E1` | `#475569` | Keterangan, ukuran |
| `brand` | `#3B82F6` | `#3B82F6` | Identitas, ikon dekoratif |
| `primary` | `#3B82F6` | `#1D4ED8` | Latar tombol utama |
| `onPrimary` | `#0F172A` | `#FFFFFF` | Teks tombol utama |
| `focus` | `#60A5FA` | `#1D4ED8` | Fokus keyboard, tautan |
| `outline` | `#94A3B8` | `#64748B` | Batas input penting |
| `success` | `#14B8A6` | `#0F766E` | Ikon centang dan status |
| `danger` | `#FCA5A5` | `#B91C1C` | Pesan gagal atau hapus |

Jangan memakai teks putih kecil di atas `#3B82F6`: kontrasnya sekitar 3,68:1. Pasangan tombol di tabel memberi sekitar 4,85:1 pada tema gelap dan 6,70:1 pada tema terang. Target minimum teks biasa 4,5:1, teks besar dan komponen penting 3:1. Uji juga keadaan hover, fokus dan aktif.

- **Tipografi:** font sistem lokal (Segoe UI di Windows, Roboto/sistem di Android). Judul layar 28/34 semibold, bagian 20/26 semibold, judul kartu 16/22 semibold, isi 16/24, keterangan 14/20. Angka adalah ukuran/tinggi baris dalam px desktop atau sp Android; hormati skala teks pengguna.
- **Ruang:** skala 4, 8, 12, 16, 24, 32. Radius kartu 16, kontrol 12, thumbnail 8. Satu aksi utama menonjol per kondisi. Gunakan perubahan garis atau latar untuk hover/tekan, bukan pergeseran layout.
- **Akses:** sasaran sentuh minimal 48 × 48 dp di Android; kontrol desktop minimal 40 px tinggi. Fokus keyboard terlihat dengan garis 2 px berjarak 2 px. Gunakan ikon dan teks, bukan warna saja. Hormati pengaturan pengurangan gerak.

## 3. Komponen dan perilaku

| Komponen | Isi dan interaksi |
|---|---|
| `ToolCard` | Ikon, judul, satu deskripsi singkat. Seluruh kartu satu target, dapat diaktifkan dengan Enter/Spasi. |
| `FilePicker` | Jenis yang didukung dan apakah boleh jamak. Saat drag masuk, tampilkan teks diterima/ditolak. Batal tidak menghapus daftar. |
| `FileRow` | Thumbnail, nama dengan ekstensi tetap terlihat, ukuran, status, hapus dari daftar, dan kontrol urutan (naik/turun) untuk alat yang urutannya menentukan hasil — Gambar ke PDF dan Gabung PDF. Sediakan akses ke nama lengkap untuk pembaca layar. |
| `PageGrid` | Nomor halaman asli dan penanda file sumber. Thumbnail tiap halaman (dirender lokal, mengikuti rotasi dan tanda hapus), panel pratinjau menampilkan halaman terpilih. Seret untuk menyusun, juga ada Pindah naik/turun. Umumkan posisi baru. Rotasi terlihat sebelum simpan. |
| `OptionsPanel` | Hanya opsi relevan. Validasi di sebelah kolom, berikan contoh perbaikan. Opsi batch terlihat hanya saat perlu. |
| `JobProgress` | Teks “Memproses 2 dari 5” bila diketahui; indikator tak tentu bila belum. Cegah submit ganda. Sediakan Batal dan jelaskan hasil yang telah disimpan tetap ada. |
| `ResultPanel` | Bedakan “Siap disimpan” dari “Tersimpan”. Tampilkan ukuran awal → hasil, jumlah item sukses/gagal, dan tindakan berikutnya. Bila hasil lebih besar, tampilkan apa adanya. |

### Opsi awal per kartu

| Kartu | Opsi yang tampil | Tombol utama |
|---|---|---|
| Ubah Format | PNG/JPEG/WebP; jika JPEG dan ada alfa, tampilkan latar putih yang bisa diubah. | Ubah format |
| Kompres Gambar | Kualitas 85 untuk JPEG/WebP atau Target ukuran dengan KB/MB. PNG: hanya opsi yang benar-benar didukung. | Kompres |
| Ubah Ukuran | 50%, 75%, 1080p atau piksel kustom. Kunci rasio aktif. Tampilkan dimensi hasil. | Ubah ukuran |
| Gambar ke PDF | Urutan foto (naik/turun per item, urutan daftar = urutan halaman hasil), putar `⟳ 90°` per foto dengan label `Diputar N°` (akumulatif 0/90/180/270, bertahan saat urutan berubah), pratinjau ikut berputar, jumlah halaman. | Buat PDF |
| Gabung PDF | Minimal dua PDF; susun **urutan file** (naik/turun) maupun urutan halaman. | Gabungkan |
| Pisah PDF | Ekstrak ke satu PDF atau satu file per halaman. “Semua halaman” atau rentang seperti `1-3, 5`. | Ekstrak / Pisahkan |
| Putar & Hapus | Pilih halaman, putar, tandai hapus dan urungkan. Minimal satu halaman tersisa. | Terapkan perubahan |
| PDF ke Gambar | Semua halaman atau rentang; PNG/JPEG. Tampilkan jumlah file yang akan dibuat. | Ekspor gambar |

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
- [ ] Selesaikan alur tanpa mouse dan dengan TalkBack, termasuk reorder, error rentang, dialog batal, dan pemulihan fokus. **TalkBack di-drop** (D-018, S023): cukup alur tanpa mouse; kode aksesibilitas yang ada dibiarkan.
- [ ] Beralih tema di tengah pekerjaan tanpa kehilangan file, opsi atau progres. Periksa kontras kedua tema.
- [ ] Verifikasi thumbnail, nomor halaman sumber, rasio foto, ukuran hasil lebih besar dan kegagalan sebagian.
- [ ] Uji tanpa internet. Pastikan ikon, font dan pratinjau tetap tampil; tidak ada klaim tersimpan/terkirim sebelum waktunya.
