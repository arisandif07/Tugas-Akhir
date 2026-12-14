import type { ProfilLembaga } from '../types';

export interface OcrFormPdfOptions {
  sampleFilled?: boolean;
}

function drawFormHeader(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  doc: any,
  title: string,
  subtitle: string,
  profil?: ProfilLembaga | null
): number {
  const pageWidth = 210;
  const margin = 15;
  const lembaga = (profil?.lembagaNama || 'BADKO LPQ KECAMATAN PETARUKAN').toUpperCase();
  const nspq = profil?.nspq ? `NSPQ: ${profil.nspq}` : 'BADAN KOORDINASI LEMBAGA PENDIDIKAN AL-QUR\'AN';
  const alamat =
    profil?.alamatLembaga ||
    [profil?.desa, profil?.kecamatan, profil?.kabupaten, profil?.provinsi]
      .filter(Boolean)
      .join(', ') ||
    'Kecamatan Petarukan, Kabupaten Pemalang, Jawa Tengah';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 68, 44);
  doc.text(lembaga, pageWidth / 2, 14, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`${nspq} • ${alamat}`, pageWidth / 2, 19, {
    align: 'center',
    maxWidth: pageWidth - margin * 2,
  });

  doc.setDrawColor(15, 68, 44);
  doc.setLineWidth(0.7);
  doc.line(margin, 23, pageWidth - margin, 23);
  doc.setLineWidth(0.2);
  doc.line(margin, 24.2, pageWidth - margin, 24.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(title, pageWidth / 2, 30, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle, pageWidth / 2, 34.5, { align: 'center' });

  return 40;
}

function drawSectionBanner(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  doc: any,
  label: string,
  y: number
): number {
  const margin = 15;
  const width = 180;
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, width, 6.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 68, 44);
  doc.text(label, margin + 2.5, y + 4.4);
  return y + 9;
}

function drawFieldRow(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  doc: any,
  label: string,
  value: string,
  y: number,
  hint?: string
): number {
  const margin = 15;
  const labelWidth = 60;
  const valueX = margin + labelWidth + 2;
  const valueWidth = 180 - labelWidth - 2;
  const displayValue = value || '';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(label, margin + 1, y + 4.3);

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.rect(valueX, y, valueWidth, 6.2);

  if (displayValue) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(displayValue, valueX + 2, y + 4.3, { maxWidth: valueWidth - 4 });
  } else if (hint) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(hint, valueX + 2, y + 4.3, { maxWidth: valueWidth - 4 });
  }

  return y + 7.4;
}

