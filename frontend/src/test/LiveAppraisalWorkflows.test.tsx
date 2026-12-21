import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { CalibrationPage } from '@/pages/CalibrationPage';
import { CompensationPage } from '@/pages/CompensationPage';
import { GrowthPipPage } from '@/pages/GrowthPipPage';
import { ManagerReviewsPage } from '@/pages/ManagerReviewsPage';
import { MyGoalsPage } from '@/pages/MyGoalsPage';
import { SelfReviewPage } from '@/pages/SelfReviewPage';
import { TeamGoalsPage } from '@/pages/TeamGoalsPage';
import {
  AppraisalReviewStatus,
  GoalStatus,
  PipMilestoneStatus,
  PipStatus,
  ReviewLevel,
  UserRole,
} from '@/types/enums';
import type { AppraisalReviewDto, CompetencyFrameworkDto, GoalPlanDto, PipPlanDto } from '@/types/api';
import { chooseOption } from '@/test/selectHelpers';

jest.mock('@/context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('@/components/charts/EChartBox', () => ({
  EChartBox: ({ title }: { title?: string }) => <section data-testid="chart">{title ?? 'chart'}</section>,
}));

const mockedUseAuth = jest.mocked(useAuth);

const managerUser = {
  id: 'mgr-1',
  employeeCode: 'EMP-003',
  fullName: 'Kavita Rao',
  email: 'kavita@andortech.com',
  designation: 'Engineering Manager',
  departmentId: 'dept-1',
  departmentName: 'Engineering',
  role: UserRole.Manager,
};

const adminUser = {
  ...managerUser,
  id: 'admin-1',
  employeeCode: 'EMP-001',
  fullName: 'Prangya Mishra',
  email: 'prangya@andortech.com',
  role: UserRole.Admin,
};

const employeeUser = {
  ...managerUser,
  id: 'emp-1',
  employeeCode: 'EMP-004',
  fullName: 'Aarav Mehta',
  email: 'aarav@andortech.com',
  role: UserRole.Employee,
};

const activeCycle = { id: 'cycle-1', fiscalYear: 'FY 2026-27', name: 'FY 2026-27 Annual' };

const approvedGoals: GoalPlanDto = {
  id: 'plan-1',
  cycleId: 'cycle-1',
  employeeId: 'emp-1',
  status: GoalStatus.Approved,
  totalWeightage: 100,
  kras: [
    {
      id: 'kra-1',
      startDate: '2026-04-01',
      endDate: '2026-09-30',
      title: 'Service Reliability',
      description: 'Maintain uptime',
      weightage: 100,
      performanceMeasure: 'Uptime above 99.9%',
      sortOrder: 1,
      kpis: [
        {
          id: 'kpi-1',
          metricName: 'Uptime',
          targetValue: '99.9',
          unit: '%',
          measurementMethod: 'Monitoring',
        },
      ],
    },
  ],
  reviews: [],
};

const frameworks: CompetencyFrameworkDto[] = [
  {
    id: 'fw-1',
    name: 'Engineering Core',
    role: UserRole.Employee,
    departmentId: 'dept-1',
    isActive: true,
    items: [
      {
        id: 'comp-1',
        name: 'Ownership',
        description: 'End-to-end delivery',
        behavioralAnchors: '1: Low; 5: High',
        sortOrder: 1,
      },
    ],
  },
];

const baseReview: AppraisalReviewDto = {
  id: 'rev-1',
  cycleId: 'cycle-1',
  employeeId: 'emp-1',
  goalPlanId: 'plan-1',
  status: AppraisalReviewStatus.SelfDraft,
  kraWeightPercent: 70,
  competencyWeightPercent: 30,
  selfRatings: [
    {
      kraId: 'kra-1',
      achievementSummary: 'Shipped caching layer',
      score: 4,
      kpiActuals: [{ kpiId: 'kpi-1', actualValue: '99.95' }],
    },
  ],
  managerKraRatings: [],
  competencyRatings: [{ competencyItemId: 'comp-1', reviewerId: 'emp-1', level: ReviewLevel.Self, score: 4 }],
};

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

function mockAuth(user: typeof employeeUser | typeof managerUser | typeof adminUser) {
  mockedUseAuth.mockReturnValue({
    selectedUserId: user.id,
    currentUser: user as never,
    cycles: [activeCycle as never],
    activeCycle: activeCycle as never,
    isLoading: false,
    authError: false,
    selectCycleId: jest.fn(),
  });
}

