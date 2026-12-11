import React, { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Grid2X2,
  HeartHandshake,
  Menu,
  ShieldCheck,
  Target,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DesktopBrandPill, MobileBrandLockup } from '../ui/BrandLockup';
import { NotificationCenter } from './NotificationCenter';

export type NavTab =
  | 'okrs-goals'
  | 'team-alignment'
  | 'people-cycles'
  | 'self-review'
  | 'manager-reviews'
  | 'feedback-360'
  | 'calibration'
  | 'compensation'
  | 'growth-pip'
  | 'people-analytics';

interface NavItemConfig {
  id: NavTab;
  label: string;
  section: 'goals' | 'reviews';
  icon: React.ReactNode;
  visible: boolean;
}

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
    isPreviewMode,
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
  const isManager = role === 'Manager';
  const isAdmin = role === 'Admin';
  const canLead = isManager || isAdmin;

  const navItems: NavItemConfig[] = [
    {
      id: 'okrs-goals',
      label: 'OKRs & Goals',
      section: 'goals',
      icon: <Target className="h-4 w-4 shrink-0" />,
      visible: true,
    },
    {
      id: 'team-alignment',
      label: 'Team Alignment',
      section: 'goals',
      icon: <Users className="h-4 w-4 shrink-0" />,
      visible: canLead,
    },
    {
      id: 'people-cycles',
      label: 'People & Cycles',
      section: 'goals',
      icon: <ShieldCheck className="h-4 w-4 shrink-0" />,
      visible: isAdmin,
    },
    {
      id: 'self-review',
      label: 'Self-Review',
      section: 'reviews',
      icon: <ClipboardCheck className="h-4 w-4 shrink-0" />,
      visible: true,
    },
    {
      id: 'manager-reviews',
      label: 'Manager Reviews',
      section: 'reviews',
      icon: <CheckCircle2 className="h-4 w-4 shrink-0" />,
      visible: canLead,
    },
    {
      id: 'feedback-360',
      label: '360° Feedback',
      section: 'reviews',
      icon: <HeartHandshake className="h-4 w-4 shrink-0" />,
      visible: true,
    },
    {
      id: 'calibration',
      label: 'Calibration & 9-Box',
      section: 'reviews',
      icon: <Grid2X2 className="h-4 w-4 shrink-0" />,
      visible: canLead,
    },
    {
      id: 'compensation',
      label: 'Compensation & Promos',
      section: 'reviews',
      icon: <Award className="h-4 w-4 shrink-0" />,
      visible: canLead,
    },
    {
      id: 'growth-pip',
      label: 'Growth Plans (PIP)',
      section: 'reviews',
      icon: <TrendingUp className="h-4 w-4 shrink-0" />,
      visible: true,
    },
    {
      id: 'people-analytics',
      label: 'People Analytics',
      section: 'reviews',
      icon: <BarChart3 className="h-4 w-4 shrink-0" />,
      visible: canLead,
    },
  ];

  const visibleItems = navItems.filter((i) => i.visible);
  const currentTabConfig = visibleItems.find((i) => i.id === activeTab) ?? visibleItems[0];

  const handleSelectNav = (tab: NavTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  const renderNavSection = (title: string, sectionKey: 'goals' | 'reviews') => {
    const items = visibleItems.filter((i) => i.section === sectionKey);
    if (items.length === 0) return null;
    return (
      <div>
        <div className="px-3 text-[10px] font-semibold tracking-[0.12em] text-zinc-400 uppercase">
          {title}
        </div>
        <div className="mt-2 space-y-1">
          {items.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`relative flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                  active ? 'bg-[#27272A] text-white' : 'text-zinc-300 hover:bg-[#27272A]/60 hover:text-white'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#E9292D]"
                  />
                )}
                <span className={active ? 'text-[#E9292D]' : 'text-zinc-400'}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderSidebarFooter = () =>
    currentUser ? (
      <div className="border-t border-zinc-800 px-4 py-4">
        <div className="flex items-start gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E9292D] font-mono text-xs font-bold text-white">
            {currentUser.fullName
              .split(' ')
              .map((n) => n[0])
              .slice(0, 2)
              .join('')}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white whitespace-normal leading-snug">
              {currentUser.fullName}
            </div>
            <div className="text-[11px] text-zinc-400 whitespace-normal leading-snug">
              {currentUser.designation} · {currentUser.departmentName}
            </div>
          </div>
        </div>
      </div>
    ) : null;

  return (
    <div className="flex min-h-screen items-stretch overflow-x-hidden bg-[#F4F5F7] text-[#09090B]">
      {/* Desktop Obsidian Left Rail (full document height — zero bottom gap) */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between self-stretch bg-[#18181B] text-white lg:flex">
        <div>
          <div className="p-4 pb-2">
            <DesktopBrandPill />
          </div>
          <nav className="space-y-6 px-3 py-4" aria-label="Primary navigation">
            {renderNavSection('Goals & Alignment', 'goals')}
            {renderNavSection('Reviews & Talent', 'reviews')}
          </nav>
        </div>
        {renderSidebarFooter()}
      </aside>

      {/* Mobile Slide-Over Obsidian Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col justify-between bg-[#18181B] text-white shadow-2xl">
            <div className="overflow-y-auto">
              <div className="flex items-center justify-between border-b border-zinc-800 p-4">
                <DesktopBrandPill />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="ml-2 rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="space-y-6 px-3 py-4" aria-label="Mobile navigation">
                {renderNavSection('Goals & Alignment', 'goals')}
                {renderNavSection('Reviews & Talent', 'reviews')}
              </nav>
            </div>
            {renderSidebarFooter()}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Unified Obsidian Top Bar (< 1024px) */}
        <div className="flex h-14 items-center justify-between gap-2 bg-[#18181B] px-3 text-white lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
            <MobileBrandLockup />
          </div>
          {currentUser && (
            <span className="shrink-0 whitespace-nowrap rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
              Role: {currentUser.role}
            </span>
          )}
        </div>

        {/* Desktop White Top Bar (>= 1024px) & Mobile Context Bar */}
        <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-2.5 border-b border-[#E4E4E7] bg-white px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span className="hidden font-display text-sm font-semibold text-[#09090B] lg:inline">
              {currentTabConfig?.label}
            </span>
            <span className="hidden text-zinc-300 lg:inline">/</span>

            <div className="flex min-w-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
              <CalendarRange className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <select
                aria-label="Active appraisal cycle"
                value={activeCycle?.id ?? ''}
                onChange={(e) => selectCycleId(e.target.value)}
                className="max-w-[190px] truncate bg-transparent text-xs font-semibold text-emerald-800 focus:outline-none sm:max-w-none"
              >
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fiscalYear} ({c.status})
                  </option>
                ))}
              </select>
            </div>

            {currentUser && (
              <span className="hidden items-center whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#B91C1C] lg:inline-flex">
                Role: {currentUser.role}
              </span>
            )}

            {isPreviewMode && (
              <span className="whitespace-nowrap rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#4338CA]">
                UI Preview Mode
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <NotificationCenter />
            {devUsers.length > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-[#E4E4E7] bg-[#F4F5F7] px-3 py-1.5">
                <span className="whitespace-nowrap text-[11px] font-semibold text-[#52525B]">
                  Switch User:
                </span>
                <select
                  aria-label="Active user switcher"
                  value={selectedUserId ?? ''}
                  onChange={(e) => switchDevUser(e.target.value)}
                  className="max-w-[180px] truncate bg-transparent text-xs font-semibold text-[#09090B] focus:outline-none sm:max-w-none"
                >
                  {devUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} ({u.role})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </header>

        {/* Mobile Quick Segmented Scroll Tabs */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-[#E4E4E7] bg-white px-4 py-2 lg:hidden">
          {visibleItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active ? 'bg-[#18181B] text-white' : 'bg-[#ECEEF2] text-[#52525B]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
