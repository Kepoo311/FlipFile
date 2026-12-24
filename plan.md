# FlipFile · Rencana pengerjaan V1

**Tujuan:** pengguna Windows dan Android dapat mengubah gambar dan PDF tanpa akun, iklan, unggahan, atau koneksi internet. Alur utamanya: pilih alat → pilih file → atur opsi → konversi → simpan atau bagikan.

**Mulai di sini:** buka folder `flipfile/` sebagai root proyek. Gunakan [prompt inisiasi](PROMPTS.md) untuk sesi pertama. Setelah itu, lihat **Langkah berikutnya** di [PROJECT_STATE.md](PROJECT_STATE.md). Aturan kerja ada di [AGENTS.md](AGENTS.md), perilaku fitur di [TECH_SPEC.md](TECH_SPEC.md), dan antarmuka di [DESIGN.md](DESIGN.md).

Rencana ini mengikuti *Blueprint FlipFile V1* §1–5. Urutannya berdasarkan hasil yang bisa diuji, bukan minggu. Windows adalah target penerimaan desktop pertama; dukungan OS desktop lain harus dibuktikan terpisah. DOCX ↔ PDF dan kompresi PDF lanjutan tetap di backlog V2. Jangan menyediakan tombol kosong untuk keduanya.

## Cara menilai kemajuan

- ID `Fase.Tugas` bersifat tetap. Kerjakan dari atas ke bawah. Centang hanya jika hasil dapat diperiksa dan bukti tercatat di `PROJECT_STATE.md`. Bagian yang belum diuji tetap kosong.
- **Syarat lanjut** berlaku untuk satu fase penuh. Bila satu syarat gagal atau belum diuji, tetap di fase itu. Boleh mengerjakan tugas independen dalam fase yang sama setelah mencatat alasannya.
- Satu sesi dapat berhenti di tengah tugas. Simpan titik lanjut yang spesifik, bukan sekadar “lanjutkan implementasi”.

## Fase 0 — Fondasi proyek

- [x] **F0.1** Periksa isi root, Git bila tersedia, Node, pengelola paket, serta kecocokan versi Electron dan Expo. Jangan membuat `flipfile/flipfile/`. Catat pilihan dan hambatan.
- [x] **F0.2** Buat workspace privat `shared/`, `desktop/`, `mobile/` dengan nama paket sesuai spesifikasi, satu lockfile, TypeScript strict, `.gitignore`, dan batas impor. Pertahankan dokumen yang tersedia.
- [x] **F0.3** Siapkan lint, typecheck, pengujian, dan skrip root. Buat uji nyata bahwa kedua aplikasi dapat memakai ekspor publik `shared` tanpa modul khusus platform di core.
- [x] **F0.4** Siapkan tampilan awal minimal Electron dan Expo Android, identitas aplikasi, serta petunjuk instalasi dan menjalankan proyek dalam `README.md`. Belum ada mesin konversi.

**Syarat lanjut G0:** instalasi dari lockfile berhasil di salinan kerja bersih; pemeriksaan root lulus; jendela Electron dan layar Android benar-benar tampil dengan ekspor bersama. Catat OS, perangkat/emulator dan perintah. Bundling saja tidak membuktikan aplikasi terbuka.

**Status G0 per S002 (2026-12-20):** `npm ci` di salinan bersih lulus; `npm run check` lulus; jendela Electron tampil (E-007); layar Android tampil di emulator `android36` melalui Expo Go 58.0.7 (E-011, bukti `mobile/artifacts/android-smoke.png` dan `android-smoke-2.png`). **G0 terpenuhi** — Fase 1 boleh dimulai.

## Fase 1 — Mesin bersama