describe('live appraisal phase 2-4 workflows', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('saves and submits a live self-review', async () => {
    const user = userEvent.setup();
    mockAuth(employeeUser);
    jest.spyOn(api, 'getMyGoals').mockResolvedValue(approvedGoals);
    jest.spyOn(api, 'getMyAppraisalReview').mockResolvedValue(baseReview);
    jest.spyOn(api, 'getCompetencyFrameworks').mockResolvedValue(frameworks);
    const saveSelf = jest.spyOn(api, 'saveMySelfAppraisal').mockResolvedValue(baseReview);
    const submitSelf = jest
      .spyOn(api, 'submitMySelfAppraisal')
      .mockResolvedValue({ ...baseReview, status: AppraisalReviewStatus.SelfSubmitted });

    renderWithQuery(<SelfReviewPage />);
    expect(await screen.findByText('Performance measure: Uptime above 99.9%')).toBeInTheDocument();

    expect(await screen.findByText('Service Reliability')).toBeInTheDocument();
    await user.click(screen.getAllByRole('radio', { name: /^5 out of 5/ })[0]);
    await user.click(screen.getByRole('button', { name: /Save Draft/i }));
    await waitFor(() => expect(saveSelf).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: /Submit self-appraisal/i }));
    await user.click(await screen.findByRole('button', { name: /Confirm Submission/i }));
    await waitFor(() => expect(submitSelf).toHaveBeenCalledWith('cycle-1'));
  });

  it('loads and submits live goals on MyGoalsPage', async () => {
    const user = userEvent.setup();
    mockAuth(employeeUser);
    jest.spyOn(api, 'getMyGoals').mockResolvedValue({
      ...approvedGoals,
      status: GoalStatus.Draft,
    });
    const saveMyGoals = jest.spyOn(api, 'saveMyGoals').mockResolvedValue({
      ...approvedGoals,
      status: GoalStatus.Draft,
    });
    const submitMyGoals = jest.spyOn(api, 'submitMyGoals').mockResolvedValue({
      ...approvedGoals,
      status: GoalStatus.Submitted,
    });

    renderWithQuery(<MyGoalsPage />);
    expect(await screen.findByDisplayValue('Service Reliability')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save Draft' }));
    await waitFor(() => expect(saveMyGoals).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: /Submit for Approval/i }));
    await user.click(await screen.findByRole('button', { name: /Confirm & Submit/i }));
    await waitFor(() => expect(submitMyGoals).toHaveBeenCalledWith('cycle-1'));
  });

  it('submits L1 and L2 manager reviews with live score preview', async () => {
    const user = userEvent.setup();
    mockAuth(managerUser);
    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([
      {
        employeeId: 'emp-1',
        employeeCode: 'EMP-004',
        fullName: 'Aarav Mehta',
        email: 'aarav@andortech.com',
        designation: 'Senior SWE',
        departmentName: 'Engineering',
        role: UserRole.Employee,
        l1ManagerId: 'mgr-1',
        l1ManagerName: 'Kavita Rao',
        relationship: 'Direct Report (L1)',
        status: GoalStatus.Approved,
        kraCount: 1,
        totalWeightage: 100,
      },
    ]);
    jest.spyOn(api, 'getEmployeeGoals').mockResolvedValue(approvedGoals);
    jest
      .spyOn(api, 'getEmployeeAppraisalReview')
      .mockResolvedValue({ ...baseReview, status: AppraisalReviewStatus.SelfSubmitted });
    jest.spyOn(api, 'getCompetencyFrameworks').mockResolvedValue(frameworks);
    const submitL1 = jest
      .spyOn(api, 'submitL1Review')
      .mockResolvedValue({ ...baseReview, status: AppraisalReviewStatus.L1Submitted });

    const l1View = renderWithQuery(<ManagerReviewsPage />);
    expect(await screen.findByText('Performance measure: Uptime above 99.9%')).toBeInTheDocument();
    expect(await screen.findByText(/Service Reliability/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '5 out of 5 for Service Reliability' }));
    await user.click(screen.getByRole('radio', { name: '5 out of 5 for Ownership' }));
    await user.type(screen.getByLabelText('Strengths'), 'Strong execution');
    await user.type(screen.getByLabelText('Areas for improvement'), 'Cross-team RFCs');
    await user.click(screen.getByRole('button', { name: /Submit Manager Review/i }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(submitL1).toHaveBeenCalledTimes(1));
    l1View.unmount();

    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([
      {
        employeeId: 'emp-1',
        employeeCode: 'EMP-004',
        fullName: 'Aarav Mehta',
        email: 'aarav@andortech.com',
        designation: 'Senior SWE',
        departmentName: 'Engineering',
        role: UserRole.Employee,
        l1ManagerId: 'mgr-1',
        l1ManagerName: 'Kavita Rao',
        relationship: 'Skip-Level (L2)',
        status: GoalStatus.Approved,
        kraCount: 1,
        totalWeightage: 100,
      },
    ]);
    jest.spyOn(api, 'getEmployeeAppraisalReview').mockResolvedValue({
      ...baseReview,
      status: AppraisalReviewStatus.L1Submitted,
      l1Strengths: 'Solid delivery',
      l1GrowthAreas: 'Mentoring',
    });
    jest.spyOn(api, 'getL2PrivateNotes').mockResolvedValue([
      {
        id: 'note-1',
        authorId: 'mgr-1',
        note: 'Existing L2 calibration note',
        createdAtUtc: '2026-12-10T00:00:00Z',
      },
    ]);
    const submitL2 = jest
      .spyOn(api, 'submitL2Review')
      .mockResolvedValue({ ...baseReview, status: AppraisalReviewStatus.L2Submitted });

    renderWithQuery(<ManagerReviewsPage />);
    expect(await screen.findByText('Solid delivery')).toBeInTheDocument();
    expect(await screen.findByText('Existing L2 calibration note')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Submit Senior Manager Review/i })).toBeDisabled();
    expect(screen.getByText('Rate every Goal and competency to submit.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '4 out of 5 for Service Reliability' }));
    await user.click(screen.getByRole('radio', { name: '4 out of 5 for Ownership' }));
    await user.type(screen.getByLabelText('Strengths'), 'Confirmed delivery');
    await user.type(screen.getByLabelText('Areas for improvement'), 'Scale architecture');
    await user.type(screen.getByLabelText('Senior manager private note'), 'Ready for senior scope');
    await user.click(screen.getByRole('button', { name: /Submit Senior Manager Review/i }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(submitL2).toHaveBeenCalledTimes(1));
  }, 15000);

  it('manages live Improvement Plan creation, co-sign, milestone update, check-in, and completion', async () => {
    const user = userEvent.setup();
    mockAuth(adminUser);

    const pendingPlan: PipPlanDto = {
      id: 'pip-1',
      cycleId: 'cycle-1',
      employeeId: 'emp-1',
      createdById: 'mgr-1',
      goal: 'Improve Incident Triage',
      successCriteria: 'Zero SLA breaches',
      status: PipStatus.PendingApprovals,
      startedAtUtc: '2026-12-01T00:00:00Z',
      milestones: [
        {
          id: 'ms-1',
          dayNumber: 30,
          dueAtUtc: '2026-12-31T00:00:00Z',
          objective: 'Runbook drills',
          status: PipMilestoneStatus.Completed,
        },
      ],
      checkIns: [],
    };
    const activePlan: PipPlanDto = {
      ...pendingPlan,
      id: 'pip-2',
      status: PipStatus.Active,
      employeeAcknowledgedAtUtc: '2026-12-02T00:00:00Z',
      cosignedAtUtc: '2026-12-02T01:00:00Z',
    };

    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([
      {
        employeeId: 'emp-1',
        employeeCode: 'EMP-004',
        fullName: 'Aarav Mehta',
        email: 'aarav@andortech.com',
        designation: 'Senior SWE',
        departmentName: 'Engineering',
        role: UserRole.Employee,
        relationship: 'Org Directory',
        status: GoalStatus.Approved,
        kraCount: 1,
        totalWeightage: 100,
      },
    ]);
    jest.spyOn(api, 'getEmployeePips').mockResolvedValue([pendingPlan, activePlan]);
    const createPip = jest.spyOn(api, 'createPip').mockResolvedValue(pendingPlan);
    const cosignPip = jest.spyOn(api, 'cosignPip').mockResolvedValue(activePlan);
    const updateMilestone = jest.spyOn(api, 'updatePipMilestone').mockResolvedValue(activePlan.milestones[0]);
    const addCheckIn = jest.spyOn(api, 'addPipCheckIn').mockResolvedValue({
      id: 'ci-1',
      authorId: 'admin-1',
      note: 'Weekly sync completed',
      createdAtUtc: '2026-12-05T00:00:00Z',
    });
    const completePip = jest
      .spyOn(api, 'completePip')
      .mockResolvedValue({ ...activePlan, status: PipStatus.Completed });

    const pipAdminView = renderWithQuery(<GrowthPipPage />);

    expect(await screen.findAllByText('Improve Incident Triage')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Approve plan' }));
    await waitFor(() => expect(cosignPip).toHaveBeenCalledWith('cycle-1', 'pip-1'));

    await chooseOption(user, screen.getAllByLabelText('Status of Runbook drills')[1], 'In Progress');
    await waitFor(() =>
      expect(updateMilestone).toHaveBeenCalledWith('cycle-1', 'pip-2', 'ms-1', {
        status: PipMilestoneStatus.InProgress,
      }),
    );

    await user.click(screen.getByRole('button', { name: /Log Check-In/i }));
    await user.type(
      screen.getByPlaceholderText(/Record progress, support provided, blockers, and next steps/i),
      'Weekly sync completed',
    );
    await user.click(screen.getByRole('button', { name: 'Save Check-In' }));
    await waitFor(() =>
      expect(addCheckIn).toHaveBeenCalledWith('cycle-1', 'pip-2', { note: 'Weekly sync completed' }),
    );

    await user.type(screen.getByLabelText('Improvement Plan close reason'), 'Met all targets');
    await user.click(screen.getByRole('button', { name: 'Complete' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(completePip).toHaveBeenCalledWith('cycle-1', 'pip-2', 'Met all targets'));

    await user.click(screen.getByRole('button', { name: /Create Improvement Plan/i }));
    await user.type(screen.getByLabelText('Improvement Plan Goal'), 'Raise test coverage');
    await user.type(screen.getByLabelText('Success Criteria'), 'Maintain 85% coverage');
    await user.type(screen.getByLabelText('Step 1'), 'Audit flaky suites');
    await user.type(screen.getByLabelText('Step 1 start date'), '2026-11-01');
    await user.type(screen.getByLabelText('Step 1 end date'), '2026-11-15');
    await user.click(screen.getByRole('button', { name: 'Add step' }));
    await user.type(screen.getByLabelText('Step 2'), 'Sustain CI gate');
    await user.type(screen.getByLabelText('Step 2 start date'), '2026-11-16');
    await user.type(screen.getByLabelText('Step 2 end date'), '2026-12-31');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Create Improvement Plan' }),
    );
    await waitFor(() => expect(createPip).toHaveBeenCalledTimes(1));
    pipAdminView.unmount();

    mockAuth(employeeUser);
    // The server only shows the employee a plan after an admin approved it.
    jest
      .spyOn(api, 'getEmployeePips')
      .mockResolvedValue([{ ...pendingPlan, cosignedAtUtc: '2026-04-02T00:00:00Z' }, activePlan]);
    const ackPip = jest.spyOn(api, 'acknowledgePip').mockResolvedValue(activePlan);
    renderWithQuery(<GrowthPipPage />);
    expect(await screen.findByLabelText('Improvement Plan acknowledgement')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Improvement Plan acknowledgement'), 'I acknowledge receipt');
    await user.click(screen.getByRole('button', { name: 'Acknowledge' }));
    await waitFor(() => expect(ackPip).toHaveBeenCalledWith('cycle-1', 'pip-1', 'I acknowledge receipt'));
  }, 15000);

  it('creates calibration sessions, saves adjustments, and finalizes compensation', async () => {
    const user = userEvent.setup();
    mockAuth(adminUser);

    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([
      {
        employeeId: 'emp-1',
        employeeCode: 'EMP-004',
        fullName: 'Aarav Mehta',
        email: 'aarav@andortech.com',
        designation: 'Senior SWE',
        departmentName: 'Engineering',
        role: UserRole.Employee,
        l1ManagerId: 'mgr-1',
        relationship: 'Direct Report (L1)',
        status: GoalStatus.Approved,
        kraCount: 1,
        totalWeightage: 100,
      },
    ]);
    jest.spyOn(api, 'getEmployeeAppraisalReview').mockResolvedValue({
      ...baseReview,
      status: AppraisalReviewStatus.L2Submitted,
      compositeScore: 4.2,
    });
    jest
      .spyOn(api, 'getCalibrationSessions')
      .mockResolvedValue([{ id: 'sess-1', name: 'Engineering Panel', createdAtUtc: '2026-12-10T00:00:00Z' }]);
    jest.spyOn(api, 'getCalibrationAdjustments').mockResolvedValue([]);
    jest.spyOn(api, 'getCalibrationAudit').mockResolvedValue([]);
    const createSession = jest.spyOn(api, 'createCalibrationSession').mockResolvedValue('sess-2');
    const saveAdjustment = jest.spyOn(api, 'saveCalibrationAdjustment').mockResolvedValue({
      employeeId: 'emp-1',
      rating: 4,
      reason: 'Top contributor',
      createdAtUtc: '2026-12-11T00:00:00Z',
    });
    const finalizeReview = jest
      .spyOn(api, 'calibrateReview')
      .mockResolvedValue({ ...baseReview, status: AppraisalReviewStatus.Calibrated });

    const calView = renderWithQuery(<CalibrationPage />);
    expect((await screen.findAllByText('Aarav Mehta')).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: /New Calibration Session/i }));
    await user.type(screen.getByPlaceholderText(/Engineering Q4 Calibration/i), 'Org Calibration');
    await user.click(screen.getByRole('button', { name: 'Create Session' }));
    await waitFor(() => expect(createSession).toHaveBeenCalledWith('cycle-1', 'Org Calibration'));

    await user.type(screen.getByLabelText('Calibration reason for Aarav Mehta'), 'Top contributor');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saveAdjustment).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: 'Finalize' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(finalizeReview).toHaveBeenCalledWith('cycle-1', 'emp-1'));
    calView.unmount();

    mockAuth(managerUser);
    jest.spyOn(api, 'getEmployeeAppraisalReview').mockResolvedValue({
      ...baseReview,
      status: AppraisalReviewStatus.Calibrated,
      compositeScore: 4.2,
    });
    jest.spyOn(api, 'getCycleCompensation').mockResolvedValue([]);
    const recommendComp = jest.spyOn(api, 'recommendCompensation').mockResolvedValue({
      id: 'comp-1',
      cycleId: 'cycle-1',
      employeeId: 'emp-1',
      incrementPercent: 8,
      promotionRecommended: true,
      reason: 'High impact',
      status: 'Recommended',
      recommendedById: 'mgr-1',
      createdAtUtc: '2026-12-11T00:00:00Z',
    });

    const compView = renderWithQuery(<CompensationPage />);
    await user.type(await screen.findByLabelText('Employee to recommend'), 'aarav');
    await user.click(await screen.findByRole('button', { name: 'Aarav Mehta' }));
    await user.type(screen.getByLabelText('Increment %'), '8');
    await user.click(screen.getByLabelText('Recommend promotion'));
    await user.type(screen.getByLabelText('New job title'), 'QA Lead');
    await user.type(screen.getByLabelText('Recommendation reason'), 'High impact');
    await user.click(screen.getByRole('button', { name: 'Save recommendation' }));
    await waitFor(() =>
      expect(recommendComp).toHaveBeenCalledWith(
        'cycle-1',
        'emp-1',
        expect.objectContaining({ incrementPercent: 8, newJobTitle: 'QA Lead' }),
      ),
    );
    compView.unmount();
  }, 15000);

  it('handles compensation approvals and live analytics views', async () => {
    const user = userEvent.setup();
    mockAuth(adminUser);

    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([
      {
        employeeId: 'emp-1',
        employeeCode: 'EMP-004',
        fullName: 'Aarav Mehta',
        email: 'aarav@andortech.com',
        designation: 'Senior SWE',
        departmentName: 'Engineering',
        role: UserRole.Employee,
        l1ManagerId: 'mgr-1',
        relationship: 'Direct Report (L1)',
        status: GoalStatus.Approved,
        kraCount: 1,
        totalWeightage: 100,
      },
    ]);
    jest.spyOn(api, 'getEmployeeAppraisalReview').mockResolvedValue({
      ...baseReview,
      status: AppraisalReviewStatus.Calibrated,
      compositeScore: 4.4,
    });
    jest.spyOn(api, 'getCycleCompensation').mockResolvedValue([
      {
        id: 'comp-1',
        cycleId: 'cycle-1',
        employeeId: 'emp-1',
        incrementPercent: 9,
        promotionRecommended: true,
        reason: 'Strong leadership',
        status: 'PendingAdmin',
        recommendedById: 'mgr-1',
        managerApproverId: 'mgr-1',
        createdAtUtc: '2026-12-11T00:00:00Z',
      },
    ]);
    const decideComp = jest.spyOn(api, 'decideCompensation').mockResolvedValue({
      id: 'comp-1',
      cycleId: 'cycle-1',
      employeeId: 'emp-1',
      incrementPercent: 9,
      promotionRecommended: true,
      reason: 'Strong leadership',
      status: 'Approved',
      recommendedById: 'mgr-1',
      managerApproverId: 'mgr-1',
      adminApproverId: 'admin-1',
      createdAtUtc: '2026-12-11T00:00:00Z',
    });

    const compView = renderWithQuery(<CompensationPage />);
    expect(await screen.findByText('9.00%')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Approval reason for Aarav Mehta'), 'Final HR signoff');
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(decideComp).toHaveBeenCalledWith('cycle-1', 'comp-1', 'admin', {
        decision: 'Approve',
        reason: 'Final HR signoff',
      }),
    );
    compView.unmount();

    jest.spyOn(api, 'getGoalsAnalytics').mockResolvedValue({
      totalEmployees: 5,
      completionRatePct: 80,
      submittedOrApprovedCount: 4,
      approvedOrLockedCount: 3,
      avgKrasPerEmployee: 3.2,
      meanWeightage: 100,
      weightageCompliantCount: 5,
      statusFunnel: [{ status: GoalStatus.Approved, count: 3 }],
      departmentProgress: [
        {
          departmentName: 'Engineering',
          total: 4,
          submittedOrApproved: 3,
          approvedOrLocked: 2,
          completionPct: 75,
        },
      ],
    });
    jest.spyOn(api, 'getPeopleAnalytics').mockResolvedValue({
      employeeCount: 5,
      managerCalibration: {
        managerCount: 2,
        eligibleManagerCount: 1,
        minimumEmployeesPerManager: 2,
        meanLeniencyZScore: 0.1,
        meanSeverityZScore: 0.0,
        leniencyOutlierCount: 0,
        severityOutlierCount: 0,
        actorLeniencyZScore: 0.1,
        actorSeverityZScore: 0.0,
        actorSampleCount: 2,
      },
      ratingDistribution: {
        sampleSize: 3,
        bands: [{ rating: 4, count: 2, actualPct: 67, guidelinePct: 25 }],
      },
      ratingByProject: [
        {
          projectName: 'Engineering',
          sampleSize: 3,
          bands: [{ rating: 4, count: 2, actualPct: 67, guidelinePct: 25 }],
        },
      ],
      pipCompletion: {
        planCount: 1,
        completedCount: 1,
        completionPct: 100,
        statusCounts: { Completed: 1 },
      },
      compensationBudget: {
        budgetGuidelinePercentPerEmployee: 8,
        budgetCapacityPercentPoints: 40,
        approvedIncrementPercentPoints: 9,
        pendingIncrementPercentPoints: 0,
        reservedIncrementPercentPoints: 9,
        utilizationPct: 22.5,
        basis: 'Increment % points',
      },
    });

    renderWithQuery(<AnalyticsPage />);
    expect(await screen.findByText('Final rating split')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Project or team for rating split' })).toBeInTheDocument();

    const print = jest.spyOn(window, 'print').mockImplementation(() => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Export Report' }));
    expect(print).toHaveBeenCalledTimes(1);
  }, 15000);

  it('covers calibrated self-review, locked goals, and live team goal approval', async () => {
    const user = userEvent.setup();
    mockAuth(employeeUser);

    jest.spyOn(api, 'getMyGoals').mockResolvedValue(approvedGoals);
    jest.spyOn(api, 'getMyAppraisalReview').mockResolvedValue({
      ...baseReview,
      status: AppraisalReviewStatus.Calibrated,
      compositeScore: 4.5,
      l2Strengths: 'Strong ownership',
      l2GrowthAreas: 'Scale mentoring',
    });
    jest.spyOn(api, 'getCompetencyFrameworks').mockResolvedValue(frameworks);

    const calibratedSelf = renderWithQuery(<SelfReviewPage />);
    expect(await screen.findByText(/Your appraisal is complete/)).toBeInTheDocument();
    expect(screen.queryByText('Strong ownership')).not.toBeInTheDocument();
    calibratedSelf.unmount();

    jest.spyOn(api, 'getMyAppraisalReview').mockResolvedValue({
      ...baseReview,
      status: AppraisalReviewStatus.L1Submitted,
    });
    const sealedSelf = renderWithQuery(<SelfReviewPage />);
    expect(
      await screen.findByText(/Manager scores and feedback stay with your reporting line/i),
    ).toBeInTheDocument();
    sealedSelf.unmount();

    jest.spyOn(api, 'getMyGoals').mockResolvedValue({
      ...approvedGoals,
      status: GoalStatus.ChangesRequested,
      reviews: [
        {
          id: 'rev-c1',
          reviewerId: 'mgr-1',
          reviewerName: 'Kavita Rao',
          reviewerRole: UserRole.Manager,
          decision: 'ChangesRequested',
          comment: null,
          createdAtUtc: '2026-12-10T00:00:00Z',
          kraComments: [{ kraId: 'kra-1', kraTitle: 'Service Reliability', comment: 'Clarify SLO target' }],
        },
      ],
    });
    const changesGoals = renderWithQuery(<MyGoalsPage />);
    // The feedback sits on its KRA; there is no plan-wide feedback panel.
    expect(await screen.findByText('Clarify SLO target')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Manager feedback on this Goal' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Activity & Feedback/i })).not.toBeInTheDocument();
    changesGoals.unmount();

    jest.spyOn(api, 'getMyGoals').mockResolvedValue({
      ...approvedGoals,
      status: GoalStatus.Locked,
    });
    const lockedGoals = renderWithQuery(<MyGoalsPage />);
    expect(await screen.findByText('Locked')).toBeInTheDocument();
    lockedGoals.unmount();

    mockAuth(managerUser);
    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([
      {
        employeeId: 'emp-1',
        employeeCode: 'EMP-004',
        fullName: 'Aarav Mehta',
        email: 'aarav@andortech.com',
        designation: 'Senior SWE',
        departmentName: 'Engineering',
        role: UserRole.Employee,
        l1ManagerId: 'mgr-1',
        l1ManagerName: 'Kavita Rao',
        relationship: 'Direct Report (L1)',
        status: GoalStatus.Submitted,
        kraCount: 1,
        totalWeightage: 100,
      },
    ]);
    jest.spyOn(api, 'getEmployeeGoals').mockResolvedValue({
      ...approvedGoals,
      status: GoalStatus.Submitted,
    });
    jest.spyOn(api, 'getEmployeeTimeline').mockResolvedValue([
      {
        id: 'aud-1',
        actorId: 'emp-1',
        actorRole: UserRole.Employee,
        action: 'GoalsSubmitted',
        reason: 'Ready for L1 review',
        createdAtUtc: '2026-12-10T00:00:00Z',
      },
    ]);
    const reviewGoals = jest.spyOn(api, 'reviewEmployeeGoals').mockResolvedValue({
      ...approvedGoals,
      status: GoalStatus.Approved,
    });

    renderWithQuery(<TeamGoalsPage />);
    await user.type(await screen.findByPlaceholderText(/Search employee or department/i), 'Aarav');
    // The first plan waiting for approval opens by itself.
    await screen.findByRole('button', { name: 'Hide' });
    await user.click(await screen.findByRole('button', { name: /Approve All/i }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(reviewGoals).toHaveBeenCalledWith('cycle-1', 'emp-1', GoalStatus.Approved, [], undefined),
    );
    await user.type(screen.getByLabelText('Feedback on Goal 1'), 'Add latency target');
    await user.click(screen.getByRole('button', { name: /Request Changes/i }));
    await waitFor(() =>
      expect(reviewGoals).toHaveBeenCalledWith(
        'cycle-1',
        'emp-1',
        GoalStatus.ChangesRequested,
        [{ kraId: 'kra-1', comment: 'Add latency target' }],
        undefined,
      ),
    );
  }, 15000);
});
