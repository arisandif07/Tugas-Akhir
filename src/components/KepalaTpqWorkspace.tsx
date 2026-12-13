import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  ListFilter,
  Megaphone,
  Printer,
  QrCode,
  XCircle,
} from 'lucide-react';
import { generateDocId } from '../lib/docId';
import { exportSuratToPdf } from '../lib/pdfExport';
import {
  clearAuthSession,
  loadAuthSession,
  loadKepalaTtdMap,
  saveKepalaTtdMap,
  type StoredSession,
} from '../lib/storage';
import {
  isGenericKepalaLabel,
  isLegacyBadkoSigner,
  resolveSuratSigner,
} from '../lib/suratSigner';
import type {
  EdaranBadko,
  MudirData,
  ProfilLembaga,
  SuratPengajuan,
  TpqBinaanRecord,
} from '../types';
import { PinLoginGate } from './PinLoginGate';
import { SidebarLayout } from './SidebarLayout';
import { SignaturePadInput } from './SignaturePadInput';
import { SuratPrintModal } from './SuratPrintModal';

type KepalaView = 'all' | 'pending' | 'approved' | 'rejected';

interface KepalaTpqWorkspaceProps {
  suratList: SuratPengajuan[];
  profil?: ProfilLembaga | null;
  mudir?: MudirData | null;
  tpqBinaanList?: TpqBinaanRecord[];
  edaranList?: EdaranBadko[];
  onApproveSurat: (
    localId: string,
    docId: string,
    tanggalTerbit: string,
    pimpinanNama: string,
    pimpinanJabatan?: string,
    lembagaOverride?: { lembagaNama: string; lembagaNspq?: string; ttdDataUrl?: string }
  ) => void;
  onRejectSurat?: (localId: string, catatan: string) => void;
  onLogout?: () => void;
}