export async function createFormulirSantriPdf(
  profil?: ProfilLembaga | null,
  options: OcrFormPdfOptions = {}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<{ doc: any; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const filled = Boolean(options.sampleFilled);

  let y = drawFormHeader(
    doc,
    'FORMULIR BIODATA SANTRI LPQ (DOKUMEN OCR)',
    filled
      ? 'Contoh dokumen PDF terisi siap dipindai menggunakan fitur Input Data OCR tanpa KTP/KK.'
      : 'Cetak atau isi formulir PDF ini, lalu unggah ke menu Input Data OCR (mendukung PDF & gambar).',
    profil
  );

  y = drawSectionBanner(doc, 'A. IDENTITAS SANTRI', y);
  const santriFields: Array<[string, string, string?]> = [
    ['NIK *', filled ? '3327091205160003' : '', '16 digit NIK atau tulis: Belum punya NIK'],
    ['Status NIK', filled ? 'Sudah punya NIK' : '', '[ ] Sudah punya NIK   [ ] Belum punya NIK'],
    ['Nomor KK', filled ? '3327090101120045' : '', 'Opsional (16 digit Nomor Kartu Keluarga)'],
    ['Nama Lengkap *', filled ? 'Ahmad Zidan Al-Farizi' : '', 'Nama lengkap sesuai akta / ijazah'],
    ['Tempat Lahir *', filled ? 'Pemalang' : '', 'Kota/Kabupaten tempat lahir'],
    ['Tanggal Lahir *', filled ? '12/05/2016' : '', 'Format: DD/MM/YYYY'],
    ['Tanggal Masuk *', filled ? '14/07/2025' : '', 'Format: DD/MM/YYYY'],
    ['Tingkat Kelas *', filled ? 'Kelas 3' : '', 'Kelas 1 - 12 / Kelompok A / Kelompok B / Tidak Punya Kelompok'],
    ['Kewarganegaraan *', filled ? 'WNI' : '', 'WNI / WNA'],
    ['NISN *', filled ? '0164428192' : '', '10 digit NISN atau tulis: Belum punya NISN'],
    ['Status NISN', filled ? 'Sudah punya NISN' : '', '[ ] Sudah punya NISN   [ ] Belum punya NISN'],
    ['Jenis Kelamin *', filled ? 'Laki-laki' : '', 'Laki-laki / Perempuan'],
    ['Agama *', filled ? 'Islam' : '', 'Islam / Kristen / Katolik / Hindu / Buddha / Konghucu'],
    ['No Handphone *', filled ? '081326551109' : '', 'Nomor HP orang tua/santri atau Tidak mempunyai nomor handphone'],
  ];

  for (const [label, val, hint] of santriFields) {
    y = drawFieldRow(doc, label, val, y, hint);
  }

  y += 2;
  y = drawSectionBanner(doc, 'B. ALAMAT DOMISILI SANTRI', y);
  const alamatFields: Array<[string, string, string?]> = [
    ['Alamat Lengkap', filled ? 'Jl. Masjid Baitul Muttaqin No. 18' : '', 'Nama jalan / dukuh / dusun'],
    ['RT / RW', filled ? '003 / 002' : '', 'Contoh: 001 / 002'],
    ['Kelurahan / Desa', filled ? 'KLAREYAN' : '', 'Nama desa / kelurahan'],
    ['Kecamatan', filled ? 'PETARUKAN' : '', 'Nama kecamatan'],
    ['Kabupaten / Kota', filled ? 'KABUPATEN PEMALANG' : '', 'Nama kabupaten / kota'],
    ['Provinsi', filled ? 'JAWA TENGAH' : '', 'Nama provinsi'],
    ['Kode Pos', filled ? '52362' : '', '5 digit kode pos'],
  ];

  for (const [label, val, hint] of alamatFields) {
    y = drawFieldRow(doc, label, val, y, hint);
  }

  y += 2;
  y = drawSectionBanner(doc, 'C. KETERANGAN ORANG TUA & WALI SANTRI', y);
  const ortuFields: Array<[string, string, string?]> = [
    ['Nama Ayah Kandung *', filled ? 'H. Muhammad Fauzan' : '', 'Nama lengkap ayah kandung'],
    ['Status Ayah *', filled ? 'Masih Hidup' : '', 'Masih Hidup / Sudah Meninggal / Tidak Diketahui'],
    ['Nama Ibu Kandung *', filled ? 'Hj. Siti Khodijah' : '', 'Nama lengkap ibu kandung'],
    ['Status Ibu *', filled ? 'Masih Hidup' : '', 'Masih Hidup / Sudah Meninggal / Tidak Diketahui'],
    ['Wali Santri *', filled ? 'Ayah Kandung' : '', 'Ayah Kandung / Ibu Kandung / Lainnya'],
    ['Nama Lengkap Wali', filled ? '-' : '', 'Wajib diisi jika memilih Wali: Lainnya'],
  ];

  for (const [label, val, hint] of ortuFields) {
    y = drawFieldRow(doc, label, val, y, hint);
  }

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Catatan: Unggah berkas PDF ini pada menu Santri -> Input Data OCR -> Scan Formulir PDF / Dokumen Lain untuk pengisian otomatis.',
    15,
    287
  );

  const filename = filled
    ? 'contoh-formulir-santri-terisi.pdf'
    : 'formulir-biodata-santri-ocr.pdf';
  return { doc, filename };
}

export async function exportFormulirSantriPdf(
  profil?: ProfilLembaga | null,
  options: OcrFormPdfOptions = {}
): Promise<void> {
  const { doc, filename } = await createFormulirSantriPdf(profil, options);
  doc.save(filename);
}

