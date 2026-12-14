import { Flex } from '@/components/ui/Layout';
import { lazy, Suspense, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { PasswordLoginGate } from '@/components/auth/PasswordLoginGate';
import { resolveIdentityMode } from '@/lib/identityMode';
import { AppShell } from '@/components/layout/AppShell';
import { resolveTabForRole } from '@/lib/appraisalUtils';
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
  const value = window.location.hash.slice(1);
  return Object.values(NavTab).find((tab) => tab === value) ?? NavTab.OkrsGoals;
}

function MainRouter() {
  const { currentUser } = useAuth();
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

  const resolvedTab = resolveTabForRole(activeTab, currentUser?.role);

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
    <AppShell activeTab={resolvedTab} onSelectTab={handleSelectNavigationTab}>
      <Suspense fallback={<PageLoadingFallback />}>
        {resolvedTab === NavTab.OkrsGoals && <MyGoalsPage />}
        {resolvedTab === NavTab.TeamAlignment && <TeamGoalsPage />}
        {resolvedTab === NavTab.PeopleCycles && <AdminPortalPage />}
        {resolvedTab === NavTab.SelfReview && <SelfReviewPage />}
        {resolvedTab === NavTab.ManagerReviews && <ManagerReviewsPage />}
        {resolvedTab === NavTab.Feedback360 && <Feedback360Page />}
        {resolvedTab === NavTab.Calibration && <CalibrationPage />}
        {resolvedTab === NavTab.Compensation && <CompensationPage />}
        {resolvedTab === NavTab.GrowthPip && <GrowthPipPage />}
        {resolvedTab === NavTab.PeopleAnalytics && <AnalyticsPage />}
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