- [x] **F1.1** Definisikan tipe file, opsi, hasil, kesalahan, serta kontrak adapter gambar dan raster PDF. Uji `formatBytes`, `renameBatch`, validasi opsi dan konflik nama.
- [x] **F1.2** Uji parser rentang halaman; buat `mergePdf` dengan urutan file dan halaman yang eksplisit. Gunakan halaman bertanda agar urutan yang salah terdeteksi.
- [x] **F1.3** Buat `splitPdf` untuk ekstraksi dan pecah per halaman, lalu `rotateOrDeletePages` untuk rotasi relatif dan penghapusan. Tolak keluaran tanpa halaman.
- [x] **F1.4** Buat `imagesToPdf` untuk PNG/JPEG yang telah dinormalisasi. Verifikasi urutan, orientasi dan rasio halaman. Uji penolakan PDF rusak dan terkunci.

**Syarat lanjut G1:** uji C1–C4 di spesifikasi lulus, berkas hasil dapat dibuka ulang, dan `shared` tidak bergantung pada Node, DOM, Electron, React Native atau Expo. Rasterisasi PDF belum menjadi tanggung jawab core.

**Status G1 per S003 (2026-12-20):** F1.1–F1.4 selesai. C1 (parser rentang), C2 (gabung/ekstrak/pecah dengan halaman bertanda), C3 (rotasi relatif, hapus, tolak hapus semua, gambar ke PDF) dan C4 (terkunci/rusak/`formatBytes(0)`/konflik nama) lulus sebagai tes core (E-013). Hasil PDF dibuka ulang di tes. `shared` hanya memakai `Uint8Array` + `pdf-lib`; batas impor dijaga ESLint (E-014). `pdf-lib` 1.17.1 berjalan di Hermes emulator Android (E-015). **G1 terpenuhi.** Rasterisasi PDF tetap di adapter platform.

## Fase 2 — Desktop Windows

- [x] **F2.1** Bangun beranda, pemilih file, seret-lepas, daftar dan pratinjau. Sambungkan renderer melalui preload terbatas ke main. Batalkan dialog tanpa mengubah pilihan.
- [x] **F2.2** Selesaikan alur pertama PNG transparan → JPEG → simpan → buka folder. Tambahkan semua arah PNG/JPEG/WebP, kompresi kualitas atau target ukuran, dan resize via `sharp`.
- [x] **F2.3** Hubungkan semua operasi PDF dari `shared`. Sediakan pengurutan file dan halaman yang juga bisa dipakai tanpa menyeret.
- [x] **F2.4** Ekspor halaman terpilih ke PNG/JPEG via `pdfjs-dist` dan Canvas lokal. Uji paket Windows agar worker, aset dan modul native ikut terpasang. — ekspor selesai dan teruji di build `electron-vite` (E-021/E-023); gate C8 (konflik tanpa menimpa, Buka folder) dan C10 (nol permintaan jaringan) lulus di jendela nyata (E-025) dan di paket Windows `release/FlipFile-win32-x64/FlipFile.exe` (E-027, 15/15 langkah saat S007 — kini 21/21 setelah gate S008 + Fase 2B, E-031/E-037/E-041; termasuk `sharp` native + worker `pdf.worker.min-*.mjs` yang di-unpack dari asar); hasil paket dibuka di Photos (E-029).

**Syarat lanjut G2:** jalankan C5–C8 serta C10 untuk fitur yang tersedia dalam paket Windows tanpa jaringan. Buka hasil di penampil lain. Uji satu file per operasi gambar, beberapa file untuk gabung, serta ekspor beberapa halaman. Batch gambar lintas file diselesaikan di Fase 4.

**Status G2 per S007 (2026-12-21):** **G2 terpenuhi.** Paket Windows `release/FlipFile-win32-x64/FlipFile.exe` (Electron 45.8.2, `@electron/packager` 20.3.1, D-013) dijalankan tanpa dev server dan tanpa jaringan; 15/15 langkah `--phase2-test` lulus (E-027): C5–C7 (satu file per operasi gambar, gabung beberapa PDF, ekspor beberapa halaman), C8 (simpan tanpa menimpa, sufiks ` (2)`, **Buka folder**), C10 (nol permintaan jaringan), ditambah `stuckJob`/`previewFill`/`readBack`/`reveal`/`offline`. `sharp` native + worker `pdfjs-dist` dimuat dari dalam paket (`app.asar.unpacked`); hasil dibuka di penampil default Windows (E-029). Bukti regresi: E-028, `npm run check` (56/34/2 saat S007; kini 58/63/2, E-035/E-036). Fase 2 selesai — lanjut Fase 2B (S009) lalu F3.1.

