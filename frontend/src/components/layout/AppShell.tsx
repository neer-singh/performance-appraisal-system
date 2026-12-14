import { CycleStatus } from '@/types/enums';
import React, { useEffect, useState } from 'react';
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
      className={`pp-nav-item ${active ? 'pp-nav-item-active' : 'pp-nav-item-idle'}`}
      variant="ghost"
    >
      {active && <span aria-hidden="true" className="pp-nav-marker" />}
      <span className={active ? 'text-primary' : 'text-zinc-400'}>{item.icon}</span>
      <span>{item.label}</span>
    </Button>
  );
}

export function AppShell({ activeTab, onSelectTab, children }: AppShellProps) {
  const { currentUser, activeCycle, cycles, selectCycleId, authError, pendingAccess, refreshAccessStatus } =
    useAuth();
  const session = useSession();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Keep the selected tab visible in the scrolling phone tab strip.
  useEffect(() => {
    document.querySelector('[data-active-tab]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [activeTab]);
  const showRestrictedShell = authError || Boolean(pendingAccess);

  const role = currentUser?.role ?? UserRole.Employee;
  const isAdmin = role === UserRole.Admin;
  const canLead = isManagerOrAdmin(role);

  const navItems: NavItemConfig[] = [
    {
      id: NavTab.OkrsGoals,
      label: 'OKRs & Goals',
      section: 'goals',
      icon: <Target className="pp-icon-md" />,
      visible: true,
    },
    {
      id: NavTab.TeamAlignment,
      label: 'Team Alignment',
      section: 'goals',
      icon: <Users className="pp-icon-md" />,
      visible: canLead,
    },
    {
      id: NavTab.PeopleCycles,
      label: 'People & Cycles',
      section: 'goals',
      icon: <ShieldCheck className="pp-icon-md" />,
      visible: isAdmin,
    },
    {
      id: NavTab.SelfReview,
      label: 'Self-Review',
      section: 'reviews',
      icon: <ClipboardCheck className="pp-icon-md" />,
      visible: true,
    },
    {
      id: NavTab.ManagerReviews,
      label: 'Manager Reviews',
      section: 'reviews',
      icon: <CheckCircle2 className="pp-icon-md" />,
      visible: canLead,
    },
    {
      id: NavTab.Feedback360,
      label: '360° Feedback',
      section: 'reviews',
      icon: <HeartHandshake className="pp-icon-md" />,
      visible: true,
    },
    {
      id: NavTab.Calibration,
      label: 'Calibration & 9-Box',
      section: 'reviews',
      icon: <Grid2X2 className="pp-icon-md" />,
      visible: canLead,
    },
    {
      id: NavTab.Compensation,
      label: 'Compensation & Promos',
      section: 'reviews',
      icon: <Award className="pp-icon-md" />,
      visible: canLead,
    },
    {
      id: NavTab.GrowthPip,
      label: 'Growth Plans (PIP)',
      section: 'reviews',
      icon: <TrendingUp className="pp-icon-md" />,
      visible: true,
    },
    {
      id: NavTab.PeopleAnalytics,
      label: 'People Analytics',
      section: 'reviews',
      icon: <BarChart3 className="pp-icon-md" />,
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

  const handleSkipToContent = () => document.getElementById('main-content')?.focus();
  const handleCycleSelectionChange = (cycleId: string) => {
    selectCycleId(cycleId);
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
        <Flex className="pp-nav-heading">{title}</Flex>
        <Flex className="pp-nav-group" direction="col">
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
      <Flex className="pp-sidebar-footer">
        <Flex direction="row" className="pp-sidebar-user">
          <Flex className="pp-avatar">
            {currentUser.fullName
              .split(' ')
              .map((n) => n[0])
              .slice(0, 2)
              .join('')}
          </Flex>
          <Flex direction="col" className="min-w-0">
            <Flex className="pp-sidebar-user-name">{currentUser.fullName}</Flex>
            <Flex className="pp-sidebar-user-role">
              {currentUser.designation} · {currentUser.departmentName}
            </Flex>
          </Flex>
        </Flex>
      </Flex>
    ) : null;

  return (
    <Flex direction="row" className="pp-app-root">
      {/* Desktop Obsidian Left Rail (full document height — zero bottom gap) */}
      <aside className="pp-sidebar">
        <Flex direction="col">
          <Flex className="pp-sidebar-brand">
            <DesktopBrandPill />
          </Flex>
          <nav className="pp-sidebar-nav" aria-label="Primary navigation">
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
        className="pp-drawer-head"
      >
        <Flex direction="col" className="overflow-y-auto">
          <Flex direction="row" align="center" justify="between" className="pp-drawer-brand">
            <DesktopBrandPill />
            <Button
              type="button"
              onClick={handleCloseMobileMenu}
              aria-label="Close navigation menu"
              className="ml-2"
              size="icon"
              variant="inverse"
            >
              <X className="pp-icon-lg" />
            </Button>
          </Flex>
          <nav className="pp-sidebar-nav" aria-label="Mobile navigation">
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
      <Flex direction="col" className="pp-app-column">
        {/* Mobile Unified Obsidian Top Bar (< 1024px) */}
        <Flex align="center" justify="between" gap="2" className="pp-mobile-bar">
          <Flex direction="row" align="center" gap="2" className="min-w-0">
            <Button
              type="button"
              onClick={handleOpenMobileMenu}
              aria-label="Open navigation menu"
              size="icon"
              variant="inverse"
            >
              <Menu className="pp-icon-lg" />
            </Button>
            <MobileBrandLockup />
          </Flex>
          {currentUser && <span className="pp-mobile-role">Role: {currentUser.role}</span>}
        </Flex>

        {/* Desktop White Top Bar (>= 1024px) & Mobile Context Bar */}
        <header className="pp-app-header">
          <Flex direction="row" align="center" gap="2.5" className="pp-header-start">
            <span className="pp-header-title">
              {pendingAccess
                ? 'Workspace Access'
                : authError
                  ? 'Access Verification'
                  : currentTabConfig?.label}
            </span>
            {!showRestrictedShell && (
              <>
                <span className="pp-header-slash">/</span>

                <Flex direction="row" align="center" gap="1.5" className="pp-cycle-picker">
                  <CalendarRange className="pp-cycle-icon" />
                  <Select
                    aria-label="Active appraisal cycle"
                    size="sm"
                    tone="ghost"
                    value={activeCycle?.id ?? ''}
                    onValueChange={handleCycleSelectionChange}
                    options={cycles.map((c) => ({
                      value: c.id,
                      label: `${c.name ?? c.fiscalYear} (${c.status})`,
                    }))}
                    className="pp-cycle-select"
                    data-testid="cycle-select"
                  />
                </Flex>
              </>
            )}

            {currentUser && <span className="pp-chip-role">Role: {currentUser.role}</span>}

            {pendingAccess && <span className="pp-chip-pending">Role: Pending</span>}
          </Flex>

          <Flex align="center" gap="2">
            {!showRestrictedShell && <NotificationCenter />}
            {session && (
              <Flex direction="row" align="center" gap="2">
                <span className="pp-header-user">{session.user.fullName}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  data-testid="sign-out-button"
                >
                  <LogOut className="pp-icon-sm" aria-hidden="true" />
                  <span className="pp-sm-inline">Sign out</span>
                </Button>
              </Flex>
            )}
          </Flex>
        </header>

        <Button
          variant="secondary"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
          onClick={handleSkipToContent}
        >
          Skip to content
        </Button>
        <main id="main-content" tabIndex={-1} className="pp-app-main">
          {activeCycle?.status === CycleStatus.Closed && (
            <p role="status" className="pp-closed-banner">
              This cycle is closed and read-only. Growth plans can still be updated.
            </p>
          )}
          {authError ? (
            <section role="alert" className="pp-app-error">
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
