import { chooseOption } from '@/test/selectHelpers';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { Flex } from '@/components/ui/Layout';
import { AccessRequestView } from '@/components/layout/AccessRequestView';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { Feedback360Page } from '@/pages/Feedback360Page';
import { TeamGoalsPage } from '@/pages/TeamGoalsPage';
import { CalibrationPage } from '@/pages/CalibrationPage';
import { CompensationPage } from '@/pages/CompensationPage';
import { GrowthPipPage } from '@/pages/GrowthPipPage';
import { ManagerReviewsPage } from '@/pages/ManagerReviewsPage';
import { SelfReviewPage } from '@/pages/SelfReviewPage';
import { MyGoalsPage } from '@/pages/MyGoalsPage';
import { GoalStatus, UserRole } from '@/types/enums';

jest.mock('@/context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('@/components/charts/EChartBox', () => ({
  EChartBox: () => <Flex data-testid="chart" />,
}));

const handleRefresh = jest.fn();

function renderAs(role: UserRole, ui: React.ReactElement) {
  jest.mocked(useAuth).mockReturnValue({
    currentUser: { id: 'me', fullName: 'Me', role },
    activeCycle: { id: 'c1', fiscalYear: 'FY 2026-27' },
  } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const person = (id: string, fullName: string) => ({
  id,
  fullName,
  designation: 'Engineer',
  departmentName: 'Platform',
});

const row = {
  employeeId: 'e1',
  fullName: 'Asha',
  designation: 'Engineer',
  departmentName: 'Platform',
  role: UserRole.Manager,
  relationship: 'Skip-Level (L2+)',
  l1ManagerName: 'Ravi',
  kraCount: 1,
  totalWeightage: 100,
  status: GoalStatus.Submitted,
};

const people = (score: number | null) => ({
  ratingDistribution: { sampleSize: 1, bands: [{ rating: 3, actualPct: 100, guidelinePct: 40 }] },
  managerCalibration: {
    eligibleManagerCount: 1,
    managerCount: 2,
    minimumEmployeesPerManager: 3,
    actorLeniencyZScore: score,
    actorSeverityZScore: score,
  },
  pipCompletion: { completionPct: 0, completedCount: 0, planCount: 0 },
  compensationBudget: {
    reservedIncrementPercentPoints: 0,
    approvedIncrementPercentPoints: 0,
    pendingIncrementPercentPoints: 0,
    utilizationPct: score,
  },
});

const goals = {
  completionRatePct: 50,
  approvedOrLockedCount: 1,
  totalEmployees: 2,
  avgKrasPerEmployee: 2,
  statusFunnel: [{ status: 'Draft', count: 1 }],
  departmentProgress: [{ departmentName: 'Platform', approvedOrLocked: 1, submittedOrApproved: 1, total: 2 }],
};

describe('screen states', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows results to a manager and load or submit failures', async () => {
    jest.spyOn(api, 'getMyFeedbackTasks').mockResolvedValue([
      { id: 'r1', employeeName: 'Asha', note: 'Delivery', submittedAtUtc: null },
      { id: 'r2', employeeName: 'Ravi', submittedAtUtc: '2026-12-01T00:00:00Z' },
    ] as never);
    jest.spyOn(api, 'submitFeedback').mockRejectedValue(new Error('submit failed'));
    jest.spyOn(api, 'getDirectory').mockResolvedValue([person('e1', 'Rakesh')]);
    jest.spyOn(api, 'getFeedbackResults').mockResolvedValue([
      {
        id: 'a',
        providerId: 'p1',
        providerName: 'Niraj',
        requestedByName: 'Me',
        score: 4,
        comment: 'Solid',
        submittedAtUtc: '2026-12-01',
      },
      { id: 'b', providerId: 'p2', providerName: 'Reshma', requestedByName: 'Me', submittedAtUtc: null },
    ] as never);
    const user = userEvent.setup();
    renderAs(UserRole.Admin, <Feedback360Page />);

    await user.type(await screen.findByLabelText('Feedback comment for Asha'), 'Helpful');
    await chooseOption(user, screen.getByLabelText('Rating for Asha'), '3 / 5');
    await user.click(screen.getByRole('button', { name: 'Submit Feedback' }));
    expect(await screen.findByText(/submit failed/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText('About whom'), 'Rak');
    await user.click(await screen.findByRole('button', { name: /Rakesh\s*Engineer/ }));
    expect(await screen.findByText('4 / 5')).toBeInTheDocument();
    expect(screen.getByText('Waiting')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove Rakesh' }));
    expect(screen.queryByText('Waiting')).not.toBeInTheDocument();
  });

  it('reports failed task loading and failed searches', async () => {
    jest.spyOn(api, 'getMyFeedbackTasks').mockRejectedValue(new Error('down'));
    jest.spyOn(api, 'getDirectory').mockRejectedValue(new Error('down'));
    const user = userEvent.setup();
    renderAs(UserRole.Manager, <Feedback360Page />);

    expect(await screen.findByText('Unable to load feedback requests.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('About whom'), 'x');
    expect(await screen.findByText('Search failed. Try again.')).toBeInTheDocument();
  });

  it('keeps analytics away from employees', async () => {
    renderAs(UserRole.Employee, <AnalyticsPage />);
    expect(await screen.findByText(/available to managers and HR only/)).toBeInTheDocument();
  });

  it('explains an analytics outage', async () => {
    jest.spyOn(api, 'getGoalsAnalytics').mockRejectedValue(new Error('down'));
    jest.spyOn(api, 'getPeopleAnalytics').mockRejectedValue(new Error('down'));
    renderAs(UserRole.Manager, <AnalyticsPage />);
    expect(await screen.findByText(/Unable to load analytics right now/)).toBeInTheDocument();
  });

  it.each([
    [UserRole.Admin, null, 'Suppressed / unavailable'],
    [UserRole.Manager, 1.5, '1.500'],
  ])('shows calibration scores for %s', async (role, score, shown) => {
    jest.spyOn(api, 'getGoalsAnalytics').mockResolvedValue(goals as never);
    jest.spyOn(api, 'getPeopleAnalytics').mockResolvedValue(people(score) as never);
    renderAs(role, <AnalyticsPage />);
    expect((await screen.findAllByText(shown)).length).toBe(2);
  });

  it('lets a manager send a goal plan back with a reason and shows a failed approval', async () => {
    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([row] as never);
    jest.spyOn(api, 'getEmployeeGoals').mockResolvedValue({
      status: GoalStatus.Submitted,
      totalWeightage: 100,
      kras: [
        {
          id: 'k',
          title: 'Quality',
          description: 'Fewer defects',
          weightage: 100,
          kpis: [{ id: 'p', metricName: 'Defects', targetValue: '2', unit: 'max' }],
        },
      ],
    } as never);
    const review = jest.spyOn(api, 'reviewEmployeeGoals').mockRejectedValueOnce(new Error('approve failed'));
    review.mockResolvedValue({} as never);
    const user = userEvent.setup();
    renderAs(UserRole.Manager, <TeamGoalsPage />);

    await user.click((await screen.findAllByRole('button', { name: 'Review' }))[0]);
    await user.click(await screen.findByRole('button', { name: /Approve All/ }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText(/approve failed/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Request Changes/ }));
    const modal = await screen.findByRole('dialog', { name: 'Request Changes on Goal Plan' });
    await user.type(within(modal).getByRole('textbox'), 'Tighten targets');
    await user.click(within(modal).getByRole('button', { name: 'Send Back for Revision' }));

    await waitFor(() =>
      expect(review).toHaveBeenLastCalledWith('c1', 'e1', GoalStatus.ChangesRequested, 'Tighten targets'),
    );
  });

  it('says when an employee has saved nothing yet', async () => {
    jest
      .spyOn(api, 'getTeamGoals')
      .mockResolvedValue([{ ...row, status: GoalStatus.Draft, l1ManagerName: null }] as never);
    jest.spyOn(api, 'getEmployeeGoals').mockResolvedValue({
      status: GoalStatus.Draft,
      totalWeightage: 0,
      kras: [],
    } as never);
    const user = userEvent.setup();
    renderAs(UserRole.Manager, <TeamGoalsPage />);

    await user.type(await screen.findByPlaceholderText('Search employee or department...'), 'Ash');
    await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
    expect(await screen.findByText('Employee has not saved any KRAs yet.')).toBeInTheDocument();
  });

  it.each([
    ['calibration', CalibrationPage],
    ['compensation', CompensationPage],
    ['growth plans', GrowthPipPage],
    ['manager reviews', ManagerReviewsPage],
    ['self review', SelfReviewPage],
    ['goals', MyGoalsPage],
    ['team goals', TeamGoalsPage],
  ])('keeps %s usable when every request fails', async (_name, Page) => {
    const reads = Object.keys(api).filter((key) => key.startsWith('get')) as (keyof typeof api)[];
    const spies = reads.map((key) => jest.spyOn(api, key).mockRejectedValue(new Error('down') as never));
    renderAs(UserRole.Manager, <Page />);
    await waitFor(() => expect(spies.some((spy) => spy.mock.calls.length > 0)).toBe(true));
    await waitFor(() => expect(document.body.textContent).toMatch(/unable|failed|could not/i));
  });

  it('shows denied history and the reason an access request was refused', async () => {
    jest.spyOn(api, 'submitAccessRequest').mockRejectedValue(new Error('request refused'));
    const user = userEvent.setup();
    renderAs(
      UserRole.Employee,
      <AccessRequestView
        status={
          {
            fullName: 'Rohan',
            email: 'rohan@example.test',
            requests: [
              {
                id: 'q',
                requestedRole: UserRole.Employee,
                reason: 'Joined',
                status: 'Denied',
                decisionNote: 'Wrong team',
                submittedAtUtc: '2026-12-01T00:00:00Z',
              },
            ],
          } as never
        }
        onRefreshStatus={handleRefresh}
      />,
    );

    expect(screen.getByText(/Wrong team/)).toBeInTheDocument();
    await user.type(screen.getByTestId('access-request-reason-input'), 'Joined the platform team');
    await user.click(screen.getByRole('button', { name: 'Submit Access Request' }));
    expect(await screen.findByText(/request refused/)).toBeInTheDocument();
  });

  it('shows why a feedback request was refused', async () => {
    jest.spyOn(api, 'getMyFeedbackTasks').mockResolvedValue([]);
    jest.spyOn(api, 'getFeedbackResults').mockRejectedValue(new Error('results refused'));
    jest.spyOn(api, 'requestFeedback').mockRejectedValue(new Error('already asked'));
    jest
      .spyOn(api, 'getDirectory')
      .mockImplementation(async (q) => (q.startsWith('R') ? [person('e1', 'Rakesh')] : []));
    const user = userEvent.setup();
    renderAs(UserRole.Manager, <Feedback360Page />);

    await user.type(await screen.findByLabelText('About whom'), 'Rak');
    await user.click(await screen.findByRole('button', { name: /Rakesh\s*Engineer/ }));
    expect(await screen.findByText(/results refused/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Ask these people'), 'zz');
    expect(await screen.findByText('No one matches that name.')).toBeInTheDocument();
    jest.spyOn(api, 'getDirectory').mockResolvedValue([person('p1', 'Niraj')]);
    await user.clear(screen.getByLabelText('Ask these people'));
    await user.type(screen.getByLabelText('Ask these people'), 'Nir');
    await user.click(await screen.findByRole('button', { name: /Niraj\s*Engineer/ }));
    await user.type(screen.getByLabelText('Note to providers (optional)'), 'Please');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(/already asked/)).toBeInTheDocument();
  });

  it('approves a submitted plan and shows a pending access request', async () => {
    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([
      row,
      {
        ...row,
        employeeId: 'e2',
        fullName: 'Ravi',
        relationship: 'Direct (L1)',
        status: GoalStatus.Approved,
      },
      {
        ...row,
        employeeId: 'e3',
        fullName: 'Mina',
        relationship: 'Other',
        status: GoalStatus.ChangesRequested,
      },
    ] as never);
    jest.spyOn(api, 'getEmployeeGoals').mockResolvedValue({
      status: GoalStatus.Submitted,
      totalWeightage: 100,
      kras: [{ title: 'Quality', weightage: 100, kpis: [{ metricName: 'Defects' }] }],
    } as never);
    const review = jest.spyOn(api, 'reviewEmployeeGoals').mockResolvedValue({} as never);
    const user = userEvent.setup();
    renderAs(UserRole.Admin, <TeamGoalsPage />);

    await user.click((await screen.findAllByRole('button', { name: 'Review' }))[0]);
    await user.click(await screen.findByRole('button', { name: /Approve All/ }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(review).toHaveBeenCalledWith('c1', 'e1', GoalStatus.Approved, 'Approved after review.'),
    );

    renderAs(
      UserRole.Employee,
      <AccessRequestView
        status={
          {
            fullName: 'Rohan',
            email: 'rohan@example.test',
            requests: [
              {
                id: 'q',
                requestedRole: UserRole.Employee,
                reason: 'Joined',
                status: 'Pending',
                submittedAtUtc: '2026-12-01T00:00:00Z',
              },
            ],
          } as never
        }
        onRefreshStatus={handleRefresh}
      />,
    );
    expect(screen.getByText('Request Pending Administrator Review')).toBeInTheDocument();
  });
});
