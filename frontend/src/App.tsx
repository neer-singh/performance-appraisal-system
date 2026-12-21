import { SectionTabs } from '@/components/layout/SectionTabs';
import { SectionTabsContext } from '@/components/ui/sectionTabsContext';
import { Flex } from '@/components/ui/Layout';
import React, { lazy, Suspense, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/context/AuthContext';
import { PasswordLoginGate } from '@/components/auth/PasswordLoginGate';
import { resolveIdentityMode } from '@/lib/identityMode';
import { AppShell } from '@/components/layout/AppShell';
import { permittedTabs, resolveTab } from '@/lib/permissions';
import { useFeatureStatus, usePermissions } from '@/context/usePermissions';
import { FeatureNotice } from '@/components/layout/FeatureNotice';
import { NavTab } from '@/types/enums';
import { hasUnsaved, setUnsaved } from '@/lib/unsaved';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

const MyGoalsPage = lazy(() =>
  import('@/pages/MyGoalsPage').then((module) => ({ default: module.MyGoalsPage })),
);
const TeamGoalsPage = lazy(() =>
  import('@/pages/TeamGoalsPage').then((module) => ({ default: module.TeamGoalsPage })),
);
const AdminPortalPage = lazy(() =>
  import('@/pages/AdminPortalPage').then((module) => ({ default: module.AdminPortalPage })),
);
const IdpPage = lazy(() => import('@/pages/IdpPage').then((module) => ({ default: module.IdpPage })));
const ReviewFormPage = lazy(() =>
  import('@/pages/ReviewFormPage').then((module) => ({ default: module.ReviewFormPage })),
);
const SelfReviewPage = lazy(() =>
  import('@/pages/SelfReviewPage').then((module) => ({ default: module.SelfReviewPage })),
);
const ManagerReviewsPage = lazy(() =>
  import('@/pages/ManagerReviewsPage').then((module) => ({ default: module.ManagerReviewsPage })),
);
const Feedback360Page = lazy(() =>
  import('@/pages/Feedback360Page').then((module) => ({ default: module.Feedback360Page })),
);
const CalibrationPage = lazy(() =>
  import('@/pages/CalibrationPage').then((module) => ({ default: module.CalibrationPage })),
);
const CompensationPage = lazy(() =>
  import('@/pages/CompensationPage').then((module) => ({ default: module.CompensationPage })),
);
const GrowthPipPage = lazy(() =>
  import('@/pages/GrowthPipPage').then((module) => ({ default: module.GrowthPipPage })),
);
const AnalyticsPage = lazy(() =>
  import('@/pages/AnalyticsPage').then((module) => ({ default: module.AnalyticsPage })),
);

const PAGES: Record<NavTab, React.LazyExoticComponent<() => React.JSX.Element | null>> = {
  [NavTab.OkrsGoals]: MyGoalsPage,
  [NavTab.TeamAlignment]: TeamGoalsPage,
  [NavTab.PeopleCycles]: AdminPortalPage,
  [NavTab.SelfReview]: SelfReviewPage,
  [NavTab.ReviewForm]: ReviewFormPage,
  [NavTab.TeamReviewForm]: ReviewFormPage,
  [NavTab.Idp]: IdpPage,
  [NavTab.ManagerReviews]: ManagerReviewsPage,
  [NavTab.Feedback360]: Feedback360Page,
  [NavTab.Calibration]: CalibrationPage,
  [NavTab.Compensation]: CompensationPage,
  [NavTab.GrowthPip]: GrowthPipPage,
  [NavTab.PeopleAnalytics]: AnalyticsPage,
};

function PageLoadingFallback() {
  return <Flex className="animate-pulse pp-loading-block" aria-label="Loading page" />;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function readTabFromHash(): NavTab {
  const raw = window.location.hash.slice(1);
  // Skills moved into Competency Assessment; old links still land there.
  const value = raw === 'my-skills' ? NavTab.Idp : raw;
  return Object.values(NavTab).find((tab) => tab === value) ?? NavTab.OkrsGoals;
}

function MainRouter() {
  // The tab lives in the URL hash so refresh, back/forward and shared links keep the same screen.
  const [activeTab, setActiveTab] = useState<NavTab>(readTabFromHash);

  const [leavingTo, setLeavingTo] = useState<NavTab | null>(null);

  useEffect(() => {
    const handleHashChange = () => {
      const next = readTabFromHash();
      if (!hasUnsaved()) {
        setActiveTab(next);
        return;
      }
      setActiveTab((current) => {
        if (next !== current) {
          setLeavingTo(next);
          window.history.replaceState(null, '', `#${current}`);
        }
        return current;
      });
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const { can, isLoading: permissionsLoading } = usePermissions();
  const featureStatus = useFeatureStatus();
  // Routes exist only for pages the user may open; anything else in the URL falls back to the first one.
  const routes = permissionsLoading ? [] : permittedTabs(can);
  const resolvedTab = permissionsLoading ? activeTab : resolveTab(activeTab, can);
  const status = resolvedTab ? featureStatus(resolvedTab) : 'Working';
  const Page =
    resolvedTab && routes.includes(resolvedTab) && status === 'Working' ? PAGES[resolvedTab] : null;

  useEffect(() => {
    if (permissionsLoading || !resolvedTab || resolvedTab === activeTab) return;
    window.history.replaceState(null, '', `#${resolvedTab}`);
  }, [permissionsLoading, resolvedTab, activeTab]);

  const goToTab = (tab: NavTab) => {
    setActiveTab(tab);
    window.location.hash = tab;
  };
  const handleSelectNavigationTab = (tab: NavTab) => {
    if (hasUnsaved() && tab !== resolvedTab) setLeavingTo(tab);
    else goToTab(tab);
  };
  const handleStay = () => setLeavingTo(null);
  const handleDiscard = () => {
    setUnsaved(false);
    if (leavingTo) goToTab(leavingTo);
    setLeavingTo(null);
  };

  return (
    <AppShell activeTab={resolvedTab ?? activeTab} onSelectTab={handleSelectNavigationTab}>
      <Suspense fallback={<PageLoadingFallback />}>
        {permissionsLoading && <PageLoadingFallback />}
        {status !== 'Working' && <FeatureNotice status={status} />}
        {!permissionsLoading && routes.length === 0 && <FeatureNotice status="NoAccess" />}
        {Page && resolvedTab && (
          <SectionTabsContext.Provider
            value={<SectionTabs active={resolvedTab} can={can} onSelect={handleSelectNavigationTab} />}
          >
            <Page key={resolvedTab} />
          </SectionTabsContext.Provider>
        )}
      </Suspense>
      <Modal
        open={Boolean(leavingTo)}
        onClose={handleStay}
        title="Leave without saving?"
        description="Your changes on this screen will be lost."
      >
        <Flex direction="row" justify="end" gap="2">
          <Button type="button" variant="secondary" onClick={handleStay}>
            Stay
          </Button>
          <Button type="button" onClick={handleDiscard}>
            Discard changes
          </Button>
        </Flex>
      </Modal>
    </AppShell>
  );
}

export function App() {
  if (resolveIdentityMode() === 'password') {
    // Username/password sign-in: the gateway session identifies the user, exactly like Cloudflare Access.
    return (
      <QueryClientProvider client={queryClient}>
        <PasswordLoginGate>
          <AuthProvider>
            <MainRouter />
          </AuthProvider>
        </PasswordLoginGate>
      </QueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MainRouter />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
