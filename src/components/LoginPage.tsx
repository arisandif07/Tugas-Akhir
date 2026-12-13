import React, { useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  LogIn,
  QrCode,
} from 'lucide-react';
import { saveAuthSession, type StoredSession } from '../lib/storage';
import type { AuthRole } from '../types';
import { BrandWordmark, LpqEmblem } from './LpqEmblem';

interface LoginPageProps {
  onAuthenticated: (role: AuthRole, session: StoredSession) => void;
  onOpenVerifikasi: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onAuthenticated,
  onOpenVerifikasi,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Username dan password wajib diisi.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        token?: string;
        role?: AuthRole;
        username?: string;
        expiresAt?: number;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.token || !data.role) {
        setError(data?.error || `Gagal masuk (status ${res.status}).`);
        return;
      }

      const session: StoredSession = {
        token: data.token,
        role: data.role,
        username: data.username ?? username.trim(),
        expiresAt: data.expiresAt ?? Date.now() + 4 * 60 * 60 * 1000,
      };
      saveAuthSession(session);
      setPassword('');
      onAuthenticated(data.role, session);
    } catch {
      setError('Tidak dapat menghubungi server autentikasi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6 sm:py-12">
      <section
        aria-labelledby="login-heading"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        <div className="bg-gradient-to-r from-[#bff3c8] via-[#83ea9c] to-[#4ade80] px-6 py-5 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-white/90 p-2 shadow-2xs">
            <LpqEmblem className="h-10 w-10" />
          </div>
          <div className="mt-3 flex justify-center">
            <BrandWordmark />
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <div className="text-center">
            <h1 id="login-heading" className="text-xl font-bold text-slate-900">
              Masuk Sistem Administrasi LPQ
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              BADKO LPQ Kecamatan Petarukan
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-username" className="block text-xs font-medium text-slate-700">
                Username
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username akun"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#16a34a] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/20"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-700">
                Password
              </label>
              <div className="relative mt-1">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-10 text-sm text-slate-900 focus:border-[#16a34a] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/20"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#16a34a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803d] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {loading ? 'Memverifikasi akun...' : 'Masuk'}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-500">
            Akun Operator, Kepala TPQ, Ketua BADKO, dan Admin dipisahkan otomatis sesuai kredensial Anda.
          </p>

          <div className="mt-5 border-t border-slate-200 pt-4 text-center">
            <button
              type="button"
              onClick={onOpenVerifikasi}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803d] hover:underline"
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              Verifikasi Keaslian Surat (Publik tanpa login)
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