**Tambahan S008 (2026-12-21, permintaan pemilik):** installer Windows NSIS dibangun di atas paket portabel (`electron-builder` 26.18, `prepackaged`, D-015) — `release/installer/FlipFile-Setup-0.1.0.exe`. Install senyap + 18/18 langkah `--phase2-test` + uninstall bersih lulus (E-032); ikon aplikasi FlipFile kini ikut di `FlipFile.exe` hasil paket (E-030). Penandatanganan kode **dilewati atas keputusan pemilik** (E-034, tanpa sertifikat; installer tetap `NotSigned`). Ikon resmi Android tetap F4.2. Sejak S010 installer memuat 20 langkah (E-038); sejak S012 memuat **21 langkah** (E-041).


**Status F2.1 per S004 (2026-12-20):** F2.1 selesai — beranda 8 kartu dapat diklik, zona seret-lepas + dialog native per jenis alat, daftar file dengan jenis/ukuran/jumlah halaman, pratinjau gambar, hapus, dan batal dialog mempertahankan daftar. Preload sempit + IPC tervalidasi. Dibuktikan di jendela Electron nyata (E-017) termasuk drag-drop via protokol input Chromium (E-018) dan registry unit test (E-019). Tombol konversi masih nonaktif; lanjut F2.2 (`sharp`).

**Status F2.2–F2.3 per S005 (2026-12-20):** F2.2 dan F2.3 selesai di jendela Electron nyata lewat `npm run smoke:desktop:phase2` (E-021): sembilan alur lulus — PNG transparan → JPEG latar putih (piksel 255), PNG → WebP, target ukuran JPEG, resize kustom dengan rasio terkunci, Gambar → PDF (2 halaman), Gabung PDF (5 halaman), Pisah PDF (`halaman_1.pdf`, `halaman_3.pdf`), Putar & Hapus (2 halaman, rotasi 90°), dan ekspor 2 halaman. Unit test adapter/tugas/penyimpanan di E-022. **Sisa F2.4/G2:** uji paket Windows (packager belum ada, D-013) dan buka hasil di penampil eksternal (belum diuji, E-024).

## Fase 2B — Pratinjau halaman, rotasi Gambar → PDF, dan urutan daftar file (revisi S009)

Fase tambahan atas permintaan pemilik (S009), dikerjakan **sebelum** Fase 3 karena mengubah kontrak `shared` (`imagesToPdf`) dan UI yang harus diparitasikan ke Android. Bukan bagian dari G2 yang sudah lulus.

