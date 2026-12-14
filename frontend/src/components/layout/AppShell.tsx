import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Grid2X2,
  HeartHandshake,
  LogOut,
  Menu,
  ShieldCheck,
  Target,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSession } from '@/components/auth/sessionContext';
import { isManagerOrAdmin } from '@/lib/appraisalUtils';
import { NavTab, UserRole } from '@/types/enums';
import { DesktopBrandPill, MobileBrandLockup } from '@/components/ui/BrandLockup';
import { Flex } from '@/components/ui/Layout';
import { AccessRequestView } from '@/components/layout/AccessRequestView';
import { NotificationCenter } from '@/components/layout/NotificationCenter';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Sheet } from '@/components/ui/Drawer';

export { NavTab };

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

function SidebarNavButton({
  item,
  active,
  onSelect,
}: {
  item: NavItemConfig;
  active: boolean;
  onSelect: (tab: NavTab) => void;
}) {
  const handleSelectNavigationItem = () => {
    onSelect(item.id);
  };

  return (
    <Button
      type="button"
      onClick={handleSelectNavigationItem}
      className={`relative flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium transition-colors ${
        active
          ? 'bg-sidebar-hover text-white hover:bg-sidebar-hover hover:text-white'
          : 'text-zinc-300 hover:bg-sidebar-hover/60 hover:text-white'
      }`}
      variant="ghost"
    >
      {active && (
        <span
          aria-hidden="true"
          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-primary"
        />
      )}
      <span className={active ? 'text-primary' : 'text-zinc-400'}>{item.icon}</span>
      <span>{item.label}</span>
    </Button>
  );
}

