import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  LogOut,
  User,
} from 'lucide-react';
import { BrandWordmark, LpqEmblem } from './LpqEmblem';

export interface SidebarMenuItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: string | number;
  group?: string;
}

interface SidebarLayoutProps {
  roleLabel: string;
  subtitle?: string;
  institutionName?: string;
  institutionSub?: string;
  institutionLogoUrl?: string;
  welcomeName?: string;
  items: SidebarMenuItem[];
  activeItemId: string;
  onSelectItem: (id: string) => void;
  onLogout?: () => void;
  headerTitle: string;
  headerSubtitle?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export const SidebarLayout: React.FC<SidebarLayoutProps> = ({
  roleLabel,
  subtitle,
  institutionName,
  institutionSub,
  institutionLogoUrl,
  welcomeName,
  items,
  activeItemId,
  onSelectItem,
  onLogout,
  headerTitle,
  headerSubtitle,
  headerActions,
  children,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const handleSelect = (id: string) => {
    onSelectItem(id);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const toggleGroup = (groupName: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }));
  };

  // Kelompokkan item sambil menjaga urutan kemunculan
  const sections: Array<{ group: string | null; items: SidebarMenuItem[] }> = [];
  for (const item of items) {
    const groupKey = item.group ?? null;
    const last = sections[sections.length - 1];
    if (last && last.group === groupKey) {
      last.items.push(item);
    } else {
      sections.push({ group: groupKey, items: [item] });
    }
  }

  const displayInstitution = institutionName || subtitle || 'BADKO LPQ Kec. Petarukan';
  const displayUser = welcomeName || subtitle || roleLabel;

  return (
    <div className="flex min-h-screen bg-[#f4f6f9] text-slate-900">
      {/* Sidebar Kiri */}
      {sidebarOpen && (
        <aside
          aria-label="Menu Samping Ruang Kerja"
          className="no-print flex w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white md:sticky md:top-0 md:h-screen"
        >
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Brand Sidebar */}
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-100 px-5">
              <BrandWordmark />
            </div>

            {/* Navigasi Vertikal */}
            <nav
              aria-label="Menu Navigasi Peran"
              className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4"
            >
              {sections.map((section, sIdx) => {
                if (!section.group) {
                  return section.items.map((item) => {
                    const active = item.id === activeItemId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        aria-current={active ? 'page' : undefined}
                        className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-[13px] transition-colors ${
                          active
                            ? 'bg-[#c7f5cd] font-semibold text-[#14532d]'
                            : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <span className={`shrink-0 ${active ? 'text-[#15803d]' : 'text-slate-400'}`}>
                            {item.icon}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badge !== undefined && (
                          <span className="rounded bg-[#16a34a] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white tabular-nums">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  });
                }

                const isGroupCollapsed = Boolean(collapsedGroups[section.group]);
                return (
                  <div key={`${section.group}-${sIdx}`} className="pt-1">
                    <button
                      type="button"
                      onClick={() => toggleGroup(section.group!)}
                      aria-expanded={!isGroupCollapsed}
                      className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <span className="shrink-0 text-slate-400">{section.items[0]?.icon}</span>
                        <span className="truncate">{section.group}</span>
                      </span>
                      {isGroupCollapsed ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      ) : (
                        <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      )}
                    </button>

                    {!isGroupCollapsed && (
                      <div className="mt-0.5 space-y-0.5 pl-8">
                        {section.items.map((item) => {
                          const active = item.id === activeItemId;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleSelect(item.id)}
                              aria-current={active ? 'page' : undefined}
                              className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[12.5px] transition-colors ${
                                active
                                  ? 'bg-[#c7f5cd] font-semibold text-[#14532d]'
                                  : 'font-normal text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                              {item.badge !== undefined && (
                                <span className="rounded bg-[#16a34a] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                                  {item.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

            </nav>
          </div>

          {/* Footer Sidebar */}
          <div className="border-t border-slate-100 px-4 py-3 text-center">
            <p className="text-[11px] font-semibold text-slate-500">
              BADKO LPQ <span className="font-normal text-slate-400">Petarukan</span>
            </p>
            <p className="mt-0.5 text-[10px] text-slate-400">
              Sistem Administrasi Digital · 2026
            </p>
          </div>
        </aside>
      )}

      {/* Kolom Kanan: Top Bar + Konten */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar ala Dashboard Institusi */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? 'Sembunyikan menu kiri' : 'Tampilkan menu kiri'}
              aria-expanded={sidebarOpen}
              title={sidebarOpen ? 'Sembunyikan menu kiri' : 'Tampilkan menu kiri'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-2xs transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              {sidebarOpen ? (
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {institutionLogoUrl ? (
              <img
                src={institutionLogoUrl}
                alt={`Logo ${displayInstitution}`}
                className="h-9 w-9 shrink-0 rounded border border-slate-200 bg-white object-contain p-0.5"
              />
            ) : (
              <LpqEmblem className="h-9 w-9 shrink-0" />
            )}

            <div className="min-w-0 leading-tight">
              <p className="text-[11px] font-medium text-slate-500 truncate">{roleLabel}</p>
              <p className="text-xs font-bold text-slate-800 truncate">{displayInstitution}</p>
              {institutionSub && (
                <p className="font-mono text-[11px] text-slate-500 tabular-nums truncate">
                  {institutionSub}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {headerActions}

            <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                <User className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="max-w-[160px] truncate text-xs font-semibold uppercase tracking-wide text-slate-700">
                {displayUser}
              </span>
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Keluar
              </button>
            )}
          </div>
        </header>

        {/* Konten Utama */}
        <main className="flex-1 space-y-5 p-4 sm:p-6">
          {/* Banner Selamat Datang Gradien Hijau */}
          <div className="no-print relative overflow-hidden rounded-xl bg-gradient-to-r from-[#bff3c8] via-[#83ea9c] to-[#4ade80] px-6 py-4">
            <svg
              className="pointer-events-none absolute inset-y-0 right-0 h-full w-2/3 text-white/35"
              viewBox="0 0 600 120"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <polyline points="220,110 290,25 360,95 440,15 510,85 590,20" stroke="currentColor" strokeWidth="1.2" />
              <polyline points="260,15 330,105 405,30 480,105 565,40" stroke="currentColor" strokeWidth="1" />
              <line x1="290" y1="25" x2="405" y2="30" stroke="currentColor" strokeWidth="1" />
              <line x1="360" y1="95" x2="480" y2="105" stroke="currentColor" strokeWidth="1" />
              <circle cx="290" cy="25" r="3" fill="currentColor" />
              <circle cx="360" cy="95" r="3" fill="currentColor" />
              <circle cx="440" cy="15" r="3" fill="currentColor" />
              <circle cx="510" cy="85" r="3" fill="currentColor" />
              <circle cx="405" cy="30" r="2.5" fill="currentColor" />
              <circle cx="480" cy="105" r="2.5" fill="currentColor" />
            </svg>

            <div className="relative flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-emerald-950/80">Selamat datang,</p>
                <p className="mt-0.5 text-xl font-bold uppercase tracking-tight text-slate-900 sm:text-2xl">
                  {displayUser}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <h1 className="text-sm font-bold text-emerald-950 sm:text-base">{headerTitle}</h1>
                {headerSubtitle && (
                  <p className="text-xs text-emerald-950/80">{headerSubtitle}</p>
                )}
              </div>
            </div>
          </div>

          {children}
        </main>
      </div>
    </div>
  );
};
