import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Play,
  RefreshCw,
} from 'lucide-react';
import { calculateEfficiencyPercent, compareExtraction, type AccuracyReport } from '../lib/accuracy';
import {
  buildSantriKkPrompt,
  buildUstadzKkPrompt,
  buildUstadzKtpPrompt,
  callGeminiExtraction,
} from '../lib/geminiPrompts';
import { compressImageToJpeg } from '../lib/imageCompression';
import { clearAuthSession, loadAuthSession, type StoredSession } from '../lib/storage';
import { interpretSusScore } from '../lib/sus';
import type { AdminStats } from '../types';
import { PinLoginGate } from './PinLoginGate';
import { SidebarLayout } from './SidebarLayout';

type AdminTab = 'statistik' | 'akurasi';
type TestDocType = 'kk_santri' | 'ktp_ustadz' | 'kk_ustadz';

const DUMMY_SAMPLES: Record<TestDocType, string> = {
  kk_santri: JSON.stringify(
    {
      noKk: '3327090101010001',
      nama: 'Ahmad Contoh',
      tempatLahir: 'Pemalang',
      tglLahir: '14/05/2014',
      jenisKelamin: 'Laki-laki',
      agama: 'Islam',
      provinsi: 'JAWA TENGAH',
      kabupaten: 'PEMALANG',
      kecamatan: 'PETARUKAN',
      desa: 'KLAREYAN',
      rt: '002',
      rw: '004',
      statusAyah: 'Hidup',
      ayahNik: '3327090101780002',
      ayahNama: 'Slamet Contoh',
      ayahPekerjaan: 'Wiraswasta',
      statusIbu: 'Hidup',
      ibuNik: '3327094101820003',
      ibuNama: 'Siti Contoh',
      ibuPekerjaan: 'Ibu Rumah Tangga',
    },
    null,
    2
  ),
  ktp_ustadz: JSON.stringify(
    {
      nik: '3327091204850004',
      nama: 'Hendra Contoh',
      tempatLahir: 'Pemalang',
      tglLahir: '12/04/1985',
      jenisKelamin: 'Laki-laki',
      agama: 'Islam',
      golonganDarah: 'O',
      statusPerkawinan: 'Kawin',
      pekerjaan: 'Guru',
    },
    null,
    2
  ),
  kk_ustadz: JSON.stringify(
    {
      ibuNama: 'Aminah Contoh',
      noKk: '3327090202020005',
      namaPasangan: 'Fatimah Contoh',
      jumlahAnak: '2',
    },
    null,
    2
  ),
};

interface AdminWorkspaceProps {
  onAuthenticated?: () => void;
  onLogout?: () => void;
}

