import type {
  AlamatData,
  MudirData,
  ProfilLembaga,
  RombelRecord,
  SantriRecord,
  SaranaPrasaranaData,
  SuratPengajuan,
  TpqBinaanRecord,
  UstadzRecord,
} from '../types';

type RowObject = Record<string, string | number>;

function sanitizeFilename(input: string): string {
  const clean = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || 'lpq-petarukan';
}

function dateStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatAlamatLengkap(a: AlamatData): string {
  const rtRw = a.rt || a.rw ? `RT ${a.rt || '-'} / RW ${a.rw || '-'}` : '';
  return [a.jalan, rtRw, a.desa, a.kecamatan, a.kabupaten, a.provinsi, a.kodePos]
    .filter((part) => Boolean(part && part.trim()))
    .join(', ');
}

function computeColWidths(rows: RowObject[]): Array<{ wch: number }> {
  if (rows.length === 0) return [];
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    const maxLen = rows.reduce((acc, row) => {
      const val = row[key] == null ? '' : String(row[key]);
      return Math.max(acc, val.length);
    }, key.length);
    return { wch: Math.min(48, Math.max(12, maxLen + 3)) };
  });
}

function buildSheet(
  XLSX: typeof import('xlsx'),
  rows: RowObject[],
  emptyColumns: string[]
) {
  if (rows.length === 0) {
    const emptyRow: RowObject = {};
    emptyColumns.forEach((col, idx) => {
      emptyRow[col] = idx === 0 ? 'Belum ada data yang dimasukkan' : '';
    });
    const ws = XLSX.utils.json_to_sheet([emptyRow]);
    ws['!cols'] = computeColWidths([emptyRow]);
    return ws;
  }
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = computeColWidths(rows);
  return ws;
}

function mapSantriRows(santriList: SantriRecord[]): RowObject[] {
  return santriList.map((s, idx) => ({
    No: idx + 1,
    Nama_Santri: s.nama,
    NIK: s.belumPunyaNik ? 'Belum punya NIK' : String(s.nikAnak || ''),
    NISN: s.belumPunyaNisn ? 'Belum punya NISN' : String(s.nisn || ''),
    Tempat_Lahir: s.tempatLahir || '',
    Tanggal_Lahir: s.tglLahir || '',
    Tanggal_Masuk: s.tanggalMasuk || '',
    Tingkat_Kelas: s.tingkatKelas || '',
    Kewarganegaraan: s.kewarganegaraan || 'WNI',
    Jenis_Kelamin: s.jenisKelamin || '',
    Agama: s.agama || '',
    No_Handphone: s.tidakPunyaNoHp ? 'Tidak mempunyai nomor handphone' : String(s.noHp || ''),
    Nama_Ayah_Kandung: s.ayah?.nama || '',
    Status_Ayah: s.ayah?.status || '',
    Nama_Ibu_Kandung: s.ibu?.nama || '',
    Status_Ibu: s.ibu?.status || '',
    Wali: s.waliTipe || s.waliHubungan || '',
    Nama_Lengkap_Wali: s.waliNama || '',
    Metode_Entri: s.metode === 'ekstraksi' ? 'Ekstraksi AI' : 'Manual',
    Tanggal_Entri: s.createdAt || '',
  }));
}

