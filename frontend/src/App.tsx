import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell, type NavTab } from './components/layout/AppShell';
import { MyGoalsPage } from './pages/MyGoalsPage';
import { TeamGoalsPage } from './pages/TeamGoalsPage';
import { AdminPortalPage } from './pages/AdminPortalPage';
import { AnalyticsPage } from './pages/AnalyticsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: false,
    },
  },
});

function MainRouter() {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('my-goals');

  useEffect(() => {
    const role = currentUser?.role;
    if (role === 'Employee' && activeTab !== 'my-goals') {
      setActiveTab('my-goals');
    } else if (role === 'Manager' && activeTab === 'admin-portal') {
      setActiveTab('team-goals');
    }
  }, [currentUser?.role, activeTab]);

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'my-goals' && <MyGoalsPage />}
      {activeTab === 'team-goals' && <TeamGoalsPage />}
      {activeTab === 'admin-portal' && <AdminPortalPage />}
      {activeTab === 'analytics' && <AnalyticsPage />}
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
