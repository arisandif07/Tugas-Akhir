import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  LogOut,
  Menu,
  User,
  X,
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
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const handleSelect = (id: string) => {
    onSelectItem(id);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const toggleGroup = (groupName: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }));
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
    <div className="flex min-h-screen overflow-x-hidden bg-[#f6f5f1] text-stone-900">
      {/* Backdrop Seluler saat Sidebar Terbuka */}
      {sidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className="no-print fixed inset-0 z-30 bg-stone-950/40 md:hidden"
        />
      )}

      {/* Sidebar Kiri (Awalnya tersembunyi; drawer di seluler, panel kiri di desktop) */}
      {sidebarOpen && (
        <aside
          aria-label="Menu Samping Ruang Kerja"
          className="no-print fixed inset-y-0 left-0 z-40 flex w-[min(18rem,85vw)] shrink-0 flex-col justify-between border-r border-stone-200 bg-white sm:w-64 md:sticky md:top-0 md:z-auto md:h-screen"
        >
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Brand Sidebar */}
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-stone-200 px-4">
              <BrandWordmark />
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Tutup menu samping"
                className="rounded-md p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Navigasi Vertikal */}
            <nav
              aria-label="Menu Navigasi Peran"
              className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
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
                            ? 'bg-[#0f442c] font-semibold text-white'
                            : 'font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <span className={`shrink-0 ${active ? 'text-amber-200' : 'text-stone-400'}`}>
                            {item.icon}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badge !== undefined && (
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                              active
                                ? 'bg-white/20 text-white'
                                : 'bg-stone-100 text-stone-700'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  });
                }

                const isGroupExpanded = Boolean(expandedGroups[section.group]);
                return (
                  <div key={`${section.group}-${sIdx}`} className="pt-1">
                    <button
                      type="button"
                      onClick={() => toggleGroup(section.group!)}
                      aria-expanded={isGroupExpanded}
                      className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-[13px] font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900"
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <span className="shrink-0 text-stone-400">{section.items[0]?.icon}</span>
                        <span className="truncate">{section.group}</span>
                      </span>
                      {isGroupExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                      )}
                    </button>

                    {isGroupExpanded && (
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
                                  ? 'bg-[#0f442c] font-semibold text-white'
                                  : 'font-normal text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                              {item.badge !== undefined && (
                                <span
                                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums ${
                                    active
                                      ? 'bg-white/20 text-white'
                                      : 'bg-stone-100 text-stone-700'
                                  }`}
                                >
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
          <div className="border-t border-stone-200 px-4 py-3 text-left">
            <p className="text-[11px] font-semibold text-stone-700">
              BADKO LPQ Petarukan
            </p>
            <p className="mt-0.5 text-[11px] text-stone-500">
              Administrasi Kelembagaan · 2026
            </p>
          </div>
        </aside>
      )}

      {/* Kolom Kanan: Top Bar + Konten */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        {/* Top Bar Institusi */}
        <header className="no-print sticky top-0 z-20 flex min-h-16 items-center justify-between gap-2 border-b border-stone-200 bg-white px-3 py-2 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? 'Sembunyikan menu kiri' : 'Tampilkan menu kiri'}
              aria-expanded={sidebarOpen}
              title={sidebarOpen ? 'Sembunyikan menu kiri' : 'Tampilkan menu kiri'}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white text-stone-700 transition-colors hover:bg-stone-50 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f442c] sm:w-auto sm:px-3"
            >
              {sidebarOpen ? (
                <X className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden text-xs font-semibold sm:inline whitespace-nowrap">
                {sidebarOpen ? 'Tutup' : 'Menu'}
              </span>
            </button>

            {institutionLogoUrl ? (
              <img
                src={institutionLogoUrl}
                alt={`Logo ${displayInstitution}`}
                className="h-8 w-8 shrink-0 rounded border border-stone-200 bg-white object-contain p-0.5 sm:h-9 sm:w-9"
              />
            ) : (
              <LpqEmblem className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
            )}

            <div className="min-w-0 leading-tight">
              <p className="text-[11px] font-medium text-stone-500 truncate">{roleLabel}</p>
              <p className="text-xs font-bold text-stone-900 truncate">{displayInstitution}</p>
              {institutionSub && (
                <p className="hidden font-mono text-[11px] text-stone-500 tabular-nums truncate sm:block">
                  {institutionSub}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {headerActions}

            <div className="hidden items-center gap-2 border-l border-stone-200 pl-3 sm:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-stone-50 text-stone-500">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="max-w-[160px] truncate text-xs font-semibold text-stone-700">
                {displayUser}
              </span>
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 whitespace-nowrap shrink-0 sm:px-3"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Keluar
              </button>
            )}
          </div>
        </header>

        {/* Konten Utama */}
        <main className="flex-1 space-y-5 p-3 sm:space-y-6 sm:p-6">
          {/* Header Konteks Institusional (Solid Hijau Madrasah + Garis Kuningan) */}
          <div className="no-print rounded-lg border border-[#0a311f] border-b-2 border-b-[#b58425] bg-[#0f442c] px-4 py-4 text-white sm:px-6 sm:py-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-amber-200">
                  {roleLabel} · {displayUser}
                </p>
                <h1 className="mt-0.5 text-lg font-bold tracking-tight text-white sm:text-2xl">
                  {headerTitle}
                </h1>
              </div>
              {headerSubtitle && (
                <p className="min-w-0 text-xs text-emerald-100/90 sm:text-right">
                  {headerSubtitle}
                </p>
              )}
            </div>
          </div>

          {children}
        </main>
      </div>
    </div>
  );
};
