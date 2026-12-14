import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { Flex } from '@/components/ui/Layout';
import { AccessRequestStatus, UserRole } from '@/types/enums';
import { chooseOption } from '@/test/selectHelpers';

jest.mock('@/lib/api', () => ({
  api: {
    submitAccessRequest: jest.fn(),
  },
}));

// App gates on the gateway session first; these tests cover routing once signed in.
jest.mock('@/components/auth/PasswordLoginGate', () => ({
  PasswordLoginGate: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/context/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: jest.fn(),
}));
jest.mock('@/components/layout/NotificationCenter', () => ({
  NotificationCenter: () => null,
}));
jest.mock('@/pages/MyGoalsPage', () => ({ MyGoalsPage: () => <Flex data-testid="app-page">goals</Flex> }));
jest.mock('@/pages/TeamGoalsPage', () => ({ TeamGoalsPage: () => <Flex data-testid="app-page">team</Flex> }));
jest.mock('@/pages/AdminPortalPage', () => ({
  AdminPortalPage: () => <Flex data-testid="app-page">admin</Flex>,
}));
jest.mock('@/pages/SelfReviewPage', () => ({
  SelfReviewPage: () => <Flex data-testid="app-page">self-review</Flex>,
}));
jest.mock('@/pages/ManagerReviewsPage', () => ({
  ManagerReviewsPage: () => <Flex data-testid="app-page">manager-review</Flex>,
}));
jest.mock('@/pages/Feedback360Page', () => ({
  Feedback360Page: () => <Flex data-testid="app-page">feedback</Flex>,
}));
jest.mock('@/pages/CalibrationPage', () => ({
  CalibrationPage: () => <Flex data-testid="app-page">calibration</Flex>,
}));
jest.mock('@/pages/CompensationPage', () => ({
  CompensationPage: () => <Flex data-testid="app-page">compensation</Flex>,
}));
jest.mock('@/pages/GrowthPipPage', () => ({
  GrowthPipPage: () => <Flex data-testid="app-page">growth</Flex>,
}));
jest.mock('@/pages/AnalyticsPage', () => ({
  AnalyticsPage: () => <Flex data-testid="app-page">analytics</Flex>,
}));

describe('application navigation', () => {
  beforeEach(() => {
    window.location.hash = '';
  });

  it('shows the sign-in identity error instead of private content', () => {
    jest.mocked(useAuth).mockReturnValue({
      selectedUserId: null,
      currentUser: null,
      cycles: [],
      activeCycle: null,
      isLoading: false,
      authError: true,
      selectCycleId: jest.fn(),
    } as never);

    render(<App />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your Cloudflare Access email is not linked to an active employee profile.',
    );
    expect(screen.queryByTestId('app-page')).not.toBeInTheDocument();
  });

  it('shows self-service access request screen for Pending Cloudflare users and submits requests', async () => {
    const user = userEvent.setup();
    const refreshAccessStatus = jest.fn();
    jest.mocked(api.submitAccessRequest).mockResolvedValue({
      id: 'req-1',
      email: 'pending@andortech.com',
      fullName: 'Pending Person',
      requestedRole: UserRole.Employee,
      reason: 'Need access for Engineering Q1 goals',
      status: AccessRequestStatus.Pending,
      submittedAtUtc: '2026-12-11T10:00:00Z',
    });

    jest.mocked(useAuth).mockReturnValue({
      selectedUserId: null,
      currentUser: null,
      cycles: [],
      activeCycle: null,
      isLoading: false,
      authError: false,
      pendingAccess: {
        hasAccess: false,
        email: 'pending@andortech.com',
        fullName: 'Pending Person',
        currentRole: null,
        requests: [],
      },
      refreshAccessStatus,
      selectCycleId: jest.fn(),
    } as never);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <App />
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('access-request-view')).toBeInTheDocument();
    expect(screen.queryByTestId('app-page')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Team & Access Reason/i), 'Need access for Engineering Q1 goals');
    await user.click(screen.getByRole('button', { name: 'Submit Access Request' }));

    await waitFor(() =>
      expect(api.submitAccessRequest).toHaveBeenCalledWith({
        requestedRole: UserRole.Employee,
        reason: 'Need access for Engineering Q1 goals',
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Refresh Status' }));
    expect(refreshAccessStatus).toHaveBeenCalled();
  });

  it('routes each authorized navigation tab to its matching lazy page', async () => {
    const user = userEvent.setup();
    const selectCycleId = jest.fn();
    jest.mocked(useAuth).mockReturnValue({
      selectedUserId: 'admin-1',
      currentUser: {
        id: 'admin-1',
        fullName: 'Admin User',
        role: UserRole.Admin,
        designation: 'HR Director',
        departmentName: 'People',
      } as never,
      cycles: [
        { id: 'cycle-1', fiscalYear: 'FY 2025-26', status: 'Active' },
        { id: 'cycle-2', fiscalYear: 'FY 2026-27', status: 'Draft' },
      ] as never,
      activeCycle: { id: 'cycle-1', fiscalYear: 'FY 2025-26', status: 'Active' } as never,
      isLoading: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      selectCycleId,
    });

    render(<App />);
    expect(await screen.findByText('goals')).toBeInTheDocument();

    const routes: Array<[string, string]> = [
      ['Team Alignment', 'team'],
      ['People & Cycles', 'admin'],
      ['Self-Review', 'self-review'],
      ['Manager Reviews', 'manager-review'],
      ['360° Feedback', 'feedback'],
      ['Calibration & 9-Box', 'calibration'],
      ['Compensation & Promos', 'compensation'],
      ['Growth Plans (PIP)', 'growth'],
      ['People Analytics', 'analytics'],
      ['OKRs & Goals', 'goals'],
    ];
    for (const [label, expectedPage] of routes) {
      await user.click(screen.getAllByRole('button', { name: label })[0]);
      expect(await screen.findByText(expectedPage)).toBeInTheDocument();
    }

    await user.click(screen.getAllByRole('button', { name: 'Team Alignment' })[1]);
    expect(await screen.findByText('team')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(screen.getByRole('dialog', { name: 'Navigation menu' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Navigation menu' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    await user.click(screen.getByRole('button', { name: 'Close navigation menu' }));
    expect(screen.queryByRole('dialog', { name: 'Navigation menu' })).not.toBeInTheDocument();

    await chooseOption(user, screen.getByLabelText('Active appraisal cycle'), 'FY 2026-27 (Draft)');
    expect(selectCycleId).toHaveBeenCalledWith('cycle-2');
  }, 15000);
});

describe('tab persistence', () => {
  it('opens the tab named in the URL hash', async () => {
    window.location.hash = 'self-review';
    jest.mocked(useAuth).mockReturnValue({
      selectedUserId: 'employee-1',
      currentUser: { id: 'employee-1', fullName: 'Employee User', role: UserRole.Employee } as never,
      cycles: [],
      activeCycle: null,
      isLoading: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      selectCycleId: jest.fn(),
    });

    render(<App />);
    expect(await screen.findByText('self-review')).toBeInTheDocument();
    window.location.hash = '';
  });
});
