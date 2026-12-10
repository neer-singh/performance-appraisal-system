import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell, type NavTab } from './components/layout/AppShell';
import { MyGoalsPage } from './pages/MyGoalsPage';
import { TeamGoalsPage } from './pages/TeamGoalsPage';
import { HrOperationsPage } from './pages/HrOperationsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SsoLoginPage } from './pages/SsoLoginPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: false,
    },
  },
});

function MainRouter() {
  const { currentUser, showSsoGate, domainError, devUsers, enterDevMode, signOutSso } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('my-goals');

  useEffect(() => {
    const role = currentUser?.role;
    if (role === 'Employee' && activeTab !== 'my-goals') {
      setActiveTab('my-goals');
    } else if ((role === 'L1Manager' || role === 'L2Manager') && activeTab === 'hr-ops') {
      setActiveTab('team-goals');
    }
  }, [currentUser?.role, activeTab]);

  if (showSsoGate) {
    return (
      <SsoLoginPage
        domainError={domainError}
        onClearError={signOutSso}
        onUseDevMode={enterDevMode}
        devModeAvailable={devUsers.length > 0}
      />
    );
  }

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'my-goals' && <MyGoalsPage />}
      {activeTab === 'team-goals' && <TeamGoalsPage />}
      {activeTab === 'hr-ops' && <HrOperationsPage />}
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
