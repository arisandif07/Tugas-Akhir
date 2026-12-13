import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FilePlus2,
  FileText,
  Info,
  LayoutDashboard,
  Megaphone,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import type {
  AlamatData,
  EdaranBadko,
  JenisSurat,
  MudirData,
  OrangTuaData,
  ProfilLembaga,
  RombelRecord,
  SantriRecord,
  SaranaItem,
  SaranaPrasaranaData,
  SuratPengajuan,
  UstadzRecord,
} from '../types';
import {
  buildSantriKkPrompt,
  buildUstadzKkPrompt,
  buildUstadzKtpPrompt,
  callGeminiExtraction,
  normalizeJenisKelamin,
  normalizeStatusOrtu,
  normalizeStatusPerkawinan,
} from '../lib/geminiPrompts';
import {
  exportRombelToExcel,
  exportSantriToExcel,
  exportSarprasToExcel,
  exportUstadzToExcel,
} from '../lib/excelExport';
import { compressImageToJpeg, compressLogoImage } from '../lib/imageCompression';
import { exportSuratToPdf } from '../lib/pdfExport';
import {
  SUS_LIKERT_OPTIONS,
  SUS_STATEMENTS,
  calculateSusContributions,
  calculateSusScore,
  interpretSusScore,
  type SusInterpretation,
} from '../lib/sus';
import { LpqEmblem } from './LpqEmblem';
import { SidebarLayout, type SidebarMenuItem } from './SidebarLayout';
import { SignaturePadInput } from './SignaturePadInput';
import { SuratPrintModal } from './SuratPrintModal';
import { WilayahSelector } from './WilayahSelector';

type OperatorTab =
  | 'dashboard'
  | 'profil'
  | 'mudir'
  | 'sarpras'
  | 'santri'
  | 'ustadz'
  | 'rombel'
  | 'surat'
  | 'arsip'
  | 'kuesioner';
type DashboardBottomTab = 'santri' | 'ustadz' | 'rombel' | 'sarpras' | 'surat' | 'disetujui';

interface OperatorWorkspaceProps {
  profil: ProfilLembaga | null;
  onSaveProfil: (profil: ProfilLembaga) => void;
  mudir: MudirData | null;
  onSaveMudir: (mudir: MudirData) => void;
  sarpras: SaranaPrasaranaData;
  onSaveSarpras: (data: SaranaPrasaranaData) => void;
  rombelList: RombelRecord[];
  onAddRombel: (record: RombelRecord) => void;
  onDeleteRombel: (id: string) => void;
  santriList: SantriRecord[];
  onAddSantri: (record: SantriRecord) => void;
  onDeleteSantri: (id: string) => void;
  ustadzList: UstadzRecord[];
  onAddUstadz: (record: UstadzRecord) => void;
  onDeleteUstadz: (id: string) => void;
  suratList: SuratPengajuan[];
  onAddSurat: (surat: SuratPengajuan) => void;
  edaranList?: EdaranBadko[];
  onLogout?: () => void;
}

const EMPTY_ALAMAT: AlamatData = {
  provinsi: 'JAWA TENGAH',
  kabupaten: 'KABUPATEN PEMALANG',
  kecamatan: 'PETARUKAN',
  desa: '',
  jalan: '',
  rt: '',
  rw: '',
  kodePos: '',
};

const EMPTY_ORTU: OrangTuaData = {
  status: 'Hidup',
  nik: '',
  nama: '',
  tempatLahir: '',
  tglLahir: '',
  pekerjaan: '',
};

type SantriOcrStep = 'INPUT_NIK' | 'UPLOAD_KK' | 'FORM';
type UstadzOcrStep = 'UPLOAD_KTP' | 'UPLOAD_KK_USTADZ' | 'FORM';

function readImagePreviewDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca pratinjau berkas gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });
}

