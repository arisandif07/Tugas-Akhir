import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  CheckCircle2,
  Download,
  FileCheck2,
  LayoutDashboard,
  Megaphone,
  Plus,
  Printer,
  Search,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { exportKoordinasiTpqToExcel } from '../lib/excelExport';
import { exportSuratToPdf } from '../lib/pdfExport';
import { clearAuthSession, loadAuthSession, type StoredSession } from '../lib/storage';
import { resolveSuratSigner } from '../lib/suratSigner';
import type {
  EdaranBadko,
  MudirData,
  ProfilLembaga,
  RombelRecord,
  SantriRecord,
  SuratPengajuan,
  TpqBinaanRecord,
  UstadzRecord,
} from '../types';
import { PinLoginGate } from './PinLoginGate';
import { SidebarLayout } from './SidebarLayout';
import { SuratPrintModal } from './SuratPrintModal';

type BadkoView = 'ringkasan' | 'tpq' | 'surat' | 'edaran';

interface PimpinanWorkspaceProps {
  suratList: SuratPengajuan[];
  profil?: ProfilLembaga | null;
  mudir?: MudirData | null;
  santriList?: SantriRecord[];
  ustadzList?: UstadzRecord[];
  rombelList?: RombelRecord[];
  tpqBinaanList?: TpqBinaanRecord[];
  onSaveTpqBinaanList?: (list: TpqBinaanRecord[]) => void;
  edaranList?: EdaranBadko[];
  onSaveEdaranList?: (list: EdaranBadko[]) => void;
  onLogout?: () => void;
}