function mapUstadzRows(ustadzList: UstadzRecord[]): RowObject[] {
  return ustadzList.map((u, idx) => ({
    No: idx + 1,
    Gelar_Depan: u.gelarDepan || '',
    Nama_Lengkap: u.nama,
    Gelar_Belakang: u.gelarBelakang || '',
    Nama_Dengan_Gelar: [u.gelarDepan, u.nama, u.gelarBelakang].filter(Boolean).join(' '),
    Status_Kepegawaian: u.statusKepegawaian || '',
    NPK: String(u.npk || ''),
    NIK: String(u.nik || ''),
    NUPTK: String(u.nuptk || ''),
    No_Handphone: String(u.noHp || ''),
    Email: u.email || '',
    NPWP: String(u.npwp || ''),
    Jenis_Kelamin: u.jenisKelamin || '',
    Tempat_Lahir: u.tempatLahir || '',
    Tanggal_Lahir: u.tglLahir || '',
    Agama: u.agama || '',
    Golongan_Darah: u.golonganDarah || '',
    Pendidikan_Terakhir: u.pendidikanTerakhir || '',
    Prodi_Terakhir: u.prodiTerakhir || '',
    Tanggal_Ijazah: u.tanggalIjazah || '',
    Status_Tempat_Tinggal: u.statusTempatTinggal || '',
    Provinsi: u.alamat?.provinsi || '',
    Kabupaten_Kota: u.alamat?.kabupaten || '',
    Kecamatan: u.alamat?.kecamatan || '',
    Kelurahan_Desa: u.alamat?.desa || '',
    RT: String(u.alamat?.rt || ''),
    RW: String(u.alamat?.rw || ''),
    Alamat: u.alamat?.jalan || formatAlamatLengkap(u.alamat),
    Kode_Pos: String(u.alamat?.kodePos || ''),
    Transportasi: u.transportasi || '',
    Jarak_Tempat_Tinggal: u.jarakTempuh || '',
    Waktu_Tempuh: u.waktuTempuh || '',
    Nama_Ibu_Kandung: u.ibuNama || '',
    Status_Perkawinan: u.statusPerkawinan || '',
    Nomor_KK: String(u.noKk || ''),
    Tanggal_Efektif: u.penugasan?.tanggalEfektif || '',
    Fungsi_Jabatan: u.penugasan?.fungsiJabatan || '',
    TMT_Ustadz: u.penugasan?.tmtUstadz || '',
    Status_Penugasan: u.penugasan?.statusPenugasan || '',
    Instansi_SK: u.penugasan?.instansiSk || '',
    No_SK: u.penugasan?.noSk || '',
    Tanggal_SK: u.penugasan?.tanggalSk || '',
    Jenis_SK: u.penugasan?.jenisSk || '',
    File_SK: u.penugasan?.fileSkName || '',
    Metode_Entri: u.metode === 'ekstraksi' ? 'Ekstraksi AI' : 'Manual',
    Tanggal_Entri: u.createdAt || '',
  }));
}

function mapRombelRows(rombelList: RombelRecord[]): RowObject[] {
  return rombelList.map((r, idx) => ({
    No: idx + 1,
    Nama_Rombel: r.namaRombel,
    Tingkat_Jilid: r.tingkat,
    Wali_Kelas_Ustadz: r.waliKelas || '-',
    Jumlah_Santri: r.jumlahSantri,
    Jadwal_Belajar: r.jadwal || '-',
  }));
}

function mapSarprasRows(sarpras: SaranaPrasaranaData): RowObject[] {
  const rows: RowObject[] = [
    {
      Kelompok: 'Data Lahan & Gedung',
      Uraian: 'Luas Tanah (m2)',
      Kategori_Status: sarpras.statusTanah,
      Jumlah_Nilai: sarpras.luasTanahM2 || '0',
      Kondisi_Keterangan: '-',
    },
    {
      Kelompok: 'Data Lahan & Gedung',
      Uraian: 'Luas Bangunan (m2)',
      Kategori_Status: sarpras.statusTanah,
      Jumlah_Nilai: sarpras.luasBangunanM2 || '0',
      Kondisi_Keterangan: '-',
    },
    {
      Kelompok: 'Data Lahan & Gedung',
      Uraian: 'Jumlah Ruangan Belajar',
      Kategori_Status: 'Ruang Belajar',
      Jumlah_Nilai: sarpras.jumlahRuangan || '0',
      Kondisi_Keterangan: '-',
    },
    {
      Kelompok: 'Utilitas Pendukung',
      Uraian: 'Sumber Listrik',
      Kategori_Status: 'Utilitas',
      Jumlah_Nilai: sarpras.sumberListrik,
      Kondisi_Keterangan: '-',
    },
    {
      Kelompok: 'Utilitas Pendukung',
      Uraian: 'Koneksi Internet',
      Kategori_Status: 'Utilitas',
      Jumlah_Nilai: sarpras.koneksiInternet,
      Kondisi_Keterangan: '-',
    },
  ];

  sarpras.items.forEach((item) => {
    rows.push({
      Kelompok: 'Perlengkapan & Alat',
      Uraian: item.nama,
      Kategori_Status: item.kategori,
      Jumlah_Nilai: item.jumlah,
      Kondisi_Keterangan: item.kondisi,
    });
  });

  return rows;
}

function mapSuratRows(suratList: SuratPengajuan[]): RowObject[] {
  return suratList.map((s, idx) => ({
    No: idx + 1,
    ID_Dokumen: s.docId || '-',
    Nomor_Surat: s.nomorSurat || '-',
    Nama_Ustadz: s.ustadzNama,
    NIK_Ustadz: String(s.ustadzNik || ''),
    Lembaga: s.lembagaNama,
    Jenis_Surat: s.jenisSurat,
    Tahun_Ajaran: s.tahunAjaran || '-',
    Keperluan: s.keperluan || '-',
    Status: s.status,
    Tanggal_Ajukan: s.tanggalAjukan,
    Tanggal_Terbit: s.tanggalTerbit || '-',
    Penanda_Tangan: s.pimpinanNama || '-',
  }));
}