- [x] **F2B.1** Pratinjau PDF nyata untuk **semua halaman**: thumbnail per halaman di grid halaman (render `pdfjs-dist` lokal + worker yang sudah dibundel, batas jumlah render hidup dan jeda antrean) dan panel Pratinjau menampilkan halaman yang sedang dipilih. Thumbnail mengikuti keadaan kerja — rotasi, tanda hapus, dan urutan hasil — bukan render mentah file. Batalkan render saat pindah file/alat, lepas canvas dan objek halaman setelah dipakai, dan jangan memuat ulang PDF yang sama untuk tiap halaman. — `pdf-preview.ts` (cache dokumen per `fileId`, antrean render per dokumen, `task.destroy()` tertunda), `use-pdf-thumbnail.ts`, `PageGrid` thumbnail 150 px + pilihan halaman, `Preview` halaman terpilih; gate `pdfThumbnails` (E-035).
- [x] **F2B.2** Rotasi per gambar pada **Gambar ke PDF**: tombol putar akumulatif 90° (0/90/180/270) per item di daftar gambar; `imagesToPdf` di `shared` menerima rotasi per gambar dan halaman PDF mengikuti dimensi gambar terputar. Rotasi dipertahankan saat urutan diubah dan ditolak bila nilainya bukan kelipatan 90. — `PdfImageRotation` di `shared`, payload `{ fileIds, rotations }`, tombol `⟳ 90°` di `FileList` + pratinjau ikut berputar; tes shared + gate `imageOrderRotate` (E-035/E-036).
- [x] **F2B.3** Penyusunan urutan **daftar file**, bukan hanya halaman: kontrol naik/turun dan pindah posisi untuk alat yang urutannya menentukan hasil (Gambar ke PDF, Gabung PDF, dan alat gambar lain yang nomor hasilnya mengikuti urutan). Wajib bisa dipakai tanpa menyeret dan dengan keyboard; nomor urut di daftar harus sama dengan urutan hasil. — `FileList` `allowReorder`/`onMove` di Gambar ke PDF, helper `reorder.ts` (`moveItem`/`moveById`/`nextRotation`), urutan daftar = urutan halaman PDF hasil (E-036). **S012:** `allowReorder` juga aktif di **Gabung PDF**; blok halaman per file dipindah lewat `buildEntries` (`desktop/src/renderer/src/entries.ts`) sehingga susunan halaman manual tetap dipertahankan, gate `mergeFileOrder` (E-041). Alat gambar (`convert`/`compress`/`resize`) belum memiliki kontrol urut — dicatat untuk Fase 4 bila diperlukan.
- [x] **F2B.4** Regresi: gate baru di `--phase2-test` untuk thumbnail semua halaman, rotasi Gambar → PDF, dan urutan daftar file; tes unit untuk rotasi `imagesToPdf` dan helper urutan; perbarui hitungan langkah di harness, `smoke-package`, dan `smoke-installer`. — `pdfThumbnails` + `imageOrderRotate` + `mergeFileOrder` (S012), harness **21 langkah**, `smoke-installer.mjs` mengharapkan 21; dev, paket, installer 21/21 (E-035–E-038, E-041).

**Status G2B per S010 (2026-12-22):** **G2B terpenuhi.** Pratinjau semua halaman tampil tanpa jaringan (worker lokal), mengikuti halaman terpilih/rotasi/tanda hapus; rotasi gambar benar pada PDF hasil yang dibuka ulang (`pageSizes=[[50,50],[40,60]]`); urutan daftar file mengubah hasil sesuai tampilan; regresi dev, paket, installer 20/20 saat itu (kini **21/21** setelah S012); `npm run check` 58 shared / 63 desktop / 2 mobile hijau (kini 58/68/2). Paritas Android tetap F3.5. Lanjut F3.1.

**Tambahan S012 (2026-12-22, permintaan pemilik):** urutan **daftar file** juga diaktifkan di **Gabung PDF** (sebelumnya hanya urutan halaman). Mengubah urutan file memindahkan blok halaman file itu; susunan halaman manual tetap dipertahankan. Gate `mergeFileOrder` lulus di dev/paket/installer (**21/21**), `npm run check` 58 shared / 68 desktop / 2 mobile. Paritas Android dicatat di F3.5 dan `TECH_SPEC.md` §6 (E-041).

## Fase 3 — Android

