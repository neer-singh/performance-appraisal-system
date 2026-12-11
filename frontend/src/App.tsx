import { lazy, Suspense, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell, type NavTab } from './components/layout/AppShell';

const MyGoalsPage = lazy(() => import('./pages/MyGoalsPage').then((module) => ({ default: module.MyGoalsPage })));
const TeamGoalsPage = lazy(() => import('./pages/TeamGoalsPage').then((module) => ({ default: module.TeamGoalsPage })));
const AdminPortalPage = lazy(() => import('./pages/AdminPortalPage').then((module) => ({ default: module.AdminPortalPage })));
const SelfReviewPage = lazy(() => import('./pages/SelfReviewPage').then((module) => ({ default: module.SelfReviewPage })));
const ManagerReviewsPage = lazy(() => import('./pages/ManagerReviewsPage').then((module) => ({ default: module.ManagerReviewsPage })));
const Feedback360Page = lazy(() => import('./pages/Feedback360Page').then((module) => ({ default: module.Feedback360Page })));
const CalibrationPage = lazy(() => import('./pages/CalibrationPage').then((module) => ({ default: module.CalibrationPage })));
const CompensationPage = lazy(() => import('./pages/CompensationPage').then((module) => ({ default: module.CompensationPage })));
const GrowthPipPage = lazy(() => import('./pages/GrowthPipPage').then((module) => ({ default: module.GrowthPipPage })));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage').then((module) => ({ default: module.AnalyticsPage })));

function PageLoadingFallback() {
  return <div className="h-80 animate-pulse rounded-2xl bg-zinc-200/70" aria-label="Loading page" />;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: false,
    },
  },
});

const EMPLOYEE_ALLOWED_TABS: NavTab[] = ['okrs-goals', 'self-review', 'feedback-360'];
const MANAGER_DENIED_TABS: NavTab[] = ['people-cycles'];

function MainRouter() {
  const { currentUser, isPreviewMode } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('okrs-goals');
  const demoOnlyTabs: NavTab[] = [
    'self-review',
    'manager-reviews',
    'feedback-360',
    'calibration',
    'compensation',
    'growth-pip',
  ];

  useEffect(() => {
    const role = currentUser?.role;
    if (role === 'Employee' && !EMPLOYEE_ALLOWED_TABS.includes(activeTab)) {
      setActiveTab('okrs-goals');
    } else if (role === 'Manager' && MANAGER_DENIED_TABS.includes(activeTab)) {
      setActiveTab('team-alignment');
    }
  }, [currentUser?.role, activeTab]);

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      <Suspense fallback={<PageLoadingFallback />}>
        {!isPreviewMode && demoOnlyTabs.includes(activeTab) && (
          <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
            Demo workflow: actions on this screen are not persisted until the corresponding Phase 2–4 APIs are enabled.
          </div>
        )}
        {activeTab === 'okrs-goals' && <MyGoalsPage />}
        {activeTab === 'team-alignment' && <TeamGoalsPage />}
        {activeTab === 'people-cycles' && <AdminPortalPage />}
        {activeTab === 'self-review' && <SelfReviewPage />}
        {activeTab === 'manager-reviews' && <ManagerReviewsPage />}
        {activeTab === 'feedback-360' && <Feedback360Page />}
        {activeTab === 'calibration' && <CalibrationPage />}
        {activeTab === 'compensation' && <CompensationPage />}
        {activeTab === 'growth-pip' && <GrowthPipPage />}
        {activeTab === 'people-analytics' && <AnalyticsPage />}
      </Suspense>
    </AppShell>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MainRouter />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
