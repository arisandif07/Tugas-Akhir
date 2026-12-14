import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Search, ShieldCheck, XCircle } from 'lucide-react';
import { isValidDocId } from '../lib/docId';
import type { PublicVerifiedDoc } from '../types';

interface VerifikasiPageProps {
  initialId?: string;
}

type VerifyState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'valid'; doc: PublicVerifiedDoc }
  | { kind: 'invalid_format'; message: string }
  | { kind: 'not_found'; message: string }
  | { kind: 'server_error'; message: string };

export const VerifikasiPage: React.FC<VerifikasiPageProps> = ({ initialId = '' }) => {
  const [inputId, setInputId] = useState(initialId);
  const [state, setState] = useState<VerifyState>({ kind: 'idle' });

  const verifyDocument = useCallback(async (rawId: string) => {
    const trimmed = rawId.trim().toUpperCase();
    if (!trimmed) {
      setState({ kind: 'idle' });
      return;
    }

    if (!isValidDocId(trimmed)) {
      setState({
        kind: 'invalid_format',
        message:
          'Format ID dokumen tidak valid. ID dokumen harus berpola DOC-LPQ-XXXXXXXXXX (10 karakter huruf/angka tanpa 0, O, 1, I).',
      });
      return;
    }

    setState({ kind: 'loading' });
    try {
      const res = await fetch(`/api/docs?id=${encodeURIComponent(trimmed)}`);
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        document?: PublicVerifiedDoc;
        error?: string;
      } | null;

      if (res.status === 400) {
        setState({
          kind: 'invalid_format',
          message: data?.error || 'Format ID dokumen tidak valid.',
        });
        return;
      }

      if (res.status === 404) {
        setState({
          kind: 'not_found',
          message:
            data?.error ||
            'ID dokumen tidak terdaftar dalam arsip resmi BADKO LPQ Kecamatan Petarukan.',
        });
        return;
      }

      if (!res.ok || !data?.ok || !data.document) {
        setState({
          kind: 'server_error',
          message:
            data?.error ||
            `Server verifikasi tidak dapat dijangkau saat ini (status ${res.status}).`,
        });
        return;
      }

      setState({ kind: 'valid', doc: data.document });
    } catch {
      setState({
        kind: 'server_error',
        message:
          'Server verifikasi tidak terjangkau. Periksa koneksi internet Anda lalu coba lagi.',
      });
    }
  }, []);

  useEffect(() => {
    if (initialId) {
      setInputId(initialId);
      void verifyDocument(initialId);
    }
  }, [initialId, verifyDocument]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputId.trim().toUpperCase();
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      const url = trimmed
        ? `/verifikasi?id=${encodeURIComponent(trimmed)}`
        : '/verifikasi';
      window.history.replaceState(null, '', url);
    }
    void verifyDocument(trimmed);
  };

  return (
    <div className="mx-auto max-w-3xl py-2 sm:py-4">
      <section className="overflow-hidden rounded-lg border border-stone-200 bg-white">
        <div className="border-b-2 border-[#b58425] bg-[#0f442c] px-5 py-4 text-white sm:px-8 sm:py-5">
          <div className="flex items-start gap-3.5 sm:items-center">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-white/10 text-amber-200">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white sm:text-xl">
                Verifikasi Keaslian Dokumen LPQ
              </h1>
              <p className="text-xs text-emerald-100/90 sm:text-sm">
                Portal pemeriksaan publik BADKO LPQ Kecamatan Petarukan
              </p>
            </div>
          </div>
        </div>
        <div className="p-5 sm:p-8">

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <label htmlFor="verifikasi-id-input" className="sr-only">
              ID Dokumen
            </label>
            <input
              id="verifikasi-id-input"
              type="text"
              value={inputId}
              onChange={(e) => setInputId(e.target.value)}
              placeholder="Contoh: DOC-LPQ-23456789AB"
              className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-stone-900 focus:border-[#0f442c] focus:outline-none focus:ring-2 focus:ring-[#0f442c]/20"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0f442c] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a311f] whitespace-nowrap shrink-0"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Periksa Dokumen
          </button>
        </form>

        {/* Hasil Verifikasi */}
        <div className="mt-6">
          {state.kind === 'loading' && (
            <div className="border-t border-slate-200 pt-5 text-sm text-slate-600">
              Memeriksa keabsahan dokumen pada server BADKO LPQ...
            </div>
          )}

          {state.kind === 'valid' && (
            <div
              role="region"
              aria-label="Hasil verifikasi dokumen"
              className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-5"
            >
              <div className="flex items-center gap-2.5 text-emerald-900">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
                <h2 className="text-base font-bold">Dokumen Terdaftar &amp; Sah</h2>
              </div>

              <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-emerald-200/80 pt-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-slate-600">ID Dokumen</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">{state.doc.id}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-600">Status</dt>
                  <dd className="mt-0.5 font-semibold text-emerald-800">{state.doc.status}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-600">Nama Ustadz / Penerima</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{state.doc.nama}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-600">Jenis Surat</dt>
                  <dd className="mt-0.5 text-slate-900">{state.doc.jenisSurat}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-600">Lembaga LPQ/TPQ</dt>
                  <dd className="mt-0.5 text-slate-900">{state.doc.lembaga}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-600">Tanggal Terbit</dt>
                  <dd className="mt-0.5 text-slate-900">{state.doc.tanggalTerbit}</dd>
                </div>
              </dl>
            </div>
          )}

          {state.kind === 'invalid_format' && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
              <div>
                <h2 className="font-semibold">Format ID Salah</h2>
                <p className="mt-1">{state.message}</p>
              </div>
            </div>
          )}

          {state.kind === 'not_found' && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
            >
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" aria-hidden="true" />
              <div>
                <h2 className="font-semibold">ID Tidak Terdaftar</h2>
                <p className="mt-1">{state.message}</p>
              </div>
            </div>
          )}

          {state.kind === 'server_error' && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" aria-hidden="true" />
              <div>
                <h2 className="font-semibold">Server Tidak Terjangkau</h2>
                <p className="mt-1">{state.message}</p>
              </div>
            </div>
          )}
        </div>

        {/* Catatan Hukum / Disclaimer */}
        <div className="mt-6 flex items-start gap-2.5 border-t border-stone-200 pt-4 text-xs text-stone-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" aria-hidden="true" />
          <p>
            <strong>Catatan:</strong> Verifikasi QR Code ini hanya menyatakan bahwa nomor dan
            ringkasan dokumen tersebut tercatat dalam Sistem Administrasi Digital BADKO LPQ
            Kecamatan Petarukan, dan <strong>bukan tanda tangan digital tersertifikasi</strong>{' '}
            (PSrE/BSrE).
          </p>
        </div>
        </div>
      </section>
    </div>
  );
};
