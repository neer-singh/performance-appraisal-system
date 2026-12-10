import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Menu,
  ShieldCheck,
  Target,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export type NavTab = 'my-goals' | 'team-goals' | 'hr-ops' | 'analytics';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  children: React.ReactNode;
}

export function AppShell({ activeTab, onSelectTab, children }: AppShellProps) {
  const {
    currentUser,
    devUsers,
    selectedUserId,
    switchDevUser,
    activeCycle,
    cycles,
    selectCycleId,
    openSsoScreen,
  } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const role = currentUser?.role ?? 'Employee';
  const isManager = role === 'L1Manager' || role === 'L2Manager';
  const isHr = role === 'HR';

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode; visible: boolean }> = [
    { id: 'my-goals', label: 'My Goals (KRA/KPI)', icon: <Target className="h-4 w-4" />, visible: true },
    {
      id: 'team-goals',
      label: role === 'L2Manager' ? 'Org Tree Goals' : 'Team Goals',
      icon: <Users className="h-4 w-4" />,
      visible: isManager || isHr,
    },
    { id: 'hr-ops', label: 'HR Cycle & Unlock', icon: <ShieldCheck className="h-4 w-4" />, visible: isHr },
    { id: 'analytics', label: 'Goal Analytics', icon: <BarChart3 className="h-4 w-4" />, visible: isManager || isHr },
  ];

  const handleSelectNav = (tab: NavTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  const renderSidebarBody = () => (
    <>
      <nav className="flex-1 space-y-6 px-3 py-5">
        <div>
          <div className="px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Phase 1 Active
          </div>
          <div className="mt-2 space-y-1">
            {navItems
              .filter((i) => i.visible)
              .map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-red-50 text-red-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </div>
        </div>

        <div>
          <div className="px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Roadmap (Phases 2–4)
          </div>
          <div className="mt-2 space-y-1 px-3 text-xs text-slate-400">
            <div className="flex items-center justify-between py-1.5">
              <span className="flex items-center gap-2">
                <ClipboardCheck className="h-3.5 w-3.5" /> Self-Appraisal
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">P2</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5" /> L1/L2 &amp; Competencies
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">P2</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span>360° &amp; Calibration</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">P3</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span>Increments &amp; PIP</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">P3–4</span>
            </div>
          </div>
        </div>
      </nav>

      {currentUser && (
        <div className="border-t border-slate-200 p-4">
          <div className="truncate text-xs font-semibold text-slate-900">{currentUser.fullName}</div>
          <div className="truncate text-[11px] text-slate-500">
            {currentUser.designation} &bull; {currentUser.departmentName}
          </div>
          <div className="mt-0.5 truncate text-[10px] text-slate-400">{currentUser.email}</div>
        </div>
      )}
    </>
  );

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-slate-50 text-slate-900">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <div className="flex flex-col">
            <img src="/andortech-logo.svg" alt="AndorTech" className="h-5 w-auto object-contain" />
            <div className="mt-1 text-[10px] font-medium tracking-wide text-slate-500 uppercase">
              PeoplePulse Appraisals
            </div>
          </div>
        </div>
        {renderSidebarBody()}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
              <div className="flex flex-col">
                <img src="/andortech-logo.svg" alt="AndorTech" className="h-5 w-auto object-contain" />
                <span className="mt-1 text-[10px] font-medium tracking-wide text-slate-500 uppercase">
                  PeoplePulse Appraisals
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderSidebarBody()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-4 py-2 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <img
              src="/andortech-logo.svg"
              alt="AndorTech"
              className="h-4 w-auto object-contain lg:hidden"
            />

            <div className="flex min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs">
              <CalendarRange className="h-3.5 w-3.5 shrink-0 text-red-600" />
              <select
                aria-label="Active appraisal cycle"
                value={activeCycle?.id ?? ''}
                onChange={(e) => selectCycleId(e.target.value)}
                className="max-w-[180px] truncate bg-transparent font-medium text-slate-800 focus:outline-none sm:max-w-none"
              >
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.status})
                  </option>
                ))}
              </select>
            </div>

            {currentUser && (
              <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
                Role: {currentUser.role}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {devUsers.length > 0 && (
              <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2 py-1">
                <span className="rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-amber-900 uppercase">
                  Dev QA
                </span>
                <select
                  aria-label="Dev mode persona switcher"
                  value={selectedUserId ?? ''}
                  onChange={(e) => switchDevUser(e.target.value)}
                  className="max-w-[155px] truncate bg-transparent text-xs font-medium text-slate-800 focus:outline-none sm:max-w-none"
                >
                  {devUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} ({u.role})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button
              type="button"
              onClick={openSsoScreen}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              AndorTech SSO
            </button>
          </div>
        </header>

        {/* Mobile Quick Tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
          {navItems
            .filter((i) => i.visible)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
                  activeTab === item.id ? 'bg-red-50 text-red-700' : 'text-slate-600'
                }`}
              >
                {item.label}
              </button>
            ))}
        </div>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
