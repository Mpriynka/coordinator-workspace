import {
  LayoutDashboard,
  FolderKanban,
  UserCheck,
  Share2,
  Bookmark,
  Archive,
  Settings,
  LogOut,
  Building2,
  Menu,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { NavSection, Profile } from '../types/database';

interface SidebarProps {
  active: NavSection;
  onNavigate: (section: NavSection) => void;
  profile: Profile | null;
  onSignOut: () => void;
  counts: {
    all: number;
    mine: number;
    shared: number;
    archived: number;
  };
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'all', label: 'All Projects', icon: FolderKanban },
  { id: 'mine', label: 'My Projects', icon: UserCheck },
  { id: 'shared', label: 'Shared With Me', icon: Share2 },
  { id: 'saved_views', label: 'Saved Views', icon: Bookmark },
  { id: 'archived', label: 'Archived Projects', icon: Archive },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({ active, onNavigate, profile, onSignOut, counts }: SidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  function getBadge(id: NavSection): number | null {
    if (id === 'all') return counts.all;
    if (id === 'mine') return counts.mine;
    if (id === 'shared') return counts.shared;
    if (id === 'archived') return counts.archived;
    return null;
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-slate-900 text-white">
            <Building2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              JLPL Elevators
            </p>
            <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
              Workspace
            </p>
          </div>
        </div>

        <nav className="space-y-0.5 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            const badge = getBadge(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>{item.label}</span>
                </span>
                {badge !== null && (
                  <span
                    className={`tabular-nums px-1.5 py-0.5 text-[11px] font-medium ${
                      isActive ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4">
        <div className="mb-3 min-w-0">
          <p className="truncate text-xs font-semibold text-slate-900">
            {profile?.full_name || 'Employee'}
          </p>
          <p className="truncate text-[11px] text-slate-500">
            {profile?.designation || 'Coordinator'} · {profile?.email}
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="flex w-full items-center justify-center gap-2 border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:block">
        {navContent}
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center bg-slate-900 text-white">
            <Building2 className="h-3.5 w-3.5" />
          </div>
          <span className="text-sm font-semibold text-slate-900">JLPL Workspace</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="border border-slate-200 p-1.5 text-slate-700"
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-64 border-r border-slate-200 bg-white shadow-xl">
            {navContent}
          </div>
          <div
            className="flex-1 bg-slate-950/30"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}
    </>
  );
}