export const KepalaTpqWorkspace: React.FC<KepalaTpqWorkspaceProps> = ({
  suratList,
  profil,
  mudir,
  tpqBinaanList = [],
  edaranList = [],
  onApproveSurat,
  onRejectSurat,
  onLogout,
}) => {
  const [session, setSession] = useState<StoredSession | null>(() => loadAuthSession('kepala_tpq'));
  const [activeView, setActiveView] = useState<KepalaView>('all');

  const tpqOptions = useMemo(() => {
    const merged: TpqBinaanRecord[] = [];
    const seenNames = new Set<string>();
    const activeUnitName = (profil?.lembagaNama || '').trim();
    const operatorMudirNama = (mudir?.nama || '').trim();

    for (const item of tpqBinaanList) {
      const key = item.namaTpq.trim().toLowerCase();
      if (!key || seenNames.has(key)) continue;
      seenNames.add(key);

      const matchesOperatorUnit =
        activeUnitName.length >= 2 && key === activeUnitName.toLowerCase();

      const itemKepala = item.kepalaTpq.trim();
      const resolvedKepala =
        !isGenericKepalaLabel(itemKepala) && !isLegacyBadkoSigner(itemKepala)
          ? itemKepala
          : matchesOperatorUnit &&
              operatorMudirNama &&
              !isGenericKepalaLabel(operatorMudirNama) &&
              !isLegacyBadkoSigner(operatorMudirNama)
            ? operatorMudirNama
            : item.kepalaTpq;

      merged.push({
        ...item,
        nspq: item.nspq || (matchesOperatorUnit ? profil?.nspq || '' : ''),
        kepalaTpq: resolvedKepala,
      });
    }

    if (activeUnitName.length >= 2 && !seenNames.has(activeUnitName.toLowerCase())) {
      merged.unshift({
        id: 'UNIT-OPERATOR-AKTIF',
        namaTpq: activeUnitName,
        nspq: profil?.nspq || '',
        kepalaTpq: operatorMudirNama || 'Kepala TPQ',
        desa: profil?.desa || '-',
        kecamatan: profil?.kecamatan || 'PETARUKAN',
        nomorHp: profil?.nomorHp || '-',
        jumlahSantri: 0,
        jumlahUstadz: 0,
        jumlahRombel: 0,
        statusKoordinasi: 'Aktif Terbina',
        terakhirDiperbarui: new Date().toLocaleDateString('id-ID'),
      });
    }

    return merged;
  }, [tpqBinaanList, profil, mudir]);

  const initialSelectedTpqId = useMemo(() => {
    const activeUnitName = (profil?.lembagaNama || '').trim().toLowerCase();
    if (!activeUnitName) return '';
    const match = tpqOptions.find((t) => t.namaTpq.trim().toLowerCase() === activeUnitName);
    return match?.id ?? '';
  }, [profil?.lembagaNama, tpqOptions]);

  const [selectedTpqId, setSelectedTpqId] = useState<string>(initialSelectedTpqId);
  const [filterBySelectedTpq, setFilterBySelectedTpq] = useState<boolean>(false);

  const selectedTpq = useMemo(
    () => tpqOptions.find((t) => t.id === selectedTpqId) ?? null,
    [tpqOptions, selectedTpqId]
  );

  const defaultSignerName = useMemo(() => {
    const selectedKepala = (selectedTpq?.kepalaTpq || '').trim();
    if (selectedKepala && !isGenericKepalaLabel(selectedKepala) && !isLegacyBadkoSigner(selectedKepala)) {
      return selectedKepala;
    }
    const opMudir = (mudir?.nama || '').trim();
    if (opMudir && !isGenericKepalaLabel(opMudir) && !isLegacyBadkoSigner(opMudir)) {
      return opMudir;
    }
    return 'Kepala TPQ';
  }, [selectedTpq, mudir?.nama]);

  const [kepalaNama, setKepalaNama] = useState(defaultSignerName);
  const [hasManualNamaEdit, setHasManualNamaEdit] = useState(false);

  const effectiveKepalaNama = hasManualNamaEdit
    ? kepalaNama
    : kepalaNama && !isGenericKepalaLabel(kepalaNama)
      ? kepalaNama
      : defaultSignerName;

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [previewSurat, setPreviewSurat] = useState<SuratPengajuan | null>(null);
  const [kepalaTtdMap, setKepalaTtdMap] = useState<Record<string, string>>(() => loadKepalaTtdMap());
  const [clearedTtdKeys, setClearedTtdKeys] = useState<Record<string, boolean>>({});

  const activeTtdKey =
    selectedTpq?.id ||
    (profil?.lembagaNama?.trim().toLowerCase()
      ? `lembaga:${profil.lembagaNama.trim().toLowerCase()}`
      : 'default');

  const activeTtdDataUrl = clearedTtdKeys[activeTtdKey]
    ? ''
    : kepalaTtdMap[activeTtdKey] ||
      (!selectedTpq ? kepalaTtdMap.default : '') ||
      mudir?.ttdDataUrl ||
      '';

  const handleChangeKepalaTtd = (dataUrl: string) => {
    const nextMap = { ...kepalaTtdMap };
    if (dataUrl) {
      nextMap[activeTtdKey] = dataUrl;
      if (!selectedTpq) {
        nextMap.default = dataUrl;
      }
      setClearedTtdKeys((prev) => ({ ...prev, [activeTtdKey]: false }));
    } else {
      delete nextMap[activeTtdKey];
      if (!selectedTpq) {
        delete nextMap.default;
      }
      setClearedTtdKeys((prev) => ({ ...prev, [activeTtdKey]: true }));
    }
    setKepalaTtdMap(nextMap);
    saveKepalaTtdMap(nextMap);
  };

  if (!session) {
    return (
      <PinLoginGate
        role="kepala_tpq"
        title="Masuk Kepala TPQ"
        description="Masukkan PIN Kepala TPQ untuk menyetujui pengajuan surat menyurat dan menerbitkan QR Code verifikasi."
        onAuthenticated={(s) => setSession(s)}
      />
    );
  }

  const handleLogout = () => {
    clearAuthSession('kepala_tpq');
    setSession(null);
    onLogout?.();
  };

  const handleSelectTpq = (nextId: string) => {
    setSelectedTpqId(nextId);
    setHasManualNamaEdit(false);
    const chosen = tpqOptions.find((t) => t.id === nextId);
    if (chosen) {
      const chosenKepala = chosen.kepalaTpq.trim();
      if (
        chosenKepala &&
        !isGenericKepalaLabel(chosenKepala) &&
        !isLegacyBadkoSigner(chosenKepala)
      ) {
        setKepalaNama(chosenKepala);
        return;
      }
    } else {
      setFilterBySelectedTpq(false);
    }

    const opMudir = (mudir?.nama || '').trim();
    setKepalaNama(
      opMudir && !isGenericKepalaLabel(opMudir) && !isLegacyBadkoSigner(opMudir)
        ? opMudir
        : 'Kepala TPQ'
    );
  };

  const handleTerbitkanQr = async (surat: SuratPengajuan) => {
    setNotice(null);
    setProcessingId(surat.localId);

    const newDocId = generateDocId();
    const tanggalTerbit = new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });

    const resolvedForSurat = resolveSuratSigner({
      surat,
      profil,
      mudir,
      selectedTpq,
      tpqBinaanList,
      overrideNama: effectiveKepalaNama,
    });

    const lembagaTervalidasi =
      selectedTpq?.namaTpq.trim() ||
      (surat.lembagaNama &&
      surat.lembagaNama.trim().length >= 2 &&
      !isLegacyBadkoSigner(surat.lembagaNama)
        ? surat.lembagaNama.trim()
        : (profil?.lembagaNama ?? '').trim() || resolvedForSurat.lembagaNama);

    const nspqTervalidasi =
      (selectedTpq?.nspq && selectedTpq.nspq !== '-' ? selectedTpq.nspq : '') ||
      surat.lembagaNspq ||
      profil?.nspq ||
      undefined;

    const cleanInputNama = effectiveKepalaNama.trim();
    const signerName =
      cleanInputNama && !isLegacyBadkoSigner(cleanInputNama) && !isGenericKepalaLabel(cleanInputNama)
        ? cleanInputNama
        : resolvedForSurat.pimpinanNama;

    const signerJabatan = lembagaTervalidasi
      ? `Kepala ${lembagaTervalidasi}`
      : resolvedForSurat.pimpinanJabatan;

    try {
      const res = await fetch('/api/docs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          id: newDocId,
          nama: surat.ustadzNama,
          jenisSurat: surat.jenisSurat,
          lembaga: lembagaTervalidasi,
          tanggalTerbit,
          nomorSurat: surat.nomorSurat,
          pimpinanNama: signerName,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (res.status === 401 || res.status === 403) {
        clearAuthSession('kepala_tpq');
        setSession(null);
        setNotice({
          type: 'error',
          text: data?.error || 'Sesi Kepala TPQ berakhir. Silakan masuk kembali.',
        });
        return;
      }

      if (!res.ok || !data?.ok) {
        setNotice({
          type: 'error',
          text:
            data?.error ||
            `Gagal mendaftarkan dokumen ke server (status ${res.status}). Status surat tetap Pending.`,
        });
        return;
      }

      onApproveSurat(
        surat.localId,
        newDocId,
        tanggalTerbit,
        signerName,
        signerJabatan,
        selectedTpq || activeTtdDataUrl
          ? {
              lembagaNama: lembagaTervalidasi,
              lembagaNspq: nspqTervalidasi,
              ttdDataUrl: activeTtdDataUrl || undefined,
            }
          : undefined
      );
      setNotice({
        type: 'success',
        text: `Surat disetujui ${signerJabatan} (${signerName}) dan QR Code berhasil diterbitkan (${newDocId}) untuk ${surat.ustadzNama}. Status surat kini Disetujui.`,
      });
    } catch {
      setNotice({
        type: 'error',
        text: 'Server tidak dapat dijangkau saat mendaftarkan dokumen. Status surat tetap Pending.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmReject = (surat: SuratPengajuan) => {
    const cleanReason = rejectReason.trim() || 'Perlu perbaikan data pengajuan surat oleh Operator.';
    onRejectSurat?.(surat.localId, cleanReason);
    setRejectingId(null);
    setRejectReason('');
    setNotice({
      type: 'error',
      text: `Pengajuan surat untuk ${surat.ustadzNama} ditandai Perlu Revisi / Ditolak.`,
    });
  };

  const scopedSuratList =
    filterBySelectedTpq && selectedTpq
      ? suratList.filter(
          (s) => s.lembagaNama.trim().toLowerCase() === selectedTpq.namaTpq.trim().toLowerCase()
        )
      : suratList;

  const pendingList = scopedSuratList.filter((s) => s.status === 'Pending');
  const approvedList = scopedSuratList.filter((s) => s.status === 'Disetujui');
  const rejectedList = scopedSuratList.filter((s) => s.status === 'Ditolak');
  const relevantEdaran = edaranList.filter(
    (e) => e.sasaran === 'Semua TPQ' || e.sasaran === 'Kepala TPQ'
  );

  const menuItems = [
    {
      id: 'all',
      label: 'Dashboard Surat',
      icon: <ListFilter className="h-4 w-4" aria-hidden="true" />,
      badge: scopedSuratList.length,
    },
    {
      id: 'pending',
      label: 'Menunggu Persetujuan',
      group: 'Persetujuan',
      icon: <Clock className="h-4 w-4" aria-hidden="true" />,
      badge: pendingList.length,
    },
    {
      id: 'approved',
      label: 'Dokumen Disetujui',
      group: 'Arsip',
      icon: <FileCheck2 className="h-4 w-4" aria-hidden="true" />,
      badge: approvedList.length,
    },
    {
      id: 'rejected',
      label: 'Perlu Revisi / Ditolak',
      group: 'Arsip',
      icon: <XCircle className="h-4 w-4" aria-hidden="true" />,
      badge: rejectedList.length,
    },
  ];

  const activeUnitTitle = selectedTpq?.namaTpq || profil?.lembagaNama?.trim() || '';
  const activeUnitNspq =
    (selectedTpq?.nspq && selectedTpq.nspq !== '-' ? selectedTpq.nspq : '') || profil?.nspq || '';

  const institutionDisplay = activeUnitTitle
    ? `[TPQ] ${activeUnitTitle}`
    : 'Unit TPQ Kecamatan Petarukan';

  return (
    <SidebarLayout
      roleLabel="Kepala TPQ"
      institutionName={institutionDisplay}
      institutionSub={activeUnitNspq ? `NSPQ: ${activeUnitNspq}` : 'Persetujuan Surat Menyurat'}
      institutionLogoUrl={profil?.logoDataUrl || undefined}
      welcomeName={
        effectiveKepalaNama && !isGenericKepalaLabel(effectiveKepalaNama)
          ? effectiveKepalaNama
          : session.username || 'Kepala TPQ'
      }
      items={menuItems}
      activeItemId={activeView}
      onSelectItem={(id) => setActiveView(id as KepalaView)}
      onLogout={handleLogout}
      headerTitle="Persetujuan Surat Menyurat Kepala TPQ"
      headerSubtitle={`Menunggu: ${pendingList.length} · Disetujui: ${approvedList.length} · Ditolak: ${rejectedList.length}`}
    >
      {/* Baris 3 Kartu KPI */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-600">
            <ListFilter className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">{scopedSuratList.length}</p>
            <p className="text-xs text-slate-500">Total Pengajuan Surat</p>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">{pendingList.length}</p>
            <p className="text-xs text-slate-500">Menunggu Persetujuan</p>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <FileCheck2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">{approvedList.length}</p>
            <p className="text-xs text-slate-500">Disetujui &amp; Ber-QR</p>
          </div>
        </div>
      </div>

      {/* Pengaturan Unit TPQ & Identitas Penanda Tangan */}
      <section
        aria-labelledby="heading-identitas-penanda-tangan"
        className="rounded-xl border border-slate-200 bg-white p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h2 id="heading-identitas-penanda-tangan" className="text-sm font-semibold text-slate-900">
              Unit TPQ &amp; Penanda Tangan Surat
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Jabatan TTD:{' '}
            <span className="font-semibold text-slate-800">
              {activeUnitTitle ? `Kepala ${activeUnitTitle}` : 'Kepala TPQ (sesuai surat)'}
            </span>
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="kepala-pilih-tpq" className="block text-xs font-medium text-slate-700">
              Pilih Unit TPQ (Data Ketua BADKO &amp; Operator)
            </label>
            <select
              id="kepala-pilih-tpq"
              value={selectedTpqId}
              onChange={(e) => handleSelectTpq(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            >
              <option value="">Sesuai Unit pada Pengajuan Surat</option>
              {tpqOptions.map((tpq) => (
                <option key={tpq.id} value={tpq.id}>
                  {tpq.namaTpq}
                  {tpq.desa && tpq.desa !== '-' ? ` — Desa ${tpq.desa}` : ''}
                  {tpq.kepalaTpq &&
                  !isGenericKepalaLabel(tpq.kepalaTpq) &&
                  !isLegacyBadkoSigner(tpq.kepalaTpq)
                    ? ` (Kepala: ${tpq.kepalaTpq})`
                    : ''}
                </option>
              ))}
            </select>
            {tpqOptions.length === 0 && (
              <p className="mt-1 text-[11px] text-slate-500">
                Belum ada daftar TPQ dari Ketua BADKO maupun Profil Lembaga Operator.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="kepala-tpq-nama" className="block text-xs font-medium text-slate-700">
              Nama Kepala TPQ (Penanda Tangan Surat)
            </label>
            <input
              id="kepala-tpq-nama"
              type="text"
              value={effectiveKepalaNama}
              onChange={(e) => {
                setHasManualNamaEdit(true);
                setKepalaNama(e.target.value);
              }}
              placeholder="Nama lengkap Kepala TPQ penanda tangan"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Otomatis mengikuti nama Kepala TPQ dari unit terpilih atau input Mudir Operator; dapat disesuaikan langsung di sini.
            </p>
          </div>

          <div className="md:col-span-2 border-t border-slate-100 pt-4">
            <SignaturePadInput
              id="kepala-tpq-ttd"
              label="Tanda Tangan Digital Kepala TPQ (Kolom TTD Surat)"
              value={activeTtdDataUrl}
              onChange={handleChangeKepalaTtd}
              helperText="Goreskan langsung pada kanvas atau unggah gambar tanda tangan agar otomatis terpasang di kolom TTD surat menyurat dan PDF."
            />
          </div>
        </div>

        {selectedTpq && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span>
              Unit aktif:{' '}
              <strong className="text-slate-900">{selectedTpq.namaTpq}</strong>
              {selectedTpq.nspq && selectedTpq.nspq !== '-' ? ` · NSPQ ${selectedTpq.nspq}` : ''}
            </span>
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={filterBySelectedTpq}
                onChange={(e) => setFilterBySelectedTpq(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              Tampilkan hanya surat untuk TPQ terpilih
            </label>
          </div>
        )}
      </section>

      {/* Edaran Koordinasi dari Ketua BADKO (jika ada) */}
      {relevantEdaran.length > 0 && (
        <section
          aria-labelledby="heading-edaran-kepala"
          className="rounded-xl border border-slate-200 bg-white p-5"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Megaphone className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h2 id="heading-edaran-kepala">
              Arahan &amp; Agenda Koordinasi Ketua BADKO ({relevantEdaran.length})
            </h2>
          </div>
          <div className="mt-3 divide-y divide-slate-100">
            {relevantEdaran.slice(0, 3).map((edaran) => (
              <div key={edaran.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-900 text-sm">{edaran.judul}</span>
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

      {/* Antrean Pending */}
      {(activeView === 'all' || activeView === 'pending') && (
        <section aria-labelledby="heading-pending" className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 id="heading-pending" className="text-lg font-semibold text-slate-900">
            Pengajuan Menunggu Persetujuan ({pendingList.length})
          </h2>

          {pendingList.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              Tidak ada pengajuan surat berstatus Pending saat ini.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-2 pr-4">Ustadz / Ustadzah</th>
                    <th className="py-2 pr-4">Lembaga</th>
                    <th className="py-2 pr-4">Jenis Surat</th>
                    <th className="py-2 pr-4">Nomor Surat</th>
                    <th className="py-2 pr-4">Tanggal Ajuan</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingList.map((surat) => (
                    <React.Fragment key={surat.localId}>
                      <tr>
                        <td className="py-3 pr-4 font-medium text-slate-900">{surat.ustadzNama}</td>
                        <td className="py-3 pr-4 text-slate-700">{surat.lembagaNama}</td>
                        <td className="py-3 pr-4 text-slate-700">{surat.jenisSurat}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-600 tabular-nums">
                          {surat.nomorSurat || '-'}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">{surat.tanggalAjukan}</td>
                        <td className="py-3 pr-4 font-semibold text-amber-700">{surat.status}</td>
                        <td className="py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewSurat(surat)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                              Pratinjau
                            </button>
                            <button
                              type="button"
                              disabled={processingId === surat.localId}
                              onClick={() => handleTerbitkanQr(surat)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              <QrCode className="h-4 w-4" aria-hidden="true" />
                              {processingId === surat.localId ? 'Mendaftarkan...' : 'Terbitkan QR'}
                            </button>
                            {onRejectSurat && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingId(
                                    rejectingId === surat.localId ? null : surat.localId
                                  );
                                  setRejectReason('');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                              >
                                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                Tolak
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {rejectingId === surat.localId && (
                        <tr className="bg-rose-50/40">
                          <td colSpan={7} className="px-3 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={rejectReason}
                                onChange={(e) => setRejectReason(e.target.value)}
                                placeholder="Tuliskan catatan revisi untuk Operator TPQ..."
                                className="min-w-[240px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() => handleConfirmReject(surat)}
                                className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800 whitespace-nowrap shrink-0"
                              >
                                Konfirmasi Tolak
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectingId(null)}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                              >
                                Batal
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Riwayat Disetujui */}
      {(activeView === 'all' || activeView === 'approved') && (
        <section aria-labelledby="heading-approved" className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="heading-approved" className="text-lg font-semibold text-slate-900">
              Dokumen Disetujui ({approvedList.length})
            </h2>
            <span className="text-xs font-medium text-slate-500">
              Format unduhan resmi: PDF A4 berkop lembaga
            </span>
          </div>

          {approvedList.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Belum ada surat yang disetujui.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-2 pr-4">ID Dokumen</th>
                    <th className="py-2 pr-4">Ustadz</th>
                    <th className="py-2 pr-4">Jenis Surat</th>
                    <th className="py-2 pr-4">Lembaga</th>
                    <th className="py-2 pr-4">Penanda Tangan</th>
                    <th className="py-2 pr-4">Tanggal Terbit</th>
                    <th className="py-2 text-right">Unduh PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {approvedList.map((surat) => {
                    const resolved = resolveSuratSigner({
                      surat,
                      profil,
                      mudir,
                      selectedTpq,
                      tpqBinaanList,
                      overrideNama: effectiveKepalaNama,
                      overrideTtdDataUrl: activeTtdDataUrl,
                    });
                    return (
                      <tr key={surat.localId}>
                        <td className="py-3 pr-4 font-mono text-xs font-semibold text-teal-800">
                          {surat.docId}
                        </td>
                        <td className="py-3 pr-4 font-medium text-slate-900">{surat.ustadzNama}</td>
                        <td className="py-3 pr-4 text-slate-700">{surat.jenisSurat}</td>
                        <td className="py-3 pr-4 text-slate-700">{resolved.lembagaNama}</td>
                        <td className="py-3 pr-4 text-slate-700">{resolved.pimpinanNama}</td>
                        <td className="py-3 pr-4 text-slate-600">{surat.tanggalTerbit}</td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={exportingPdfId === surat.localId}
                              onClick={async () => {
                                setExportingPdfId(surat.localId);
                                try {
                                  await exportSuratToPdf(surat, profil, {
                                    mudir,
                                    selectedTpq,
                                    tpqBinaanList,
                                    overrideNama: effectiveKepalaNama,
                                    overrideTtdDataUrl: activeTtdDataUrl,
                                  });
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
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16a34a] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#15803d] disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              {exportingPdfId === surat.localId ? 'Menyiapkan...' : 'Unduh PDF'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewSurat(surat)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                              Lihat Surat
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Riwayat Ditolak / Perlu Revisi */}
      {(activeView === 'all' || activeView === 'rejected') && rejectedList.length > 0 && (
        <section aria-labelledby="heading-rejected" className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 id="heading-rejected" className="text-lg font-semibold text-slate-900">
            Surat Perlu Revisi / Ditolak ({rejectedList.length})
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-2 pr-4">Ustadz</th>
                  <th className="py-2 pr-4">Jenis Surat</th>
                  <th className="py-2 pr-4">Tanggal Ajuan</th>
                  <th className="py-2">Catatan Kepala TPQ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rejectedList.map((surat) => (
                  <tr key={surat.localId}>
                    <td className="py-3 pr-4 font-medium text-slate-900">{surat.ustadzNama}</td>
                    <td className="py-3 pr-4 text-slate-700">{surat.jenisSurat}</td>
                    <td className="py-3 pr-4 text-slate-600">{surat.tanggalAjukan}</td>
                    <td className="py-3 text-rose-700">
                      {surat.catatanPenolakan || 'Perlu revisi oleh Operator.'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {previewSurat && (
        <SuratPrintModal
          surat={previewSurat}
          profil={profil}
          mudir={mudir}
          selectedTpq={selectedTpq}
          tpqBinaanList={tpqBinaanList}
          overrideNama={effectiveKepalaNama}
          overrideTtdDataUrl={activeTtdDataUrl}
          onClose={() => setPreviewSurat(null)}
        />
      )}
    </SidebarLayout>
  );
};
