import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import { App } from '@/App';
import { useAuth } from '@/context/AuthContext';
import { Flex } from '@/components/ui/Layout';
import { UserRole } from '@/types/enums';
import { chooseOption } from '@/test/selectHelpers';

jest.mock('@/lib/api', () => ({
  api: {},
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
jest.mock('@/pages/IdpPage', () => ({ IdpPage: () => <Flex data-testid="app-page">competency</Flex> }));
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
      selectCycleId,
    });

    render(<App />);
    expect(await screen.findByText('goals')).toBeInTheDocument();

    const routes: Array<[string, string]> = [
      ['Self-Appraisal', 'self-review'],
      ['Manager Reviews', 'manager-review'],
      ['360 Degree Feedback', 'feedback'],
      ['Competency Assessment', 'competency'],
      ['Rating & Calibration', 'calibration'],
      ['Increment & Promotion', 'compensation'],
      ['Performance Improvement Plan (PIP)', 'growth'],
      ['Human Resources (HR) Dashboard', 'analytics'],
      ['Admin', 'admin'],
      ['Goal Setting', 'goals'],
    ];
    for (const [label, expectedPage] of routes) {
      await user.click(screen.getAllByRole('button', { name: label })[0]);
      expect(await screen.findByText(expectedPage)).toBeInTheDocument();
    }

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
      selectCycleId: jest.fn(),
    });

    render(<App />);
    expect(await screen.findByText('self-review')).toBeInTheDocument();
    window.location.hash = '';
  });
});
