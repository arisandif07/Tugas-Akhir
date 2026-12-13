# Catatan Iterasi Agile (4 Sprint) — Sistem Administrasi Digital LPQ

Dokumen ini merangkum progres pengembangan bertahap untuk **Sistem Administrasi Digital LPQ — BADKO LPQ Kecamatan Petarukan**.

## Sprint 1: Fondasi Proyek, Keamanan Backend, & Autentikasi Peran
- **Tujuan**: Menyiapkan struktur aplikasi React + Vite + Tailwind CSS, fungsi serverless `/api/*`, autentikasi PIN berbasis HMAC-SHA256, dan skema Google Apps Script.
- **Fitur yang Diselesaikan**:
  - Konfigurasi Vite, TypeScript, Tailwind CSS v4, dan Express/Vercel API bridge (`/api/auth`, `/api/gemini`, `/api/gas`, `/api/docs`).
  - Endpoint `POST /api/auth` dengan token HMAC-SHA256 berdurasi 4 jam, pembatasan 8 percobaan salah per 10 menit per IP (HTTP 429), dan mekanisme fail-closed (HTTP 500) jika `PIN_*` atau `SESSION_SECRET` belum diset.
  - Kode Google Apps Script (`gas/Code.gs`) untuk 3 sheet (`Log_Eksperimen`, `Kuisioner`, `Dokumen`) dengan penolakan aksi tidak dikenal (400).
  - Layar awal pemilihan 4 peran (Operator LPQ, Pimpinan BADKO, Admin Sistem, Pemeriksa/Publik) dengan navigasi SPA responsif dan aksesibel.

## Sprint 2: Profil Lembaga, Entri Data Santri & Ustadz, Ekstraksi AI, & Wilayah Indonesia
- **Tujuan**: Memungkinkan operator LPQ mengisi profil wajib dan mengentri data santri maupun ustadz secara manual atau berbantuan Gemini AI beserta pencatatan waktu eksperimen.
- **Fitur yang Diselesaikan**:
  - Validasi wajib profil penguji dan lembaga sebelum membuka menu entri data.
  - Kompresi gambar di peramban (sisi terpanjang maks 1024 px, JPEG kualitas 0,7) sebelum dikirim ke `POST /api/gemini`.
  - Endpoint `POST /api/gemini` dengan validasi payload ketat (hanya `contents`, 1 teks + 1 gambar, MIME & base64 valid), `x-goog-api-key` di header, `temperature: 0`, mode JSON, dan timeout 504.
  - Formulir Santri (berbasis NIK anak + foto KK) dan Ustadz (foto KTP + foto KK) yang otomatis terisi dari JSON AI dan dapat dikoreksi operator sebelum disimpan.
  - Dropdown alamat bertingkat Provinsi–Kabupaten–Kecamatan–Desa dari API wilayah Indonesia publik dengan fallback manual.
  - Pewaktu (stopwatch `Mulai / Simpan`) yang mencatat durasi dan metode (`manual` / `ekstraksi`) ke Google Sheets lewat `POST /api/gas`.

## Sprint 3: Pengajuan Surat, Persetujuan Pimpinan, QR Code, Cetak A4, Verifikasi Publik, & Kuesioner
- **Tujuan**: Menyelesaikan alur persuratan digital mulai dari pengajuan, penerbitan QR oleh pimpinan, cetak surat A4, verifikasi publik read-only, hingga kuesioner evaluasi.
- **Fitur yang Diselesaikan**:
  - Pengajuan surat (Surat Tugas Mengajar, Surat Keterangan Aktif, Surat Rekomendasi) untuk ustadz terdaftar dengan status awal `Pending`.
  - Antrean persetujuan Pimpinan: generator ID kriptografis `DOC-LPQ-XXXXXXXXXX` (10 karakter tanpa `0/O/1/I`), registrasi ke `POST /api/docs` sebelum mengubah status menjadi `Disetujui` (gagal simpan menjaga status tetap `Pending`).
  - Pratinjau surat format A4 siap cetak (`@media print`) dilengkapi QR Code yang dibuat langsung di peramban menggunakan pustaka `qrcode`.
  - Halaman verifikasi publik `/verifikasi?id=...` read-only yang hanya menampilkan kolom publik serta catatan bahwa verifikasi ini bukan tanda tangan elektronik tersertifikasi.
  - Kuesioner evaluasi Likert 1–5 (15 indikator) dengan pengiriman ke Google Sheets.

## Sprint 4: Dashboard Efisiensi Admin, Uji Akurasi Ekstraksi + Excel, & Pengujian Otomatis (Vitest)
- **Tujuan**: Menyediakan analitik statistik efisiensi, alat uji akurasi ekstraksi AI dengan ekspor Excel lazy-load, serta suite pengujian otomatis menyeluruh.
- **Fitur yang Diselesaikan**:
  - Dashboard Admin: mengambil data dari `POST /api/gas` (`action: get_stats`), menampilkan rerata waktu Manual vs AI dan persentase efisiensi `(manual - AI) / manual * 100`.
  - Uji akurasi ekstraksi: membandingkan JSON ground truth vs hasil ekstraksi AI per kolom setelah normalisasi (huruf besar/kecil, tanda baca, format tanggal Indonesia/ISO, NIK hanya angka) dan unduh Excel `.xlsx` dengan dynamic `import('xlsx')`.
  - Suite pengujian Vitest + React Testing Library + jsdom mencakup keamanan payload Gemini, token & rate limiting, ID dokumen unik 500x, rumus efisiensi, normalisasi akurasi, otorisasi peran, dan alur UI end-to-end.