function mapProfilMudirRows(profil: ProfilLembaga | null, mudir: MudirData | null): RowObject[] {
  return [
    { Bagian: 'Profil Lembaga', Kolom: 'Nama Lembaga', Nilai: profil?.lembagaNama || '-' },
    { Bagian: 'Profil Lembaga', Kolom: 'NSPQ', Nilai: String(profil?.nspq || '-') },
    { Bagian: 'Profil Lembaga', Kolom: 'Nama Operator / Penguji', Nilai: profil?.pengujiNama || '-' },
    { Bagian: 'Profil Lembaga', Kolom: 'Jabatan Operator', Nilai: profil?.jabatan || '-' },
    { Bagian: 'Profil Lembaga', Kolom: 'Nomor HP / WA', Nilai: String(profil?.nomorHp || '-') },
    { Bagian: 'Profil Lembaga', Kolom: 'Alamat Jalan / Dusun', Nilai: profil?.alamatLembaga || '-' },
    { Bagian: 'Profil Lembaga', Kolom: 'RT / RW', Nilai: `${profil?.rt || '-'} / ${profil?.rw || '-'}` },
    { Bagian: 'Profil Lembaga', Kolom: 'Desa / Kelurahan', Nilai: profil?.desa || '-' },
    { Bagian: 'Profil Lembaga', Kolom: 'Kecamatan', Nilai: profil?.kecamatan || '-' },
    { Bagian: 'Profil Lembaga', Kolom: 'Kabupaten / Kota', Nilai: profil?.kabupaten || '-' },
    { Bagian: 'Profil Lembaga', Kolom: 'Provinsi', Nilai: profil?.provinsi || '-' },
    { Bagian: 'Profil Lembaga', Kolom: 'Kode Pos', Nilai: String(profil?.kodePos || '-') },
    { Bagian: 'Mudir / Pimpinan', Kolom: 'Nama Lengkap Mudir', Nilai: mudir?.nama || '-' },
    { Bagian: 'Mudir / Pimpinan', Kolom: 'NIK Mudir', Nilai: String(mudir?.nik || '-') },
    { Bagian: 'Mudir / Pimpinan', Kolom: 'Jabatan', Nilai: mudir?.jabatan || '-' },
    { Bagian: 'Mudir / Pimpinan', Kolom: 'Nomor HP Mudir', Nilai: String(mudir?.noHp || '-') },
    { Bagian: 'Mudir / Pimpinan', Kolom: 'Pendidikan Terakhir', Nilai: mudir?.pendidikanTerakhir || '-' },
    { Bagian: 'Mudir / Pimpinan', Kolom: 'Nomor SK Pengangkatan', Nilai: mudir?.noSkPengangkatan || '-' },
    { Bagian: 'Mudir / Pimpinan', Kolom: 'Tanggal SK', Nilai: mudir?.tanggalSk || '-' },
    { Bagian: 'Mudir / Pimpinan', Kolom: 'Alamat Mudir', Nilai: mudir?.alamat || '-' },
  ];
}