function MobileQuickTabButton({
  item,
  active,
  onSelect,
}: {
  item: NavItemConfig;
  active: boolean;
  onSelect: (tab: NavTab) => void;
}) {
  const handleSelectQuickTab = () => {
    onSelect(item.id);
  };

  return (
    <Button
      type="button"
      onClick={handleSelectQuickTab}
      className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
        active ? 'bg-sidebar text-white' : 'bg-accent text-muted-foreground'
      }`}
      variant="ghost"
    >
      {item.label}
    </Button>
  );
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
    authError,
    pendingAccess,
    refreshAccessStatus,
  } = useAuth();
  const session = useSession();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const showRestrictedShell = authError || Boolean(pendingAccess);

  const role = currentUser?.role ?? UserRole.Employee;
  const isAdmin = role === UserRole.Admin;
  const canLead = isManagerOrAdmin(role);

  const navItems: NavItemConfig[] = [
    {
      id: NavTab.OkrsGoals,
      label: 'OKRs & Goals',
      section: 'goals',
      icon: <Target className="h-4 w-4 shrink-0" />,
      visible: true,
    },
    {
      id: NavTab.TeamAlignment,
      label: 'Team Alignment',
      section: 'goals',
      icon: <Users className="h-4 w-4 shrink-0" />,
      visible: canLead,
    },
    {
      id: NavTab.PeopleCycles,
      label: 'People & Cycles',
      section: 'goals',
      icon: <ShieldCheck className="h-4 w-4 shrink-0" />,
      visible: isAdmin,
    },
    {
      id: NavTab.SelfReview,
      label: 'Self-Review',
      section: 'reviews',
      icon: <ClipboardCheck className="h-4 w-4 shrink-0" />,
      visible: true,
    },
    {
      id: NavTab.ManagerReviews,
      label: 'Manager Reviews',
      section: 'reviews',
      icon: <CheckCircle2 className="h-4 w-4 shrink-0" />,
      visible: canLead,
    },
    {
      id: NavTab.Feedback360,
      label: '360° Feedback',
      section: 'reviews',
      icon: <HeartHandshake className="h-4 w-4 shrink-0" />,
      visible: true,
    },
    {
      id: NavTab.Calibration,
      label: 'Calibration & 9-Box',
      section: 'reviews',
      icon: <Grid2X2 className="h-4 w-4 shrink-0" />,
      visible: canLead,
    },
    {
      id: NavTab.Compensation,
      label: 'Compensation & Promos',
      section: 'reviews',
      icon: <Award className="h-4 w-4 shrink-0" />,
      visible: canLead,
    },
    {
      id: NavTab.GrowthPip,
      label: 'Growth Plans (PIP)',
      section: 'reviews',
      icon: <TrendingUp className="h-4 w-4 shrink-0" />,
      visible: true,
    },
    {
      id: NavTab.PeopleAnalytics,
      label: 'People Analytics',
      section: 'reviews',
      icon: <BarChart3 className="h-4 w-4 shrink-0" />,
      visible: canLead,
    },
  ];

  const visibleItems = navItems.filter((i) => i.visible);
  const currentTabConfig = visibleItems.find((i) => i.id === activeTab) ?? visibleItems[0];

  const handleSelectNavigationTab = (tab: NavTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  const handleOpenMobileMenu = () => {
    setMobileMenuOpen(true);
  };

  const handleCloseMobileMenu = () => {
    setMobileMenuOpen(false);
  };

  const handleCycleSelectionChange = (cycleId: string) => {
    selectCycleId(cycleId);
  };

  const handleUserSwitcherChange = (userId: string) => {
    switchDevUser(userId);
  };

  const handleSignOut = () => {
    void session?.signOut();
  };

  const handleRefreshAccessStatus = () => {
    refreshAccessStatus();
  };

  const renderNavSection = (title: string, sectionKey: 'goals' | 'reviews') => {
    const items = visibleItems.filter((i) => i.section === sectionKey);
    if (items.length === 0) return null;
    return (
      <Flex direction="col">
        <Flex className="px-3 text-[10px] font-semibold tracking-[0.12em] text-zinc-400 uppercase">
          {title}
        </Flex>
        <Flex className="mt-2 gap-1" direction="col">
          {items.map((item) => (
            <SidebarNavButton
              key={item.id}
              item={item}
              active={activeTab === item.id}
              onSelect={handleSelectNavigationTab}
            />
          ))}
        </Flex>
      </Flex>
    );
  };

  const renderSidebarFooter = () =>
    currentUser ? (
      <Flex className="border-t border-zinc-800 px-4 py-4">
        <Flex direction="row" className="flex items-start gap-2.5">
          <Flex className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-xs font-bold text-white">
            {currentUser.fullName
              .split(' ')
              .map((n) => n[0])
              .slice(0, 2)
              .join('')}
          </Flex>
          <Flex direction="col" className="min-w-0">
            <Flex className="text-xs font-semibold text-white whitespace-normal leading-snug">
              {currentUser.fullName}
            </Flex>
            <Flex className="text-[11px] text-zinc-400 whitespace-normal leading-snug">
              {currentUser.designation} · {currentUser.departmentName}
            </Flex>
          </Flex>
        </Flex>
      </Flex>
    ) : null;

  return (
    <Flex
      direction="row"
      className="flex min-h-screen items-stretch overflow-x-hidden bg-muted text-foreground"
    >
      {/* Desktop Obsidian Left Rail (full document height — zero bottom gap) */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between self-stretch bg-sidebar text-white lg:flex">
        <Flex direction="col">
          <Flex className="p-4 pb-2">
            <DesktopBrandPill />
          </Flex>
          <nav className="space-y-6 px-3 py-4" aria-label="Primary navigation">
            {!showRestrictedShell && (
              <>
                {renderNavSection('Goals & Alignment', 'goals')}
                {renderNavSection('Reviews & Talent', 'reviews')}
              </>
            )}
          </nav>
        </Flex>
        {renderSidebarFooter()}
      </aside>

      {/* Mobile Slide-Over Obsidian Drawer */}
      <Sheet
        open={mobileMenuOpen}
        onClose={handleCloseMobileMenu}
        title="Navigation menu"
        hideTitle
        side="left"
        tone="sidebar"
        className="justify-between lg:hidden"
      >
        <Flex direction="col" className="overflow-y-auto">
          <Flex
            direction="row"
            align="center"
            justify="between"
            className="border-b border-sidebar-hover p-4"
          >
            <DesktopBrandPill />
            <Button
              type="button"
              onClick={handleCloseMobileMenu}
              aria-label="Close navigation menu"
              className="ml-2"
              size="icon"
              variant="inverse"
            >
              <X className="h-5 w-5" />
            </Button>
          </Flex>
          <nav className="space-y-6 px-3 py-4" aria-label="Mobile navigation">
            {!showRestrictedShell && (
              <>
                {renderNavSection('Goals & Alignment', 'goals')}
                {renderNavSection('Reviews & Talent', 'reviews')}
              </>
            )}
          </nav>
        </Flex>
        {renderSidebarFooter()}
      </Sheet>

      {/* Main Content Shell */}
      <Flex direction="col" className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Unified Obsidian Top Bar (< 1024px) */}
        <Flex align="center" justify="between" gap="2" className="h-14 bg-sidebar px-3 text-white lg:hidden">
          <Flex direction="row" align="center" gap="2" className="min-w-0">
            <Button
              type="button"
              onClick={handleOpenMobileMenu}
              aria-label="Open navigation menu"
              size="icon"
              variant="inverse"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <MobileBrandLockup />
          </Flex>
          {currentUser && (
            <span className="shrink-0 whitespace-nowrap rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
              Role: {currentUser.role}
            </span>
          )}
        </Flex>

        {/* Desktop White Top Bar (>= 1024px) & Mobile Context Bar */}
        <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-2.5 border-b border-border bg-white px-4 py-2.5 sm:px-6">
          <Flex direction="row" align="center" wrap="wrap" gap="2.5" className="min-w-0">
            <span className="hidden font-display text-sm font-semibold text-foreground lg:inline">
              {pendingAccess
                ? 'Workspace Access'
                : authError
                  ? 'Access Verification'
                  : currentTabConfig?.label}
            </span>
            {!showRestrictedShell && (
              <>
                <span className="hidden text-zinc-300 lg:inline">/</span>

                <Flex
                  direction="row"
                  align="center"
                  gap="1.5"
                  className="min-w-0 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800"
                >
                  <CalendarRange className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <Select
                    aria-label="Active appraisal cycle"
                    size="sm"
                    tone="ghost"
                    value={activeCycle?.id ?? ''}
                    onValueChange={handleCycleSelectionChange}
                    options={cycles.map((c) => ({ value: c.id, label: `${c.fiscalYear} (${c.status})` }))}
                    className="max-w-[190px] text-emerald-800 sm:max-w-none"
                    data-testid="cycle-select"
                  />
                </Flex>
              </>
            )}

            {currentUser && (
              <span className="hidden items-center whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-primary-strong lg:inline-flex">
                Role: {currentUser.role}
              </span>
            )}

            {pendingAccess && (
              <span className="items-center whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-800 inline-flex">
                Role: Pending
              </span>
            )}

            {isPreviewMode && (
              <span className="whitespace-nowrap rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-secondary">
                UI Preview Mode
              </span>
            )}
          </Flex>

          <Flex align="center" gap="2">
            {!showRestrictedShell && <NotificationCenter />}
            {session && (
              <Flex direction="row" align="center" gap="2">
                <span className="hidden whitespace-nowrap text-xs font-medium text-muted-foreground sm:inline">
                  {session.user.fullName}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  data-testid="sign-out-button"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign out</span>
                </Button>
              </Flex>
            )}
            {devUsers.length > 0 && (
              <Flex
                direction="row"
                align="center"
                gap="2"
                className="rounded-xl border border-border bg-muted px-3 py-1.5"
              >
                <span className="whitespace-nowrap text-[11px] font-semibold text-muted-foreground">
                  Switch User:
                </span>
                <Select
                  aria-label="Active user switcher"
                  size="sm"
                  tone="ghost"
                  value={selectedUserId ?? ''}
                  onValueChange={handleUserSwitcherChange}
                  options={devUsers.map((u) => ({ value: u.id, label: `${u.fullName} (${u.role})` }))}
                  className="max-w-[180px] sm:max-w-none"
                  data-testid="user-switcher-select"
                />
              </Flex>
            )}
          </Flex>
        </header>

        {/* Mobile Quick Segmented Scroll Tabs */}
        {!showRestrictedShell && (
          <Flex gap="1.5" className="overflow-x-auto border-b border-border bg-white px-4 py-2 lg:hidden">
            {visibleItems.map((item) => (
              <MobileQuickTabButton
                key={item.id}
                item={item}
                active={activeTab === item.id}
                onSelect={handleSelectNavigationTab}
              />
            ))}
          </Flex>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
          {authError ? (
            <section
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900"
            >
              {session
                ? 'Your account is not linked to an active employee profile. Contact the administrator.'
                : 'Your Cloudflare Access email is not linked to an active employee profile. Contact the administrator to have your email assigned.'}
            </section>
          ) : pendingAccess ? (
            <AccessRequestView status={pendingAccess} onRefreshStatus={handleRefreshAccessStatus} />
          ) : (
            children
          )}
        </main>
      </Flex>
    </Flex>
  );
}
