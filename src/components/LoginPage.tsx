import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Eye,
  EyeOff,
  LogIn,
  QrCode,
} from 'lucide-react';
import classroomEditorialImg from '../assets/images/lpq_classroom_editorial_1797238949393.jpg';
import { saveAuthSession, type StoredSession } from '../lib/storage';
import type { AuthRole } from '../types';
import { LpqEmblem } from './LpqEmblem';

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
  const [imgFailed, setImgFailed] = useState(false);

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
    <div className="mx-auto max-w-6xl py-2 sm:py-6">
      <div className="grid grid-cols-1 items-stretch gap-7 lg:grid-cols-12 lg:gap-10">
        {/* Kolom Kiri: Foto Dokumenter & Ruang Lingkup Lembaga */}
        <section
          aria-label="Informasi Portal Administrasi"
          className="flex flex-col justify-between gap-6 lg:col-span-7"
        >
          <div>
            {/* Bingkai Foto Dokumenter Pembelajaran TPQ */}
            <figure className="relative overflow-hidden rounded-lg border border-stone-200 bg-[#0d3b26]">
              {!imgFailed ? (
                <img
                  src={classroomEditorialImg}
                  alt="Suasana kegiatan mengaji santri TPQ di ruang belajar yang tenang"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-56 w-full object-cover object-center sm:h-72"
                />
              ) : (
                <div className="flex h-56 w-full items-center justify-center bg-[#0f442c] text-amber-100/80 sm:h-72">
                  <BookOpen className="h-12 w-12" aria-hidden="true" />
                </div>
              )}

              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-stone-950/90 via-stone-950/40 to-transparent" />

              <figcaption className="absolute inset-x-0 bottom-0 p-5 sm:p-6 text-white">
                <p className="text-xs font-medium text-amber-200">
                  BADKO LPQ Kecamatan Petarukan · Kabupaten Pemalang
                </p>
                <p className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
                  Sistem Administrasi &amp; Pengarsipan Digital TPQ
                </p>
              </figcaption>
            </figure>

            {/* Daftar Peran Terstruktur Bernomor Editorial */}
            <dl className="mt-5 divide-y divide-stone-200 border-y border-stone-200 bg-white px-4 sm:px-5 rounded-lg text-sm">
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-12 sm:gap-4">
                <dt className="font-semibold text-stone-900 sm:col-span-4">
                  <span className="mr-2 font-mono text-xs text-amber-800 tabular-nums">01.</span>
                  Operator LPQ
                </dt>
                <dd className="text-xs leading-relaxed text-stone-600 sm:col-span-8 sm:text-sm">
                  Pendataan profil lembaga, sarana prasarana, rombel, santri, ustadz, serta pengajuan surat.
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-12 sm:gap-4">
                <dt className="font-semibold text-stone-900 sm:col-span-4">
                  <span className="mr-2 font-mono text-xs text-amber-800 tabular-nums">02.</span>
                  Kepala TPQ
                </dt>
                <dd className="text-xs leading-relaxed text-stone-600 sm:col-span-8 sm:text-sm">
                  Pemeriksaan ajuan surat, pembubuhan tanda tangan digital, dan penerbitan QR dokumen.
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-12 sm:gap-4">
                <dt className="font-semibold text-stone-900 sm:col-span-4">
                  <span className="mr-2 font-mono text-xs text-amber-800 tabular-nums">03.</span>
                  Ketua BADKO
                </dt>
                <dd className="text-xs leading-relaxed text-stone-600 sm:col-span-8 sm:text-sm">
                  Koordinasi direktori seluruh unit TPQ binaan serta penyebaran edaran se-kecamatan.
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white px-4 py-3 sm:px-5">
            <p className="text-xs text-stone-600">
              Punya surat bertanda QR Code untuk diperiksa keabsahannya?
            </p>
            <button
              type="button"
              onClick={onOpenVerifikasi}
              className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-stone-50 px-3.5 py-2 text-xs font-semibold text-[#0f442c] hover:bg-stone-100 whitespace-nowrap shrink-0"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              Verifikasi Keaslian Surat (Publik tanpa login)
            </button>
          </div>
        </section>

        {/* Kolom Kanan: Panel Autentikasi Institusi */}
        <section
          aria-labelledby="login-heading"
          className="flex flex-col overflow-hidden rounded-lg border border-stone-200 bg-white lg:col-span-5"
        >
          <div className="border-b-2 border-[#b58425] bg-[#0f442c] px-6 py-5 text-white">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white p-1.5">
                <LpqEmblem className="h-8 w-8" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-amber-200">
                  Portal Masuk Terpadu
                </p>
                <p className="truncate text-sm font-bold text-white">
                  BADKO LPQ Kecamatan Petarukan
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-1 flex-col justify-between p-6 sm:p-7">
            <div>
              <h1 id="login-heading" className="text-xl font-bold text-stone-900">
                Masuk Sistem Administrasi LPQ
              </h1>
              <p className="mt-1 text-xs text-stone-500">
                Masukkan kredensial akun lembaga atau pengurus Anda untuk memulai sesi kerja.
              </p>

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
                  <label htmlFor="login-username" className="block text-xs font-medium text-stone-700">
                    Username
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username akun"
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-[#0f442c] focus:outline-none focus:ring-2 focus:ring-[#0f442c]/20"
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-xs font-medium text-stone-700">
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
                      className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-stone-900 focus:border-[#0f442c] focus:outline-none focus:ring-2 focus:ring-[#0f442c]/20"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-stone-500 hover:text-stone-800"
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
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0f442c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0a311f] disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  {loading ? 'Memverifikasi akun...' : 'Masuk'}
                </button>
              </form>
            </div>

            <p className="mt-6 border-t border-stone-200 pt-4 text-xs text-stone-500">
              Hak akses Operator, Kepala TPQ, Ketua BADKO, dan Admin diarahkan otomatis sesuai kredensial.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
