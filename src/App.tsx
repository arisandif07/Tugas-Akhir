import React, { useEffect, useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { AdminWorkspace } from './components/AdminWorkspace';
import { KepalaTpqWorkspace } from './components/KepalaTpqWorkspace';
import { LoginPage } from './components/LoginPage';
import { OperatorWorkspace } from './components/OperatorWorkspace';
import { PimpinanWorkspace } from './components/PimpinanWorkspace';
import { VerifikasiPage } from './components/VerifikasiPage';
import {
  clearAuthSession,
  loadAuthSession,
  loadEdaranBadkoList,
  loadMudirData,
  loadProfilLembaga,
  loadRombelList,
  loadSantriList,
  loadSarprasData,
  loadSuratList,
  loadTpqBinaanList,
  loadUstadzList,
  saveEdaranBadkoList,
  saveMudirData,
  saveProfilLembaga,
  saveRombelList,
  saveSantriList,
  saveSarprasData,
  saveSuratList,
  saveTpqBinaanList,
  saveUstadzList,
} from './lib/storage';
import type {
  AuthRole,
  EdaranBadko,
  MudirData,
  ProfilLembaga,
  RombelRecord,
  SantriRecord,
  SaranaPrasaranaData,
  SuratPengajuan,
  TpqBinaanRecord,
  UserRole,
  UstadzRecord,
} from './types';

type AppRoute = 'home' | UserRole;

function parseLocation(loc?: { pathname: string; search: string }): {
  route: AppRoute;
  verifyId: string;
} {
  const pathname = loc?.pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const search = loc?.search ?? (typeof window !== 'undefined' ? window.location.search : '');

  if (pathname.startsWith('/verifikasi')) {
    const params = new URLSearchParams(search);
    return { route: 'publik', verifyId: params.get('id') || '' };
  }
  if (pathname.startsWith('/operator')) return { route: 'operator', verifyId: '' };
  if (pathname.startsWith('/kepala-tpq') || pathname.startsWith('/kepala_tpq')) {
    return { route: 'kepala_tpq', verifyId: '' };
  }
  if (pathname.startsWith('/pimpinan') || pathname.startsWith('/ketua-badko')) {
    return { route: 'pimpinan', verifyId: '' };
  }
  if (pathname.startsWith('/admin')) return { route: 'admin', verifyId: '' };
  return { route: 'home', verifyId: '' };
}

interface AppProps {
  initialRoute?: AppRoute;
  initialVerifyId?: string;
}

const ROLE_LABELS: Record<AuthRole, string> = {
  operator: 'Operator LPQ',
  kepala_tpq: 'Kepala TPQ',
  pimpinan: 'Ketua BADKO',
  admin: 'Admin Sistem',
};

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Terjadi kesalahan tampilan.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9] p-6 text-slate-900">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <h1 className="text-lg font-bold text-slate-900">Terjadi Kendala Memuat Halaman</h1>
            <p className="mt-2 text-sm text-slate-600">
              Silakan muat ulang halaman atau bersihkan sesi sementara jika masalah berlanjut.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg bg-[#115e3b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d4b2f]"
              >
                Muat Ulang
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    sessionStorage.clear();
                  } catch {
                    // Abaikan
                  }
                  window.location.href = '/';
                }}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Kembali ke Login
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App({ initialRoute, initialVerifyId }: AppProps) {
  const parsed = parseLocation();
  const [route, setRoute] = useState<AppRoute>(initialRoute ?? parsed.route);
  const [verifyId, setVerifyId] = useState<string>(initialVerifyId ?? parsed.verifyId);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [, setAuthRevision] = useState(0);

  const [profil, setProfil] = useState<ProfilLembaga | null>(() => loadProfilLembaga());
  const [mudir, setMudir] = useState<MudirData | null>(() => loadMudirData());
  const [sarpras, setSarpras] = useState<SaranaPrasaranaData>(() => loadSarprasData());
  const [rombelList, setRombelList] = useState<RombelRecord[]>(() => loadRombelList());
  const [santriList, setSantriList] = useState<SantriRecord[]>(() => loadSantriList());
  const [ustadzList, setUstadzList] = useState<UstadzRecord[]>(() => loadUstadzList());
  const [suratList, setSuratList] = useState<SuratPengajuan[]>(() => loadSuratList());
  const [tpqBinaanList, setTpqBinaanList] = useState<TpqBinaanRecord[]>(() =>
    loadTpqBinaanList()
  );
  const [edaranList, setEdaranList] = useState<EdaranBadko[]>(() => loadEdaranBadkoList());

  useEffect(() => {
    const onPopState = () => {
      const next = parseLocation();
      setRoute(next.route);
      setVerifyId(next.verifyId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextRoute: AppRoute, idParam?: string) => {
    setRoute(nextRoute);
    setMobileMenuOpen(false);
    if (nextRoute === 'publik') {
      const nextId = idParam ?? verifyId;
      setVerifyId(nextId);
      const url = nextId ? `/verifikasi?id=${encodeURIComponent(nextId)}` : '/verifikasi';
      window.history.pushState(null, '', url);
    } else if (nextRoute === 'home') {
      window.history.pushState(null, '', '/');
    } else if (nextRoute === 'kepala_tpq') {
      window.history.pushState(null, '', '/kepala-tpq');
    } else {
      window.history.pushState(null, '', `/${nextRoute}`);
    }
  };

  const handleLogoutRole = () => {
    if (route === 'operator') clearAuthSession('operator');
    if (route === 'kepala_tpq') clearAuthSession('kepala_tpq');
    if (route === 'pimpinan') clearAuthSession('pimpinan');
    if (route === 'admin') clearAuthSession('admin');
    setAuthRevision((n) => n + 1);
    navigate('home');
  };

  const handleSaveProfil = (next: ProfilLembaga) => {
    setProfil(next);
    saveProfilLembaga(next);

    const fullAlamatLembaga = [
      next.alamatLembaga,
      next.rt || next.rw ? `RT ${next.rt || '-'}/RW ${next.rw || '-'}` : '',
      next.desa ? `Desa ${next.desa}` : '',
      next.kecamatan ? `Kec. ${next.kecamatan}` : '',
      next.kabupaten,
      next.provinsi,
      next.kodePos,
    ]
      .filter(Boolean)
      .join(', ');

    setSuratList((prev) => {
      if (!prev.some((item) => item.status === 'Pending')) return prev;
      const updated = prev.map((item) =>
        item.status === 'Pending'
          ? {
              ...item,
              lembagaNama: next.lembagaNama,
              lembagaNspq: next.nspq || undefined,
              lembagaLogo: next.logoDataUrl || undefined,
              alamatLembaga: fullAlamatLembaga || item.alamatLembaga,
              pimpinanJabatan: next.lembagaNama
                ? `Kepala ${next.lembagaNama}`
                : item.pimpinanJabatan,
            }
          : item
      );
      saveSuratList(updated);
      return updated;
    });
  };

  const handleSaveMudir = (next: MudirData) => {
    setMudir(next);
    saveMudirData(next);

    const cleanNama = next.nama.trim();
    const rawJabatan = next.jabatan.trim();
    const hasCustomJabatan =
      Boolean(rawJabatan) &&
      rawJabatan.toLowerCase() !== 'mudir / kepala tpq' &&
      rawJabatan.toLowerCase() !== 'kepala tpq' &&
      !rawJabatan.toLowerCase().includes('badko');
    const resolvedJabatan = hasCustomJabatan
      ? rawJabatan
      : profil?.lembagaNama
        ? `Kepala ${profil.lembagaNama}`
        : undefined;

    setSuratList((prev) => {
      if (!prev.some((item) => item.status === 'Pending')) return prev;
      const updated = prev.map((item) =>
        item.status === 'Pending'
          ? {
              ...item,
              pimpinanNama: cleanNama || item.pimpinanNama,
              pimpinanJabatan: resolvedJabatan || item.pimpinanJabatan,
              ttdDataUrl: next.ttdDataUrl || undefined,
            }
          : item
      );
      saveSuratList(updated);
      return updated;
    });
  };

  const handleSaveSarpras = (next: SaranaPrasaranaData) => {
    setSarpras(next);
    saveSarprasData(next);
  };

  const handleAddRombel = (record: RombelRecord) => {
    const next = [record, ...rombelList];
    setRombelList(next);
    saveRombelList(next);
  };

  const handleDeleteRombel = (id: string) => {
    const next = rombelList.filter((item) => item.id !== id);
    setRombelList(next);
    saveRombelList(next);
  };

  const handleAddSantri = (record: SantriRecord) => {
    const next = [record, ...santriList];
    setSantriList(next);
    saveSantriList(next);
  };

  const handleDeleteSantri = (id: string) => {
    const next = santriList.filter((item) => item.id !== id);
    setSantriList(next);
    saveSantriList(next);
  };

  const handleAddUstadz = (record: UstadzRecord) => {
    const next = [record, ...ustadzList];
    setUstadzList(next);
    saveUstadzList(next);
  };

  const handleDeleteUstadz = (id: string) => {
    const next = ustadzList.filter((item) => item.id !== id);
    setUstadzList(next);
    saveUstadzList(next);
  };

  const handleAddSurat = (surat: SuratPengajuan) => {
    const next = [surat, ...suratList];
    setSuratList(next);
    saveSuratList(next);
  };

  const handleApproveSurat = (
    localId: string,
    docId: string,
    tanggalTerbit: string,
    pimpinanNama: string,
    pimpinanJabatan?: string,
    lembagaOverride?: { lembagaNama: string; lembagaNspq?: string; ttdDataUrl?: string }
  ) => {
    const next = suratList.map((item) =>
      item.localId === localId
        ? {
            ...item,
            docId,
            status: 'Disetujui' as const,
            tanggalTerbit,
            pimpinanNama,
            pimpinanJabatan,
            lembagaNama: lembagaOverride?.lembagaNama || item.lembagaNama,
            lembagaNspq: lembagaOverride?.lembagaNspq ?? item.lembagaNspq,
            ttdDataUrl: lembagaOverride?.ttdDataUrl ?? item.ttdDataUrl,
            catatanPenolakan: undefined,
          }
        : item
    );
    setSuratList(next);
    saveSuratList(next);
  };

  const handleRejectSurat = (localId: string, catatan: string) => {
    const next = suratList.map((item) =>
      item.localId === localId
        ? {
            ...item,
            status: 'Ditolak' as const,
            catatanPenolakan: catatan,
          }
        : item
    );
    setSuratList(next);
    saveSuratList(next);
  };

  const handleSaveTpqBinaanList = (next: TpqBinaanRecord[]) => {
    setTpqBinaanList(next);
    saveTpqBinaanList(next);
  };

  const handleSaveEdaranList = (next: EdaranBadko[]) => {
    setEdaranList(next);
    saveEdaranBadkoList(next);
  };

  const operatorSession = loadAuthSession('operator');
  const kepalaTpqSession = loadAuthSession('kepala_tpq');
  const pimpinanSession = loadAuthSession('pimpinan');
  const adminSession = loadAuthSession('admin');
  const isFullShellWorkspace =
    (route === 'operator' && Boolean(operatorSession)) ||
    (route === 'kepala_tpq' && Boolean(kepalaTpqSession)) ||
    (route === 'pimpinan' && Boolean(pimpinanSession)) ||
    (route === 'admin' && Boolean(adminSession));

  const renderMainContent = () => {
    if (route === 'publik') {
      return <VerifikasiPage initialId={verifyId} />;
    }

    if (route === 'operator') {
      if (!operatorSession) {
        return (
          <LoginPage
            onAuthenticated={(role) => navigate(role)}
            onOpenVerifikasi={() => navigate('publik', '')}
          />
        );
      }
      return (
        <OperatorWorkspace
          profil={profil}
          onSaveProfil={handleSaveProfil}
          mudir={mudir}
          onSaveMudir={handleSaveMudir}
          sarpras={sarpras}
          onSaveSarpras={handleSaveSarpras}
          rombelList={rombelList}
          onAddRombel={handleAddRombel}
          onDeleteRombel={handleDeleteRombel}
          santriList={santriList}
          onAddSantri={handleAddSantri}
          onDeleteSantri={handleDeleteSantri}
          ustadzList={ustadzList}
          onAddUstadz={handleAddUstadz}
          onDeleteUstadz={handleDeleteUstadz}
          suratList={suratList}
          onAddSurat={handleAddSurat}
          edaranList={edaranList}
          onLogout={handleLogoutRole}
        />
      );
    }

    if (route === 'kepala_tpq') {
      return (
        <KepalaTpqWorkspace
          suratList={suratList}
          profil={profil}
          mudir={mudir}
          tpqBinaanList={tpqBinaanList}
          edaranList={edaranList}
          onApproveSurat={handleApproveSurat}
          onRejectSurat={handleRejectSurat}
          onAuthenticated={() => setAuthRevision((n) => n + 1)}
          onLogout={handleLogoutRole}
        />
      );
    }

    if (route === 'pimpinan') {
      return (
        <PimpinanWorkspace
          suratList={suratList}
          profil={profil}
          mudir={mudir}
          santriList={santriList}
          ustadzList={ustadzList}
          rombelList={rombelList}
          tpqBinaanList={tpqBinaanList}
          onSaveTpqBinaanList={handleSaveTpqBinaanList}
          edaranList={edaranList}
          onSaveEdaranList={handleSaveEdaranList}
          onAuthenticated={() => setAuthRevision((n) => n + 1)}
          onLogout={handleLogoutRole}
        />
      );
    }

    if (route === 'admin') {
      return (
        <AdminWorkspace
          onAuthenticated={() => setAuthRevision((n) => n + 1)}
          onLogout={handleLogoutRole}
        />
      );
    }

    return (
      <LoginPage
        onAuthenticated={(role) => navigate(role)}
        onOpenVerifikasi={() => navigate('publik', '')}
      />
    );
  };

  if (isFullShellWorkspace) {
    return <AppErrorBoundary>{renderMainContent()}</AppErrorBoundary>;
  }

  const isAuthenticatedWorkspace = isFullShellWorkspace;

  return (
    <AppErrorBoundary>
      <div className="flex min-h-screen flex-col bg-[#f6f5f1] text-stone-900">
      {/* Header Simpel */}
      <header className="no-print sticky top-0 z-30 border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:gap-8 sm:px-6 sm:py-3.5">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('home');
            }}
            className="text-base font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0"
          >
            BADKO LPQ Petarukan
          </a>

          {isAuthenticatedWorkspace &&
          (route === 'operator' ||
            route === 'kepala_tpq' ||
            route === 'pimpinan' ||
            route === 'admin') ? (
            <nav aria-label="Navigasi Ruang Kerja" className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600">
              <span className="font-semibold text-stone-900 whitespace-nowrap shrink-0">
                {ROLE_LABELS[route]}
              </span>
            </nav>
          ) : (
            <nav aria-label="Navigasi Utama" className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('home');
                }}
                className={`transition-colors hover:text-stone-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 ${
                  route === 'home' ? 'font-semibold text-[#0f442c] underline underline-offset-4' : ''
                }`}
              >
                Halaman Masuk
              </a>
              {(route === 'home' || route === 'publik') && (
                <a
                  href="/verifikasi"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('publik', '');
                  }}
                  className={`transition-colors hover:text-stone-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 ${
                    route === 'publik' ? 'font-semibold text-[#0f442c] underline underline-offset-4' : ''
                  }`}
                >
                  Verifikasi QR
                </a>
              )}
            </nav>
          )}

          <div className="flex items-center gap-3 shrink-0">
            {isAuthenticatedWorkspace ? (
              <button
                type="button"
                onClick={handleLogoutRole}
                className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Keluar
              </button>
            ) : route === 'home' || route === 'publik' ? (
              <button
                type="button"
                onClick={() => navigate(route === 'publik' ? 'home' : 'publik', '')}
                className="hidden md:inline-flex items-center rounded-lg bg-[#0f442c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0a311f] whitespace-nowrap shrink-0"
              >
                {route === 'publik' ? 'Masuk Sistem' : 'Cek Surat'}
              </button>
            ) : null}

            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex items-center justify-center rounded-lg border border-stone-300 p-2 text-stone-700 hover:bg-stone-100 md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Navigasi Peran Seluler"
            className="border-t border-stone-200 bg-white px-4 py-3 md:hidden"
          >
            <div className="flex flex-col space-y-2 text-sm font-medium">
              {isAuthenticatedWorkspace &&
              (route === 'operator' ||
                route === 'kepala_tpq' ||
                route === 'pimpinan' ||
                route === 'admin') ? (
                <>
                  <p className="px-3 py-1 text-xs font-semibold text-stone-500">
                    Peran aktif: {ROLE_LABELS[route]}
                  </p>
                  <button
                    type="button"
                    onClick={handleLogoutRole}
                    className="rounded-lg px-3 py-2 text-left text-rose-700 hover:bg-rose-50"
                  >
                    Keluar ke Halaman Masuk
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('home')}
                    className="rounded-lg px-3 py-2 text-left text-stone-700 hover:bg-stone-100"
                  >
                    Halaman Masuk
                  </button>
                  {(route === 'home' || route === 'publik') && (
                    <button
                      type="button"
                      onClick={() => navigate('publik', '')}
                      className="rounded-lg px-3 py-2 text-left text-stone-700 hover:bg-stone-100"
                    >
                      Verifikasi QR Publik
                    </button>
                  )}
                </>
              )}
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 sm:px-6 sm:py-8">
        {renderMainContent()}
      </main>

      <footer className="no-print border-t border-stone-200 bg-white px-4 py-4 text-center text-xs text-stone-500">
        Sistem Administrasi Digital LPQ · BADKO LPQ Kecamatan Petarukan, Kabupaten Pemalang
      </footer>
      </div>
    </AppErrorBoundary>
  );
}
