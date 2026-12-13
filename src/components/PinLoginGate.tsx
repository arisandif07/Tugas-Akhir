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
      className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
        <Lock className="h-6 w-6" aria-hidden="true" />
      </div>

      <h1 id="pin-gate-title" className="mt-4 text-xl font-bold text-slate-900">
        {title}
      </h1>
      <p className="mt-1 text-sm text-slate-600">{description}</p>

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
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm tracking-widest text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          {loading ? 'Memeriksa PIN...' : 'Masuk'}
        </button>
      </form>

      <p className="mt-4 text-xs text-slate-500">
        Sesi berlaku selama 4 jam dan disimpan hanya pada tab peramban saat ini.
      </p>
    </section>
  );
};
