# Panduan Deploy ke Vercel — Sistem Administrasi Digital LPQ

## 1. Persiapan Google Sheets & Google Apps Script
1. Buat Google Sheets baru di Google Drive dengan nama misalnya `Database BADKO LPQ Petarukan`.
2. Buka menu **Ekstensi > Apps Script**.
3. Salin seluruh isi file `gas/Code.gs` ke editor Apps Script (`Code.gs`), lalu simpan (`Ctrl+S`).
4. (Opsional namun disarankan) Buka **Project Settings > Script Properties**, tambahkan properti `GAS_API_TOKEN` berisi string acak panjang.
5. Klik **Deploy > New deployment**:
   - **Select type**: Web app
   - **Execute as**: Me (akun Google pemilik sheet)
   - **Who has access**: Anyone (agar Vercel serverless function dapat mengaksesnya lewat URL)
6. Salin **Web app URL** (`https://script.google.com/macros/s/.../exec`).

## 2. Daftar Environment Variable Server-Side (Vercel)
Atur seluruh variabel berikut di **Vercel Dashboard > Project > Settings > Environment Variables** (jangan pernah memberi awalan `VITE_` agar tidak terbawa ke bundle frontend):

| Variabel | Wajib | Keterangan | Contoh Nilai |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Ya | Kunci API Google Gemini dari Google AI Studio | `AIzaSy...` |
| `GEMINI_MODEL` | Opsional | Model Gemini (default: `gemini-4-hydrogen`) | `gemini-4-hydrogen` |
| `USER_OPERATOR` | Ya | Username masuk untuk Operator LPQ | `operator.lpq` |
| `PASS_OPERATOR` | Ya | Password masuk untuk Operator LPQ | `SandiOperator123!` |
| `USER_PIMPINAN` | Ya | Username masuk untuk Kepala / Pimpinan BADKO | `kepala.badko` |
| `PASS_PIMPINAN` | Ya* | Password masuk untuk Kepala / Pimpinan (`PIN_PIMPINAN` jika memakai PIN) | `SandiKepala123!` |
| `USER_ADMIN` | Ya | Username masuk untuk Admin Sistem | `admin.badko` |
| `PASS_ADMIN` | Ya* | Password masuk untuk Admin (`PIN_ADMIN` jika memakai PIN) | `SandiAdmin123!` |
| `SESSION_SECRET` | Ya | Kunci rahasia HMAC-SHA256 (min. 32 karakter acak) | `openssl rand -hex 32` |
| `GAS_WEBAPP_URL` | Ya | URL Web App Google Apps Script | `https://script.google.com/macros/s/.../exec` |
| `GAS_API_TOKEN` | Opsional | Token bersama yang sama dengan Script Properties GAS | `token-acak-panjang` |

## 3. Langkah Deploy ke Vercel
1. Pastikan seluruh kode sudah didorong ke repositori Git (GitHub / GitLab / Bitbucket) atau gunakan Vercel CLI (`npx vercel`).
2. Hubungkan repositori ke Vercel:
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - Folder `/api` otomatis dikenali Vercel sebagai Node.js Serverless Functions.
   - File `vercel.json` sudah mengarahkan rute SPA (`/verifikasi`, dll.) ke `/index.html` tanpa mengganggu `/api/*`.
3. Isi semua Environment Variables di atas untuk environment **Production** (dan **Preview** jika diperlukan).
4. Klik **Deploy** dan verifikasi:
   - Buka halaman utama dan pilih peran Publik -> uji `/verifikasi?id=DOC-LPQ-23456789AB` (harus mengembalikan pesan tidak terdaftar / 404, bukan error 500).
   - Uji masuk sebagai Pimpinan & Admin menggunakan PIN yang telah diset.
   - Uji ekstraksi foto KK/KTP dan cetak surat ber-QR Code.
