import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { CalibrationPage } from '@/pages/CalibrationPage';
import { CompensationPage } from '@/pages/CompensationPage';
import { Feedback360Page } from '@/pages/Feedback360Page';
import { ManagerReviewsPage } from '@/pages/ManagerReviewsPage';
import { MyGoalsPage } from '@/pages/MyGoalsPage';
import { SelfReviewPage } from '@/pages/SelfReviewPage';
import { TeamGoalsPage } from '@/pages/TeamGoalsPage';
import { AppraisalReviewStatus, CycleStatus, GoalStatus, UserRole } from '@/types/enums';

jest.mock('@/context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('@/components/charts/EChartBox', () => ({ EChartBox: () => <span /> }));

const goals = {
  id: 'plan',
  status: GoalStatus.Draft,
  totalWeightage: 100,
  reviews: [],
  kras: [
    {
      id: 'k',
      title: 'Quality',
      description: 'Fewer defects',
      weightage: 100,
      sortOrder: 1,
      kpis: [{ id: 'p', metricName: 'Defects', targetValue: '2', unit: 'max', measurementMethod: 'Jira' }],
    },
  ],
};

const teamRow = {
  employeeId: 'e1',
  fullName: 'Asha',
  designation: 'Engineer',
  departmentName: 'Platform',
  role: UserRole.Employee,
  l1ManagerId: 'me',
  relationship: 'Direct Report (L1)',
  status: GoalStatus.Submitted,
  kraCount: 1,
  totalWeightage: 100,
};

const review = (status: AppraisalReviewStatus) => ({
  status,
  selfRatings: [],
  managerKraRatings: [],
  competencyRatings: [],
  kraWeightPercent: 70,
  competencyWeightPercent: 30,
});

function mockApi() {
  jest.spyOn(api, 'getMyGoals').mockResolvedValue(goals as never);
  jest.spyOn(api, 'getTeamGoals').mockResolvedValue([teamRow] as never);
  jest.spyOn(api, 'getEmployeeGoals').mockResolvedValue({ ...goals, status: GoalStatus.Submitted } as never);
  jest.spyOn(api, 'getMyAppraisalReview').mockResolvedValue(review(AppraisalReviewStatus.SelfDraft) as never);
  jest
    .spyOn(api, 'getEmployeeAppraisalReview')
    .mockResolvedValue(review(AppraisalReviewStatus.L2Submitted) as never);
  jest.spyOn(api, 'getCompetencyFrameworks').mockResolvedValue([] as never);
  jest.spyOn(api, 'getCalibrationSessions').mockResolvedValue([] as never);
  jest.spyOn(api, 'getCycleCompensation').mockResolvedValue([
    {
      id: 'comp',
      employeeId: 'e1',
      incrementPercent: 5,
      reason: 'Strong year',
      status: 'PendingAdmin',
      recommendedById: 'other',
    },
  ] as never);
  jest
    .spyOn(api, 'getMyFeedbackTasks')
    .mockResolvedValue([{ id: 't', employeeName: 'Asha', submittedAtUtc: null }] as never);
}

function show(status: CycleStatus, ui: React.ReactElement) {
  jest.mocked(useAuth).mockReturnValue({
    selectedUserId: 'me',
    currentUser: { id: 'me', fullName: 'Me', role: UserRole.Admin },
    activeCycle: { id: 'c1', name: 'Annual', fiscalYear: 'FY 2026-27', status },
  } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('closed cycle', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ['goals', MyGoalsPage, /Submit for Approval/],
    ['self review', SelfReviewPage, /Submit Self-Review/],
    ['manager reviews', ManagerReviewsPage, /Submit (Senior )?Manager Review/],
    ['calibration', CalibrationPage, /New Calibration Session/],
    ['compensation', CompensationPage, /^Approve$/],
    ['feedback', Feedback360Page, /Submit Feedback/],
  ])('offers the %s action while active and hides it once closed', async (name, Page, action) => {
    mockApi();
    if (name === 'self review') {
      jest.spyOn(api, 'getMyGoals').mockResolvedValue({ ...goals, status: GoalStatus.Approved } as never);
    }
    if (name === 'manager reviews') {
      jest
        .spyOn(api, 'getEmployeeAppraisalReview')
        .mockResolvedValue(review(AppraisalReviewStatus.SelfSubmitted) as never);
    }
    const open = show(CycleStatus.Active, <Page />);
    expect(await screen.findByRole('button', { name: action })).toBeInTheDocument();
    open.unmount();

    show(CycleStatus.Closed, <Page />);
    // wait for the data to arrive, so a missing button is not just a screen still loading
    if (name === 'goals') await screen.findByDisplayValue('Quality');
    else await screen.findAllByText(/Quality|Asha|Calibration/);
    expect(screen.queryByRole('button', { name: action })).not.toBeInTheDocument();
  });

  it('lets a manager read a submitted plan but not decide on it', async () => {
    mockApi();
    const user = userEvent.setup();
    show(CycleStatus.Closed, <TeamGoalsPage />);
    await user.click((await screen.findAllByRole('button', { name: /^(Review|View)$/ }))[0]);
    expect((await screen.findAllByText(/Quality/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Approve All/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Request Changes/ })).not.toBeInTheDocument();
  });
});
