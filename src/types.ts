export type AuthRole = 'operator' | 'kepala_tpq' | 'pimpinan' | 'admin';
export type UserRole = AuthRole | 'publik';

export interface ProfilLembaga {
  pengujiNama: string;
  jabatan: string;
  lembagaNama: string;
  nspq: string;
  alamatLembaga: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi?: string;
  provinsiId?: string;
  kabupatenId?: string;
  kecamatanId?: string;
  desaId?: string;
  rt?: string;
  rw?: string;
  kodePos?: string;
  nomorHp: string;
  logoDataUrl?: string;
}

export interface MudirData {
  nama: string;
  nik: string;
  jabatan: string;
  noHp: string;
  pendidikanTerakhir: string;
  noSkPengangkatan: string;
  tanggalSk: string;
  alamat: string;
  ttdDataUrl?: string;
}

export interface SaranaItem {
  id: string;
  nama: string;
  kategori: 'Ruang Belajar' | 'Perlengkapan Mengajar' | 'Sanitasi' | 'Lainnya';
  jumlah: number;
  kondisi: 'Baik' | 'Rusak Ringan' | 'Rusak Berat';
}

export interface SaranaPrasaranaData {
  luasTanahM2: string;
  luasBangunanM2: string;
  statusTanah: 'Milik Sendiri / Wakaf' | 'Sewa / Pinjam Pakai' | 'Menumpang';
  jumlahRuangan: string;
  sumberListrik: 'Ada (PLN)' | 'Ada (Non-PLN)' | 'Tidak Ada';
  koneksiInternet: 'Ada' | 'Tidak Ada';
  items: SaranaItem[];
}

export interface RombelRecord {
  id: string;
  namaRombel: string;
  tingkat: string;
  waliKelas: string;
  jumlahSantri: number;
  jadwal: string;
}

export interface OrangTuaData {
  status: string;
  nik: string;
  nama: string;
  tempatLahir: string;
  tglLahir: string;
  pekerjaan: string;
}

export interface AlamatData {
  provinsiId?: string;
  provinsi: string;
  kabupatenId?: string;
  kabupaten: string;
  kecamatanId?: string;
  kecamatan: string;
  desaId?: string;
  desa: string;
  jalan: string;
  rt: string;
  rw: string;
  kodePos: string;
}

export interface SantriRecord {
  id: string;
  nikAnak: string;
  noKk: string;
  nama: string;
  tempatLahir: string;
  tglLahir: string;
  jenisKelamin: string;
  agama: string;
  alamat: AlamatData;
  ayah: OrangTuaData;
  ibu: OrangTuaData;
  waliNama: string;
  waliHubungan: string;
  metode: 'manual' | 'ekstraksi';
  durasiDetik: number;
  createdAt: string;
}

export interface UstadzRecord {
  id: string;
  nik: string;
  gelarDepan: string;
  nama: string;
  gelarBelakang: string;
  tempatLahir: string;
  tglLahir: string;
  jenisKelamin: string;
  agama: string;
  golonganDarah: string;
  statusPerkawinan: string;
  pekerjaan: string;
  alamat: AlamatData;
  ibuNama: string;
  noKk: string;
  namaPasangan: string;
  jumlahAnak: string;
  metode: 'manual' | 'ekstraksi';
  durasiDetik: number;
  createdAt: string;
}

export type JenisSurat =
  | 'Surat Tugas Mengajar'
  | 'Surat Keterangan Aktif'
  | 'Surat Rekomendasi';

export interface SuratPengajuan {
  localId: string;
  docId?: string;
  ustadzId: string;
  ustadzNama: string;
  ustadzNik: string;
  lembagaNama: string;
  lembagaNspq?: string;
  lembagaLogo?: string;
  alamatLembaga: string;
  jenisSurat: JenisSurat;
  nomorSurat: string;
  keperluan: string;
  tahunAjaran: string;
  status: 'Pending' | 'Disetujui' | 'Ditolak';
  tanggalAjukan: string;
  tanggalTerbit?: string;
  pimpinanNama?: string;
  pimpinanJabatan?: string;
  ttdDataUrl?: string;
  catatanPenolakan?: string;
}

export interface TpqBinaanRecord {
  id: string;
  namaTpq: string;
  nspq: string;
  kepalaTpq: string;
  desa: string;
  kecamatan: string;
  nomorHp: string;
  jumlahSantri: number;
  jumlahUstadz: number;
  jumlahRombel: number;
  statusKoordinasi: 'Aktif Terbina' | 'Perlu Pendampingan' | 'Menunggu Verifikasi';
  catatanKoordinasi?: string;
  terakhirDiperbarui: string;
}

export interface EdaranBadko {
  id: string;
  judul: string;
  isi: string;
  tanggalAgenda: string;
  sasaran: 'Semua TPQ' | 'Kepala TPQ' | 'Operator TPQ';
  prioritas: 'Informasi' | 'Penting' | 'Segera';
  dibuatOleh: string;
  createdAt: string;
}

export interface PublicVerifiedDoc {
  id: string;
  nama: string;
  jenisSurat: string;
  lembaga: string;
  tanggalTerbit: string;
  status: string;
}

export interface AdminStats {
  totalLogs: number;
  manualCount: number;
  aiCount: number;
  manualAvgSeconds: number;
  aiAvgSeconds: number;
  efficiencyPercent: number;
  santriManualAvg: number;
  santriAiAvg: number;
  ustadzManualAvg: number;
  ustadzAiAvg: number;
  kuisionerCount: number;
  kuisionerAvgScore: number;
  recentLogs: Array<{
    timestamp: string;
    pengujiNama: string;
    lembagaNama: string;
    jenisEntri: string;
    metode: string;
    durasiDetik: number;
  }>;
}
