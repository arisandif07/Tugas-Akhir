import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, X } from 'lucide-react';
import { exportSuratToPdf } from '../lib/pdfExport';
import { resolveSuratSigner } from '../lib/suratSigner';
import type { MudirData, ProfilLembaga, SuratPengajuan, TpqBinaanRecord } from '../types';
import { LpqEmblem } from './LpqEmblem';

interface SuratPrintModalProps {
  surat: SuratPengajuan;
  profil?: ProfilLembaga | null;
  mudir?: MudirData | null;
  selectedTpq?: TpqBinaanRecord | null;
  tpqBinaanList?: TpqBinaanRecord[];
  overrideNama?: string;
  overrideTtdDataUrl?: string;
  onClose: () => void;
}

export const SuratPrintModal: React.FC<SuratPrintModalProps> = ({
  surat,
  profil,
  mudir,
  selectedTpq,
  tpqBinaanList,
  overrideNama,
  overrideTtdDataUrl,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [exportingPdf, setExportingPdf] = useState(false);

  const verificationUrl = surat.docId
    ? `${window.location.origin}/verifikasi?id=${encodeURIComponent(surat.docId)}`
    : '';

  const resolved = resolveSuratSigner({
    surat,
    profil,
    mudir,
    selectedTpq,
    tpqBinaanList,
    overrideNama,
    overrideTtdDataUrl,
  });

  const logoSrc = surat.lembagaLogo || profil?.logoDataUrl || '';
  const lembagaNama = resolved.lembagaNama;
  const lembagaNspq = resolved.lembagaNspq;
  const alamatLembaga = resolved.alamatLembaga;

  useEffect(() => {
    if (!verificationUrl) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(verificationUrl, {
      width: 140,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [verificationUrl]);

  const handleDownloadPdf = async () => {
    setExportingPdf(true);
    try {
      await exportSuratToPdf(surat, profil, {
        mudir,
        selectedTpq,
        tpqBinaanList,
        overrideNama,
        overrideTtdDataUrl,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const bodyDescription =
    surat.jenisSurat === 'Surat Tugas Mengajar'
      ? `Menugaskan kepada yang bersangkutan sebagai tenaga pendidik (Ustadz/Ustadzah) pada ${lembagaNama} untuk Tahun Ajaran ${surat.tahunAjaran} guna melaksanakan kegiatan belajar mengajar Al-Qur'an sesuai kurikulum BADKO LPQ.`
      : surat.jenisSurat === 'Surat Keterangan Aktif'
        ? `Menerangkan dengan sesungguhnya bahwa yang bersangkutan benar-benar aktif mengajar sebagai Ustadz/Ustadzah di ${lembagaNama} pada Tahun Ajaran ${surat.tahunAjaran}.`
        : `Memberikan rekomendasi kepada yang bersangkutan selaku Ustadz/Ustadzah di ${lembagaNama} untuk keperluan: ${surat.keperluan || 'Administrasi kelembagaan LPQ'}.`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-cetak-title"
    >
      <div className="w-full max-w-4xl rounded-xl bg-white shadow-xl">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 id="modal-cetak-title" className="text-base font-semibold text-slate-900 sm:text-lg">
              Pratinjau Surat A4 (PDF)
            </h2>
            <p className="text-xs text-slate-500">
              {surat.jenisSurat} · Status: {surat.status}
              {surat.docId ? ` · ID: ${surat.docId}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exportingPdf}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#16a34a] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#15803d] disabled:opacity-60 sm:px-4 sm:text-sm whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {exportingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau surat"
              className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-3 sm:p-8 bg-slate-100 print:bg-white print:p-0">
          <article className="print-only-sheet mx-auto sm:min-h-[270mm] w-full max-w-[210mm] border border-slate-300 bg-white p-5 sm:p-10 text-slate-900 shadow-sm">
            {/* Kop Surat Sesuai Data Lembaga */}
            <header className="flex flex-col items-center gap-3 border-b-4 border-double border-slate-900 pb-4 text-center sm:flex-row sm:gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center sm:h-20 sm:w-20">
                {logoSrc ? (
                  <img
                    src={logoSrc}
                    alt={`Logo ${lembagaNama}`}
                    className="max-h-16 max-w-16 object-contain sm:max-h-20 sm:max-w-20"
                  />
                ) : (
                  <LpqEmblem className="h-14 w-14 sm:h-16 sm:w-16" />
                )}
              </div>
              <div className="min-w-0 flex-1 text-center">
                <p className="text-[11px] font-semibold tracking-wider text-slate-700">
                  LEMBAGA PENDIDIKAN AL-QUR&apos;AN (LPQ / TPQ)
                </p>
                <h3 className="mt-0.5 text-lg font-bold uppercase text-slate-900 sm:text-xl">
                  {lembagaNama}
                </h3>
                {lembagaNspq && (
                  <p className="mt-0.5 font-mono text-[11px] font-medium text-slate-700">
                    NSPQ: {lembagaNspq}
                  </p>
                )}
                <p className="mt-0.5 text-xs text-slate-600">
                  {alamatLembaga || 'Kecamatan Petarukan, Kabupaten Pemalang, Jawa Tengah'}
                </p>
              </div>
            </header>

            {/* Judul Surat */}
            <div className="mt-8 text-center">
              <h4 className="text-base font-bold underline underline-offset-4">
                {surat.jenisSurat.toUpperCase()}
              </h4>
              <p className="mt-1 font-mono text-xs text-slate-700">
                Nomor: {surat.nomorSurat || '....../LPQ/PTR/2026'}
              </p>
            </div>

            {/* Isi Surat */}
            <div className="mt-8 space-y-5 text-sm leading-relaxed text-slate-800">
              <p>
                Yang bertanda tangan di bawah ini, Kepala {lembagaNama} (Unit Binaan Badan Koordinasi
                Lembaga Pendidikan Al-Qur&apos;an / BADKO LPQ Kecamatan Petarukan), menerangkan bahwa:
              </p>

              <table className="w-full text-xs sm:text-sm">
                <tbody>
                  <tr>
                    <td className="w-28 py-1 align-top font-medium sm:w-44">Nama Lengkap</td>
                    <td className="w-3 py-1 align-top sm:w-4">:</td>
                    <td className="py-1 font-semibold break-words">{surat.ustadzNama}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-medium">NIK</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-mono tabular-nums">{surat.ustadzNik}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-medium">Unit Lembaga (LPQ/TPQ)</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{lembagaNama}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-medium">Alamat Lembaga</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{alamatLembaga}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-medium">Tahun Ajaran</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{surat.tahunAjaran}</td>
                  </tr>
                  {surat.keperluan && (
                    <tr>
                      <td className="py-1 font-medium">Keperluan</td>
                      <td className="py-1">:</td>
                      <td className="py-1">{surat.keperluan}</td>
                    </tr>
                  )}
                </tbody>
              </table>

              <p>{bodyDescription}</p>

              <p>
                Demikian surat ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana
                mestinya.
              </p>
            </div>

            {/* Tanda Tangan & QR Code */}
            <div className="mt-14 flex flex-col justify-between gap-8 sm:flex-row sm:items-end">
              <div className="max-w-xs">
                {surat.status === 'Disetujui' && surat.docId && qrDataUrl ? (
                  <div className="flex items-start gap-3 rounded-lg border border-slate-200 p-3">
                    <img
                      src={qrDataUrl}
                      alt={`QR Verifikasi Dokumen ${surat.docId}`}
                      className="h-24 w-24 shrink-0"
                    />
                    <div className="text-[11px] leading-snug text-slate-600">
                      <p className="font-semibold text-slate-900">Verifikasi Dokumen</p>
                      <p className="mt-1 font-mono text-slate-800">{surat.docId}</p>
                      <p className="mt-1">
                        Pindai QR untuk memverifikasi keaslian dokumen di portal BADKO LPQ
                        Petarukan.
                      </p>
                    </div>
                  </div>
                ) : surat.status === 'Ditolak' ? (
                  <div className="rounded-lg border border-dashed border-rose-300 bg-rose-50/50 p-3 text-xs text-rose-700">
                    Surat berstatus <strong>Perlu Revisi / Ditolak</strong> oleh Kepala TPQ.
                    {surat.catatanPenolakan ? ` Catatan: ${surat.catatanPenolakan}` : ''}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-500">
                    QR Verifikasi belum terbit. Surat masih berstatus <strong>Pending</strong>{' '}
                    menunggu persetujuan Kepala TPQ.
                  </div>
                )}
              </div>

              <div className="text-sm text-slate-800 sm:text-left">
                <p>Petarukan, {surat.tanggalTerbit || surat.tanggalAjukan}</p>
                <p className="mt-1 font-semibold">
                  {resolved.pimpinanJabatan}
                </p>
                {resolved.ttdDataUrl ? (
                  <div className="my-2 flex h-16 items-center">
                    <img
                      src={resolved.ttdDataUrl}
                      alt={`Tanda tangan ${resolved.pimpinanNama}`}
                      className="max-h-16 max-w-[180px] object-contain"
                    />
                  </div>
                ) : (
                  <div className="mt-16" />
                )}
                <div className="border-b border-slate-800 pb-1 font-semibold">
                  {resolved.pimpinanNama}
                </div>
              </div>
            </div>

            <footer className="mt-10 border-t border-slate-200 pt-3 text-[10px] text-slate-500">
              Catatan: Dokumen dengan kode QR terverifikasi melalui Sistem Administrasi Digital
              BADKO LPQ Kecamatan Petarukan (bukan tanda tangan elektronik tersertifikasi).
            </footer>
          </article>
        </div>
      </div>
    </div>
  );
};
