import { lazy, Suspense, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell, type NavTab } from './components/layout/AppShell';

const MyGoalsPage = lazy(() =>
  import('./pages/MyGoalsPage').then((module) => ({ default: module.MyGoalsPage })),
);
const TeamGoalsPage = lazy(() =>
  import('./pages/TeamGoalsPage').then((module) => ({ default: module.TeamGoalsPage })),
);
const AdminPortalPage = lazy(() =>
  import('./pages/AdminPortalPage').then((module) => ({ default: module.AdminPortalPage })),
);
const SelfReviewPage = lazy(() =>
  import('./pages/SelfReviewPage').then((module) => ({ default: module.SelfReviewPage })),
);
const ManagerReviewsPage = lazy(() =>
  import('./pages/ManagerReviewsPage').then((module) => ({ default: module.ManagerReviewsPage })),
);
const Feedback360Page = lazy(() =>
  import('./pages/Feedback360Page').then((module) => ({ default: module.Feedback360Page })),
);
const CalibrationPage = lazy(() =>
  import('./pages/CalibrationPage').then((module) => ({ default: module.CalibrationPage })),
);
const CompensationPage = lazy(() =>
  import('./pages/CompensationPage').then((module) => ({ default: module.CompensationPage })),
);
const GrowthPipPage = lazy(() =>
  import('./pages/GrowthPipPage').then((module) => ({ default: module.GrowthPipPage })),
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((module) => ({ default: module.AnalyticsPage })),
);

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

const EMPLOYEE_ALLOWED_TABS: NavTab[] = ['okrs-goals', 'self-review', 'feedback-360', 'growth-pip'];
const MANAGER_DENIED_TABS: NavTab[] = ['people-cycles'];

function MainRouter() {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('okrs-goals');

  const role = currentUser?.role;
  const resolvedTab: NavTab =
    role === 'Employee' && !EMPLOYEE_ALLOWED_TABS.includes(activeTab)
      ? 'okrs-goals'
      : role === 'Manager' && MANAGER_DENIED_TABS.includes(activeTab)
        ? 'team-alignment'
        : activeTab;

  return (
    <AppShell activeTab={resolvedTab} onSelectTab={setActiveTab}>
      <Suspense fallback={<PageLoadingFallback />}>
        {resolvedTab === 'okrs-goals' && <MyGoalsPage />}
        {resolvedTab === 'team-alignment' && <TeamGoalsPage />}
        {resolvedTab === 'people-cycles' && <AdminPortalPage />}
        {resolvedTab === 'self-review' && <SelfReviewPage />}
        {resolvedTab === 'manager-reviews' && <ManagerReviewsPage />}
        {resolvedTab === 'feedback-360' && <Feedback360Page />}
        {resolvedTab === 'calibration' && <CalibrationPage />}
        {resolvedTab === 'compensation' && <CompensationPage />}
        {resolvedTab === 'growth-pip' && <GrowthPipPage />}
        {resolvedTab === 'people-analytics' && <AnalyticsPage />}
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