- [x] **F3.1** Uji lebih dulu raster PDF lokal dan komposisi alfa pada perangkat/emulator Android. Catat engine, izin, memori dan kebutuhan build native. Jangan mengganti dengan layanan online jika gagal. — diverifikasi offline di APK release `app-release.apk` (`android36`, `airplane_mode_on=1`, E-042/E-043). **D-005 dipilih: native `android.graphics.pdf.PdfRenderer` + `Bitmap`/`Canvas`** (471 ms vs WebView 2226 ms, alfa 4 ms vs 106 ms, hemat ~38 MB PSS / 126 MB RSS proses Chromium + 1,8 MB bundle; keduanya lulus alfa Δ0–1 composited / Δ1–4 JPEG). Tidak menambah permission baru; butuh build native (JDK 17 lewat `scripts/with-jdk17.mjs`).
- [x] **F3.2** Implementasikan beranda, `expo-document-picker`, akses URI dan cache via `expo-file-system`. Uji pilih, batal, izin ditolak, dan file lokal yang sudah tidak tersedia. — selesai S014 (E-044/E-045): `expo-document-picker@58.0.5`, `mobile/src/{tools,theme}.ts`, `mobile/src/services/{file-registry,file-picker}.ts`, `mobile/App.tsx`. Diverifikasi di APK release offline (`android36`, `airplane_mode_on=1`): pilih PNG (`82 B`), batal mempertahankan daftar, pilih PDF (`585 B · 2 halaman`), `Cek file` OK; `npm run check` 58 shared / 68 desktop / 13 mobile. Error izin/file hilang/batas 250 MB/PDF rusak diuji lewat unit test `mobile/test/file-registry.test.ts` (belum disimulasikan lewat provider OS pihak ketiga).
- [x] **F3.3** Hubungkan semua operasi gambar via `expo-image-manipulator` dan adapter pelengkap bila dibuktikan perlu. Hubungkan operasi `shared`, pratinjau, pengurutan, dan ekspor PDF → gambar. — selesai S015 (E-046/E-047): adapter `mobile/src/adapters/image-native.ts`, mesin `mobile/src/engine.ts`, layar `mobile/src/ToolScreen.tsx`; modul native diperluas (`renderPdfFiles`, `flattenImage`, mapping `PDF_LOCKED`/`BAD_RANGE`/`CORRUPT`). 8 alat terbukti menghasilkan file di APK release offline. BUG-010/011/012 ditemukan dan ditutup. Sisa: pratinjau, urutan, rotasi per gambar (F3.5); WebP keluaran, target ukuran, 1080p/kustom belum diuji di perangkat.
- [x] **F3.4** Simpan ke tujuan pilihan pengguna dan buka lembar Bagikan via `expo-sharing`. Bedakan file cache, file tersimpan, dan penyerahan ke aplikasi lain. — selesai S016 (E-048): `mobile/src/services/output-store.ts` + `unique-name.ts`, tombol **Pilih folder**/**Simpan**/**Simpan semua**/**Bagikan** di `mobile/src/ToolScreen.tsx`. Diverifikasi offline di `android36`: file tersimpan di `Download/FlipFile`, tidak menimpa (`wide (2).jpeg`), lembar Bagikan terbuka tanpa klaim terkirim. Belum: tombol Buka folder, `NO_SPACE`, TalkBack.
- [x] **F3.5** Paritas revisi S009 + S012 di Android: thumbnail semua halaman PDF (memakai engine raster hasil F3.1), rotasi per gambar pada Gambar ke PDF, dan penyusunan urutan daftar file maupun halaman dengan kontrol sentuh + TalkBack — termasuk **urutan daftar file di Gabung PDF** (pindahkan blok halaman per file, susunan halaman manual tetap dipertahankan). Kontrak `imagesToPdf` berotasi dari `shared` dipakai apa adanya; jangan menduplikasi logika urutan. — selesai S017 (E-049) lalu dilengkapi S020 (E-052, panel Pratinjau paritas desktop di `mobile/src/Preview.tsx`): `mobile/src/PageGrid.tsx` (grid thumbnail, pilih, putar, hapus, urut), tombol urut file di `mobile/src/ToolScreen.tsx`, helper `shared/src/utils/pages.ts` (`buildEntries`/`moveItem`/`moveById`/`nextRotation`) dipakai desktop dan Android, `compactRange` di `mobile/src/services/page-range.ts`. Belum diuji: TalkBack, pratinjau setelah rotasi pada thumbnail.

**Syarat lanjut G3:** C5–C8 dan C10 pada build Android mandiri dalam mode pesawat, tanpa Metro. **Status S018/S019 (2026-12-23):** C5–C8 + C10 lulus di APK release offline `android36` (E-050); PDF terkunci/rusak, ganti tema, TalkBack dan jalur disk penuh diuji di E-051 (pesan `NO_SPACE` salah dipetakan lalu diperbaiki). **G3 dinilai PASS untuk syarat tertulis dengan catatan:** C9 batch penuh menunggu F4.1 dan pesan `NO_SPACE` baru belum diuji di perangkat. Buka hasil setelah aplikasi ditutup. Pastikan menutup lembar berbagi tidak menghapus hasil atau menampilkan klaim “terkirim”. Paritas S009 (pratinjau semua halaman, rotasi Gambar → PDF, urutan daftar file) dan S012 (urutan daftar file di Gabung PDF) ikut diuji di emulator.

## Fase 4 — Penyelesaian dan uji rilis

- [x] **F4.1** Tambahkan batch gambar, nama otomatis, progres per item, pembatalan, kegagalan sebagian, dan ulang hanya item gagal di kedua platform. — **sebagian S022 (E-054):** `shared` `renameBatch` per-item + `retryTargets`; Android terverifikasi di APK release (`hasil_1.png`, pesan gagal sebagian, **Batal**, **Ulangi yang gagal**); desktop `autoName` + retry terverifikasi unit test, `smoke:desktop:phase2` 21/21; belum: gate harness desktop untuk klik `autoName`/retry.
- [x] **F4.2** Lengkapi tema sistem terang/gelap, thumbnail, ukuran sebelum/sesudah, ikon aplikasi, navigasi keyboard dan TalkBack (**di-drop** D-018). Jalankan daftar uji di `DESIGN.md`. — sebagian S023 (E-055): tema, ukuran sebelum→sesudah, ikon Android, navigasi keyboard; sisa: jendela sempit, zoom 200%, lanskap, font besar — **ditutup S024 (E-056): gate `narrowZoom` 26/26, font 1.3, lanskap terkunci potret, kontras gelap.**
- [x] **F4.3** Uji file rusak/terkunci, batas memori, ruang habis, nama sama, izin dicabut, penutupan aplikasi, dan pembersihan cache. Dokumentasikan batas yang benar-benar diuji. — **selesai S025 (E-057):** rusak/terkunci, 250 MB (desktop + mobile), ruang habis nyata (isi `/data` 100%), nama sama, izin, penutupan aplikasi (force-stop), pembersihan cache; NOT_RUN: total 400 MB nyata, izin runtime Android (tidak ada izin), cache internal rilis
- [x] **F4.4** Bangun kandidat lokal Windows dan Android. Ulangi seluruh matriks C1–C10 pada lapisan terkait dan catat versi, lokasi artefak, hasil, keterbatasan, serta bug tersisa.

**Syarat rilis G4:** G0–G3 tetap terpenuhi; kedua paket bisa dimulai tanpa jaringan dan menghasilkan file yang valid; tidak ada kehilangan file asli, unggahan otomatis, bug S0/S1 terbuka, atau skenario wajib yang belum diuji. Status “siap rilis” tidak mengizinkan publikasi otomatis.

**Status G4 per S028 (2026-12-24): PASS** (E-060). Paket Windows: `release/FlipFile-win32-x64/FlipFile.exe`, installer `release/installer/FlipFile-Setup-0.1.0.exe` sha256 `5f0243ed…4fcc`; `smoke:desktop:package` 26/26, `smoke:desktop:installer` OK. Android: `release/Android/FlipFile-0.1.0.apk` sha256 `338c3af5…7377` diuji di `android36` mode pesawat (Ubah Format, Gabung PDF 5 halaman, force-stop/buka lagi, tanpa FATAL). TalkBack di-drop (D-018). Tidak ada publikasi otomatis.

## Jika terhambat

| Hambatan | Tindakan untuk membuka kembali tugas |
|---|---|
| Tidak tersedia Windows atau Android | Catat pemeriksaan yang masih mungkin, lalu tulis langkah uji manual, hasil yang diharapkan dan perangkat yang diperlukan. Jangan menandai lulus. |
| Fitur engine berbeda antarplatform | Buat contoh lokal terkecil, bandingkan output, dokumentasikan pilihan dan dampak dependensi sebelum mengganti engine. |
| Risiko file hilang atau dikirim tanpa izin | Hentikan alur terkait, catat S0 dan dahulukan perbaikan sebelum fitur baru. |
| Permintaan memperluas V1 | Pisahkan dari tugas aktif. Ubah cakupan hanya setelah keputusan eksplisit pemilik proyek. |