export async function createFormulirUstadzPdf(
  profil?: ProfilLembaga | null,
  options: OcrFormPdfOptions = {}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<{ doc: any; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const filled = Boolean(options.sampleFilled);

  let y = drawFormHeader(
    doc,
    'FORMULIR BIODATA & PENUGASAN USTADZ EMIS LPQ (DOKUMEN OCR)',
    filled
      ? 'Contoh dokumen PDF terisi siap dipindai menggunakan fitur Input Data OCR tanpa KTP/KK.'
      : 'Isi formulir PDF ini lalu unggah ke menu Ustadz -> Input Data OCR (mendukung PDF & gambar).',
    profil
  );

  y = drawSectionBanner(doc, '1. DATA DIRI USTADZ / USTADZAH', y);
  const dataDiriFields: Array<[string, string, string?]> = [
    ['Gelar Depan', filled ? 'Ust.' : '', 'Opsional, contoh: Prof. Dr. / Ust.'],
    ['Nama Lengkap *', filled ? 'Fadhilah Nur Ilmi' : '', 'Nama lengkap tanpa gelar'],
    ['Gelar Belakang', filled ? 'S.Pd.I' : '', 'Opsional, contoh: S.Pd / M.Pd'],
    ['Status Kepegawaian *', filled ? 'Non PNS' : '', 'PNS / Non PNS / PPPK'],
    ['NPK', filled ? '311233270012' : '', 'Opsional (Nomor Pendidik Kemenag)'],
    ['NIK *', filled ? '3327092901030001' : '', '16 digit NIK sesuai KTP'],
    ['NUPTK', filled ? '' : '', 'Opsional'],
    ['No Handphone *', filled ? '6282372377723' : '', 'Contoh: 6282372377723'],
    ['Email', filled ? 'fadhilah.ilmi@tpqpetarukan.id' : '', 'Opsional'],
    ['NPWP', filled ? '' : '', 'Opsional'],
    ['Jenis Kelamin *', filled ? 'Perempuan' : '', 'Laki-laki / Perempuan'],
    ['Tempat Lahir', filled ? 'Jombang' : '', 'Opsional'],
    ['Tanggal Lahir', filled ? '29/01/2003' : '', 'Format: DD/MM/YYYY'],
    ['Agama *', filled ? 'Islam' : '', 'Islam / Kristen / Katolik / Hindu / Buddha / Konghucu'],
    ['Golongan Darah', filled ? 'O' : '', 'A / B / AB / O / Tidak Tahu'],
    ['Pendidikan Terakhir *', filled ? 'D4 / S1' : '', 'SMA/MA / D3 / D4 / S1 / S2 / S3 / Ma\'had Aly'],
    ['Prodi Terakhir *', filled ? 'Pendidikan Agama Islam' : '', 'Nama program studi / jurusan'],
    ['Tanggal Ijazah *', filled ? '20/08/2024' : '', 'Format: DD/MM/YYYY'],
  ];

  for (const [label, val, hint] of dataDiriFields) {
    y = drawFieldRow(doc, label, val, y, hint);
  }

  y += 2;
  y = drawSectionBanner(doc, '2. INFORMASI TEMPAT TINGGAL', y);
  const tinggalFields: Array<[string, string, string?]> = [
    ['Status Tempat Tinggal *', filled ? 'Milik Sendiri' : '', 'Milik Sendiri / Rumah Orang Tua / Kontrak / Menumpang'],
    ['Provinsi *', filled ? 'JAWA TENGAH' : '', 'Nama provinsi'],
    ['Kabupaten / Kota *', filled ? 'KABUPATEN PEMALANG' : '', 'Nama kabupaten / kota'],
    ['Kecamatan *', filled ? 'PETARUKAN' : '', 'Nama kecamatan'],
    ['Kelurahan / Desa *', filled ? 'KLAREYAN' : '', 'Nama kelurahan / desa'],
    ['RT / RW', filled ? '002 / 001' : '', 'Opsional'],
    ['Alamat *', filled ? 'Jl. Pemuda Gang Mawar No. 7' : '', 'Alamat jalan lengkap'],
    ['Kode Pos *', filled ? '52362' : '', '5 digit kode pos'],
  ];

  for (const [label, val, hint] of tinggalFields) {
    y = drawFieldRow(doc, label, val, y, hint);
  }

  // Halaman 2 agar rapi dan mudah terbaca oleh OCR
  doc.addPage();
  y = 18;
  const tinggalLanjutan: Array<[string, string, string?]> = [
    ['Transportasi ke Pontren *', filled ? 'Sepeda Motor' : '', 'Jalan Kaki / Sepeda / Sepeda Motor / Angkutan Umum / Mobil'],
    ['Jarak Tempat Tinggal *', filled ? '1 - 3 km' : '', '< 1 km / 1 - 3 km / 3 - 5 km / 5 - 10 km / > 10 km'],
    ['Waktu Tempuh *', filled ? '10 - 30 Menit' : '', '< 10 Menit / 10 - 30 Menit / 30 - 60 Menit / > 60 Menit'],
  ];
  for (const [label, val, hint] of tinggalLanjutan) {
    y = drawFieldRow(doc, label, val, y, hint);
  }

  y += 3;
  y = drawSectionBanner(doc, '3. INFORMASI KELUARGA *', y);
  const keluargaFields: Array<[string, string, string?]> = [
    ['Nama Ibu Kandung *', filled ? 'Siti Rahmah' : '', 'Nama lengkap ibu kandung'],
    ['Status Perkawinan *', filled ? 'Belum Kawin' : '', 'Kawin / Belum Kawin / Duda/Janda'],
    ['Nomor KK', filled ? '3327091102000018' : '', 'Opsional (16 digit Nomor KK)'],
  ];
  for (const [label, val, hint] of keluargaFields) {
    y = drawFieldRow(doc, label, val, y, hint);
  }

  y += 3;
  y = drawSectionBanner(doc, '4. PENUGASAN USTADZ', y);
  const penugasanFields: Array<[string, string, string?]> = [
    ['Tanggal Efektif *', filled ? '05/01/2025' : '', 'Format: DD/MM/YYYY'],
    ['Fungsi / Jabatan', filled ? 'Ustadz' : '', 'Ustadz / Kepala TPQ / Pembina Tahfidz / Lainnya'],
    ['TMT Ustadz / SK PTK', filled ? '05/01/2025' : '', 'Opsional (Format: DD/MM/YYYY)'],
    ['Status Penugasan *', filled ? 'Aktif Mengajar' : '', 'Aktif Mengajar / Tugas Tambahan / Cuti / Mutasi'],
    ['Instansi Pengeluar SK *', filled ? 'Kepala TPQ / LPQ' : '', 'Yayasan / Kepala TPQ / BADKO LPQ / Kemenag'],
    ['Nomor SK *', filled ? 'SK/014/TPQ-PTR/I/2025' : '', 'Nomor Surat Keputusan'],
    ['Tanggal SK *', filled ? '02/01/2025' : '', 'Format: DD/MM/YYYY'],
    ['Jenis SK *', filled ? 'SK Pengangkatan Ustadz Tetap' : '', 'SK Pengangkatan Ustadz Tetap / Honorer / Pembagian Tugas'],
  ];
  for (const [label, val, hint] of penugasanFields) {
    y = drawFieldRow(doc, label, val, y, hint);
  }

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Catatan: Unggah berkas PDF ini pada menu Ustadz -> Input Data OCR -> Scan Formulir PDF / SK / Ijazah untuk ekstraksi otomatis.',
    15,
    285
  );

  const filename = filled
    ? 'contoh-formulir-ustadz-terisi.pdf'
    : 'formulir-biodata-ustadz-ocr.pdf';
  return { doc, filename };
}

export async function exportFormulirUstadzPdf(
  profil?: ProfilLembaga | null,
  options: OcrFormPdfOptions = {}
): Promise<void> {
  const { doc, filename } = await createFormulirUstadzPdf(profil, options);
  doc.save(filename);
}