export const AdminWorkspace: React.FC<AdminWorkspaceProps> = ({
  onAuthenticated,
  onLogout,
}) => {
  const [session, setSession] = useState<StoredSession | null>(() => loadAuthSession('admin'));
  const [activeTab, setActiveTab] = useState<AdminTab>('statistik');

  // Stats state
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState('');

  // Accuracy test state
  const [docType, setDocType] = useState<TestDocType>('kk_santri');
  const [targetNik, setTargetNik] = useState('');
  const [targetNama, setTargetNama] = useState('');
  const [groundTruthText, setGroundTruthText] = useState(DUMMY_SAMPLES.kk_santri);
  const [testFile, setTestFile] = useState<File | null>(null);
  const [testPreview, setTestPreview] = useState('');
  const [runningTest, setRunningTest] = useState(false);
  const [testError, setTestError] = useState('');
  const [report, setReport] = useState<AccuracyReport | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);

  const fetchStats = useCallback(async () => {
    if (!session) return;
    setLoadingStats(true);
    setStatsError('');
    try {
      const res = await fetch('/api/gas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ action: 'get_stats' }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        stats?: AdminStats;
        error?: string;
      } | null;

      if (res.status === 401 || res.status === 403) {
        clearAuthSession('admin');
        setSession(null);
        setStatsError(data?.error || 'Sesi admin berakhir. Silakan masuk kembali.');
        return;
      }

      if (!res.ok || !data?.ok || !data.stats) {
        setStatsError(data?.error || `Gagal mengambil statistik (status ${res.status}).`);
        return;
      }

      setStats(data.stats);
    } catch {
      setStatsError('Server statistik Google Sheets tidak dapat dijangkau.');
    } finally {
      setLoadingStats(false);
    }
  }, [session]);

  useEffect(() => {
    if (session && activeTab === 'statistik') {
      void fetchStats();
    }
  }, [session, activeTab, fetchStats]);

  if (!session) {
    return (
      <PinLoginGate
        role="admin"
        title="Masuk Admin Sistem BADKO LPQ"
        description="Masukkan PIN admin untuk mengakses statistik efisiensi waktu entri dan uji akurasi ekstraksi AI."
        onAuthenticated={(s) => {
          setSession(s);
          onAuthenticated?.();
        }}
      />
    );
  }

  const handleLogout = () => {
    clearAuthSession('admin');
    setSession(null);
    onLogout?.();
  };

  const handleRunAccuracyTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestError('');
    setReport(null);

    let groundTruth: Record<string, unknown>;
    try {
      const parsed = JSON.parse(groundTruthText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('JSON harus berupa objek.');
      }
      groundTruth = parsed as Record<string, unknown>;
    } catch {
      setTestError('Format JSON data asli (ground truth) tidak valid.');
      return;
    }

    if (!testFile) {
      setTestError('Silakan unggah foto dokumen uji (KK atau KTP) terlebih dahulu.');
      return;
    }

    setRunningTest(true);
    try {
      const compressed = await compressImageToJpeg(testFile, 1024, 0.7);
      setTestPreview(compressed.dataUrl);

      const prompt =
        docType === 'kk_santri'
          ? buildSantriKkPrompt(targetNik || String(groundTruth.nik ?? ''))
          : docType === 'ktp_ustadz'
            ? buildUstadzKtpPrompt()
            : buildUstadzKkPrompt(targetNama, targetNik);

      const extracted = await callGeminiExtraction<Record<string, unknown>>(
        prompt,
        compressed.base64,
        compressed.mimeType
      );

      const accuracy = compareExtraction(groundTruth, extracted);
      setReport(accuracy);
    } catch (err: unknown) {
      setTestError(
        err instanceof Error ? err.message : 'Gagal menjalankan uji akurasi ekstraksi.'
      );
    } finally {
      setRunningTest(false);
    }
  };

  const handleDownloadExcel = async () => {
    if (!report) return;
    setExportingExcel(true);
    try {
      // Muat pustaka Excel (xlsx) secara lazy hanya saat tombol unduh ditekan
      const XLSX = await import('xlsx');

      const summarySheet = XLSX.utils.json_to_sheet([
        {
          Jenis_Dokumen: docType,
          Total_Kolom: report.totalFields,
          Kolom_Cocok: report.matchedFields,
          Akurasi_Persen: report.accuracyPercent,
          Tanggal_Uji: new Date().toISOString(),
        },
      ]);

      const detailSheet = XLSX.utils.json_to_sheet(
        report.rows.map((r) => ({
          Kolom: r.field,
          Data_Asli: r.expectedRaw,
          Hasil_AI: r.actualRaw,
          Normalisasi_Asli: r.expectedNorm,
          Normalisasi_AI: r.actualNorm,
          Status: r.match ? 'COCOK' : 'BERBEDA',
        }))
      );

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, summarySheet, 'Ringkasan');
      XLSX.utils.book_append_sheet(wb, detailSheet, 'Detail_Kolom');
      XLSX.writeFile(wb, `uji-akurasi-${docType}-${Date.now()}.xlsx`);
    } finally {
      setExportingExcel(false);
    }
  };

  const computedEfficiency = stats
    ? calculateEfficiencyPercent(stats.manualAvgSeconds, stats.aiAvgSeconds)
    : 0;

  const menuItems = [
    {
      id: 'statistik',
      label: 'Statistik Efisiensi',
      icon: <BarChart3 className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'akurasi',
      label: 'Uji Akurasi AI',
      group: 'Pengujian AI',
      icon: <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  return (
    <SidebarLayout
      roleLabel="Admin Sistem"
      institutionName="BADKO LPQ Kecamatan Petarukan"
      institutionSub="Monitoring & Uji Akurasi"
      welcomeName={session.username || 'Administrator'}
      items={menuItems}
      activeItemId={activeTab}
      onSelectItem={(id) => setActiveTab(id as AdminTab)}
      onLogout={handleLogout}
      headerTitle="Panel Admin & Evaluasi Sistem"
      headerSubtitle="Statistik efisiensi waktu entri dan pengujian akurasi ekstraksi dokumen AI"
    >

      {/* TAB 1: STATISTIK EFISIENSI */}
      {activeTab === 'statistik' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900">
              Perbandingan Kecepatan Entri Manual vs Ekstraksi AI
            </h2>
            <button
              type="button"
              onClick={() => void fetchStats()}
              disabled={loadingStats}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${loadingStats ? 'animate-spin' : ''}`} aria-hidden="true" />
              Muat Ulang
            </button>
          </div>

          {statsError && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" aria-hidden="true" />
              <span>{statsError}</span>
            </div>
          )}

          {loadingStats && !stats ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
              ))}
            </div>
          ) : stats ? (
            <>
              <div className="grid grid-cols-1 divide-y divide-stone-200 overflow-hidden rounded-lg border border-stone-200 bg-white sm:grid-cols-2 lg:grid-cols-4 sm:divide-x sm:divide-y-0">
                <div className="p-5">
                  <p className="text-xs font-medium text-stone-500">Rerata Entri Manual</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums sm:text-3xl">
                    {stats.manualAvgSeconds.toFixed(1)} dtk
                  </p>
                  <p className="mt-1 text-xs text-stone-500 tabular-nums">
                    Dari {stats.manualCount} pencatatan manual
                  </p>
                </div>

                <div className="p-5">
                  <p className="text-xs font-medium text-stone-500">Rerata Ekstraksi AI</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-[#0f442c] tabular-nums sm:text-3xl">
                    {stats.aiAvgSeconds.toFixed(1)} dtk
                  </p>
                  <p className="mt-1 text-xs text-stone-500 tabular-nums">
                    Dari {stats.aiCount} pencatatan AI
                  </p>
                </div>

                <div className="p-5">
                  <p className="text-xs font-medium text-stone-500">Efisiensi Waktu AI</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-[#0f442c] tabular-nums sm:text-3xl">
                    {computedEfficiency.toFixed(1)}%
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    Rumus: (manual − AI) ÷ manual × 100
                  </p>
                </div>

                <div className="p-5">
                  <p className="text-xs font-medium text-stone-500">Rata-Rata Skor SUS (0–100)</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums sm:text-3xl">
                    {stats.kuisionerAvgScore.toFixed(1)}
                  </p>
                  <p className="mt-1 text-xs text-stone-500 tabular-nums">
                    {stats.kuisionerCount > 0
                      ? `${interpretSusScore(stats.kuisionerAvgScore).acceptability} (Grade ${interpretSusScore(stats.kuisionerAvgScore).grade}) · ${stats.kuisionerCount} responden`
                      : 'Belum ada responden SUS'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
                <h3 className="text-base font-semibold text-slate-900">
                  Riwayat Log Eksperimen Terbaru
                </h3>
                {stats.recentLogs.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">
                    Belum ada data log eksperimen di Google Sheets.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="py-2 pr-4">Penguji</th>
                          <th className="py-2 pr-4">Lembaga</th>
                          <th className="py-2 pr-4">Jenis Data</th>
                          <th className="py-2 pr-4">Metode</th>
                          <th className="py-2 text-right">Durasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {stats.recentLogs.map((log, i) => (
                          <tr key={i}>
                            <td className="py-2.5 pr-4 font-medium text-slate-900">{log.pengujiNama}</td>
                            <td className="py-2.5 pr-4 text-slate-700">{log.lembagaNama}</td>
                            <td className="py-2.5 pr-4 capitalize text-slate-700">{log.jenisEntri}</td>
                            <td className="py-2.5 pr-4 text-slate-700">
                              {log.metode === 'ekstraksi' ? 'Ekstraksi AI' : 'Manual'}
                            </td>
                            <td className="py-2.5 text-right font-mono text-xs tabular-nums">
                              {log.durasiDetik} dtk
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              Tekan <strong>Muat Ulang</strong> untuk mengambil data statistik dari Google Sheets.
            </div>
          )}
        </div>
      )}

      {/* TAB 2: UJI AKURASI EKSTRAKSI */}
      {activeTab === 'akurasi' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Uji Akurasi Ekstraksi Dokumen
                </h2>
                <p className="text-sm text-slate-600">
                  Masukkan data asli dummy/anonim sebagai JSON dan unggah foto dokumen uji untuk menghitung akurasi per kolom.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setGroundTruthText(DUMMY_SAMPLES[docType])}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Muat Contoh JSON Dummy
              </button>
            </div>

            {testError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
                <span>{testError}</span>
              </div>
            )}

            <form onSubmit={handleRunAccuracyTest} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label htmlFor="uji-jenis" className="block text-xs font-medium text-slate-700">
                    Jenis Dokumen Uji
                  </label>
                  <select
                    id="uji-jenis"
                    value={docType}
                    onChange={(e) => {
                      const next = e.target.value as TestDocType;
                      setDocType(next);
                      setGroundTruthText(DUMMY_SAMPLES[next]);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="kk_santri">KK Santri</option>
                    <option value="ktp_ustadz">KTP Ustadz</option>
                    <option value="kk_ustadz">KK Ustadz</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="uji-nik" className="block text-xs font-medium text-slate-700">
                    NIK Target (Opsional untuk KK)
                  </label>
                  <input
                    id="uji-nik"
                    type="text"
                    value={targetNik}
                    onChange={(e) => setTargetNik(e.target.value)}
                    placeholder="332709..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="uji-nama" className="block text-xs font-medium text-slate-700">
                    Nama Target (Untuk KK Ustadz)
                  </label>
                  <input
                    id="uji-nama"
                    type="text"
                    value={targetNama}
                    onChange={(e) => setTargetNama(e.target.value)}
                    placeholder="Nama lengkap"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div>
                  <label htmlFor="uji-json" className="block text-xs font-medium text-slate-700">
                    Data Asli (Ground Truth JSON — Gunakan Data Dummy/Anonim)
                  </label>
                  <textarea
                    id="uji-json"
                    rows={12}
                    value={groundTruthText}
                    onChange={(e) => setGroundTruthText(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col justify-between space-y-4">
                  <div>
                    <label htmlFor="uji-file" className="block text-xs font-medium text-slate-700">
                      Foto Dokumen Uji (JPG / PNG / WebP)
                    </label>
                    <input
                      id="uji-file"
                      type="file"
                      accept="image/*"
                      onChange={(e) => setTestFile(e.target.files?.[0] || null)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-medium"
                    />
                    {testPreview && (
                      <img
                        src={testPreview}
                        alt="Pratinjau dokumen uji"
                        className="mt-3 max-h-48 rounded-lg border border-slate-200 object-contain"
                      />
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={runningTest}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0f442c] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a311f] disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    {runningTest ? 'Mengekstrak & Membandingkan...' : 'Jalankan Uji Akurasi'}
                  </button>
                </div>
              </div>
            </form>
          </section>

          {report && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    Hasil Akurasi: <span className="font-mono text-teal-800 tabular-nums">{report.accuracyPercent}%</span>
                  </h3>
                  <p className="text-sm text-slate-600 tabular-nums">
                    {report.matchedFields} dari {report.totalFields} kolom cocok setelah normalisasi
                  </p>
                </div>

                <button
                  type="button"
                  disabled={exportingExcel}
                  onClick={() => void handleDownloadExcel()}
                  className="inline-flex items-center gap-2 rounded-lg border border-teal-700 bg-white px-4 py-2 text-sm font-medium text-teal-800 hover:bg-teal-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {exportingExcel ? 'Menyiapkan Excel...' : 'Unduh Excel (.xlsx)'}
                </button>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-2 pr-4">Kolom</th>
                      <th className="py-2 pr-4">Data Asli</th>
                      <th className="py-2 pr-4">Hasil AI</th>
                      <th className="py-2 pr-4">Normalisasi</th>
                      <th className="py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.rows.map((row) => (
                      <tr key={row.field}>
                        <td className="py-2.5 pr-4 font-mono text-xs font-medium text-slate-900">
                          {row.field}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-700">{row.expectedRaw || '-'}</td>
                        <td className="py-2.5 pr-4 text-slate-700">{row.actualRaw || '-'}</td>
                        <td className="py-2.5 pr-4 font-mono text-xs text-slate-500">
                          {row.expectedNorm} vs {row.actualNorm}
                        </td>
                        <td className="py-2.5 text-right">
                          {row.match ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Cocok
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-rose-700">Berbeda</span>
                          )}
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
    </SidebarLayout>
  );
};