export const OperatorWorkspace: React.FC<OperatorWorkspaceProps> = ({
  profil,
  onSaveProfil,
  mudir,
  onSaveMudir,
  sarpras,
  onSaveSarpras,
  rombelList,
  onAddRombel,
  onDeleteRombel,
  santriList,
  onAddSantri,
  onDeleteSantri,
  ustadzList,
  onAddUstadz,
  onDeleteUstadz,
  suratList,
  onAddSurat,
  edaranList = [],
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<OperatorTab>('dashboard');
  const [dashboardBottomTab, setDashboardBottomTab] = useState<DashboardBottomTab>('santri');
  const [notice, setNotice] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(
    null
  );
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);

  const runExcelExport = async (key: string, label: string, task: () => Promise<void>) => {
    setExportingKey(key);
    try {
      await task();
      setNotice({
        type: 'success',
        text: `File Excel (${label}) berhasil diunduh.`,
      });
    } catch {
      setNotice({
        type: 'error',
        text: `Gagal membuat file Excel (${label}). Silakan coba lagi.`,
      });
    } finally {
      setExportingKey(null);
    }
  };

  const runPdfExport = async (surat: SuratPengajuan) => {
    setExportingPdfId(surat.localId);
    try {
      await exportSuratToPdf(surat, profil, mudir);
      setNotice({
        type: 'success',
        text: `Surat "${surat.jenisSurat}" (${surat.ustadzNama}) berhasil diunduh dalam format PDF.`,
      });
    } catch {
      setNotice({
        type: 'error',
        text: 'Gagal membuat file PDF surat. Silakan coba lagi.',
      });
    } finally {
      setExportingPdfId(null);
    }
  };

  // Profil form state
  const [profilForm, setProfilForm] = useState<ProfilLembaga>(
    profil ?? {
      pengujiNama: '',
      jabatan: 'Operator LPQ',
      lembagaNama: '',
      nspq: '',
      logoDataUrl: '',
      alamatLembaga: '',
      desa: '',
      kecamatan: 'PETARUKAN',
      kabupaten: 'KABUPATEN PEMALANG',
      provinsi: 'JAWA TENGAH',
      provinsiId: '',
      kabupatenId: '',
      kecamatanId: '',
      desaId: '',
      rt: '',
      rw: '',
      kodePos: '',
      nomorHp: '',
    }
  );
  const [profilErrors, setProfilErrors] = useState<Record<string, string>>({});
  const [profilSavedStamp, setProfilSavedStamp] = useState<string>('');

  useEffect(() => {
    if (profil) {
      setProfilForm(profil);
    }
  }, [profil]);

  // Mudir / Pimpinan state
  const [mudirForm, setMudirForm] = useState<MudirData>(
    mudir ?? {
      nama: '',
      nik: '',
      jabatan: 'Mudir / Kepala LPQ',
      noHp: '',
      pendidikanTerakhir: 'S1',
      noSkPengangkatan: '',
      tanggalSk: '',
      alamat: '',
      ttdDataUrl: '',
    }
  );

  // Sarana Prasarana state
  const [sarprasForm, setSarprasForm] = useState<SaranaPrasaranaData>(sarpras);
  const [saranaItemNama, setSaranaItemNama] = useState('');
  const [saranaItemKategori, setSaranaItemKategori] =
    useState<SaranaItem['kategori']>('Ruang Belajar');
  const [saranaItemJumlah, setSaranaItemJumlah] = useState('1');
  const [saranaItemKondisi, setSaranaItemKondisi] = useState<SaranaItem['kondisi']>('Baik');

  // Rombongan Belajar state
  const [rombelNama, setRombelNama] = useState('');
  const [rombelTingkat, setRombelTingkat] = useState('Jilid 1');
  const [rombelWaliKelas, setRombelWaliKelas] = useState('');
  const [rombelJumlahSantri, setRombelJumlahSantri] = useState('15');
  const [rombelJadwal, setRombelJadwal] = useState('Senin–Sabtu 15.30–17.00');

  // Pencatatan waktu entri di latar belakang (tanpa tampilan stopwatch)
  const entryStartRef = useRef<number>(Date.now());
  const resetSilentTimer = () => {
    entryStartRef.current = Date.now();
  };
  const getSilentDurationSeconds = () =>
    Math.max(1, Math.round((Date.now() - entryStartRef.current) / 1000));

  // Santri form state
  const [santriFormMode, setSantriFormMode] = useState<'manual' | 'ekstraksi' | null>(null);
  const [santriMetode, setSantriMetode] = useState<'manual' | 'ekstraksi'>('ekstraksi');
  const [santriOcrStep, setSantriOcrStep] = useState<SantriOcrStep>('INPUT_NIK');
  const [santriKkFile, setSantriKkFile] = useState<File | null>(null);
  const [santriNik, setSantriNik] = useState('');
  const [santriNoKk, setSantriNoKk] = useState('');
  const [santriNama, setSantriNama] = useState('');
  const [santriTempatLahir, setSantriTempatLahir] = useState('');
  const [santriTglLahir, setSantriTglLahir] = useState('');
  const [santriGender, setSantriGender] = useState('Laki-laki');
  const [santriAgama, setSantriAgama] = useState('Islam');
  const [santriAlamat, setSantriAlamat] = useState<AlamatData>(EMPTY_ALAMAT);
  const [santriAyah, setSantriAyah] = useState<OrangTuaData>(EMPTY_ORTU);
  const [santriIbu, setSantriIbu] = useState<OrangTuaData>(EMPTY_ORTU);
  const [santriWaliNama, setSantriWaliNama] = useState('');
  const [santriWaliHubungan, setSantriWaliHubungan] = useState('');
  const [santriPreviewUrl, setSantriPreviewUrl] = useState('');
  const [santriExtracting, setSantriExtracting] = useState(false);
  const [santriSaving, setSantriSaving] = useState(false);

  // Ustadz form state
  const [ustadzFormMode, setUstadzFormMode] = useState<'manual' | 'ekstraksi' | null>(null);
  const [ustadzMetode, setUstadzMetode] = useState<'manual' | 'ekstraksi'>('ekstraksi');
  const [ustadzOcrStep, setUstadzOcrStep] = useState<UstadzOcrStep>('UPLOAD_KTP');
  const [ustadzKtpFile, setUstadzKtpFile] = useState<File | null>(null);
  const [ustadzKkFile, setUstadzKkFile] = useState<File | null>(null);
  const [ustadzNik, setUstadzNik] = useState('');
  const [ustadzGelarDepan, setUstadzGelarDepan] = useState('');
  const [ustadzNama, setUstadzNama] = useState('');
  const [ustadzGelarBelakang, setUstadzGelarBelakang] = useState('');
  const [ustadzTempatLahir, setUstadzTempatLahir] = useState('');
  const [ustadzTglLahir, setUstadzTglLahir] = useState('');
  const [ustadzGender, setUstadzGender] = useState('Laki-laki');
  const [ustadzAgama, setUstadzAgama] = useState('Islam');
  const [ustadzGolDarah, setUstadzGolDarah] = useState('-');
  const [ustadzStatusKawin, setUstadzStatusKawin] = useState('Kawin');
  const [ustadzPekerjaan, setUstadzPekerjaan] = useState('Guru / Ustadz LPQ');
  const [ustadzAlamat, setUstadzAlamat] = useState<AlamatData>(EMPTY_ALAMAT);
  const [ustadzIbuNama, setUstadzIbuNama] = useState('');
  const [ustadzNoKk, setUstadzNoKk] = useState('');
  const [ustadzPasangan, setUstadzPasangan] = useState('');
  const [ustadzJumlahAnak, setUstadzJumlahAnak] = useState('0');
  const [ustadzKtpPreview, setUstadzKtpPreview] = useState('');
  const [ustadzKkPreview, setUstadzKkPreview] = useState('');
  const [ustadzExtracting, setUstadzExtracting] = useState<'ktp' | 'kk' | null>(null);
  const [ustadzSaving, setUstadzSaving] = useState(false);

  // Pengajuan surat state
  const [selectedUstadzId, setSelectedUstadzId] = useState('');
  const [jenisSurat, setJenisSurat] = useState<JenisSurat>('Surat Tugas Mengajar');
  const [nomorSurat, setNomorSurat] = useState('');
  const [tahunAjaran, setTahunAjaran] = useState('2026/2027');
  const [keperluan, setKeperluan] = useState('');

  // Arsip & Cetak
  const [filterStatus, setFilterStatus] = useState<'semua' | 'Pending' | 'Disetujui' | 'Ditolak'>(
    'semua'
  );
  const [previewSurat, setPreviewSurat] = useState<SuratPengajuan | null>(null);

  // Kuesioner SUS (10 item System Usability Scale)
  const [skorList, setSkorList] = useState<number[]>(Array(10).fill(0));
  const [saranKuesioner, setSaranKuesioner] = useState('');
  const [kuesionerSubmitting, setKuesionerSubmitting] = useState(false);
  const [lastSusResult, setLastSusResult] = useState<{
    scores: number[];
    contributions: number[];
    interpretation: SusInterpretation;
    savedToSheets: boolean;
  } | null>(null);

  const isProfilValid = Boolean(
    (profil?.pengujiNama ?? '').trim() &&
      (profil?.lembagaNama ?? '').trim().length >= 2 &&
      (profil?.alamatLembaga ?? '').trim() &&
      (profil?.desa ?? '').trim() &&
      (profil?.nomorHp ?? '').trim()
  );

  const switchTab = (tab: OperatorTab) => {
    setNotice(null);
    const requiresProfil: OperatorTab[] = ['santri', 'ustadz', 'surat'];
    if (requiresProfil.includes(tab) && !isProfilValid) {
      setNotice({
        type: 'warning',
        text: 'Harap lengkapi dan simpan Profil Penguji & Lembaga terlebih dahulu sebelum membuka menu entri/pengajuan.',
      });
      setActiveTab('profil');
      return;
    }
    if (tab === 'santri' || tab === 'ustadz') {
      resetSilentTimer();
    }
    setActiveTab(tab);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const logoDataUrl = await compressLogoImage(file, 280);
      setProfilForm((prev) => ({ ...prev, logoDataUrl }));
      setNotice({
        type: 'success',
        text: 'Logo lembaga berhasil dimuat. Klik "Simpan Profil & Lanjutkan" untuk menerapkannya pada kop surat.',
      });
    } catch (err: unknown) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file logo lembaga.',
      });
    }
  };

  const openSantriForm = (mode: 'manual' | 'ekstraksi') => {
    setSantriMetode(mode);
    setSantriFormMode(mode);
    setSantriOcrStep(mode === 'ekstraksi' ? 'INPUT_NIK' : 'FORM');
    setSantriKkFile(null);
    setSantriPreviewUrl('');
    resetSilentTimer();
    setNotice(null);
  };

  const openUstadzForm = (mode: 'manual' | 'ekstraksi') => {
    setUstadzMetode(mode);
    setUstadzFormMode(mode);
    setUstadzOcrStep(mode === 'ekstraksi' ? 'UPLOAD_KTP' : 'FORM');
    setUstadzKtpFile(null);
    setUstadzKkFile(null);
    setUstadzKtpPreview('');
    setUstadzKkPreview('');
    resetSilentTimer();
    setNotice(null);
  };

  const handleSaveProfil = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (!profilForm.pengujiNama.trim()) errors.pengujiNama = 'Nama penguji/operator wajib diisi.';
    if (profilForm.lembagaNama.trim().length < 2) {
      errors.lembagaNama = 'Nama lembaga LPQ/TPQ wajib diisi (minimal 2 karakter).';
    }
    if (!profilForm.alamatLembaga.trim()) errors.alamatLembaga = 'Alamat jalan/dusun lembaga wajib diisi.';
    if (!profilForm.desa.trim()) errors.desa = 'Desa/kelurahan wajib dipilih atau diisi.';
    if (!profilForm.nomorHp.trim() || profilForm.nomorHp.replace(/\D/g, '').length < 9) {
      errors.nomorHp = 'Nomor HP aktif minimal 9 digit.';
    }

    setProfilErrors(errors);
    if (Object.keys(errors).length > 0) {
      setProfilSavedStamp('');
      setNotice({ type: 'error', text: 'Profil belum tersimpan: periksa kembali kolom yang bertanda merah.' });
      return;
    }

    const savedProfil: ProfilLembaga = {
      ...profilForm,
      pengujiNama: profilForm.pengujiNama.trim(),
      jabatan: profilForm.jabatan.trim() || 'Operator LPQ',
      lembagaNama: profilForm.lembagaNama.trim(),
      alamatLembaga: profilForm.alamatLembaga.trim(),
      desa: profilForm.desa.trim(),
      nomorHp: profilForm.nomorHp.trim(),
    };

    onSaveProfil(savedProfil);
    setProfilForm(savedProfil);
    setProfilSavedStamp(
      `Tersimpan untuk [${savedProfil.lembagaNama}] pada ${new Date().toLocaleTimeString('id-ID')}`
    );
    setNotice({
      type: 'success',
      text: `Profil lembaga "${savedProfil.lembagaNama}", logo kop surat, dan penguji tersimpan. Anda sekarang dapat memulai entri data.`,
    });
  };

  const handleSaveMudir = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mudirForm.nama.trim()) {
      setNotice({ type: 'error', text: 'Nama lengkap Mudir / Pimpinan wajib diisi.' });
      return;
    }
    onSaveMudir({
      ...mudirForm,
      nama: mudirForm.nama.trim(),
      nik: mudirForm.nik.replace(/\D/g, '') || mudirForm.nik.trim(),
      noHp: mudirForm.noHp.trim(),
    });
    setNotice({
      type: 'success',
      text: `Data Mudir/Pimpinan "${mudirForm.nama.trim()}" berhasil disimpan.`,
    });
  };

  const handleSaveSarprasLahan = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSarpras(sarprasForm);
    setNotice({
      type: 'success',
      text: 'Data lahan, gedung, dan fasilitas pendukung berhasil disimpan.',
    });
  };

  const handleAddSaranaItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!saranaItemNama.trim()) {
      setNotice({ type: 'error', text: 'Nama sarana/perlengkapan wajib diisi.' });
      return;
    }
    const newItem: SaranaItem = {
      id: `SRP-${Date.now()}`,
      nama: saranaItemNama.trim(),
      kategori: saranaItemKategori,
      jumlah: Math.max(1, Number.parseInt(saranaItemJumlah, 10) || 1),
      kondisi: saranaItemKondisi,
    };
    const updated: SaranaPrasaranaData = {
      ...sarprasForm,
      items: [newItem, ...sarprasForm.items],
    };
    setSarprasForm(updated);
    onSaveSarpras(updated);
    setSaranaItemNama('');
    setSaranaItemJumlah('1');
    setNotice({
      type: 'success',
      text: `Perlengkapan "${newItem.nama}" ditambahkan ke daftar sarana prasarana.`,
    });
  };

  const handleDeleteSaranaItem = (id: string) => {
    const updated: SaranaPrasaranaData = {
      ...sarprasForm,
      items: sarprasForm.items.filter((i) => i.id !== id),
    };
    setSarprasForm(updated);
    onSaveSarpras(updated);
  };

  const handleAddRombelRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rombelNama.trim()) {
      setNotice({ type: 'error', text: 'Nama rombongan belajar wajib diisi.' });
      return;
    }
    const record: RombelRecord = {
      id: `RMB-${Date.now()}`,
      namaRombel: rombelNama.trim(),
      tingkat: rombelTingkat,
      waliKelas: rombelWaliKelas.trim() || '-',
      jumlahSantri: Math.max(0, Number.parseInt(rombelJumlahSantri, 10) || 0),
      jadwal: rombelJadwal.trim() || '-',
    };
    onAddRombel(record);
    setRombelNama('');
    setNotice({
      type: 'success',
      text: `Rombongan belajar "${record.namaRombel}" berhasil ditambahkan.`,
    });
  };

  const logExperimentDuration = async (
    jenisEntri: 'santri' | 'ustadz',
    metode: 'manual' | 'ekstraksi',
    durasiDetik: number,
    jumlahField: number
  ): Promise<string | null> => {
    if (!profil) return null;
    try {
      const res = await fetch('/api/gas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'log_eksperimen',
          pengujiNama: profil.pengujiNama,
          lembagaNama: profil.lembagaNama,
          jenisEntri,
          metode,
          durasiDetik,
          jumlahField,
        }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        return json?.error || `Server Google Sheets mengembalikan status ${res.status}.`;
      }
      return null;
    } catch {
      return 'Server log eksperimen tidak dapat dijangkau.';
    }
  };

  // Step 1 Santri OCR: Validasi NIK target sebelum unggah KK
  const handleSantriNikStepSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedNik = santriNik.replace(/\D/g, '') || santriNik.trim();
    if (!cleanedNik) {
      setNotice({ type: 'error', text: 'Masukkan NIK Santri terlebih dahulu sebelum memindai KK.' });
      return;
    }
    setSantriNik(cleanedNik);
    setNotice(null);
    setSantriOcrStep('UPLOAD_KK');
  };

  const handleSantriKkFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSantriKkFile(file);
    setNotice(null);
    try {
      const preview = await readImagePreviewDataUrl(file);
      setSantriPreviewUrl(preview);
    } catch {
      setSantriPreviewUrl('');
    }
  };

  // Step 2 Santri OCR: Jalankan Gemini AI OCR pada KK sesuai NIK target
  const handleRunSantriKkOcr = async () => {
    if (!santriKkFile) {
      setNotice({ type: 'error', text: 'Pilih gambar Kartu Keluarga (KK) terlebih dahulu.' });
      return;
    }
    setNotice(null);
    setSantriExtracting(true);
    try {
      const compressed = await compressImageToJpeg(santriKkFile, 1024, 0.7);
      setSantriPreviewUrl(compressed.dataUrl);

      const extracted = await callGeminiExtraction<
        import('../lib/geminiPrompts').SantriKkExtractionResult
      >(buildSantriKkPrompt(santriNik), compressed.base64, compressed.mimeType);

      if (extracted.noKk) setSantriNoKk(String(extracted.noKk).trim());
      if (extracted.nama) setSantriNama(String(extracted.nama).trim());
      if (extracted.tempatLahir) setSantriTempatLahir(String(extracted.tempatLahir).trim());
      if (extracted.tglLahir) setSantriTglLahir(String(extracted.tglLahir).trim());
      const normGender = normalizeJenisKelamin(extracted.jenisKelamin);
      if (normGender) setSantriGender(normGender);
      if (extracted.agama) setSantriAgama(String(extracted.agama).trim());

      setSantriAlamat((prev) => ({
        ...prev,
        provinsiId: '',
        kabupatenId: '',
        kecamatanId: '',
        desaId: '',
        provinsi: extracted.provinsi ? String(extracted.provinsi).trim() : prev.provinsi,
        kabupaten: extracted.kabupaten ? String(extracted.kabupaten).trim() : prev.kabupaten,
        kecamatan: extracted.kecamatan ? String(extracted.kecamatan).trim() : prev.kecamatan,
        desa: extracted.desa ? String(extracted.desa).trim() : prev.desa,
        jalan: extracted.alamatLengkap ? String(extracted.alamatLengkap).trim() : prev.jalan,
        rt: extracted.rt ? String(extracted.rt).trim() : prev.rt,
        rw: extracted.rw ? String(extracted.rw).trim() : prev.rw,
        kodePos: extracted.kodePos ? String(extracted.kodePos).trim() : prev.kodePos,
      }));

      setSantriAyah((prev) => ({
        ...prev,
        status: normalizeStatusOrtu(extracted.statusAyah) || prev.status,
        nik: extracted.ayahNik ? String(extracted.ayahNik).trim() : '',
        nama: extracted.ayahNama ? String(extracted.ayahNama).trim() : '',
        tempatLahir: extracted.ayahTempatLahir ? String(extracted.ayahTempatLahir).trim() : '',
        tglLahir: extracted.ayahTglLahir ? String(extracted.ayahTglLahir).trim() : '',
        pekerjaan: extracted.ayahPekerjaan ? String(extracted.ayahPekerjaan).trim() : '',
      }));

      setSantriIbu((prev) => ({
        ...prev,
        status: normalizeStatusOrtu(extracted.statusIbu) || prev.status,
        nik: extracted.ibuNik ? String(extracted.ibuNik).trim() : '',
        nama: extracted.ibuNama ? String(extracted.ibuNama).trim() : '',
        tempatLahir: extracted.ibuTempatLahir ? String(extracted.ibuTempatLahir).trim() : '',
        tglLahir: extracted.ibuTglLahir ? String(extracted.ibuTglLahir).trim() : '',
        pekerjaan: extracted.ibuPekerjaan ? String(extracted.ibuPekerjaan).trim() : '',
      }));

      if (extracted.waliNama) setSantriWaliNama(String(extracted.waliNama).trim());
      if (extracted.waliHubungan) setSantriWaliHubungan(String(extracted.waliHubungan).trim());

      setSantriOcrStep('FORM');
      setNotice({
        type: 'success',
        text: 'Data Kartu Keluarga berhasil ditarik. Harap periksa kembali setiap kolom sebelum menyimpan.',
      });
    } catch (err: unknown) {
      setNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Ekstraksi AI gagal. Anda tetap dapat melanjutkan pengisian secara manual.',
      });
    } finally {
      setSantriExtracting(false);
    }
  };

  const handleSaveSantri = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!santriNik.trim() || !santriNama.trim()) {
      setNotice({ type: 'error', text: 'NIK Anak dan Nama Lengkap Santri wajib diisi.' });
      return;
    }

    const finalDuration = getSilentDurationSeconds();
    setSantriSaving(true);

    const record: SantriRecord = {
      id: `SNT-${Date.now()}`,
      nikAnak: santriNik.replace(/\D/g, '') || santriNik.trim(),
      noKk: santriNoKk.replace(/\D/g, '') || santriNoKk.trim(),
      nama: santriNama.trim(),
      tempatLahir: santriTempatLahir.trim(),
      tglLahir: santriTglLahir.trim(),
      jenisKelamin: santriGender,
      agama: santriAgama,
      alamat: santriAlamat,
      ayah: santriAyah,
      ibu: santriIbu,
      waliNama: santriWaliNama.trim(),
      waliHubungan: santriWaliHubungan.trim(),
      metode: santriMetode,
      durasiDetik: finalDuration,
      createdAt: new Date().toISOString(),
    };

    onAddSantri(record);
    const gasWarning = await logExperimentDuration('santri', santriMetode, finalDuration, 18);

    // Reset form santri
    setSantriNik('');
    setSantriNoKk('');
    setSantriNama('');
    setSantriTempatLahir('');
    setSantriTglLahir('');
    setSantriGender('Laki-laki');
    setSantriAgama('Islam');
    setSantriAlamat(EMPTY_ALAMAT);
    setSantriAyah(EMPTY_ORTU);
    setSantriIbu(EMPTY_ORTU);
    setSantriWaliNama('');
    setSantriWaliHubungan('');
    setSantriKkFile(null);
    setSantriPreviewUrl('');
    setSantriOcrStep('INPUT_NIK');
    setSantriFormMode(null);
    resetSilentTimer();
    setSantriSaving(false);

    if (gasWarning) {
      setNotice({
        type: 'warning',
        text: `Data santri tersimpan di perangkat, tetapi pencatatan ke Google Sheets gagal (${gasWarning}).`,
      });
    } else {
      setNotice({
        type: 'success',
        text: `Data santri "${record.nama}" berhasil disimpan.`,
      });
    }
  };

  // Pilih file KTP Ustadz (Step 1)
  const handleUstadzKtpFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUstadzKtpFile(file);
    setNotice(null);
    try {
      const preview = await readImagePreviewDataUrl(file);
      setUstadzKtpPreview(preview);
    } catch {
      setUstadzKtpPreview('');
    }
  };

  // Step 1 Ustadz OCR: Ekstrak KTP lalu lanjut ke Step 2 (Upload KK)
  const handleRunUstadzKtpOcr = async () => {
    if (!ustadzKtpFile) {
      setNotice({ type: 'error', text: 'Pilih gambar KTP Ustadz terlebih dahulu.' });
      return;
    }
    setNotice(null);
    setUstadzExtracting('ktp');
    try {
      const compressed = await compressImageToJpeg(ustadzKtpFile, 1024, 0.7);
      setUstadzKtpPreview(compressed.dataUrl);

      const extracted = await callGeminiExtraction<
        import('../lib/geminiPrompts').UstadzKtpExtractionResult
      >(buildUstadzKtpPrompt(), compressed.base64, compressed.mimeType);

      if (extracted.nik) setUstadzNik(String(extracted.nik).trim());
      if (extracted.gelarDepan) setUstadzGelarDepan(String(extracted.gelarDepan).trim());
      if (extracted.nama) setUstadzNama(String(extracted.nama).trim());
      if (extracted.gelarBelakang) setUstadzGelarBelakang(String(extracted.gelarBelakang).trim());
      if (extracted.tempatLahir) setUstadzTempatLahir(String(extracted.tempatLahir).trim());
      if (extracted.tglLahir) setUstadzTglLahir(String(extracted.tglLahir).trim());
      const normGender = normalizeJenisKelamin(extracted.jenisKelamin);
      if (normGender) setUstadzGender(normGender);
      if (extracted.agama) setUstadzAgama(String(extracted.agama).trim());
      if (extracted.golonganDarah) setUstadzGolDarah(String(extracted.golonganDarah).trim());
      const normKawin = normalizeStatusPerkawinan(extracted.statusPerkawinan);
      if (normKawin) setUstadzStatusKawin(normKawin);
      if (extracted.pekerjaan) setUstadzPekerjaan(String(extracted.pekerjaan).trim());

      setUstadzAlamat((prev) => ({
        ...prev,
        provinsiId: '',
        kabupatenId: '',
        kecamatanId: '',
        desaId: '',
        provinsi: extracted.provinsi ? String(extracted.provinsi).trim() : prev.provinsi,
        kabupaten: extracted.kabupaten ? String(extracted.kabupaten).trim() : prev.kabupaten,
        kecamatan: extracted.kecamatan ? String(extracted.kecamatan).trim() : prev.kecamatan,
        desa: extracted.desa ? String(extracted.desa).trim() : prev.desa,
        jalan: extracted.alamatLengkap ? String(extracted.alamatLengkap).trim() : prev.jalan,
        rt: extracted.rt ? String(extracted.rt).trim() : prev.rt,
        rw: extracted.rw ? String(extracted.rw).trim() : prev.rw,
      }));

      setUstadzOcrStep('UPLOAD_KK_USTADZ');
      setNotice({
        type: 'success',
        text: 'KTP berhasil dipindai. Silakan lanjutkan pemindaian foto Kartu Keluarga (KK) Ustadz.',
      });
    } catch (err: unknown) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ekstraksi KTP gagal.',
      });
    } finally {
      setUstadzExtracting(null);
    }
  };

  // Pilih file KK Ustadz (Step 2)
  const handleUstadzKkFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUstadzKkFile(file);
    setNotice(null);
    try {
      const preview = await readImagePreviewDataUrl(file);
      setUstadzKkPreview(preview);
    } catch {
      setUstadzKkPreview('');
    }
  };

  // Step 2 Ustadz OCR: Ekstrak KK lalu lanjut ke Step 3 (Verifikasi Form)
  const handleRunUstadzKkOcr = async () => {
    if (!ustadzKkFile) {
      setNotice({ type: 'error', text: 'Pilih gambar Kartu Keluarga (KK) Ustadz terlebih dahulu.' });
      return;
    }
    setNotice(null);
    setUstadzExtracting('kk');
    try {
      const compressed = await compressImageToJpeg(ustadzKkFile, 1024, 0.7);
      setUstadzKkPreview(compressed.dataUrl);

      const extracted = await callGeminiExtraction<{
        ibuNama?: string;
        noKk?: string;
        namaPasangan?: string;
        jumlahAnak?: string | number;
      }>(
        buildUstadzKkPrompt(ustadzNama, ustadzNik),
        compressed.base64,
        compressed.mimeType
      );

      if (extracted.ibuNama) setUstadzIbuNama(String(extracted.ibuNama).trim());
      if (extracted.noKk) setUstadzNoKk(String(extracted.noKk).trim());
      if (extracted.namaPasangan) setUstadzPasangan(String(extracted.namaPasangan).trim());
      if (extracted.jumlahAnak !== undefined && extracted.jumlahAnak !== null && String(extracted.jumlahAnak).trim() !== '') {
        setUstadzJumlahAnak(String(extracted.jumlahAnak).trim());
      }

      setUstadzOcrStep('FORM');
      setNotice({
        type: 'success',
        text: 'Data ibu kandung, Nomor KK, pasangan, dan jumlah anak berhasil ditarik. Silakan periksa sebelum menyimpan.',
      });
    } catch (err: unknown) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ekstraksi KK Ustadz gagal.',
      });
    } finally {
      setUstadzExtracting(null);
    }
  };

  const handleSaveUstadz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ustadzNik.trim() || !ustadzNama.trim()) {
      setNotice({ type: 'error', text: 'NIK dan Nama Lengkap Ustadz wajib diisi.' });
      return;
    }

    const finalDuration = getSilentDurationSeconds();
    setUstadzSaving(true);

    const record: UstadzRecord = {
      id: `UST-${Date.now()}`,
      nik: ustadzNik.replace(/\D/g, '') || ustadzNik.trim(),
      gelarDepan: ustadzGelarDepan.trim(),
      nama: ustadzNama.trim(),
      gelarBelakang: ustadzGelarBelakang.trim(),
      tempatLahir: ustadzTempatLahir.trim(),
      tglLahir: ustadzTglLahir.trim(),
      jenisKelamin: ustadzGender,
      agama: ustadzAgama,
      golonganDarah: ustadzGolDarah,
      statusPerkawinan: ustadzStatusKawin,
      pekerjaan: ustadzPekerjaan.trim(),
      alamat: ustadzAlamat,
      ibuNama: ustadzIbuNama.trim(),
      noKk: ustadzNoKk.replace(/\D/g, '') || ustadzNoKk.trim(),
      namaPasangan: ustadzPasangan.trim(),
      jumlahAnak: ustadzJumlahAnak.trim() || '0',
      metode: ustadzMetode,
      durasiDetik: finalDuration,
      createdAt: new Date().toISOString(),
    };

    onAddUstadz(record);
    const gasWarning = await logExperimentDuration('ustadz', ustadzMetode, finalDuration, 17);

    setUstadzNik('');
    setUstadzGelarDepan('');
    setUstadzNama('');
    setUstadzGelarBelakang('');
    setUstadzTempatLahir('');
    setUstadzTglLahir('');
    setUstadzGender('Laki-laki');
    setUstadzAgama('Islam');
    setUstadzGolDarah('-');
    setUstadzStatusKawin('Kawin');
    setUstadzPekerjaan('Guru / Ustadz LPQ');
    setUstadzAlamat(EMPTY_ALAMAT);
    setUstadzIbuNama('');
    setUstadzNoKk('');
    setUstadzPasangan('');
    setUstadzJumlahAnak('0');
    setUstadzKtpFile(null);
    setUstadzKkFile(null);
    setUstadzKtpPreview('');
    setUstadzKkPreview('');
    setUstadzOcrStep('UPLOAD_KTP');
    setUstadzFormMode(null);
    resetSilentTimer();
    setUstadzSaving(false);

    if (gasWarning) {
      setNotice({
        type: 'warning',
        text: `Data ustadz tersimpan di perangkat, namun pencatatan ke Google Sheets gagal (${gasWarning}).`,
      });
    } else {
      setNotice({
        type: 'success',
        text: `Data ustadz "${record.nama}" berhasil disimpan.`,
      });
    }
  };

  const handleAjukanSurat = (e: React.FormEvent) => {
    e.preventDefault();
    const ustadz = ustadzList.find((u) => u.id === selectedUstadzId);
    if (!ustadz || !profil) {
      setNotice({ type: 'error', text: 'Pilih data ustadz yang sudah dientri terlebih dahulu.' });
      return;
    }

    const fullName = [ustadz.gelarDepan, ustadz.nama, ustadz.gelarBelakang]
      .filter(Boolean)
      .join(' ');

    const fullAlamatLembaga = [
      profil.alamatLembaga,
      profil.rt || profil.rw ? `RT ${profil.rt || '-'}/RW ${profil.rw || '-'}` : '',
      profil.desa ? `Desa ${profil.desa}` : '',
      profil.kecamatan ? `Kec. ${profil.kecamatan}` : '',
      profil.kabupaten,
      profil.provinsi,
      profil.kodePos,
    ]
      .filter(Boolean)
      .join(', ');

    const mudirNama = mudir?.nama?.trim() || '';
    const rawMudirJabatan = mudir?.jabatan?.trim() || '';
    const hasCustomMudirJabatan =
      Boolean(rawMudirJabatan) &&
      rawMudirJabatan.toLowerCase() !== 'mudir / kepala tpq' &&
      rawMudirJabatan.toLowerCase() !== 'kepala tpq' &&
      !rawMudirJabatan.toLowerCase().includes('badko');

    const newSurat: SuratPengajuan = {
      localId: `SRT-${Date.now()}`,
      ustadzId: ustadz.id,
      ustadzNama: fullName,
      ustadzNik: ustadz.nik,
      lembagaNama: profil.lembagaNama,
      lembagaNspq: profil.nspq || undefined,
      lembagaLogo: profil.logoDataUrl || undefined,
      alamatLembaga: fullAlamatLembaga,
      jenisSurat,
      nomorSurat: nomorSurat.trim() || `${suratList.length + 1}/LPQ/PTR/${new Date().getFullYear()}`,
      keperluan: keperluan.trim(),
      tahunAjaran: tahunAjaran.trim() || '2026/2027',
      status: 'Pending',
      tanggalAjukan: new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }),
      pimpinanNama: mudirNama || undefined,
      pimpinanJabatan: hasCustomMudirJabatan
        ? rawMudirJabatan
        : profil.lembagaNama
          ? `Kepala ${profil.lembagaNama}`
          : undefined,
      ttdDataUrl: mudir?.ttdDataUrl || undefined,
    };

    onAddSurat(newSurat);
    setNomorSurat('');
    setKeperluan('');
    setNotice({
      type: 'success',
      text: `Pengajuan ${newSurat.jenisSurat} untuk ${fullName} berhasil dikirim dengan status Pending.`,
    });
  };

  const handleSubmitKuisioner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (skorList.some((s) => s < 1 || s > 5)) {
      setNotice({
        type: 'error',
        text: 'Harap isi seluruh 10 pernyataan System Usability Scale (skala 1 sampai 5) sebelum mengirim.',
      });
      return;
    }

    const submittedScores = [...skorList];
    const contributions = calculateSusContributions(submittedScores);
    const susScore = calculateSusScore(submittedScores);
    const interpretation = interpretSusScore(susScore);

    setKuesionerSubmitting(true);
    try {
      const res = await fetch('/api/gas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit_kuisioner',
          respondenNama: profil?.pengujiNama || 'Operator LPQ',
          lembagaNama: profil?.lembagaNama || 'LPQ Kecamatan Petarukan',
          peran: profil?.jabatan || 'Operator LPQ',
          skor: submittedScores,
          skorSus: susScore,
          saran: saranKuesioner,
        }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || `Gagal menyimpan kuesioner (status ${res.status}).`);
      }
      setLastSusResult({
        scores: submittedScores,
        contributions,
        interpretation,
        savedToSheets: true,
      });
      setSkorList(Array(10).fill(0));
      setSaranKuesioner('');
      setNotice({
        type: 'success',
        text: `Terima kasih! Kuesioner SUS tersimpan ke Google Sheets (Skor SUS: ${susScore.toFixed(1)} — ${interpretation.acceptability}).`,
      });
    } catch (err: unknown) {
      setLastSusResult({
        scores: submittedScores,
        contributions,
        interpretation,
        savedToSheets: false,
      });
      setNotice({
        type: 'warning',
        text: `${err instanceof Error ? err.message : 'Gagal mengirim ke Google Sheets.'} Hasil perhitungan Skor SUS Anda tetap ditampilkan di bawah (${susScore.toFixed(1)}).`,
      });
    } finally {
      setKuesionerSubmitting(false);
    }
  };

  const inputClass =
    'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20';

  const filteredSurat = suratList.filter((s) =>
    filterStatus === 'semua' ? true : s.status === filterStatus
  );

  const pendingSuratCount = suratList.filter((s) => s.status === 'Pending').length;
  const approvedSuratList = suratList.filter((s) => s.status === 'Disetujui');
  const totalRuangan =
    Number.parseInt(sarpras.jumlahRuangan || '0', 10) ||
    sarpras.items
      .filter((i) => i.kategori === 'Ruang Belajar')
      .reduce((acc, item) => acc + item.jumlah, 0);

  const menuItems: SidebarMenuItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'profil',
      label: 'Profil Lembaga',
      group: 'Kelembagaan',
      icon: <Building2 className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'mudir',
      label: 'Mudir / Pimpinan',
      group: 'Kelembagaan',
      icon: <UserCheck className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'sarpras',
      label: 'Data Sarana Prasarana',
      group: 'Sarana Prasarana',
      icon: <Warehouse className="h-4 w-4" aria-hidden="true" />,
      badge: sarpras.items.length,
    },
    {
      id: 'santri',
      label: 'Daftar & Entri Santri',
      group: 'Santri',
      icon: <UserPlus className="h-4 w-4" aria-hidden="true" />,
      badge: santriList.length,
    },
    {
      id: 'ustadz',
      label: 'Daftar & Entri Ustadz',
      group: 'Ustadz',
      icon: <Users className="h-4 w-4" aria-hidden="true" />,
      badge: ustadzList.length,
    },
    {
      id: 'rombel',
      label: 'Rombongan Belajar',
      group: 'Ustadz',
      icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
      badge: rombelList.length,
    },
    {
      id: 'surat',
      label: 'Ajukan Surat',
      group: 'Layanan Surat',
      icon: <FilePlus2 className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'arsip',
      label: 'Arsip & Cetak A4',
      group: 'Layanan Surat',
      icon: <Archive className="h-4 w-4" aria-hidden="true" />,
      badge: suratList.length,
    },
    {
      id: 'kuesioner',
      label: 'Kuesioner Evaluasi',
      group: 'Evaluasi',
      icon: <ClipboardCheck className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  return (
    <SidebarLayout
      roleLabel={profil?.jabatan || 'Operator LPQ'}
      institutionName={profil?.lembagaNama ? `[LPQ] ${profil.lembagaNama}` : 'Lembaga LPQ Petarukan'}
      institutionSub={profil?.nspq || undefined}
      institutionLogoUrl={profil?.logoDataUrl || undefined}
      welcomeName={profil?.pengujiNama || 'Operator LPQ'}
      items={menuItems}
      activeItemId={activeTab}
      onSelectItem={(id) => switchTab(id as OperatorTab)}
      onLogout={onLogout}
      headerTitle="Ruang Kerja Operator LPQ"
      headerSubtitle={
        profil
          ? `${profil.lembagaNama} · Penguji: ${profil.pengujiNama}`
          : 'Lengkapi profil lembaga dan penguji terlebih dahulu'
      }
    >
      {/* Pesan Status */}
      {notice && (
        <div
          role="alert"
          className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : notice.type === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* TAB 0: DASHBOARD RINGKASAN (GAYA EMIS 4.0) */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {/* Baris 2 Kartu Info */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <Info className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">Info</p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {isProfilValid ? (
                    <>
                      Saat ini masa pendataan sedang dibuka.{' '}
                      <button
                        type="button"
                        onClick={() => switchTab('santri')}
                        className="font-semibold text-[#16a34a] hover:underline"
                      >
                        Entri Data Santri.
                      </button>
                    </>
                  ) : (
                    <>
                      Profil penguji dan lembaga wajib dilengkapi terlebih dahulu.{' '}
                      <button
                        type="button"
                        onClick={() => switchTab('profil')}
                        className="font-semibold text-[#16a34a] hover:underline"
                      >
                        Lengkapi Profil.
                      </button>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-500">
                <Megaphone className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  Pengajuan Surat ({suratList.length})
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {pendingSuratCount} menunggu Kepala TPQ · {approvedSuratList.length} disetujui.{' '}
                  <button
                    type="button"
                    onClick={() => switchTab('arsip')}
                    className="font-semibold text-rose-600 hover:underline"
                  >
                    Lihat Selengkapnya.
                  </button>
                </p>
              </div>
            </div>
          </div>

          {/* Edaran & Agenda Koordinasi dari Ketua BADKO */}
          {edaranList.filter((e) => e.sasaran === 'Semua TPQ' || e.sasaran === 'Operator TPQ').length > 0 && (
            <section
              aria-labelledby="heading-edaran-operator"
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Megaphone className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <h2 id="heading-edaran-operator">
                  Edaran &amp; Agenda Koordinasi Ketua BADKO
                </h2>
              </div>
              <div className="mt-3 divide-y divide-slate-100">
                {edaranList
                  .filter((e) => e.sasaran === 'Semua TPQ' || e.sasaran === 'Operator TPQ')
                  .slice(0, 3)
                  .map((edaran) => (
                    <div key={edaran.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="text-sm font-semibold text-slate-900">{edaran.judul}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-teal-800">{edaran.prioritas}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{edaran.tanggalAgenda}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{edaran.isi}</p>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {/* Baris 3 Kartu KPI */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="relative flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-5">
              <button
                type="button"
                onClick={() => switchTab('sarpras')}
                aria-label="Buka halaman sarana prasarana"
                title="Buka Sarana Prasarana"
                className="absolute right-3 top-3 rounded p-1 text-emerald-600 hover:bg-emerald-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-500">
                <Warehouse className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-900 tabular-nums">{totalRuangan}</p>
                <p className="text-xs text-slate-500">Ruangan</p>
              </div>
            </div>

            <div className="relative flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-5">
              <button
                type="button"
                onClick={() => switchTab('santri')}
                aria-label="Buka halaman entri santri"
                title="Buka Entri Santri"
                className="absolute right-3 top-3 rounded p-1 text-emerald-600 hover:bg-emerald-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <UserPlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-900 tabular-nums">{santriList.length}</p>
                <p className="text-xs text-slate-500">Santri</p>
              </div>
            </div>

            <div className="relative flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-5">
              <button
                type="button"
                onClick={() => switchTab('ustadz')}
                aria-label="Buka halaman entri ustadz"
                title="Buka Entri Ustadz"
                className="absolute right-3 top-3 rounded p-1 text-emerald-600 hover:bg-emerald-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-500">
                <Users className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-900 tabular-nums">{ustadzList.length}</p>
                <p className="text-xs text-slate-500">Ustadz</p>
              </div>
            </div>
          </div>

          {/* Kartu Profil Lembaga & Tab Data Bawah */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="p-6">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
                {/* Frame Emblem / Logo Lembaga */}
                <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-3">
                  {profil?.logoDataUrl ? (
                    <img
                      src={profil.logoDataUrl}
                      alt={`Logo ${profil.lembagaNama}`}
                      className="max-h-22 max-w-22 object-contain"
                    />
                  ) : (
                    <LpqEmblem className="h-20 w-20" />
                  )}
                </div>

                {/* Detail Metadata Lembaga */}
                <div className="min-w-0 flex-1 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold uppercase tracking-tight text-slate-900">
                        {profil?.lembagaNama || 'PROFIL LEMBAGA BELUM DILENGKAPI'}
                      </h2>
                      <div className="mt-3 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                            Nomor Statistik (NSPQ)
                          </p>
                          <p className="mt-0.5 font-mono text-xs font-medium text-slate-800 tabular-nums">
                            {profil?.nspq || '-'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                            Mudir / Pimpinan
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-slate-800">
                            {mudir?.nama || '-'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                            Alamat
                          </p>
                          <p className="mt-0.5 text-xs text-slate-700">
                            {profil
                              ? `${profil.alamatLembaga}, Desa ${profil.desa}, Kec. ${profil.kecamatan}, ${profil.kabupaten}${profil.provinsi ? `, ${profil.provinsi}` : ''}`
                              : 'Silakan lengkapi alamat lembaga di menu Profil.'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                            Operator / Penguji
                          </p>
                          <p className="mt-0.5 text-xs text-slate-700">
                            {profil?.pengujiNama ? `${profil.pengujiNama} (${profil.jabatan})` : '-'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => switchTab('profil')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {isProfilValid ? 'Edit Profil Lembaga' : 'Lengkapi Profil'}
                    </button>
                  </div>

                  {/* DATA PENDUKUNG ala Screenshot */}
                  <div className="border-t border-slate-100 pt-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      Data Pendukung
                    </p>
                    <div className="mt-3 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-4">
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                          Luas Tanah
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-800 tabular-nums">
                          {sarpras.luasTanahM2 ? `${sarpras.luasTanahM2} m2` : '-'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                          Sumber Listrik
                        </p>
                        <p className="mt-0.5 text-xs text-slate-800">{sarpras.sumberListrik}</p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                          Koneksi Internet
                        </p>
                        <p className="mt-0.5 text-xs text-slate-800">{sarpras.koneksiInternet}</p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                          Nomor Telepon / HP
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-800 tabular-nums">
                          {profil?.nomorHp || '-'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bar Tab Bawah Penuh ala Screenshot EMIS */}
            <div className="grid grid-cols-2 border-t border-slate-200 sm:grid-cols-6">
              {(
                [
                  { id: 'santri', label: 'DATA SANTRI' },
                  { id: 'ustadz', label: 'DATA USTADZ' },
                  { id: 'rombel', label: 'DATA ROMBEL' },
                  { id: 'sarpras', label: 'SARANA PENUNJANG' },
                  { id: 'surat', label: 'PENGAJUAN SURAT' },
                  { id: 'disetujui', label: 'ARSIP DISETUJUI' },
                ] as const
              ).map((tab, idx) => {
                const isActive = dashboardBottomTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDashboardBottomTab(tab.id)}
                    className={`px-3 py-3 text-center text-[11px] font-semibold tracking-wide transition-colors ${
                      idx > 0 ? 'border-l border-slate-200' : ''
                    } ${
                      isActive
                        ? 'bg-[#16a34a] text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Isi Tab Bawah */}
            <div className="border-t border-slate-200 p-6">
              {dashboardBottomTab === 'santri' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                      Data Santri ({santriList.length})
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={santriList.length === 0 || exportingKey !== null}
                        onClick={() =>
                          void runExcelExport('santri', 'Data Santri', () =>
                            exportSantriToExcel(santriList, profil?.lembagaNama)
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Unduh Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => switchTab('santri')}
                        className="rounded-lg bg-[#16a34a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803d] whitespace-nowrap shrink-0"
                      >
                        + Tambah Santri
                      </button>
                    </div>
                  </div>
                  {santriList.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">
                      Belum ada data santri yang tersimpan pada lembaga ini.
                    </p>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="py-2 pr-4">Nama Santri</th>
                            <th className="py-2 pr-4">NIK</th>
                            <th className="py-2 pr-4">Desa</th>
                            <th className="py-2 text-right">Metode</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {santriList.map((item) => (
                            <tr key={item.id}>
                              <td className="py-2.5 pr-4 font-medium text-slate-900">{item.nama}</td>
                              <td className="py-2.5 pr-4 font-mono text-xs text-slate-600 tabular-nums">
                                {item.nikAnak}
                              </td>
                              <td className="py-2.5 pr-4 text-slate-600">{item.alamat.desa || '-'}</td>
                              <td className="py-2.5 text-right text-xs text-slate-600">
                                {item.metode === 'ekstraksi' ? 'Ekstraksi AI' : 'Manual'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {dashboardBottomTab === 'ustadz' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                      Data Ustadz ({ustadzList.length})
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={ustadzList.length === 0 || exportingKey !== null}
                        onClick={() =>
                          void runExcelExport('ustadz', 'Data Ustadz', () =>
                            exportUstadzToExcel(ustadzList, profil?.lembagaNama)
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Unduh Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => switchTab('ustadz')}
                        className="rounded-lg bg-[#16a34a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803d] whitespace-nowrap shrink-0"
                      >
                        + Tambah Ustadz
                      </button>
                    </div>
                  </div>
                  {ustadzList.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">
                      Belum ada data ustadz yang tersimpan pada lembaga ini.
                    </p>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="py-2 pr-4">Nama Lengkap</th>
                            <th className="py-2 pr-4">NIK</th>
                            <th className="py-2 pr-4">Ibu Kandung</th>
                            <th className="py-2 text-right">Metode</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {ustadzList.map((u) => (
                            <tr key={u.id}>
                              <td className="py-2.5 pr-4 font-medium text-slate-900">
                                {[u.gelarDepan, u.nama, u.gelarBelakang].filter(Boolean).join(' ')}
                              </td>
                              <td className="py-2.5 pr-4 font-mono text-xs text-slate-600 tabular-nums">
                                {u.nik}
                              </td>
                              <td className="py-2.5 pr-4 text-slate-600">{u.ibuNama || '-'}</td>
                              <td className="py-2.5 text-right text-xs text-slate-600">
                                {u.metode === 'ekstraksi' ? 'Ekstraksi AI' : 'Manual'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {dashboardBottomTab === 'rombel' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                      Data Rombongan Belajar ({rombelList.length})
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={rombelList.length === 0 || exportingKey !== null}
                        onClick={() =>
                          void runExcelExport('rombel', 'Data Rombongan Belajar', () =>
                            exportRombelToExcel(rombelList, profil?.lembagaNama)
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Unduh Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => switchTab('rombel')}
                        className="rounded-lg bg-[#16a34a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803d] whitespace-nowrap shrink-0"
                      >
                        + Kelola Rombel
                      </button>
                    </div>
                  </div>
                  {rombelList.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">
                      Belum ada rombongan belajar yang didaftarkan.
                    </p>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="py-2 pr-4">Nama Rombel</th>
                            <th className="py-2 pr-4">Tingkat</th>
                            <th className="py-2 pr-4">Wali Kelas</th>
                            <th className="py-2 text-right">Santri</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {rombelList.map((r) => (
                            <tr key={r.id}>
                              <td className="py-2.5 pr-4 font-medium text-slate-900">{r.namaRombel}</td>
                              <td className="py-2.5 pr-4 text-slate-700">{r.tingkat}</td>
                              <td className="py-2.5 pr-4 text-slate-600">{r.waliKelas}</td>
                              <td className="py-2.5 text-right font-mono text-xs tabular-nums">
                                {r.jumlahSantri}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {dashboardBottomTab === 'sarpras' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                      Data Sarana Penunjang ({sarpras.items.length})
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={exportingKey !== null}
                        onClick={() =>
                          void runExcelExport('sarpras', 'Data Sarana Prasarana', () =>
                            exportSarprasToExcel(sarpras, profil?.lembagaNama)
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Unduh Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => switchTab('sarpras')}
                        className="rounded-lg bg-[#16a34a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803d] whitespace-nowrap shrink-0"
                      >
                        + Kelola Sarpras
                      </button>
                    </div>
                  </div>
                  {sarpras.items.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">
                      Belum ada daftar sarana & perlengkapan yang dicatat.
                    </p>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="py-2 pr-4">Nama Sarana</th>
                            <th className="py-2 pr-4">Kategori</th>
                            <th className="py-2 pr-4">Kondisi</th>
                            <th className="py-2 text-right">Jumlah</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {sarpras.items.map((item) => (
                            <tr key={item.id}>
                              <td className="py-2.5 pr-4 font-medium text-slate-900">{item.nama}</td>
                              <td className="py-2.5 pr-4 text-slate-700">{item.kategori}</td>
                              <td className="py-2.5 pr-4 text-slate-600">{item.kondisi}</td>
                              <td className="py-2.5 text-right font-mono text-xs tabular-nums">
                                {item.jumlah}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {dashboardBottomTab === 'surat' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                      Pengajuan Surat ({suratList.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => switchTab('surat')}
                      className="rounded-lg bg-[#16a34a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803d] whitespace-nowrap shrink-0"
                    >
                      + Ajukan Surat
                    </button>
                  </div>
                  {suratList.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">Belum ada pengajuan surat.</p>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="py-2 pr-4">Ustadz</th>
                            <th className="py-2 pr-4">Jenis Surat</th>
                            <th className="py-2 pr-4">Tanggal Ajuan</th>
                            <th className="py-2 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {suratList.map((s) => (
                            <tr key={s.localId}>
                              <td className="py-2.5 pr-4 font-medium text-slate-900">{s.ustadzNama}</td>
                              <td className="py-2.5 pr-4 text-slate-700">{s.jenisSurat}</td>
                              <td className="py-2.5 pr-4 text-slate-600">{s.tanggalAjukan}</td>
                              <td className="py-2.5 text-right">
                                <span
                                  className={`text-xs font-semibold ${
                                    s.status === 'Disetujui' ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {s.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {dashboardBottomTab === 'disetujui' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                      Arsip Surat Disetujui ({approvedSuratList.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => switchTab('arsip')}
                      className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      Buka Arsip Lengkap
                    </button>
                  </div>
                  {approvedSuratList.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">
                      Belum ada surat yang disetujui pimpinan.
                    </p>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="py-2 pr-4">ID Dokumen</th>
                            <th className="py-2 pr-4">Ustadz</th>
                            <th className="py-2 pr-4">Jenis Surat</th>
                            <th className="py-2 text-right">Unduh PDF</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {approvedSuratList.map((s) => (
                            <tr key={s.localId}>
                              <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-emerald-700">
                                {s.docId}
                              </td>
                              <td className="py-2.5 pr-4 font-medium text-slate-900">{s.ustadzNama}</td>
                              <td className="py-2.5 pr-4 text-slate-700">{s.jenisSurat}</td>
                              <td className="py-2.5 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={exportingPdfId === s.localId}
                                    onClick={() => void runPdfExport(s)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#16a34a] px-3 py-1 text-xs font-medium text-white hover:bg-[#15803d] disabled:opacity-60"
                                  >
                                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                    {exportingPdfId === s.localId ? 'Menyiapkan...' : 'Unduh PDF'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPreviewSurat(s)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                                    Pratinjau
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 1: PROFIL LEMBAGA & PENGUJI */}
      {activeTab === 'profil' && (
        <section aria-labelledby="heading-profil" className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 id="heading-profil" className="text-lg font-semibold text-slate-900">
            Profil Penguji dan Lembaga LPQ/TPQ
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Seluruh kolom bertanda wajib harus diisi sebelum memulai entri data santri, ustadz, maupun pengajuan surat.
          </p>

          <form onSubmit={handleSaveProfil} className="mt-6 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profil-penguji" className="block text-xs font-medium text-slate-700">
                  Nama Penguji / Operator *
                </label>
                <input
                  id="profil-penguji"
                  type="text"
                  value={profilForm.pengujiNama}
                  onChange={(e) =>
                    setProfilForm((prev) => ({ ...prev, pengujiNama: e.target.value }))
                  }
                  placeholder="Nama lengkap operator"
                  className={inputClass}
                />
                {profilErrors.pengujiNama && (
                  <p className="mt-1 text-xs text-rose-700">{profilErrors.pengujiNama}</p>
                )}
              </div>

              <div>
                <label htmlFor="profil-jabatan" className="block text-xs font-medium text-slate-700">
                  Jabatan di Lembaga *
                </label>
                <input
                  id="profil-jabatan"
                  type="text"
                  value={profilForm.jabatan}
                  onChange={(e) =>
                    setProfilForm((prev) => ({ ...prev, jabatan: e.target.value }))
                  }
                  placeholder="Contoh: Operator / Sekretaris LPQ"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="profil-lembaga" className="block text-xs font-medium text-slate-700">
                  Nama Lembaga (LPQ/TPQ) *
                </label>
                <input
                  id="profil-lembaga"
                  type="text"
                  value={profilForm.lembagaNama}
                  onChange={(e) =>
                    setProfilForm((prev) => ({ ...prev, lembagaNama: e.target.value }))
                  }
                  placeholder="Contoh: TPQ Al-Hidayah Klareyan"
                  className={inputClass}
                />
                {profilErrors.lembagaNama && (
                  <p className="mt-1 text-xs text-rose-700">{profilErrors.lembagaNama}</p>
                )}
              </div>

              <div>
                <label htmlFor="profil-nspq" className="block text-xs font-medium text-slate-700">
                  NSPQ / Nomor Statistik Lembaga (Opsional)
                </label>
                <input
                  id="profil-nspq"
                  type="text"
                  value={profilForm.nspq}
                  onChange={(e) => setProfilForm((prev) => ({ ...prev, nspq: e.target.value }))}
                  placeholder="Contoh: 411233270001"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="profil-hp" className="block text-xs font-medium text-slate-700">
                  Nomor HP / WhatsApp *
                </label>
                <input
                  id="profil-hp"
                  type="tel"
                  value={profilForm.nomorHp}
                  onChange={(e) =>
                    setProfilForm((prev) => ({ ...prev, nomorHp: e.target.value }))
                  }
                  placeholder="08xxxxxxxxxx"
                  className={inputClass}
                />
                {profilErrors.nomorHp && (
                  <p className="mt-1 text-xs text-rose-700">{profilErrors.nomorHp}</p>
                )}
              </div>

              <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white p-2">
                    {profilForm.logoDataUrl ? (
                      <img
                        src={profilForm.logoDataUrl}
                        alt="Pratinjau logo lembaga"
                        className="max-h-16 max-w-16 object-contain"
                      />
                    ) : (
                      <LpqEmblem className="h-14 w-14" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <label htmlFor="profil-logo" className="block text-xs font-semibold text-slate-800">
                      Logo Lembaga (Untuk Kop Surat Resmi)
                    </label>
                    <p className="text-xs text-slate-600">
                      Unggah logo lembaga (PNG/JPG). Logo bersama nama dan alamat lembaga akan tampil otomatis pada kop surat saat mengunduh surat PDF.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="profil-logo"
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-teal-700 bg-white px-3.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        {profilForm.logoDataUrl ? 'Ganti Logo Lembaga' : 'Unggah Logo Lembaga'}
                      </label>
                      <input
                        id="profil-logo"
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="sr-only"
                      />
                      {profilForm.logoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setProfilForm((prev) => ({ ...prev, logoDataUrl: '' }))}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus Logo
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Alamat Lengkap dengan Dropdown Database Desa Se-Indonesia */}
            <div className="space-y-3 border-t border-slate-100 pt-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Alamat Lembaga *
              </h3>
              <WilayahSelector
                idPrefix="profil"
                streetLabel="Alamat Lengkap Lembaga (Jalan / Dusun) *"
                value={{
                  provinsiId: profilForm.provinsiId || '',
                  provinsi: profilForm.provinsi || 'JAWA TENGAH',
                  kabupatenId: profilForm.kabupatenId || '',
                  kabupaten: profilForm.kabupaten || 'KABUPATEN PEMALANG',
                  kecamatanId: profilForm.kecamatanId || '',
                  kecamatan: profilForm.kecamatan || 'PETARUKAN',
                  desaId: profilForm.desaId || '',
                  desa: profilForm.desa || '',
                  jalan: profilForm.alamatLembaga || '',
                  rt: profilForm.rt || '',
                  rw: profilForm.rw || '',
                  kodePos: profilForm.kodePos || '',
                }}
                onChange={(nextAlamat) =>
                  setProfilForm((prev) => ({
                    ...prev,
                    provinsiId: nextAlamat.provinsiId,
                    provinsi: nextAlamat.provinsi,
                    kabupatenId: nextAlamat.kabupatenId,
                    kabupaten: nextAlamat.kabupaten,
                    kecamatanId: nextAlamat.kecamatanId,
                    kecamatan: nextAlamat.kecamatan,
                    desaId: nextAlamat.desaId,
                    desa: nextAlamat.desa,
                    alamatLembaga: nextAlamat.jalan,
                    rt: nextAlamat.rt,
                    rw: nextAlamat.rw,
                    kodePos: nextAlamat.kodePos,
                  }))
                }
              />
              {profilErrors.alamatLembaga && (
                <p className="text-xs text-rose-700">{profilErrors.alamatLembaga}</p>
              )}
              {profilErrors.desa && <p className="text-xs text-rose-700">{profilErrors.desa}</p>}
            </div>

            {Object.keys(profilErrors).length > 0 && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
              >
                <p className="font-semibold">
                  Profil belum dapat disimpan. Lengkapi kolom berikut terlebih dahulu:
                </p>
                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                  {Object.values(profilErrors).map((errText) => (
                    <li key={errText}>{errText}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs font-medium text-emerald-700">
                {profilSavedStamp}
              </span>
              <button
                type="submit"
                className="rounded-lg bg-[#16a34a] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#15803d] whitespace-nowrap shrink-0"
              >
                Simpan Profil &amp; Lanjutkan
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB MUDIR / PIMPINAN LEMBAGA */}
      {activeTab === 'mudir' && (
        <section aria-labelledby="heading-mudir" className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 id="heading-mudir" className="text-lg font-semibold text-slate-900">
            Data Mudir / Pimpinan Lembaga
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Catat identitas pimpinan atau Kepala TPQ beserta nomor SK pengangkatan. Nama pimpinan di sini otomatis digunakan pada tanda tangan surat menyurat.
          </p>

          <form onSubmit={handleSaveMudir} className="mt-6 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="mudir-nama" className="block text-xs font-medium text-slate-700">
                  Nama Lengkap Mudir / Pimpinan *
                </label>
                <input
                  id="mudir-nama"
                  type="text"
                  value={mudirForm.nama}
                  onChange={(e) => setMudirForm({ ...mudirForm, nama: e.target.value })}
                  placeholder="Contoh: K.H. Ahmad Fauzi"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="mudir-nik" className="block text-xs font-medium text-slate-700">
                  NIK Mudir (16 digit)
                </label>
                <input
                  id="mudir-nik"
                  type="text"
                  value={mudirForm.nik}
                  onChange={(e) => setMudirForm({ ...mudirForm, nik: e.target.value })}
                  placeholder="332709..."
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="mudir-jabatan" className="block text-xs font-medium text-slate-700">
                  Jabatan
                </label>
                <input
                  id="mudir-jabatan"
                  type="text"
                  value={mudirForm.jabatan}
                  onChange={(e) => setMudirForm({ ...mudirForm, jabatan: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="mudir-hp" className="block text-xs font-medium text-slate-700">
                  Nomor HP / WhatsApp
                </label>
                <input
                  id="mudir-hp"
                  type="tel"
                  value={mudirForm.noHp}
                  onChange={(e) => setMudirForm({ ...mudirForm, noHp: e.target.value })}
                  placeholder="08xxxxxxxxxx"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="mudir-pendidikan" className="block text-xs font-medium text-slate-700">
                  Pendidikan Terakhir
                </label>
                <select
                  id="mudir-pendidikan"
                  value={mudirForm.pendidikanTerakhir}
                  onChange={(e) =>
                    setMudirForm({ ...mudirForm, pendidikanTerakhir: e.target.value })
                  }
                  className={inputClass}
                >
                  <option value="Pesantren / Salafiyah">Pesantren / Salafiyah</option>
                  <option value="SMA / MA / Sederajat">SMA / MA / Sederajat</option>
                  <option value="D3">D3</option>
                  <option value="S1">S1</option>
                  <option value="S2">S2</option>
                </select>
              </div>

              <div>
                <label htmlFor="mudir-sk" className="block text-xs font-medium text-slate-700">
                  Nomor SK Pengangkatan
                </label>
                <input
                  id="mudir-sk"
                  type="text"
                  value={mudirForm.noSkPengangkatan}
                  onChange={(e) =>
                    setMudirForm({ ...mudirForm, noSkPengangkatan: e.target.value })
                  }
                  placeholder="Contoh: 01/SK-YYS/2024"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="mudir-tglsk" className="block text-xs font-medium text-slate-700">
                  Tanggal SK
                </label>
                <input
                  id="mudir-tglsk"
                  type="text"
                  value={mudirForm.tanggalSk}
                  onChange={(e) => setMudirForm({ ...mudirForm, tanggalSk: e.target.value })}
                  placeholder="DD/MM/YYYY"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="mudir-alamat" className="block text-xs font-medium text-slate-700">
                  Alamat Domisili
                </label>
                <input
                  id="mudir-alamat"
                  type="text"
                  value={mudirForm.alamat}
                  onChange={(e) => setMudirForm({ ...mudirForm, alamat: e.target.value })}
                  placeholder="Alamat lengkap pimpinan"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2 border-t border-slate-100 pt-4">
                <SignaturePadInput
                  id="mudir-ttd"
                  label="Tanda Tangan Digital Mudir / Kepala TPQ (Opsional)"
                  value={mudirForm.ttdDataUrl || ''}
                  onChange={(dataUrl) => setMudirForm({ ...mudirForm, ttdDataUrl: dataUrl })}
                  helperText="Jika diisi, tanda tangan digital ini akan tampil otomatis pada kolom TTD surat menyurat dan unduhan PDF."
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#16a34a] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#15803d] whitespace-nowrap shrink-0"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                Simpan Data Mudir/Pimpinan
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB SARANA PRASARANA */}
      {activeTab === 'sarpras' && (
        <div className="space-y-6">
          <section aria-labelledby="heading-sarpras" className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 id="heading-sarpras" className="text-lg font-semibold text-slate-900">
              Lahan, Gedung & Utilitas Pendukung
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Data lahan dan ruangan akan ditampilkan otomatis pada ringkasan Dashboard lembaga.
            </p>

            <form onSubmit={handleSaveSarprasLahan} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="sarpras-luastanah" className="block text-xs font-medium text-slate-700">
                    Luas Tanah (m2)
                  </label>
                  <input
                    id="sarpras-luastanah"
                    type="number"
                    min={0}
                    value={sarprasForm.luasTanahM2}
                    onChange={(e) => setSarprasForm({ ...sarprasForm, luasTanahM2: e.target.value })}
                    placeholder="360"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="sarpras-luasbangunan" className="block text-xs font-medium text-slate-700">
                    Luas Bangunan (m2)
                  </label>
                  <input
                    id="sarpras-luasbangunan"
                    type="number"
                    min={0}
                    value={sarprasForm.luasBangunanM2}
                    onChange={(e) =>
                      setSarprasForm({ ...sarprasForm, luasBangunanM2: e.target.value })
                    }
                    placeholder="220"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="sarpras-ruangan" className="block text-xs font-medium text-slate-700">
                    Jumlah Ruangan Belajar
                  </label>
                  <input
                    id="sarpras-ruangan"
                    type="number"
                    min={0}
                    value={sarprasForm.jumlahRuangan}
                    onChange={(e) =>
                      setSarprasForm({ ...sarprasForm, jumlahRuangan: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="sarpras-status" className="block text-xs font-medium text-slate-700">
                    Status Kepemilikan Tanah
                  </label>
                  <select
                    id="sarpras-status"
                    value={sarprasForm.statusTanah}
                    onChange={(e) =>
                      setSarprasForm({
                        ...sarprasForm,
                        statusTanah: e.target.value as SaranaPrasaranaData['statusTanah'],
                      })
                    }
                    className={inputClass}
                  >
                    <option value="Milik Sendiri / Wakaf">Milik Sendiri / Wakaf</option>
                    <option value="Sewa / Pinjam Pakai">Sewa / Pinjam Pakai</option>
                    <option value="Menumpang">Menumpang</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="sarpras-listrik" className="block text-xs font-medium text-slate-700">
                    Sumber Listrik
                  </label>
                  <select
                    id="sarpras-listrik"
                    value={sarprasForm.sumberListrik}
                    onChange={(e) =>
                      setSarprasForm({
                        ...sarprasForm,
                        sumberListrik: e.target.value as SaranaPrasaranaData['sumberListrik'],
                      })
                    }
                    className={inputClass}
                  >
                    <option value="Ada (PLN)">Ada (PLN)</option>
                    <option value="Ada (Non-PLN)">Ada (Non-PLN)</option>
                    <option value="Tidak Ada">Tidak Ada</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="sarpras-internet" className="block text-xs font-medium text-slate-700">
                    Koneksi Internet
                  </label>
                  <select
                    id="sarpras-internet"
                    value={sarprasForm.koneksiInternet}
                    onChange={(e) =>
                      setSarprasForm({
                        ...sarprasForm,
                        koneksiInternet: e.target.value as SaranaPrasaranaData['koneksiInternet'],
                      })
                    }
                    className={inputClass}
                  >
                    <option value="Ada">Ada</option>
                    <option value="Tidak Ada">Tidak Ada</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#16a34a] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#15803d] whitespace-nowrap shrink-0"
                >
                  <Warehouse className="h-4 w-4" aria-hidden="true" />
                  Simpan Data Lahan & Gedung
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">
                Perlengkapan & Alat Penunjang ({sarprasForm.items.length})
              </h3>
              <button
                type="button"
                disabled={exportingKey !== null}
                onClick={() =>
                  void runExcelExport('sarpras-tab', 'Data Sarana Prasarana', () =>
                    exportSarprasToExcel(sarprasForm, profil?.lembagaNama)
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Unduh Excel (.xlsx)
              </button>
            </div>
            <form onSubmit={handleAddSaranaItem} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-5">
              <div className="sm:col-span-2">
                <label htmlFor="sarana-nama" className="block text-xs font-medium text-slate-700">
                  Nama Sarana / Alat *
                </label>
                <input
                  id="sarana-nama"
                  type="text"
                  value={saranaItemNama}
                  onChange={(e) => setSaranaItemNama(e.target.value)}
                  placeholder="Contoh: Papan Tulis / Meja Santri"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="sarana-kategori" className="block text-xs font-medium text-slate-700">
                  Kategori
                </label>
                <select
                  id="sarana-kategori"
                  value={saranaItemKategori}
                  onChange={(e) => setSaranaItemKategori(e.target.value as SaranaItem['kategori'])}
                  className={inputClass}
                >
                  <option value="Ruang Belajar">Ruang Belajar</option>
                  <option value="Perlengkapan Mengajar">Perlengkapan Mengajar</option>
                  <option value="Sanitasi">Sanitasi</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
              <div>
                <label htmlFor="sarana-jumlah" className="block text-xs font-medium text-slate-700">
                  Jumlah
                </label>
                <input
                  id="sarana-jumlah"
                  type="number"
                  min={1}
                  value={saranaItemJumlah}
                  onChange={(e) => setSaranaItemJumlah(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="sarana-kondisi" className="block text-xs font-medium text-slate-700">
                  Kondisi
                </label>
                <div className="mt-1 flex gap-2">
                  <select
                    id="sarana-kondisi"
                    value={saranaItemKondisi}
                    onChange={(e) => setSaranaItemKondisi(e.target.value as SaranaItem['kondisi'])}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
                  >
                    <option value="Baik">Baik</option>
                    <option value="Rusak Ringan">Rusak Ringan</option>
                    <option value="Rusak Berat">Rusak Berat</option>
                  </select>
                  <button
                    type="submit"
                    aria-label="Tambah sarana"
                    className="inline-flex items-center justify-center rounded-lg bg-[#16a34a] px-3 py-2 text-white hover:bg-[#15803d] shrink-0"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </form>

            {sarprasForm.items.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                Belum ada perlengkapan atau sarana penunjang yang ditambahkan.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-2 pr-4">Nama Sarana</th>
                      <th className="py-2 pr-4">Kategori</th>
                      <th className="py-2 pr-4">Kondisi</th>
                      <th className="py-2 pr-4 text-right">Jumlah</th>
                      <th className="py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sarprasForm.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">{item.nama}</td>
                        <td className="py-2.5 pr-4 text-slate-600">{item.kategori}</td>
                        <td className="py-2.5 pr-4 text-slate-600">{item.kondisi}</td>
                        <td className="py-2.5 pr-4 text-right font-mono text-xs tabular-nums">
                          {item.jumlah}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteSaranaItem(item.id)}
                            aria-label={`Hapus sarana ${item.nama}`}
                            className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB ROMBONGAN BELAJAR */}
      {activeTab === 'rombel' && (
        <div className="space-y-6">
          <section aria-labelledby="heading-rombel" className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 id="heading-rombel" className="text-lg font-semibold text-slate-900">
              Rombongan Belajar (Rombel)
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Kelompokkan santri ke dalam kelas atau jilid mengaji beserta ustadz pengampunya.
            </p>

            <form onSubmit={handleAddRombelRecord} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="rombel-nama" className="block text-xs font-medium text-slate-700">
                    Nama Rombongan Belajar *
                  </label>
                  <input
                    id="rombel-nama"
                    type="text"
                    value={rombelNama}
                    onChange={(e) => setRombelNama(e.target.value)}
                    placeholder="Contoh: Kelas Jilid 1A"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="rombel-tingkat" className="block text-xs font-medium text-slate-700">
                    Tingkat / Jilid
                  </label>
                  <select
                    id="rombel-tingkat"
                    value={rombelTingkat}
                    onChange={(e) => setRombelTingkat(e.target.value)}
                    className={inputClass}
                  >
                    <option value="Pra-TK">Pra-TK</option>
                    <option value="Jilid 1">Jilid 1</option>
                    <option value="Jilid 2">Jilid 2</option>
                    <option value="Jilid 3">Jilid 3</option>
                    <option value="Jilid 4">Jilid 4</option>
                    <option value="Jilid 5">Jilid 5</option>
                    <option value="Jilid 6">Jilid 6</option>
                    <option value="Al-Qur'an">Al-Qur&apos;an</option>
                    <option value="Tahfidz">Tahfidz</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="rombel-wali" className="block text-xs font-medium text-slate-700">
                    Ustadz / Wali Kelas
                  </label>
                  <input
                    id="rombel-wali"
                    type="text"
                    list="ustadz-rombel-options"
                    value={rombelWaliKelas}
                    onChange={(e) => setRombelWaliKelas(e.target.value)}
                    placeholder="Pilih atau ketik nama ustadz"
                    className={inputClass}
                  />
                  <datalist id="ustadz-rombel-options">
                    {ustadzList.map((u) => (
                      <option
                        key={u.id}
                        value={[u.gelarDepan, u.nama, u.gelarBelakang].filter(Boolean).join(' ')}
                      />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label htmlFor="rombel-jumlah" className="block text-xs font-medium text-slate-700">
                    Jumlah Santri
                  </label>
                  <input
                    id="rombel-jumlah"
                    type="number"
                    min={0}
                    value={rombelJumlahSantri}
                    onChange={(e) => setRombelJumlahSantri(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="rombel-jadwal" className="block text-xs font-medium text-slate-700">
                    Jadwal Belajar
                  </label>
                  <input
                    id="rombel-jadwal"
                    type="text"
                    value={rombelJadwal}
                    onChange={(e) => setRombelJadwal(e.target.value)}
                    placeholder="Contoh: Senin–Sabtu 15.30–17.00"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#16a34a] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#15803d] whitespace-nowrap shrink-0"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  Simpan Rombongan Belajar
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">
                Daftar Rombongan Belajar ({rombelList.length})
              </h3>
              <button
                type="button"
                disabled={rombelList.length === 0 || exportingKey !== null}
                onClick={() =>
                  void runExcelExport('rombel-tab', 'Data Rombongan Belajar', () =>
                    exportRombelToExcel(rombelList, profil?.lembagaNama)
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Unduh Excel (.xlsx)
              </button>
            </div>
            {rombelList.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                Belum ada rombongan belajar yang tersimpan.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-2 pr-4">Nama Rombel</th>
                      <th className="py-2 pr-4">Tingkat</th>
                      <th className="py-2 pr-4">Wali Kelas</th>
                      <th className="py-2 pr-4">Jadwal</th>
                      <th className="py-2 pr-4 text-right">Santri</th>
                      <th className="py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rombelList.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">{r.namaRombel}</td>
                        <td className="py-2.5 pr-4 text-slate-700">{r.tingkat}</td>
                        <td className="py-2.5 pr-4 text-slate-600">{r.waliKelas}</td>
                        <td className="py-2.5 pr-4 text-slate-600">{r.jadwal}</td>
                        <td className="py-2.5 pr-4 text-right font-mono text-xs tabular-nums">
                          {r.jumlahSantri}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteRombel(r.id)}
                            aria-label={`Hapus rombel ${r.namaRombel}`}
                            className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: ENTRI & DAFTAR SANTRI */}
      {activeTab === 'santri' && (
        <div className="space-y-6">
          <section aria-labelledby="heading-santri" className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 id="heading-santri" className="text-lg font-semibold text-slate-900">
                  Pendataan Santri
                </h2>
                <p className="text-sm text-slate-600">
                  Pilih metode entri untuk menambahkan santri baru secara manual atau dengan pemindaian OCR Kartu Keluarga.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openSantriForm('manual')}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    santriFormMode === 'manual'
                      ? 'border-[#16a34a] bg-[#16a34a] text-white'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Input Data Manual
                </button>
                <button
                  type="button"
                  onClick={() => openSantriForm('ekstraksi')}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    santriFormMode === 'ekstraksi'
                      ? 'bg-teal-800 text-white ring-2 ring-teal-700/30'
                      : 'bg-teal-700 text-white hover:bg-teal-800'
                  }`}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Input Data OCR
                </button>
              </div>
            </div>

            {santriFormMode !== null && (
              <div className="mt-6 space-y-6 border-t border-slate-100 pt-6">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {santriFormMode === 'ekstraksi'
                      ? 'Formulir Entri Santri — Mode OCR Kartu Keluarga'
                      : 'Formulir Entri Santri — Mode Input Manual'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSantriFormMode(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Tutup Formulir
                  </button>
                </div>

                {santriFormMode === 'ekstraksi' && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide">
                    <span className="text-emerald-700">1. Input NIK</span>
                    <span className="text-slate-300">/</span>
                    <span
                      className={
                        santriOcrStep === 'UPLOAD_KK' || santriOcrStep === 'FORM'
                          ? 'text-emerald-700'
                          : 'text-slate-400'
                      }
                    >
                      2. Upload KK
                    </span>
                    <span className="text-slate-300">/</span>
                    <span className={santriOcrStep === 'FORM' ? 'text-emerald-700' : 'text-slate-400'}>
                      3. Verifikasi Data
                    </span>
                  </div>
                )}

                {santriFormMode === 'ekstraksi' && santriOcrStep === 'INPUT_NIK' && (
                  <form
                    onSubmit={handleSantriNikStepSubmit}
                    className="mx-auto max-w-md space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center"
                  >
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">Masukkan NIK Santri</h4>
                      <p className="mt-1 text-xs text-slate-600">
                        NIK digunakan AI untuk mencari baris anggota keluarga santri beserta data orang tua di dalam foto KK.
                      </p>
                    </div>
                    <div>
                      <label htmlFor="santri-nik-ocr" className="sr-only">
                        NIK Anak / Santri (16 digit)
                      </label>
                      <input
                        id="santri-nik-ocr"
                        type="text"
                        inputMode="numeric"
                        value={santriNik}
                        onChange={(e) => setSantriNik(e.target.value)}
                        placeholder="16 Digit NIK Santri"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-center font-mono text-sm font-semibold text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-lg bg-[#16a34a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803d]"
                    >
                      Lanjutkan ke Upload KK
                    </button>
                    <button
                      type="button"
                      onClick={() => setSantriOcrStep('FORM')}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                    >
                      Lewati scan &amp; isi formulir secara manual
                    </button>
                  </form>
                )}

                {santriFormMode === 'ekstraksi' && santriOcrStep === 'UPLOAD_KK' && (
                  <div className="mx-auto max-w-md space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                      <span className="text-slate-600">
                        Target NIK:{' '}
                        <strong className="font-mono text-slate-900">{santriNik || '-'}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSantriOcrStep('INPUT_NIK')}
                        className="font-semibold text-teal-700 hover:underline"
                      >
                        Ubah NIK
                      </button>
                    </div>

                    <label
                      htmlFor="santri-kk-file"
                      className="block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-white p-5 transition hover:border-teal-600 hover:bg-teal-50/30"
                    >
                      {!santriPreviewUrl ? (
                        <div className="space-y-1.5">
                          <Upload className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
                          <p className="text-sm font-semibold text-slate-800">
                            Pilih Berkas Gambar KK
                          </p>
                          <p className="text-xs text-slate-500">
                            Sistem AI akan otomatis membaca data anggota KK sesuai NIK target.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <img
                            src={santriPreviewUrl}
                            alt="Pratinjau KK santri"
                            className="mx-auto max-h-40 rounded-lg border border-slate-200 object-contain"
                          />
                          <p className="inline-block rounded bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            ✓ Gambar KK Siap Dipindai
                          </p>
                          <p className="text-[11px] text-slate-500">Klik area ini untuk mengganti gambar</p>
                        </div>
                      )}
                    </label>
                    <input
                      id="santri-kk-file"
                      type="file"
                      accept="image/*"
                      disabled={santriExtracting}
                      onChange={handleSantriKkFileSelect}
                      className="sr-only"
                    />

                    <button
                      type="button"
                      disabled={santriExtracting || !santriKkFile}
                      onClick={() => void handleRunSantriKkOcr()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      {santriExtracting ? 'Mengekstrak Data KK...' : 'Mulai Pindai AI'}
                    </button>

                    <button
                      type="button"
                      disabled={santriExtracting}
                      onClick={() => setSantriOcrStep('FORM')}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                    >
                      Lewati scan &amp; isi formulir secara manual
                    </button>
                  </div>
                )}

                {(santriFormMode === 'manual' || santriOcrStep === 'FORM') && (
                  <form onSubmit={handleSaveSantri} className="space-y-6">
                    {santriFormMode === 'ekstraksi' && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs">
                        <div className="flex items-center gap-3">
                          {santriPreviewUrl && (
                            <img
                              src={santriPreviewUrl}
                              alt="Pratinjau KK santri"
                              className="h-10 w-14 rounded border border-emerald-200 object-cover"
                            />
                          )}
                          <div>
                            <p className="font-semibold text-emerald-950">
                              Verifikasi Hasil Pemindaian KK
                            </p>
                            <p className="text-emerald-800">
                              Periksa kolom di bawah sebelum menyimpan data santri.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSantriOcrStep('UPLOAD_KK')}
                          className="rounded-lg border border-emerald-700 bg-white px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-50"
                        >
                          Pindai Ulang KK
                        </button>
                      </div>
                    )}

                    <div>
                      <label htmlFor="santri-nik" className="block text-xs font-medium text-slate-700">
                        NIK Anak / Santri (16 digit) *
                      </label>
                      <input
                        id="santri-nik"
                        type="text"
                        value={santriNik}
                        onChange={(e) => setSantriNik(e.target.value)}
                        placeholder="Masukkan 16 digit NIK santri"
                        className={inputClass}
                      />
                    </div>

              {/* Identitas Santri */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">Identitas Anak / Santri</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="santri-nokk" className="block text-xs font-medium text-slate-700">
                      Nomor Kartu Keluarga (KK)
                    </label>
                    <input
                      id="santri-nokk"
                      type="text"
                      value={santriNoKk}
                      onChange={(e) => setSantriNoKk(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="santri-nama" className="block text-xs font-medium text-slate-700">
                      Nama Lengkap Santri *
                    </label>
                    <input
                      id="santri-nama"
                      type="text"
                      value={santriNama}
                      onChange={(e) => setSantriNama(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="santri-tmplahir" className="block text-xs font-medium text-slate-700">
                      Tempat Lahir
                    </label>
                    <input
                      id="santri-tmplahir"
                      type="text"
                      value={santriTempatLahir}
                      onChange={(e) => setSantriTempatLahir(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="santri-tgllahir" className="block text-xs font-medium text-slate-700">
                      Tanggal Lahir (DD/MM/YYYY)
                    </label>
                    <input
                      id="santri-tgllahir"
                      type="text"
                      value={santriTglLahir}
                      onChange={(e) => setSantriTglLahir(e.target.value)}
                      placeholder="DD/MM/YYYY"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="santri-gender" className="block text-xs font-medium text-slate-700">
                      Jenis Kelamin
                    </label>
                    <select
                      id="santri-gender"
                      value={santriGender}
                      onChange={(e) => setSantriGender(e.target.value)}
                      className={inputClass}
                    >
                      <option value="Laki-laki">Laki-laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="santri-agama" className="block text-xs font-medium text-slate-700">
                      Agama
                    </label>
                    <input
                      id="santri-agama"
                      type="text"
                      value={santriAgama}
                      onChange={(e) => setSantriAgama(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              {/* Alamat Bertingkat */}
              <div className="space-y-3 border-t border-slate-100 pt-5">
                <h3 className="text-sm font-semibold text-slate-900">Alamat Keluarga</h3>
                <WilayahSelector
                  idPrefix="santri"
                  value={santriAlamat}
                  onChange={setSantriAlamat}
                />
              </div>

              {/* Data Ayah & Ibu */}
              <div className="grid grid-cols-1 gap-6 border-t border-slate-100 pt-5 lg:grid-cols-2">
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">Data Ayah Kandung</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="ayah-status" className="block text-xs font-medium text-slate-700">
                        Status
                      </label>
                      <input
                        id="ayah-status"
                        type="text"
                        value={santriAyah.status}
                        onChange={(e) => setSantriAyah({ ...santriAyah, status: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="ayah-nik" className="block text-xs font-medium text-slate-700">
                        NIK Ayah
                      </label>
                      <input
                        id="ayah-nik"
                        type="text"
                        value={santriAyah.nik}
                        onChange={(e) => setSantriAyah({ ...santriAyah, nik: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="ayah-nama" className="block text-xs font-medium text-slate-700">
                        Nama Ayah
                      </label>
                      <input
                        id="ayah-nama"
                        type="text"
                        value={santriAyah.nama}
                        onChange={(e) => setSantriAyah({ ...santriAyah, nama: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="ayah-tmplahir" className="block text-xs font-medium text-slate-700">
                        Tempat Lahir
                      </label>
                      <input
                        id="ayah-tmplahir"
                        type="text"
                        value={santriAyah.tempatLahir}
                        onChange={(e) => setSantriAyah({ ...santriAyah, tempatLahir: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="ayah-tgllahir" className="block text-xs font-medium text-slate-700">
                        Tanggal Lahir
                      </label>
                      <input
                        id="ayah-tgllahir"
                        type="text"
                        value={santriAyah.tglLahir}
                        onChange={(e) => setSantriAyah({ ...santriAyah, tglLahir: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="ayah-pekerjaan" className="block text-xs font-medium text-slate-700">
                        Pekerjaan
                      </label>
                      <input
                        id="ayah-pekerjaan"
                        type="text"
                        value={santriAyah.pekerjaan}
                        onChange={(e) => setSantriAyah({ ...santriAyah, pekerjaan: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">Data Ibu Kandung</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="ibu-status" className="block text-xs font-medium text-slate-700">
                        Status
                      </label>
                      <input
                        id="ibu-status"
                        type="text"
                        value={santriIbu.status}
                        onChange={(e) => setSantriIbu({ ...santriIbu, status: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="ibu-nik" className="block text-xs font-medium text-slate-700">
                        NIK Ibu
                      </label>
                      <input
                        id="ibu-nik"
                        type="text"
                        value={santriIbu.nik}
                        onChange={(e) => setSantriIbu({ ...santriIbu, nik: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="ibu-nama" className="block text-xs font-medium text-slate-700">
                        Nama Ibu
                      </label>
                      <input
                        id="ibu-nama"
                        type="text"
                        value={santriIbu.nama}
                        onChange={(e) => setSantriIbu({ ...santriIbu, nama: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="ibu-tmplahir" className="block text-xs font-medium text-slate-700">
                        Tempat Lahir
                      </label>
                      <input
                        id="ibu-tmplahir"
                        type="text"
                        value={santriIbu.tempatLahir}
                        onChange={(e) => setSantriIbu({ ...santriIbu, tempatLahir: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="ibu-tgllahir" className="block text-xs font-medium text-slate-700">
                        Tanggal Lahir
                      </label>
                      <input
                        id="ibu-tgllahir"
                        type="text"
                        value={santriIbu.tglLahir}
                        onChange={(e) => setSantriIbu({ ...santriIbu, tglLahir: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="ibu-pekerjaan" className="block text-xs font-medium text-slate-700">
                        Pekerjaan
                      </label>
                      <input
                        id="ibu-pekerjaan"
                        type="text"
                        value={santriIbu.pekerjaan}
                        onChange={(e) => setSantriIbu({ ...santriIbu, pekerjaan: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Wali */}
              <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="wali-nama" className="block text-xs font-medium text-slate-700">
                    Nama Wali (Jika Ada)
                  </label>
                  <input
                    id="wali-nama"
                    type="text"
                    value={santriWaliNama}
                    onChange={(e) => setSantriWaliNama(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="wali-hubungan" className="block text-xs font-medium text-slate-700">
                    Hubungan Wali
                  </label>
                  <input
                    id="wali-hubungan"
                    type="text"
                    value={santriWaliHubungan}
                    onChange={(e) => setSantriWaliHubungan(e.target.value)}
                    placeholder="Contoh: Paman / Kakek"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={santriSaving}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-6 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  {santriSaving ? 'Menyimpan...' : 'Simpan Data Santri'}
                </button>
              </div>
                  </form>
                )}
              </div>
            )}
          </section>

          {/* Daftar Santri */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">
                Daftar Santri Terdaftar ({santriList.length})
              </h3>
              <button
                type="button"
                disabled={santriList.length === 0 || exportingKey !== null}
                onClick={() =>
                  void runExcelExport('santri-tab', 'Data Santri', () =>
                    exportSantriToExcel(santriList, profil?.lembagaNama)
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Unduh Excel (.xlsx)
              </button>
            </div>
            {santriList.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                Belum ada data santri yang disimpan pada lembaga ini.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-2 pr-4">Nama Santri</th>
                      <th className="py-2 pr-4">NIK</th>
                      <th className="py-2 pr-4">Desa</th>
                      <th className="py-2 pr-4">Metode</th>
                      <th className="py-2 pr-4 text-right">Durasi</th>
                      <th className="py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {santriList.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">{item.nama}</td>
                        <td className="py-2.5 pr-4 font-mono text-xs text-slate-600 tabular-nums">
                          {item.nikAnak}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600">{item.alamat.desa || '-'}</td>
                        <td className="py-2.5 pr-4 text-slate-600">
                          {item.metode === 'ekstraksi' ? 'Ekstraksi AI' : 'Manual'}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono text-xs tabular-nums">
                          {item.durasiDetik} dtk
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteSantri(item.id)}
                            aria-label={`Hapus santri ${item.nama}`}
                            className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: ENTRI & DAFTAR USTADZ */}
      {activeTab === 'ustadz' && (
        <div className="space-y-6">
          <section aria-labelledby="heading-ustadz" className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 id="heading-ustadz" className="text-lg font-semibold text-slate-900">
                  Pendataan Ustadz / Ustadzah
                </h2>
                <p className="text-sm text-slate-600">
                  Pilih metode entri untuk menambahkan ustadz baru secara manual atau dengan pemindaian OCR KTP &amp; KK.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openUstadzForm('manual')}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    ustadzFormMode === 'manual'
                      ? 'border-[#16a34a] bg-[#16a34a] text-white'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Input Data Manual
                </button>
                <button
                  type="button"
                  onClick={() => openUstadzForm('ekstraksi')}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    ustadzFormMode === 'ekstraksi'
                      ? 'bg-teal-800 text-white ring-2 ring-teal-700/30'
                      : 'bg-teal-700 text-white hover:bg-teal-800'
                  }`}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Input Data OCR
                </button>
              </div>
            </div>

            {ustadzFormMode !== null && (
              <div className="mt-6 space-y-6 border-t border-slate-100 pt-6">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {ustadzFormMode === 'ekstraksi'
                      ? 'Formulir Entri Ustadz — Mode OCR KTP & KK'
                      : 'Formulir Entri Ustadz — Mode Input Manual'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setUstadzFormMode(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Tutup Formulir
                  </button>
                </div>

                {ustadzFormMode === 'ekstraksi' && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide">
                    <span className="text-emerald-700">1. Upload KTP</span>
                    <span className="text-slate-300">/</span>
                    <span
                      className={
                        ustadzOcrStep === 'UPLOAD_KK_USTADZ' || ustadzOcrStep === 'FORM'
                          ? 'text-emerald-700'
                          : 'text-slate-400'
                      }
                    >
                      2. Upload KK
                    </span>
                    <span className="text-slate-300">/</span>
                    <span className={ustadzOcrStep === 'FORM' ? 'text-emerald-700' : 'text-slate-400'}>
                      3. Verifikasi Data
                    </span>
                  </div>
                )}

                {ustadzFormMode === 'ekstraksi' && ustadzOcrStep === 'UPLOAD_KTP' && (
                  <div className="mx-auto max-w-md space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
                    <label
                      htmlFor="ustadz-ktp-file"
                      className="block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-white p-5 transition hover:border-teal-600 hover:bg-teal-50/30"
                    >
                      {!ustadzKtpPreview ? (
                        <div className="space-y-1.5">
                          <Upload className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
                          <p className="text-sm font-semibold text-slate-800">
                            Pilih Berkas Gambar KTP
                          </p>
                          <p className="text-xs text-slate-500">
                            AI akan mengekstrak NIK, nama, TTL, agama, golongan darah, dan alamat.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <img
                            src={ustadzKtpPreview}
                            alt="Pratinjau KTP ustadz"
                            className="mx-auto max-h-40 rounded-lg border border-slate-200 object-contain"
                          />
                          <p className="inline-block rounded bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            ✓ Gambar KTP Siap
                          </p>
                          <p className="text-[11px] text-slate-500">Klik area ini untuk mengganti gambar</p>
                        </div>
                      )}
                    </label>
                    <input
                      id="ustadz-ktp-file"
                      type="file"
                      accept="image/*"
                      disabled={ustadzExtracting !== null}
                      onChange={handleUstadzKtpFileSelect}
                      className="sr-only"
                    />

                    <button
                      type="button"
                      disabled={ustadzExtracting !== null || !ustadzKtpFile}
                      onClick={() => void handleRunUstadzKtpOcr()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      {ustadzExtracting === 'ktp' ? 'Mengekstrak KTP...' : 'Pindai KTP dengan AI'}
                    </button>

                    <button
                      type="button"
                      disabled={ustadzExtracting !== null}
                      onClick={() => setUstadzOcrStep('FORM')}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                    >
                      Lewati scan &amp; isi formulir secara manual
                    </button>
                  </div>
                )}

                {ustadzFormMode === 'ekstraksi' && ustadzOcrStep === 'UPLOAD_KK_USTADZ' && (
                  <div className="mx-auto max-w-md space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">
                          {ustadzNama || 'Data KTP terbaca'}
                        </p>
                        <p className="font-mono text-slate-600">{ustadzNik || '-'}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUstadzOcrStep('UPLOAD_KTP')}
                        className="shrink-0 font-semibold text-teal-700 hover:underline"
                      >
                        Ulangi KTP
                      </button>
                    </div>

                    <label
                      htmlFor="ustadz-kk-file"
                      className="block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-white p-5 transition hover:border-teal-600 hover:bg-teal-50/30"
                    >
                      {!ustadzKkPreview ? (
                        <div className="space-y-1.5">
                          <Upload className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
                          <p className="text-sm font-semibold text-slate-800">
                            Pilih Berkas Gambar KK
                          </p>
                          <p className="text-xs text-slate-500">
                            Untuk melengkapi profil data ibu kandung, Nomor KK, pasangan, dan jumlah anak ustadz.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <img
                            src={ustadzKkPreview}
                            alt="Pratinjau KK ustadz"
                            className="mx-auto max-h-40 rounded-lg border border-slate-200 object-contain"
                          />
                          <p className="inline-block rounded bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            ✓ Gambar KK Siap
                          </p>
                          <p className="text-[11px] text-slate-500">Klik area ini untuk mengganti gambar</p>
                        </div>
                      )}
                    </label>
                    <input
                      id="ustadz-kk-file"
                      type="file"
                      accept="image/*"
                      disabled={ustadzExtracting !== null}
                      onChange={handleUstadzKkFileSelect}
                      className="sr-only"
                    />

                    <button
                      type="button"
                      disabled={ustadzExtracting !== null || !ustadzKkFile}
                      onClick={() => void handleRunUstadzKkOcr()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      {ustadzExtracting === 'kk' ? 'Mengekstrak Data KK...' : 'Mulai Tarik Data KK'}
                    </button>

                    <button
                      type="button"
                      disabled={ustadzExtracting !== null}
                      onClick={() => setUstadzOcrStep('FORM')}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                    >
                      Lewati KK &amp; lanjut ke formulir verifikasi
                    </button>
                  </div>
                )}

                {(ustadzFormMode === 'manual' || ustadzOcrStep === 'FORM') && (
                  <form onSubmit={handleSaveUstadz} className="space-y-6">
                    {ustadzFormMode === 'ekstraksi' && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs">
                        <div className="flex items-center gap-2">
                          {ustadzKtpPreview && (
                            <img
                              src={ustadzKtpPreview}
                              alt="Pratinjau KTP ustadz"
                              className="h-10 w-14 rounded border border-emerald-200 object-cover"
                            />
                          )}
                          {ustadzKkPreview && (
                            <img
                              src={ustadzKkPreview}
                              alt="Pratinjau KK ustadz"
                              className="h-10 w-14 rounded border border-emerald-200 object-cover"
                            />
                          )}
                          <div>
                            <p className="font-semibold text-emerald-950">
                              Verifikasi Hasil Pemindaian KTP &amp; KK
                            </p>
                            <p className="text-emerald-800">
                              Periksa seluruh isian sebelum menyimpan data ustadz.
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setUstadzOcrStep('UPLOAD_KTP')}
                            className="rounded-lg border border-emerald-700 bg-white px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-50"
                          >
                            Pindai Ulang KTP
                          </button>
                          <button
                            type="button"
                            onClick={() => setUstadzOcrStep('UPLOAD_KK_USTADZ')}
                            className="rounded-lg border border-emerald-700 bg-white px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-50"
                          >
                            Pindai KK
                          </button>
                        </div>
                      </div>
                    )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div>
                  <label htmlFor="ustadz-nik" className="block text-xs font-medium text-slate-700">
                    NIK *
                  </label>
                  <input
                    id="ustadz-nik"
                    type="text"
                    value={ustadzNik}
                    onChange={(e) => setUstadzNik(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ustadz-gdepan" className="block text-xs font-medium text-slate-700">
                    Gelar Depan
                  </label>
                  <input
                    id="ustadz-gdepan"
                    type="text"
                    value={ustadzGelarDepan}
                    onChange={(e) => setUstadzGelarDepan(e.target.value)}
                    placeholder="Contoh: Ust. / H."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ustadz-nama" className="block text-xs font-medium text-slate-700">
                    Nama Lengkap *
                  </label>
                  <input
                    id="ustadz-nama"
                    type="text"
                    value={ustadzNama}
                    onChange={(e) => setUstadzNama(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ustadz-gbelakang" className="block text-xs font-medium text-slate-700">
                    Gelar Belakang
                  </label>
                  <input
                    id="ustadz-gbelakang"
                    type="text"
                    value={ustadzGelarBelakang}
                    onChange={(e) => setUstadzGelarBelakang(e.target.value)}
                    placeholder="Contoh: S.Pd.I"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ustadz-tmplahir" className="block text-xs font-medium text-slate-700">
                    Tempat Lahir
                  </label>
                  <input
                    id="ustadz-tmplahir"
                    type="text"
                    value={ustadzTempatLahir}
                    onChange={(e) => setUstadzTempatLahir(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ustadz-tgllahir" className="block text-xs font-medium text-slate-700">
                    Tanggal Lahir
                  </label>
                  <input
                    id="ustadz-tgllahir"
                    type="text"
                    value={ustadzTglLahir}
                    onChange={(e) => setUstadzTglLahir(e.target.value)}
                    placeholder="DD/MM/YYYY"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ustadz-gender" className="block text-xs font-medium text-slate-700">
                    Jenis Kelamin
                  </label>
                  <select
                    id="ustadz-gender"
                    value={ustadzGender}
                    onChange={(e) => setUstadzGender(e.target.value)}
                    className={inputClass}
                  >
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ustadz-goldarah" className="block text-xs font-medium text-slate-700">
                    Golongan Darah
                  </label>
                  <input
                    id="ustadz-goldarah"
                    type="text"
                    value={ustadzGolDarah}
                    onChange={(e) => setUstadzGolDarah(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ustadz-agama" className="block text-xs font-medium text-slate-700">
                    Agama
                  </label>
                  <input
                    id="ustadz-agama"
                    type="text"
                    value={ustadzAgama}
                    onChange={(e) => setUstadzAgama(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ustadz-kawin" className="block text-xs font-medium text-slate-700">
                    Status Perkawinan
                  </label>
                  <input
                    id="ustadz-kawin"
                    type="text"
                    value={ustadzStatusKawin}
                    onChange={(e) => setUstadzStatusKawin(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="ustadz-pekerjaan" className="block text-xs font-medium text-slate-700">
                    Pekerjaan
                  </label>
                  <input
                    id="ustadz-pekerjaan"
                    type="text"
                    value={ustadzPekerjaan}
                    onChange={(e) => setUstadzPekerjaan(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="space-y-3 border-t border-slate-100 pt-5">
                <h3 className="text-sm font-semibold text-slate-900">Alamat Domisili Ustadz</h3>
                <WilayahSelector
                  idPrefix="ustadz"
                  value={ustadzAlamat}
                  onChange={setUstadzAlamat}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-4">
                <div>
                  <label htmlFor="ustadz-ibunama" className="block text-xs font-medium text-slate-700">
                    Nama Ibu Kandung
                  </label>
                  <input
                    id="ustadz-ibunama"
                    type="text"
                    value={ustadzIbuNama}
                    onChange={(e) => setUstadzIbuNama(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ustadz-nokk" className="block text-xs font-medium text-slate-700">
                    Nomor KK
                  </label>
                  <input
                    id="ustadz-nokk"
                    type="text"
                    value={ustadzNoKk}
                    onChange={(e) => setUstadzNoKk(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ustadz-pasangan" className="block text-xs font-medium text-slate-700">
                    Nama Pasangan
                  </label>
                  <input
                    id="ustadz-pasangan"
                    type="text"
                    value={ustadzPasangan}
                    onChange={(e) => setUstadzPasangan(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ustadz-anak" className="block text-xs font-medium text-slate-700">
                    Jumlah Anak
                  </label>
                  <input
                    id="ustadz-anak"
                    type="number"
                    min={0}
                    value={ustadzJumlahAnak}
                    onChange={(e) => setUstadzJumlahAnak(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={ustadzSaving}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-6 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Users className="h-4 w-4" aria-hidden="true" />
                  {ustadzSaving ? 'Menyimpan...' : 'Simpan Data Ustadz'}
                </button>
              </div>
                  </form>
                )}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">
                Daftar Ustadz Terdaftar ({ustadzList.length})
              </h3>
              <button
                type="button"
                disabled={ustadzList.length === 0 || exportingKey !== null}
                onClick={() =>
                  void runExcelExport('ustadz-tab', 'Data Ustadz', () =>
                    exportUstadzToExcel(ustadzList, profil?.lembagaNama)
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Unduh Excel (.xlsx)
              </button>
            </div>
            {ustadzList.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                Belum ada data ustadz yang disimpan.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-2 pr-4">Nama Lengkap</th>
                      <th className="py-2 pr-4">NIK</th>
                      <th className="py-2 pr-4">Ibu Kandung</th>
                      <th className="py-2 pr-4">Metode</th>
                      <th className="py-2 pr-4 text-right">Durasi</th>
                      <th className="py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ustadzList.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">
                          {[u.gelarDepan, u.nama, u.gelarBelakang].filter(Boolean).join(' ')}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-xs text-slate-600 tabular-nums">
                          {u.nik}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600">{u.ibuNama || '-'}</td>
                        <td className="py-2.5 pr-4 text-slate-600">
                          {u.metode === 'ekstraksi' ? 'Ekstraksi AI' : 'Manual'}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono text-xs tabular-nums">
                          {u.durasiDetik} dtk
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteUstadz(u.id)}
                            aria-label={`Hapus ustadz ${u.nama}`}
                            className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: PENGAJUAN SURAT */}
      {activeTab === 'surat' && (
        <section aria-labelledby="heading-surat" className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 id="heading-surat" className="text-lg font-semibold text-slate-900">
            Pengajuan Surat ke Kepala TPQ
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Surat yang diajukan akan masuk ke antrean Kepala TPQ dengan status awal Pending hingga disetujui dan diterbitkan QR Code.
          </p>

          {ustadzList.length === 0 ? (
            <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              Belum ada data ustadz terdaftar. Silakan entri data ustadz terlebih dahulu di tab{' '}
              <button
                type="button"
                onClick={() => setActiveTab('ustadz')}
                className="font-semibold underline"
              >
                Entri Ustadz
              </button>
              .
            </div>
          ) : (
            <form onSubmit={handleAjukanSurat} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="surat-ustadz" className="block text-xs font-medium text-slate-700">
                    Pilih Ustadz / Ustadzah *
                  </label>
                  <select
                    id="surat-ustadz"
                    value={selectedUstadzId}
                    onChange={(e) => setSelectedUstadzId(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">-- Pilih Ustadz --</option>
                    {ustadzList.map((u) => (
                      <option key={u.id} value={u.id}>
                        {[u.gelarDepan, u.nama, u.gelarBelakang].filter(Boolean).join(' ')} ({u.nik})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="surat-jenis" className="block text-xs font-medium text-slate-700">
                    Jenis Surat *
                  </label>
                  <select
                    id="surat-jenis"
                    value={jenisSurat}
                    onChange={(e) => setJenisSurat(e.target.value as JenisSurat)}
                    className={inputClass}
                  >
                    <option value="Surat Tugas Mengajar">Surat Tugas Mengajar</option>
                    <option value="Surat Keterangan Aktif">Surat Keterangan Aktif</option>
                    <option value="Surat Rekomendasi">Surat Rekomendasi</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="surat-nomor" className="block text-xs font-medium text-slate-700">
                    Nomor Surat (Opsional)
                  </label>
                  <input
                    id="surat-nomor"
                    type="text"
                    value={nomorSurat}
                    onChange={(e) => setNomorSurat(e.target.value)}
                    placeholder="Otomatis jika dikosongkan"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="surat-ta" className="block text-xs font-medium text-slate-700">
                    Tahun Ajaran
                  </label>
                  <input
                    id="surat-ta"
                    type="text"
                    value={tahunAjaran}
                    onChange={(e) => setTahunAjaran(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="surat-keperluan" className="block text-xs font-medium text-slate-700">
                    Keterangan / Keperluan Surat
                  </label>
                  <input
                    id="surat-keperluan"
                    type="text"
                    value={keperluan}
                    onChange={(e) => setKeperluan(e.target.value)}
                    placeholder="Contoh: Pengajuan insentif guru ngaji Kabupaten Pemalang"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Kirim Pengajuan Surat
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* TAB 5: ARSIP & UNDUH PDF SURAT */}
      {activeTab === 'arsip' && (
        <section aria-labelledby="heading-arsip" className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 id="heading-arsip" className="text-lg font-semibold text-slate-900">
                Arsip &amp; Unduh Surat (PDF)
              </h2>
              <p className="text-sm text-slate-600">
                Pratinjau dan unduh surat resmi dalam format PDF dengan kop surat lembaga serta QR Code untuk dokumen berstatus Disetujui.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(['semua', 'Pending', 'Disetujui', 'Ditolak'] as const).map((statusOpt) => (
                  <button
                    key={statusOpt}
                    type="button"
                    onClick={() => setFilterStatus(statusOpt)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      filterStatus === statusOpt
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {statusOpt === 'semua' ? 'Semua' : statusOpt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredSurat.length === 0 ? (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
              <FileText className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
              <p className="mt-2">Belum ada arsip surat pada kategori ini.</p>
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-2 pr-4">Ustadz</th>
                    <th className="py-2 pr-4">Jenis Surat</th>
                    <th className="py-2 pr-4">ID Dokumen</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Unduh PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSurat.map((s) => (
                    <tr key={s.localId}>
                      <td className="py-3 pr-4 font-medium text-slate-900">{s.ustadzNama}</td>
                      <td className="py-3 pr-4 text-slate-700">{s.jenisSurat}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                        {s.docId || 'Belum terbit'}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`text-xs font-semibold ${
                            s.status === 'Disetujui'
                              ? 'text-emerald-700'
                              : s.status === 'Ditolak'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {s.status}
                        </span>
                        {s.status === 'Ditolak' && s.catatanPenolakan && (
                          <p className="mt-0.5 text-[11px] text-rose-600">{s.catatanPenolakan}</p>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={exportingPdfId === s.localId}
                            onClick={() => void runPdfExport(s)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#16a34a] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#15803d] disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            {exportingPdfId === s.localId ? 'Menyiapkan...' : 'Unduh PDF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewSurat(s)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                            Pratinjau A4
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 6: KUESIONER SYSTEM USABILITY SCALE (SUS) 10 PERNYATAAN */}
      {activeTab === 'kuesioner' && (
        <div className="space-y-6">
          <section aria-labelledby="heading-kuesioner" className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 id="heading-kuesioner" className="text-lg font-semibold text-slate-900">
                  Kuesioner System Usability Scale (SUS)
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Isi 10 pernyataan berikut sesuai pengalaman Anda menggunakan Sistem Administrasi Digital LPQ.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                Terisi: <span className="font-mono font-bold tabular-nums">{skorList.filter((s) => s > 0).length}/10</span>
              </div>
            </div>

            {/* Keterangan Skala Likert 1-5 */}
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 sm:grid-cols-5">
              {SUS_LIKERT_OPTIONS.map((opt) => (
                <div key={opt.value} className="flex items-center gap-1.5">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-white font-mono font-bold text-slate-800 border border-slate-200">
                    {opt.value}
                  </span>
                  <span className="truncate">{opt.label}</span>
                </div>
              ))}
            </div>

            <form onSubmit={handleSubmitKuisioner} className="mt-6 space-y-5">
              <div className="divide-y divide-slate-100">
                {SUS_STATEMENTS.map((item, idx) => (
                  <div
                    key={item.number}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="sm:max-w-xl">
                      <p className="text-sm text-slate-800">
                        <span className="font-semibold text-slate-900">{item.number}.</span> {item.text}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {item.polarity === 'positif'
                          ? 'Pernyataan ganjil (Skor - 1)'
                          : 'Pernyataan genap (5 - Skor)'}
                      </p>
                    </div>
                    <div
                      role="radiogroup"
                      aria-label={`${item.number}. ${item.text}`}
                      className="flex items-center gap-2 shrink-0"
                    >
                      {SUS_LIKERT_OPTIONS.map((opt) => (
                        <label
                          key={opt.value}
                          title={`${opt.value} — ${opt.label}`}
                          className={`flex h-10 w-11 cursor-pointer flex-col items-center justify-center rounded-lg border text-xs font-semibold transition-colors ${
                            skorList[idx] === opt.value
                              ? 'border-[#16a34a] bg-[#16a34a] text-white'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`sus-item-${item.number}`}
                            value={opt.value}
                            checked={skorList[idx] === opt.value}
                            onChange={() => {
                              const next = [...skorList];
                              next[idx] = opt.value;
                              setSkorList(next);
                            }}
                            className="sr-only"
                          />
                          <span className="leading-none">{opt.value}</span>
                          <span className="mt-0.5 text-[9px] font-normal opacity-85">{opt.short}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Pratinjau Skor SUS Real-time jika 10 item lengkap */}
              {skorList.every((s) => s >= 1 && s <= 5) && (() => {
                const liveScore = calculateSusScore(skorList);
                const liveInterp = interpretSusScore(liveScore);
                return (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                          Pratinjau Perhitungan Skor SUS
                        </p>
                        <p className="mt-0.5 text-xs text-emerald-900">{liveInterp.summary}</p>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="text-[11px] text-emerald-800">Skor SUS</p>
                          <p className="font-mono text-2xl font-bold text-emerald-950 tabular-nums">
                            {liveScore.toFixed(1)}
                          </p>
                        </div>
                        <div className="border-l border-emerald-200 pl-4 text-xs">
                          <p className="font-semibold text-emerald-950">
                            {liveInterp.acceptability} · Grade {liveInterp.grade}
                          </p>
                          <p className="text-emerald-800">Rating: {liveInterp.adjective}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <label htmlFor="kuesioner-saran" className="block text-sm font-semibold text-slate-900">
                  Saran &amp; Masukan terhadap Sistem Administrasi Digital LPQ (Opsional)
                </label>
                <p className="mt-1 text-xs text-slate-600">
                  Berikan pendapat, kendala yang dialami, atau usulan perbaikan mengenai sistem yang telah dibangun—seperti kemudahan antarmuka, ekstraksi foto KK/KTP, pengajuan surat, cetak A4, maupun ekspor Excel.
                </p>
                <textarea
                  id="kuesioner-saran"
                  rows={4}
                  value={saranKuesioner}
                  onChange={(e) => setSaranKuesioner(e.target.value)}
                  placeholder="Contoh: Sistem Administrasi Digital LPQ ini membantu mempercepat pengisian data santri/ustadz dan pengajuan surat, saran perbaikan pada fitur..."
                  className={`${inputClass} mt-2 bg-white`}
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={kuesionerSubmitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#16a34a] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#15803d] disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  {kuesionerSubmitting ? 'Menghitung & Mengirim...' : 'Hitung & Kirim Kuesioner SUS'}
                </button>
              </div>
            </form>
          </section>

          {lastSusResult && (
            <section aria-labelledby="heading-sus-result" className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 id="heading-sus-result" className="text-base font-semibold text-slate-900">
                    Hasil Evaluasi System Usability Scale (SUS)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Rumus SUS: jumlah nilai konversi ganjil (Skor − 1) & genap (5 − Skor) × 2,5.
                  </p>
                </div>
                <span
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                    lastSusResult.interpretation.acceptability === 'Acceptable'
                      ? 'bg-emerald-100 text-emerald-800'
                      : lastSusResult.interpretation.acceptability === 'Marginal'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {lastSusResult.interpretation.acceptability} · Grade {lastSusResult.interpretation.grade}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Skor Akhir SUS (0–100)</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {lastSusResult.interpretation.score.toFixed(1)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Acceptability & Grade</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {lastSusResult.interpretation.acceptability} ({lastSusResult.interpretation.grade})
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Adjective Rating</p>
                  <p className="mt-1 text-lg font-bold text-[#15803d]">
                    {lastSusResult.interpretation.adjective}
                  </p>
                </div>
              </div>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 font-semibold text-slate-600">
                    <tr>
                      <th className="py-2 pr-3">No</th>
                      <th className="py-2 pr-3">Pernyataan SUS</th>
                      <th className="py-2 pr-3 text-right">Skor Asli</th>
                      <th className="py-2 text-right">Nilai Konversi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {SUS_STATEMENTS.map((stmt, idx) => (
                      <tr key={stmt.number}>
                        <td className="py-2 pr-3 font-mono text-slate-600">{stmt.number}</td>
                        <td className="py-2 pr-3 text-slate-800">{stmt.text}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {lastSusResult.scores[idx]}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                          {lastSusResult.contributions[idx]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {previewSurat && (
        <SuratPrintModal
          surat={previewSurat}
          profil={profil}
          mudir={mudir}
          onClose={() => setPreviewSurat(null)}
        />
      )}
    </SidebarLayout>
  );
};
