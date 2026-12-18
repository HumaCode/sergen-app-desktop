<div align="center">

<img src="build/appicon.png" alt="Sertifikat Generator" width="120" />

# Sertifikat Generator

**Buat, kirim, dan verifikasi ratusan e-sertifikat dalam hitungan menit.**

Aplikasi desktop Windows untuk panitia seminar, workshop, pelatihan, dan lomba.
Import peserta dari Excel, pasang desain dari Canva, lalu generate sertifikat PDF/PNG bernomor otomatis
lengkap dengan QR verifikasi, dan kirim langsung ke email masing-masing peserta.

![Platform](https://img.shields.io/badge/platform-Windows-0078D6?logo=windows&logoColor=white)
![Go](https://img.shields.io/badge/Go-1.26-00ADD8?logo=go&logoColor=white)
![Wails](https://img.shields.io/badge/Wails-v2-DF0000)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![License](https://img.shields.io/badge/license-MIT-green)

[Tentang](#-tentang) · [Fitur](#-fitur) · [Alur kerja](#-alur-kerja) · [Instalasi](#-instalasi) · [Pengembangan](#-pengembangan) · [Teknologi](#-teknologi)

</div>

---

## 📌 Tentang

Membuat sertifikat untuk ratusan peserta secara manual memakan waktu dan rawan salah ketik: nama
diketik satu per satu, nomor sertifikat bisa ganda, file dikirim satu per satu lewat email atau
WhatsApp, dan tidak ada cara mudah untuk membuktikan bahwa sebuah sertifikat itu asli.

**Sertifikat Generator** mengotomatiskan seluruh proses tersebut dalam satu aplikasi:

| Masalah | Solusi |
| --- | --- |
| Mengetik nama peserta satu per satu | Import dari Excel/CSV, nama otomatis ditempel ke desain |
| Nomor sertifikat ganda atau tidak urut | Penomoran otomatis dengan format bebas, per event |
| Mengirim file satu per satu | Kirim massal lewat email, lengkap dengan lampiran PDF |
| Sertifikat mudah dipalsukan | QR code dan kode verifikasi unik, bisa dicek online |
| Data hilang saat laptop rusak | Backup otomatis harian dan restore satu klik |

Aplikasi berjalan **sepenuhnya offline** di komputer Anda. Data tersimpan lokal; tidak ada akun,
langganan, atau server yang perlu dikelola.

---

## ✨ Fitur

### 🗓️ Manajemen event
- Kelola banyak event sekaligus; peserta, desain, dan nomor tiap event terpisah.
- **Format nomor sertifikat fleksibel** dengan token `{seq:3}`, `{code}`, `{roman_month}`, `{year}`, dan lainnya,
  lengkap dengan preset dan pratinjau langsung, contoh: `001/SEMNAS/XII/2026`.
- Penomoran ulang seluruh peserta jika format diubah; kode verifikasi tetap dipertahankan.
- **Duplikat event**: salin kategori, format nomor, desain, template email, dan (opsional) peserta ke event baru.
  Nama event berikutnya ditebak otomatis (`Ngobar Januari` → `Ngobar Februari`).

### 👥 Peserta
- **Import Excel (.xlsx) dan CSV** dengan pemetaan kolom; duplikat dan baris kosong dilewati otomatis.
- **Template Excel siap pakai** berisi contoh, petunjuk, dan dropdown kategori.
- Kategori peserta (Peserta, Pembicara, Moderator, Panitia, …) dengan desain berbeda per kategori.
- Edit peserta langsung di tabel, pencarian, dan kolom tambahan otomatis menjadi variabel.
- Drag & drop file langsung dari Windows Explorer.

### 🎨 Editor desain
- Unggah desain dari **Canva** (PNG/JPG) lalu tempatkan teks dengan drag & drop.
- Variabel dinamis: `{{nama}}`, `{{nomor}}`, `{{kategori}}`, `{{tanggal}}`, `{{kode_verifikasi}}`, dan kolom Excel lainnya.
- **Pemilih font yang bisa dicari** (font Windows dan font tambahan), warna, rata kiri/tengah/kanan.
- Teks panjang otomatis mengecil agar muat di area yang ditentukan.
- Garis bantu (snapping) untuk posisi presisi dan pratinjau dengan data peserta asli.
- **Elemen QR code** dengan preset info offline atau link verifikasi online.

### ⚡ Generate
- Generate massal dengan banyak worker paralel dan progress animasi.
- Format keluaran: **PDF per peserta**, **PNG resolusi tinggi**, **PDF gabungan** (siap cetak), dan **ZIP**.
- Nama file rapi dengan nama di depan: `Budi Santoso - 001-SEMNAS-XII-2026.pdf`.
- **Generate ulang per orang** (misalnya setelah salah ketik nama) dan langsung mengganti file lama.

### ✉️ Kirim lewat email
- Kirim sertifikat PDF ke email setiap peserta secara massal.
- Preset **Gmail**, **Outlook / Office 365**, **Mailtrap** (mode uji), atau SMTP lainnya, plus tombol *kirim email uji*.
- **Panduan konfigurasi interaktif** dengan ilustrasi langkah demi langkah (termasuk App Password Gmail).
- Template subjek dan isi pesan per event dengan variabel, serta **tampilan email HTML profesional**
  (banner event, kartu nomor dan kode verifikasi, info lampiran).
- Status per peserta (terkirim/gagal/belum), kirim ulang yang gagal, kirim per orang, jeda antar email, dan tombol berhenti.
- Password SMTP **dienkripsi dengan Windows DPAPI**.

### 🛡️ Verifikasi keaslian
- Setiap sertifikat mendapat **kode verifikasi unik** (mis. `K7QX-M2PA`) yang sulit ditebak.
- Halaman verifikasi di aplikasi: cek berdasarkan kode, nomor, atau teks hasil scan QR,
  dengan **saran otomatis** untuk salah ketik (O↔0, I↔1).
- **Verifikasi online tanpa server**: export website statis lalu unggah gratis ke Netlify, GitHub Pages, atau cPanel.
  Scan QR dengan HP, maka halaman *"Sertifikat SAH"* langsung muncul.
  - Email peserta tidak pernah diunggah.
  - Data disimpan per sertifikat dengan nama file hasil hash kode, sehingga tidak bisa didaftar atau di-scrape.

### 💾 Backup & restore
- Backup seluruh data (event, peserta, desain, font, template email) menjadi satu file `.zip`.
- **Backup otomatis harian** (7 hari terakhir disimpan).
- Restore dengan ringkasan isi dan **cadangan pengaman otomatis** sebelum data diganti.
- Bisa dipindah ke komputer lain; lokasi file desain dan font disesuaikan otomatis.

### 🎯 Pengalaman pengguna
- Antarmuka modern dengan splash screen, animasi, dan panduan langkah 1 sampai 5 di sidebar.
- Dialog konfirmasi interaktif yang konsisten, notifikasi, dan konfeti saat generate selesai 🎉.

---

## 🔄 Alur kerja

```text
 1. Event        2. Peserta         3. Desain            4. Generate         5. Email
┌──────────┐   ┌─────────────┐   ┌───────────────┐   ┌───────────────┐   ┌──────────────┐
│ Info &   │ → │ Import dari │ → │ Upload desain │ → │ PDF / PNG /   │ → │ Kirim ke     │
│ format   │   │ Excel / CSV │   │ Canva + atur  │   │ PDF gabungan  │   │ email setiap │
│ nomor    │   │             │   │ teks & QR     │   │ / ZIP         │   │ peserta      │
└──────────┘   └─────────────┘   └───────────────┘   └───────────────┘   └──────────────┘
                                                              │
                                                              ▼
                                               Verifikasi offline & online (QR)
```

---

## 📥 Instalasi

### Pengguna
1. Unduh `sergen-app.exe` dari halaman [Releases](https://github.com/HumaCode/sergen-app-desktop/releases).
2. Jalankan langsung; tidak perlu instalasi tambahan.
   Aplikasi membutuhkan **Microsoft Edge WebView2**, yang sudah tersedia di Windows 10/11.
3. Data tersimpan di `%APPDATA%\SertifikatGenerator`.

### Contoh data
Folder [`sample/`](sample) berisi contoh untuk mencoba aplikasi:
- `peserta-seminar-nasional.xlsx`: 100 peserta contoh.
- `desain-sertifikat-semnas.png` dan `desain-literasi-digital.png`: contoh desain sertifikat.

---

## 🛠️ Pengembangan

### Prasyarat
- [Go](https://go.dev/dl/) 1.26+
- [Node.js](https://nodejs.org/) 20+
- [Wails CLI](https://wails.io/docs/gettingstarted/installation) v2

```bash
go install github.com/wailsapp/wails/v2/cmd/wails@latest
```

### Menjalankan dalam mode pengembangan
```bash
wails dev
```
Hot reload untuk frontend aktif otomatis. Method Go juga bisa diakses dari browser di `http://localhost:34115`.

### Build
```bash
wails build
```
Hasil build: `build/bin/sergen-app.exe`.

### Pengujian
```bash
go test ./...                       # backend: import, render, email, backup, verifikasi
cd frontend && npx tsc --noEmit      # pemeriksaan tipe frontend
```

### Struktur proyek
```text
sergen-app/
├── main.go, app.go           # entry point & API utama (event, peserta, template, generate, verifikasi)
├── email.go                  # pengaturan SMTP, template & pengiriman email
├── backup.go                 # backup, backup otomatis & restore
├── duplicate.go              # duplikat event
├── verifyweb.go              # export website verifikasi online
├── internal/
│   ├── store/                # database SQLite (event, peserta, template, pengaturan)
│   ├── render/               # render sertifikat, QR code, PDF, nama font
│   ├── importer/             # baca Excel/CSV & template import
│   ├── mailer/               # kirim email SMTP & template HTML
│   ├── secret/               # enkripsi password (Windows DPAPI)
│   └── verifysite/           # generator website verifikasi statis
├── frontend/src/
│   ├── pages/                # Event, Peserta, Desain, Generate, Email, Verifikasi
│   └── components/           # dialog, font picker, modal SMTP, panduan, backup, dll.
├── tools/                    # generator data contoh & ikon aplikasi
└── sample/                   # contoh Excel & desain sertifikat
```

---

## 🧰 Teknologi

| Bagian | Teknologi |
| --- | --- |
| Desktop shell | [Wails v2](https://wails.io) (Go + WebView2) |
| Backend | Go, [modernc.org/sqlite](https://gitlab.com/cznic/sqlite) (SQLite tanpa CGO) |
| Render & PDF | [fogleman/gg](https://github.com/fogleman/gg), [go-pdf/fpdf](https://github.com/go-pdf/fpdf), [skip2/go-qrcode](https://github.com/skip2/go-qrcode) |
| Excel | [xuri/excelize](https://github.com/qax-os/excelize) |
| Email | [wneessen/go-mail](https://github.com/wneessen/go-mail) |
| Frontend | React 19, TypeScript, Vite, [lucide-react](https://lucide.dev) |

---

## 🔒 Privasi & keamanan

- Semua data disimpan **lokal** di komputer pengguna; aplikasi tidak mengirim data ke server mana pun
  kecuali saat Anda mengirim email atau mengunggah website verifikasi sendiri.
- Password email dienkripsi dengan Windows DPAPI dan hanya bisa dibuka oleh akun Windows yang sama.
- Website verifikasi online hanya memuat nama, nomor, event, kategori, tanggal, dan lokasi, tanpa email.

---

## 📄 Lisensi

Dirilis di bawah [Lisensi MIT](LICENSE) © 2026 Humaidi Zakaria.
