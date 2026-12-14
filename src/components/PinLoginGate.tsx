import React, { useState } from 'react';
import { AlertCircle, KeyRound, Lock } from 'lucide-react';
import type { StoredSession } from '../lib/storage';
import { saveAuthSession } from '../lib/storage';

interface PinLoginGateProps {
  role: 'kepala_tpq' | 'pimpinan' | 'admin';
  title: string;
  description: string;
  onAuthenticated: (session: StoredSession) => void;
}

export const PinLoginGate: React.FC<PinLoginGateProps> = ({
  role,
  title,
  description,
  onAuthenticated,
}) => {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!pin.trim()) {
      setError('Silakan masukkan PIN terlebih dahulu.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, pin: pin.trim() }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        token?: string;
        role?: 'kepala_tpq' | 'pimpinan' | 'admin';
        expiresAt?: number;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.token) {
        setError(data?.error || `Gagal masuk (status ${res.status}).`);
        return;
      }

      const session: StoredSession = {
        token: data.token,
        role: data.role ?? role,
        expiresAt: data.expiresAt ?? Date.now() + 4 * 60 * 60 * 1000,
      };
      saveAuthSession(session);
      setPin('');
      onAuthenticated(session);
    } catch {
      setError('Tidak dapat menghubungi server autentikasi. Periksa koneksi Anda.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-labelledby="pin-gate-title"
      className="mx-auto max-w-md overflow-hidden rounded-lg border border-stone-200 bg-white"
    >
      <div className="border-b-2 border-[#b58425] bg-[#0f442c] px-6 py-4 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/10 text-amber-200">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h1 id="pin-gate-title" className="text-base font-bold text-white">
              {title}
            </h1>
            <p className="text-[11px] text-amber-200">Akses terbatas dengan PIN otorisasi</p>
          </div>
        </div>
      </div>

      <div className="p-6 sm:p-7">
      <p className="text-sm text-stone-600">{description}</p>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="pin-input" className="block text-xs font-medium text-slate-700">
            Masukkan PIN{' '}
            {role === 'kepala_tpq'
              ? 'Kepala TPQ'
              : role === 'pimpinan'
                ? 'Ketua BADKO'
                : 'Admin Sistem'}
          </label>
          <input
            id="pin-input"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="PIN keamanan"
            className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 font-mono text-sm tracking-widest text-stone-900 focus:border-[#0f442c] focus:outline-none focus:ring-2 focus:ring-[#0f442c]/20"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0f442c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0a311f] disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          {loading ? 'Memeriksa PIN...' : 'Masuk'}
        </button>
      </form>

      <p className="mt-4 border-t border-stone-200 pt-3 text-xs text-stone-500">
        Sesi berlaku selama 4 jam dan disimpan hanya pada tab peramban saat ini.
      </p>
      </div>
    </section>
  );
};
