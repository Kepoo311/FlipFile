---
name: "FlipFile Design System"
description: "Sistem desain modern, cepat, dan tepercaya untuk FlipFile — konverter gambar dan PDF lokal tanpa unggahan."
---

## Overview

FlipFile adalah utilitas konversi gambar dan PDF yang berjalan sepenuhnya di perangkat pengguna (tanpa unggahan ke server). Antarmukanya dirancang agar terasa **ringan, cepat, bersih, dan tepercaya** dengan kepribadian teknis yang tenang. Mode gelap bernuansa navy menjadi tampilan utama untuk mengurangi kelelahan mata saat bekerja dengan file visual, disertai dukungan penuh untuk mode terang.

Gaya desain mengandalkan **hirarki tonal yang tegas**, batas tipis berkonstruksi grid 8px, sudut membulat 12–16px, serta pemisahan warna semantik yang disiplin: biru untuk aksi utama, teal khusus hanya untuk penanda **"Diproses di perangkat"**, dan merah khusus untuk penghapusan serta galat.

## Colors

Palet warna menggunakan latar belakang navy gelap sebagai kanvas utama dengan permukaan bertingkat yang sedikit lebih terang. Aksen biru dipakai untuk tombol utama, status fokus, dan elemen aktif. Warna teal **dikhususkan hanya** untuk lencana dan penanda privasi `"Diproses di perangkat"`. Merah dipakai secara eksklusif untuk aksi hapus dan pesan galat.

```yaml
colors:
  light:
    primary: "#004AC6"
    on-primary: "#FFFFFF"
    primary-container: "#2563EB"
    on-primary-container: "#FFFFFF"
    secondary: "#475569"
    on-secondary: "#FFFFFF"
    secondary-container: "#E2E8F0"
    on-secondary-container: "#1E293B"
    surface: "#F8FAFC"
    surface-dim: "#E2E8F0"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F1F5F9"
    surface-container: "#E9EFF6"
    surface-container-high: "#E2E8F0"
    surface-container-highest: "#CBD5E1"
    on-surface: "#0F172A"
    on-surface-variant: "#475569"
    outline: "#64748B"
    outline-variant: "#CBD5E1"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FEE2E2"
    on-error-container: "#991B1B"
    device-badge: "#0F766E"
    on-device-badge: "#FFFFFF"
    device-badge-container: "#CCFBF1"
    on-device-badge-container: "#115E59"
    success: "#15803D"
    on-success: "#FFFFFF"
    success-container: "#DCFCE7"
    on-success-container: "#14532D"
  dark:
    primary: "#60A5FA"
    on-primary: "#081C3E"
    primary-container: "#2563EB"
    on-primary-container: "#FFFFFF"
    secondary: "#94A3B8"
    on-secondary: "#0F172A"
    secondary-container: "#1E2945"
    on-secondary-container: "#E2E8F0"
    surface: "#0B1120"
    surface-dim: "#070B14"
    surface-bright: "#1E2945"
    surface-container-lowest: "#070B14"
    surface-container-low: "#111A2E"
    surface-container: "#162038"
    surface-container-high: "#1E2945"
    surface-container-highest: "#263456"
    on-surface: "#F1F5F9"
    on-surface-variant: "#94A3B8"
    outline: "#64748B"
    outline-variant: "#263456"
    error: "#F87171"
    on-error: "#450A0A"
    error-container: "#7F1D1D"
    on-error-container: "#FEE2E2"
    device-badge: "#2DD4BF"
    on-device-badge: "#042F2E"
    device-badge-container: "#0D2B30"
    on-device-badge-container: "#5EEAD4"
    success: "#4ADE80"
    on-success: "#052E16"
    success-container: "#14532D"
    on-success-container: "#DCFCE7"
```

## Typography

Tipografi menggunakan **Plus Jakarta Sans** untuk seluruh judul dan teks antarmuka agar terasa modern, bersih, dan mudah dipindai, dipadukan dengan **Source Code Pro** untuk angka ukuran file, resolusi DPI, dan kode warna hex.

Icons: Lucide

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Tata letak menggunakan **grid 8px** dengan langkah mikro 4px. Pada desktop (`1280×800`), halaman beranda menggunakan grid 4 kolom untuk kartu alat, sedangkan halaman alat menggunakan tata letak dua kolom: daftar file dan pratinjau di kiri, serta panel opsi dengan tombol aksi utama yang selalu terlihat tanpa scroll di kanan. Pada mobile (`390×844`), tata letak beralih ke satu kolom dengan panel opsi di dalam *bottom sheet* dan tombol aksi menempel di bawah. Semua target sentuh di mobile berukuran minimal `44px`.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 24px
  page-margin-mobile: 16px
```

## Elevation & Depth

Hierarki visual dicapai melalui **lapisan tonal datar** (`surface` → `surface-container-low` → `surface-container`) dan garis tepi tipis (`outline-variant` 1px). Hindari gradasi warna, bayangan berat, efek kaca (*backdrop-blur*), maupun dekorasi cahaya berlebihan.

## Shapes

Seluruh kartu, area seret file, panel opsi, dan tombol utama menggunakan sudut membulat **12px hingga 16px** untuk kesan modern dan ramah, sedangkan tombol kecil dan chip menggunakan radius **8px** atau penuh (`9999px`) untuk lencana status.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Gerakan bersifat cepat dan presisi. Umpan balik hover dan fokus merespons dalam 120ms tanpa menggeser tata letak. Panel *bottom sheet* dan notifikasi masuk dengan kurva deselerasi cepat (200ms).

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Seluruh teks antarmuka menggunakan **bahasa Indonesia** yang ringkas, jelas, dan lugas.
- **Nada suara**: Praktis, cepat, menenangkan, tanpa basa-basi pemasaran.
- **Kapitalisasi**: *Sentence case* untuk deskripsi dan pesan status; *Title Case* hanya untuk nama alat dan judul kategori.
- **Label aksi**: Gunakan kata kerja langsung yang menjelaskan hasil (`Ubah Format`, `Buat PDF`, `Ekspor Gambar`, `Simpan File`, `Tambah file`).
- **Status galat dan kosong**: Jelaskan penyebabnya dengan singkat dan berikan langkah berikutnya (`rusak.txt — format tidak didukung`, `Halaman ini ditandai dihapus dan tidak akan ikut hasil`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Alert** → `@components/alert.html` — `alert-info`
- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