export const PimpinanWorkspace: React.FC<PimpinanWorkspaceProps> = ({
  suratList,
  profil,
  mudir,
  santriList = [],
  ustadzList = [],
  rombelList = [],
  tpqBinaanList = [],
  onSaveTpqBinaanList,
  edaranList = [],
  onSaveEdaranList,
  onLogout,
}) => {
  const [session, setSession] = useState<StoredSession | null>(() => loadAuthSession('pimpinan'));
  const [activeView, setActiveView] = useState<BadkoView>('ringkasan');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);
  const [previewSurat, setPreviewSurat] = useState<SuratPengajuan | null>(null);

  // Filter TPQ & Surat
  const [tpqSearch, setTpqSearch] = useState('');
  const [tpqStatusFilter, setTpqStatusFilter] = useState<
    'semua' | TpqBinaanRecord['statusKoordinasi']
  >('semua');
  const [suratFilter, setSuratFilter] = useState<'semua' | 'Pending' | 'Disetujui' | 'Ditolak'>(
    'semua'
  );

  // Form Tambah Unit TPQ Binaan
  const [showAddTpqForm, setShowAddTpqForm] = useState(false);
  const [namaTpq, setNamaTpq] = useState('');
  const [nspq, setNspq] = useState('');
  const [kepalaTpq, setKepalaTpq] = useState('');
  const [desa, setDesa] = useState('');
  const [nomorHp, setNomorHp] = useState('');
  const [jumlahSantri, setJumlahSantri] = useState('0');
  const [jumlahUstadz, setJumlahUstadz] = useState('0');
  const [jumlahRombel, setJumlahRombel] = useState('0');
  const [statusKoordinasi, setStatusKoordinasi] =
    useState<TpqBinaanRecord['statusKoordinasi']>('Aktif Terbina');
  const [catatanKoordinasi, setCatatanKoordinasi] = useState('');

  // Form Edaran / Agenda Koordinasi
  const [edaranJudul, setEdaranJudul] = useState('');
  const [edaranTanggal, setEdaranTanggal] = useState('');
  const [edaranSasaran, setEdaranSasaran] = useState<EdaranBadko['sasaran']>('Semua TPQ');
  const [edaranPrioritas, setEdaranPrioritas] = useState<EdaranBadko['prioritas']>('Penting');
  const [edaranIsi, setEdaranIsi] = useState('');

  const combinedTpqList = useMemo(() => {
    const activeUnitName = (profil?.lembagaNama || '').trim();
    const list: Array<TpqBinaanRecord & { isLiveUnit?: boolean }> = [];

    if (activeUnitName.length >= 2) {
      const normalizedActiveName = activeUnitName.toLowerCase();
      const hasExplicitMatch = tpqBinaanList.some(
        (t) => t.namaTpq.trim().toLowerCase() === normalizedActiveName
      );
      if (!hasExplicitMatch) {
        list.push({
          id: 'UNIT-AKTIF',
          namaTpq: activeUnitName,
          nspq: profil?.nspq || '-',
          kepalaTpq: mudir?.nama?.trim() || 'Kepala TPQ',
          desa: profil?.desa || '-',
          kecamatan: profil?.kecamatan || 'PETARUKAN',
          nomorHp: profil?.nomorHp || '-',
          jumlahSantri: santriList.length,
          jumlahUstadz: ustadzList.length,
          jumlahRombel: rombelList.length,
          statusKoordinasi: 'Aktif Terbina',
          catatanKoordinasi: 'Data unit aktif tersinkron dari ruang kerja Operator.',
          terakhirDiperbarui: new Date().toLocaleDateString('id-ID'),
          isLiveUnit: true,
        });
      }
    }

    for (const item of tpqBinaanList) {
      list.push(item);
    }

    return list;
  }, [profil, mudir, santriList.length, ustadzList.length, rombelList.length, tpqBinaanList]);

  if (!session) {
    return (
      <PinLoginGate
        role="pimpinan"
        title="Masuk Ketua BADKO LPQ"
        description="Masukkan PIN Ketua BADKO untuk membuka pusat koordinasi seluruh TPQ se-Kecamatan Petarukan."
        onAuthenticated={(s) => setSession(s)}
      />
    );
  }

  const handleLogout = () => {
    clearAuthSession('pimpinan');
    setSession(null);
    onLogout?.();
  };

  const handleAddTpq = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (namaTpq.trim().length < 2) {
      setNotice({ type: 'error', text: 'Nama TPQ / LPQ wajib diisi (minimal 2 karakter).' });
      return;
    }

    const record: TpqBinaanRecord = {
      id: `TPQ-${Date.now()}`,
      namaTpq: namaTpq.trim(),
      nspq: nspq.trim(),
      kepalaTpq: kepalaTpq.trim() || 'Kepala TPQ',
      desa: desa.trim() || '-',
      kecamatan: 'PETARUKAN',
      nomorHp: nomorHp.trim() || '-',
      jumlahSantri: Math.max(0, Number.parseInt(jumlahSantri || '0', 10) || 0),
      jumlahUstadz: Math.max(0, Number.parseInt(jumlahUstadz || '0', 10) || 0),
      jumlahRombel: Math.max(0, Number.parseInt(jumlahRombel || '0', 10) || 0),
      statusKoordinasi,
      catatanKoordinasi: catatanKoordinasi.trim(),
      terakhirDiperbarui: new Date().toLocaleDateString('id-ID'),
    };

    onSaveTpqBinaanList?.([record, ...tpqBinaanList]);
    setNamaTpq('');
    setNspq('');
    setKepalaTpq('');
    setDesa('');
    setNomorHp('');
    setJumlahSantri('0');
    setJumlahUstadz('0');
    setJumlahRombel('0');
    setCatatanKoordinasi('');
    setShowAddTpqForm(false);
    setNotice({
      type: 'success',
      text: `Unit "${record.namaTpq}" berhasil didaftarkan ke direktori koordinasi BADKO.`,
    });
  };

  const handleUpdateTpqStatus = (
    id: string,
    nextStatus: TpqBinaanRecord['statusKoordinasi']
  ) => {
    const updated = tpqBinaanList.map((item) =>
      item.id === id
        ? {
            ...item,
            statusKoordinasi: nextStatus,
            terakhirDiperbarui: new Date().toLocaleDateString('id-ID'),
          }
        : item
    );
    onSaveTpqBinaanList?.(updated);
    setNotice({
      type: 'success',
      text: `Status koordinasi unit TPQ diperbarui menjadi "${nextStatus}".`,
    });
  };

  const handleDeleteTpq = (id: string) => {
    onSaveTpqBinaanList?.(tpqBinaanList.filter((item) => item.id !== id));
    setNotice({
      type: 'success',
      text: 'Data unit TPQ binaan dihapus dari daftar koordinasi.',
    });
  };

  const handleAddEdaran = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!edaranJudul.trim() || !edaranIsi.trim()) {
      setNotice({
        type: 'error',
        text: 'Judul agenda/edaran dan isi instruksi koordinasi wajib diisi.',
      });
      return;
    }

    const newEdaran: EdaranBadko = {
      id: `EDR-${Date.now()}`,
      judul: edaranJudul.trim(),
      isi: edaranIsi.trim(),
      tanggalAgenda:
        edaranTanggal.trim() ||
        new Date().toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        }),
      sasaran: edaranSasaran,
      prioritas: edaranPrioritas,
      dibuatOleh: session.username || 'Ketua BADKO LPQ Petarukan',
      createdAt: new Date().toISOString(),
    };

    onSaveEdaranList?.([newEdaran, ...edaranList]);
    setEdaranJudul('');
    setEdaranTanggal('');
    setEdaranIsi('');
    setNotice({
      type: 'success',
      text: `Edaran koordinasi "${newEdaran.judul}" berhasil diterbitkan untuk ${newEdaran.sasaran}.`,
    });
  };

  const handleDeleteEdaran = (id: string) => {
    onSaveEdaranList?.(edaranList.filter((e) => e.id !== id));
  };

  const handleExportKoordinasi = async () => {
    setExportingExcel(true);
    try {
      await exportKoordinasiTpqToExcel(combinedTpqList, suratList);
      setNotice({
        type: 'success',
        text: 'File Excel rekapitulasi koordinasi seluruh TPQ berhasil diunduh.',
      });
    } catch {
      setNotice({
        type: 'error',
        text: 'Gagal membuat file Excel rekapitulasi koordinasi.',
      });
    } finally {
      setExportingExcel(false);
    }
  };

  const totalSantriKecamatan = combinedTpqList.reduce((acc, t) => acc + t.jumlahSantri, 0);
  const totalUstadzKecamatan = combinedTpqList.reduce((acc, t) => acc + t.jumlahUstadz, 0);
  const approvedSuratCount = suratList.filter((s) => s.status === 'Disetujui').length;
  const pendingSuratCount = suratList.filter((s) => s.status === 'Pending').length;

  const filteredTpq = combinedTpqList.filter((t) => {
    const matchesStatus = tpqStatusFilter === 'semua' || t.statusKoordinasi === tpqStatusFilter;
    const q = tpqSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      t.namaTpq.toLowerCase().includes(q) ||
      t.desa.toLowerCase().includes(q) ||
      t.kepalaTpq.toLowerCase().includes(q) ||
      t.nspq.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const filteredSurat = suratList.filter((s) =>
    suratFilter === 'semua' ? true : s.status === suratFilter
  );

  const menuItems = [
    {
      id: 'ringkasan',
      label: 'Ringkasan Koordinasi',
      icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'tpq',
      label: 'Direktori TPQ Binaan',
      group: 'Koordinasi TPQ',
      icon: <Building2 className="h-4 w-4" aria-hidden="true" />,
      badge: combinedTpqList.length,
    },
    {
      id: 'surat',
      label: 'Monitoring Surat TPQ',
      group: 'Koordinasi TPQ',
      icon: <FileCheck2 className="h-4 w-4" aria-hidden="true" />,
      badge: suratList.length,
    },
    {
      id: 'edaran',
      label: 'Edaran & Agenda BADKO',
      group: 'Komunikasi',
      icon: <Megaphone className="h-4 w-4" aria-hidden="true" />,
      badge: edaranList.length,
    },
  ];

  const inputClass =
    'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20';

  return (
    <SidebarLayout
      roleLabel="Ketua BADKO"
      institutionName="BADKO LPQ Kecamatan Petarukan"
      institutionSub="Koordinasi Seluruh TPQ"
      welcomeName={session.username || 'Ketua BADKO LPQ'}
      items={menuItems}
      activeItemId={activeView}
      onSelectItem={(id) => setActiveView(id as BadkoView)}
      onLogout={handleLogout}
      headerTitle="Pusat Koordinasi Seluruh TPQ"
      headerSubtitle={`Unit Terdata: ${combinedTpqList.length} TPQ · Santri: ${totalSantriKecamatan} · Ustadz: ${totalUstadzKecamatan}`}
    >
      {/* Baris 4 Kartu KPI */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">{combinedTpqList.length}</p>
            <p className="text-xs text-slate-500">TPQ / LPQ Terkoordinasi</p>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-600">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">{totalSantriKecamatan}</p>
            <p className="text-xs text-slate-500">Total Santri Binaan</p>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">{totalUstadzKecamatan}</p>
            <p className="text-xs text-slate-500">Total Ustadz / Pengajar</p>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
            <FileCheck2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">{suratList.length}</p>
            <p className="text-xs text-slate-500">
              Surat ({approvedSuratCount} sah · {pendingSuratCount} pending)
            </p>
          </div>
        </div>
      </div>

      {notice && (
        <div
          role="alert"
          className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" aria-hidden="true" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* DIREKTORI & KOORDINASI SELURUH TPQ */}
      {(activeView === 'ringkasan' || activeView === 'tpq') && (
        <section aria-labelledby="heading-tpq-binaan" className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="heading-tpq-binaan" className="text-lg font-semibold text-slate-900">
                Direktori &amp; Koordinasi Unit TPQ Se-Kecamatan ({combinedTpqList.length})
              </h2>
              <p className="text-sm text-slate-600">
                Pantau rekapitulasi kelembagaan seluruh TPQ binaan BADKO Kecamatan Petarukan.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exportingExcel}
                onClick={() => void handleExportKoordinasi()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {exportingExcel ? 'Menyiapkan Excel...' : 'Unduh Rekap TPQ (.xlsx)'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddTpqForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {showAddTpqForm ? 'Tutup Form Unit TPQ' : '+ Daftarkan Unit TPQ'}
              </button>
            </div>
          </div>

          {showAddTpqForm && (
            <form onSubmit={handleAddTpq} className="mt-5 space-y-4 border-t border-slate-200 pt-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Tambah Data Unit TPQ / LPQ Binaan
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="tpq-nama" className="block text-xs font-medium text-slate-700">
                    Nama TPQ / LPQ *
                  </label>
                  <input
                    id="tpq-nama"
                    type="text"
                    value={namaTpq}
                    onChange={(e) => setNamaTpq(e.target.value)}
                    placeholder="Contoh: TPQ Al-Mubarok"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpq-nspq" className="block text-xs font-medium text-slate-700">
                    Nomor Statistik (NSPQ)
                  </label>
                  <input
                    id="tpq-nspq"
                    type="text"
                    value={nspq}
                    onChange={(e) => setNspq(e.target.value)}
                    placeholder="41123327..."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpq-kepala" className="block text-xs font-medium text-slate-700">
                    Nama Kepala / Mudir TPQ
                  </label>
                  <input
                    id="tpq-kepala"
                    type="text"
                    value={kepalaTpq}
                    onChange={(e) => setKepalaTpq(e.target.value)}
                    placeholder="Nama Kepala TPQ"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpq-desa" className="block text-xs font-medium text-slate-700">
                    Desa / Kelurahan
                  </label>
                  <input
                    id="tpq-desa"
                    type="text"
                    value={desa}
                    onChange={(e) => setDesa(e.target.value)}
                    placeholder="Contoh: Klareyan"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpq-hp" className="block text-xs font-medium text-slate-700">
                    Nomor HP / WA
                  </label>
                  <input
                    id="tpq-hp"
                    type="text"
                    value={nomorHp}
                    onChange={(e) => setNomorHp(e.target.value)}
                    placeholder="08..."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpq-status" className="block text-xs font-medium text-slate-700">
                    Status Pembinaan
                  </label>
                  <select
                    id="tpq-status"
                    value={statusKoordinasi}
                    onChange={(e) =>
                      setStatusKoordinasi(e.target.value as TpqBinaanRecord['statusKoordinasi'])
                    }
                    className={inputClass}
                  >
                    <option value="Aktif Terbina">Aktif Terbina</option>
                    <option value="Perlu Pendampingan">Perlu Pendampingan</option>
                    <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="tpq-santri" className="block text-xs font-medium text-slate-700">
                    Jumlah Santri
                  </label>
                  <input
                    id="tpq-santri"
                    type="number"
                    min={0}
                    value={jumlahSantri}
                    onChange={(e) => setJumlahSantri(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpq-ustadz" className="block text-xs font-medium text-slate-700">
                    Jumlah Ustadz
                  </label>
                  <input
                    id="tpq-ustadz"
                    type="number"
                    min={0}
                    value={jumlahUstadz}
                    onChange={(e) => setJumlahUstadz(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tpq-rombel" className="block text-xs font-medium text-slate-700">
                    Jumlah Rombel
                  </label>
                  <input
                    id="tpq-rombel"
                    type="number"
                    min={0}
                    value={jumlahRombel}
                    onChange={(e) => setJumlahRombel(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="tpq-catatan" className="block text-xs font-medium text-slate-700">
                    Catatan Koordinasi
                  </label>
                  <input
                    id="tpq-catatan"
                    type="text"
                    value={catatanKoordinasi}
                    onChange={(e) => setCatatanKoordinasi(e.target.value)}
                    placeholder="Contoh: Siap mengikuti akreditasi / pendataan semester berjalan"
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddTpqForm(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Simpan Unit TPQ
                </button>
              </div>
            </form>
          )}

          {/* Filter & Pencarian */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={tpqSearch}
                onChange={(e) => setTpqSearch(e.target.value)}
                placeholder="Cari nama TPQ, desa, atau Kepala TPQ..."
                aria-label="Cari unit TPQ binaan"
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                ['semua', 'Aktif Terbina', 'Perlu Pendampingan', 'Menunggu Verifikasi'] as const
              ).map((statusOpt) => (
                <button
                  key={statusOpt}
                  type="button"
                  onClick={() => setTpqStatusFilter(statusOpt)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    tpqStatusFilter === statusOpt
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {statusOpt === 'semua' ? 'Semua Status' : statusOpt}
                </button>
              ))}
            </div>
          </div>

          {filteredTpq.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Belum ada unit TPQ yang cocok dengan filter atau belum ada profil lembaga TPQ yang diisi.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-2 pr-4">Nama TPQ / LPQ</th>
                    <th className="py-2 pr-4">Kepala TPQ</th>
                    <th className="py-2 pr-4">Desa</th>
                    <th className="py-2 pr-4 text-right">Santri</th>
                    <th className="py-2 pr-4 text-right">Ustadz</th>
                    <th className="py-2 pr-4 text-right">Rombel</th>
                    <th className="py-2 pr-4">Status Pembinaan</th>
                    <th className="py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTpq.map((tpq) => (
                    <tr key={tpq.id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900">{tpq.namaTpq}</p>
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {tpq.nspq && tpq.nspq !== '-' ? `NSPQ: ${tpq.nspq}` : 'NSPQ belum diisi'}
                          {tpq.isLiveUnit ? ' · Unit Aktif' : ''}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-slate-700">{tpq.kepalaTpq}</td>
                      <td className="py-3 pr-4 text-slate-600">{tpq.desa}</td>
                      <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums">
                        {tpq.jumlahSantri}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums">
                        {tpq.jumlahUstadz}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums">
                        {tpq.jumlahRombel}
                      </td>
                      <td className="py-3 pr-4">
                        {tpq.isLiveUnit ? (
                          <span className="text-xs font-semibold text-emerald-700">
                            {tpq.statusKoordinasi}
                          </span>
                        ) : (
                          <select
                            aria-label={`Ubah status ${tpq.namaTpq}`}
                            value={tpq.statusKoordinasi}
                            onChange={(e) =>
                              handleUpdateTpqStatus(
                                tpq.id,
                                e.target.value as TpqBinaanRecord['statusKoordinasi']
                              )
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
                          >
                            <option value="Aktif Terbina">Aktif Terbina</option>
                            <option value="Perlu Pendampingan">Perlu Pendampingan</option>
                            <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                          </select>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        {tpq.isLiveUnit ? (
                          <span className="text-xs text-slate-400">Sinkron otomatis</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDeleteTpq(tpq.id)}
                            aria-label={`Hapus unit ${tpq.namaTpq}`}
                            className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* MONITORING SURAT MENYURAT LINTAS TPQ */}
      {(activeView === 'ringkasan' || activeView === 'surat') && (
        <section aria-labelledby="heading-monitoring-surat" className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="heading-monitoring-surat" className="text-lg font-semibold text-slate-900">
                Monitoring Surat Menyurat Lintas TPQ ({suratList.length})
              </h2>
              <p className="text-sm text-slate-600">
                Persetujuan &amp; penerbitan QR surat dilakukan oleh Kepala TPQ; Ketua BADKO memantau rekapitulasi surat seluruh TPQ.
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['semua', 'Pending', 'Disetujui', 'Ditolak'] as const).map((statusOpt) => (
                <button
                  key={statusOpt}
                  type="button"
                  onClick={() => setSuratFilter(statusOpt)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    suratFilter === statusOpt
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {statusOpt === 'semua' ? 'Semua' : statusOpt}
                </button>
              ))}
            </div>
          </div>

          {filteredSurat.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Belum ada data pengajuan surat pada kategori ini.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-2 pr-4">Unit TPQ</th>
                    <th className="py-2 pr-4">Ustadz / Ustadzah</th>
                    <th className="py-2 pr-4">Jenis Surat</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Penanda Tangan</th>
                    <th className="py-2 text-right">Berkas PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSurat.map((surat) => (
                    <tr key={surat.localId}>
                      <td className="py-3 pr-4 font-medium text-slate-900">{surat.lembagaNama}</td>
                      <td className="py-3 pr-4 text-slate-800">{surat.ustadzNama}</td>
                      <td className="py-3 pr-4 text-slate-700">{surat.jenisSurat}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`text-xs font-semibold ${
                            surat.status === 'Disetujui'
                              ? 'text-emerald-700'
                              : surat.status === 'Ditolak'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {surat.status}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {(() => {
                          const resolved = resolveSuratSigner({
                            surat,
                            profil,
                            mudir,
                            tpqBinaanList,
                          });
                          if (surat.status === 'Pending' && resolved.pimpinanNama === 'Kepala TPQ') {
                            return 'Menunggu Kepala TPQ';
                          }
                          return resolved.pimpinanNama;
                        })()}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewSurat(surat)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                            Lihat
                          </button>
                          <button
                            type="button"
                            disabled={exportingPdfId === surat.localId}
                            onClick={async () => {
                              setExportingPdfId(surat.localId);
                              try {
                                await exportSuratToPdf(surat, profil, {
                                  mudir,
                                  tpqBinaanList,
                                });
                              } finally {
                                setExportingPdfId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#16a34a] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#15803d] disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            PDF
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

      {/* EDARAN & AGENDA KOORDINASI BADKO */}
      {(activeView === 'ringkasan' || activeView === 'edaran') && (
        <section aria-labelledby="heading-edaran-badko" className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 id="heading-edaran-badko" className="text-lg font-semibold text-slate-900">
            Edaran &amp; Agenda Koordinasi BADKO ({edaranList.length})
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Kirim instruksi atau jadwal rapat koordinasi yang langsung muncul di dasbor Operator dan Kepala TPQ.
          </p>

          <form onSubmit={handleAddEdaran} className="mt-4 space-y-4 border-b border-slate-200 pb-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label htmlFor="edaran-judul" className="block text-xs font-medium text-slate-700">
                  Judul Edaran / Agenda *
                </label>
                <input
                  id="edaran-judul"
                  type="text"
                  value={edaranJudul}
                  onChange={(e) => setEdaranJudul(e.target.value)}
                  placeholder="Contoh: Rapat Koordinasi Persiapan Munaqosyah Kecamatan"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="edaran-tanggal" className="block text-xs font-medium text-slate-700">
                  Tanggal Pelaksanaan
                </label>
                <input
                  id="edaran-tanggal"
                  type="text"
                  value={edaranTanggal}
                  onChange={(e) => setEdaranTanggal(e.target.value)}
                  placeholder="20 Desember 2026"
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="edaran-sasaran" className="block text-xs font-medium text-slate-700">
                    Sasaran
                  </label>
                  <select
                    id="edaran-sasaran"
                    value={edaranSasaran}
                    onChange={(e) => setEdaranSasaran(e.target.value as EdaranBadko['sasaran'])}
                    className={inputClass}
                  >
                    <option value="Semua TPQ">Semua TPQ</option>
                    <option value="Kepala TPQ">Kepala TPQ</option>
                    <option value="Operator TPQ">Operator TPQ</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="edaran-prioritas" className="block text-xs font-medium text-slate-700">
                    Prioritas
                  </label>
                  <select
                    id="edaran-prioritas"
                    value={edaranPrioritas}
                    onChange={(e) =>
                      setEdaranPrioritas(e.target.value as EdaranBadko['prioritas'])
                    }
                    className={inputClass}
                  >
                    <option value="Informasi">Informasi</option>
                    <option value="Penting">Penting</option>
                    <option value="Segera">Segera</option>
                  </select>
                </div>
              </div>
              <div className="sm:col-span-2 lg:col-span-4">
                <label htmlFor="edaran-isi" className="block text-xs font-medium text-slate-700">
                  Isi Instruksi Koordinasi *
                </label>
                <textarea
                  id="edaran-isi"
                  rows={2}
                  value={edaranIsi}
                  onChange={(e) => setEdaranIsi(e.target.value)}
                  placeholder="Tuliskan arahan resmi untuk seluruh unit TPQ..."
                  className={inputClass}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Terbitkan Edaran Koordinasi
              </button>
            </div>
          </form>

          {edaranList.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Belum ada edaran atau agenda koordinasi yang diterbitkan.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {edaranList.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="text-sm font-semibold text-slate-900">{item.judul}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-teal-800">{item.sasaran}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-amber-700">{item.prioritas}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.tanggalAgenda}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">{item.isi}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteEdaran(item.id)}
                    aria-label={`Hapus edaran ${item.judul}`}
                    className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {previewSurat && (
        <SuratPrintModal
          surat={previewSurat}
          profil={profil}
          mudir={mudir}
          tpqBinaanList={tpqBinaanList}
          onClose={() => setPreviewSurat(null)}
        />
      )}
    </SidebarLayout>
  );
};