export async function exportSantriToExcel(
  santriList: SantriRecord[],
  lembagaNama?: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = buildSheet(XLSX, mapSantriRows(santriList), [
    'No',
    'Nama_Santri',
    'NIK_Anak',
    'No_KK',
    'Alamat_Lengkap',
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Santri');
  XLSX.writeFile(wb, `data-santri-${sanitizeFilename(lembagaNama || '')}-${dateStamp()}.xlsx`);
}

export async function exportUstadzToExcel(
  ustadzList: UstadzRecord[],
  lembagaNama?: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = buildSheet(XLSX, mapUstadzRows(ustadzList), [
    'No',
    'NIK',
    'Nama_Lengkap',
    'Nama_Ibu_Kandung',
    'Alamat_Lengkap',
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Ustadz');
  XLSX.writeFile(wb, `data-ustadz-${sanitizeFilename(lembagaNama || '')}-${dateStamp()}.xlsx`);
}

export async function exportRombelToExcel(
  rombelList: RombelRecord[],
  lembagaNama?: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = buildSheet(XLSX, mapRombelRows(rombelList), [
    'No',
    'Nama_Rombel',
    'Tingkat_Jilid',
    'Wali_Kelas_Ustadz',
    'Jumlah_Santri',
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Rombongan_Belajar');
  XLSX.writeFile(wb, `data-rombel-${sanitizeFilename(lembagaNama || '')}-${dateStamp()}.xlsx`);
}

export async function exportSarprasToExcel(
  sarpras: SaranaPrasaranaData,
  lembagaNama?: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = buildSheet(XLSX, mapSarprasRows(sarpras), [
    'Kelompok',
    'Uraian',
    'Kategori_Status',
    'Jumlah_Nilai',
    'Kondisi_Keterangan',
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Sarana_Prasarana');
  XLSX.writeFile(wb, `data-sarpras-${sanitizeFilename(lembagaNama || '')}-${dateStamp()}.xlsx`);
}

export async function exportSuratToExcel(
  suratList: SuratPengajuan[],
  lembagaNama?: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = buildSheet(XLSX, mapSuratRows(suratList), [
    'No',
    'ID_Dokumen',
    'Nama_Ustadz',
    'Jenis_Surat',
    'Status',
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar_Surat');
  XLSX.writeFile(wb, `arsip-surat-${sanitizeFilename(lembagaNama || '')}-${dateStamp()}.xlsx`);
}

export async function exportAllDataToExcel(params: {
  profil: ProfilLembaga | null;
  mudir: MudirData | null;
  sarpras: SaranaPrasaranaData;
  rombelList: RombelRecord[];
  santriList: SantriRecord[];
  ustadzList: UstadzRecord[];
  suratList: SuratPengajuan[];
}): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(XLSX, mapProfilMudirRows(params.profil, params.mudir), ['Bagian', 'Kolom', 'Nilai']),
    'Profil_dan_Mudir'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(XLSX, mapSantriRows(params.santriList), [
      'No',
      'Nama_Santri',
      'NIK_Anak',
      'No_KK',
      'Alamat_Lengkap',
    ]),
    'Data_Santri'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(XLSX, mapUstadzRows(params.ustadzList), [
      'No',
      'NIK',
      'Nama_Lengkap',
      'Nama_Ibu_Kandung',
      'Alamat_Lengkap',
    ]),
    'Data_Ustadz'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(XLSX, mapRombelRows(params.rombelList), [
      'No',
      'Nama_Rombel',
      'Tingkat_Jilid',
      'Wali_Kelas_Ustadz',
      'Jumlah_Santri',
    ]),
    'Rombongan_Belajar'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(XLSX, mapSarprasRows(params.sarpras), [
      'Kelompok',
      'Uraian',
      'Kategori_Status',
      'Jumlah_Nilai',
      'Kondisi_Keterangan',
    ]),
    'Sarana_Prasarana'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(XLSX, mapSuratRows(params.suratList), [
      'No',
      'ID_Dokumen',
      'Nama_Ustadz',
      'Jenis_Surat',
      'Status',
    ]),
    'Daftar_Surat'
  );

  const fileSlug = sanitizeFilename(params.profil?.lembagaNama || 'badko-lpq-petarukan');
  XLSX.writeFile(wb, `rekap-data-${fileSlug}-${dateStamp()}.xlsx`);
}

export async function exportKoordinasiTpqToExcel(
  tpqList: TpqBinaanRecord[],
  suratList: SuratPengajuan[]
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  const tpqRows: RowObject[] = tpqList.map((t, idx) => ({
    No: idx + 1,
    Nama_TPQ: t.namaTpq,
    NSPQ: t.nspq || '-',
    Kepala_TPQ: t.kepalaTpq || '-',
    Desa: t.desa || '-',
    Kecamatan: t.kecamatan || 'PETARUKAN',
    Nomor_HP: t.nomorHp || '-',
    Jumlah_Santri: t.jumlahSantri,
    Jumlah_Ustadz: t.jumlahUstadz,
    Jumlah_Rombel: t.jumlahRombel,
    Status_Koordinasi: t.statusKoordinasi,
    Catatan_Pembinaan: t.catatanKoordinasi || '-',
    Terakhir_Diperbarui: t.terakhirDiperbarui || '-',
  }));

  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(XLSX, tpqRows, [
      'No',
      'Nama_TPQ',
      'NSPQ',
      'Kepala_TPQ',
      'Desa',
      'Jumlah_Santri',
      'Jumlah_Ustadz',
      'Status_Koordinasi',
    ]),
    'Rekap_TPQ_Binaan'
  );

  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(XLSX, mapSuratRows(suratList), [
      'No',
      'ID_Dokumen',
      'Lembaga',
      'Nama_Ustadz',
      'Jenis_Surat',
      'Status',
    ]),
    'Monitoring_Surat_TPQ'
  );

  XLSX.writeFile(wb, `rekap-koordinasi-badko-petarukan-${dateStamp()}.xlsx`);
}
