import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { AccessRequestView } from '@/components/layout/AccessRequestView';
import { AdminPortalPage } from '@/pages/AdminPortalPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { CalibrationPage } from '@/pages/CalibrationPage';
import { CompensationPage } from '@/pages/CompensationPage';
import { Feedback360Page } from '@/pages/Feedback360Page';
import { GrowthPipPage } from '@/pages/GrowthPipPage';
import { ManagerReviewsPage } from '@/pages/ManagerReviewsPage';
import { MyGoalsPage } from '@/pages/MyGoalsPage';
import { SelfReviewPage } from '@/pages/SelfReviewPage';
import { TeamGoalsPage } from '@/pages/TeamGoalsPage';
import {
  AccessRequestStatus,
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
      title: 'Service Reliability',
      description: 'Maintain uptime',
      weightage: 100,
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
    { kraId: 'kra-1', achievementSummary: 'Shipped caching layer', evidenceLinks: 'PR-1', score: 4 },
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
    devUsers: [],
    selectedUserId: user.id,
    currentUser: user as never,
    cycles: [activeCycle as never],
    activeCycle: activeCycle as never,
    isLoading: false,
    isPreviewMode: false,
    authError: false,
    pendingAccess: null,
    refreshAccessStatus: jest.fn(),
    switchDevUser: jest.fn(),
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

    expect(await screen.findByText('Service Reliability — 100%')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: '5' })[0]);
    await user.click(screen.getByRole('button', { name: /Save Draft/i }));
    await waitFor(() => expect(saveSelf).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: /Submit Self-Review/i }));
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
    expect(await screen.findByText(/Service Reliability/)).toBeInTheDocument();
    await chooseOption(user, screen.getByLabelText('L1 rating for Service Reliability'), '5 / 5');
    await chooseOption(user, screen.getByLabelText('L1 competency rating for Ownership'), '5 / 5');
    await user.type(screen.getByLabelText('Strengths'), 'Strong execution');
    await user.type(screen.getByLabelText('Growth areas'), 'Cross-team RFCs');
    await user.click(screen.getByRole('button', { name: /Submit L1 Review/i }));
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
    expect(screen.getByText('Existing L2 calibration note')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Strengths'), 'Confirmed delivery');
    await user.type(screen.getByLabelText('Growth areas'), 'Scale architecture');
    await user.type(screen.getByLabelText('L2 private note'), 'Ready for senior scope');
    await user.click(screen.getByRole('button', { name: /Submit L2 Review/i }));
    await waitFor(() => expect(submitL2).toHaveBeenCalledTimes(1));
  }, 15000);

  it('manages live PIP creation, co-sign, milestone update, check-in, and completion', async () => {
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
    await user.click(screen.getByRole('button', { name: 'HR Co-sign' }));
    await waitFor(() => expect(cosignPip).toHaveBeenCalledWith('cycle-1', 'pip-1'));

    await chooseOption(user, screen.getAllByLabelText('Day 30 status')[1], 'In Progress');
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

    await user.type(screen.getByLabelText('PIP close reason'), 'Met all targets');
    await user.click(screen.getByRole('button', { name: 'Complete' }));
    await waitFor(() => expect(completePip).toHaveBeenCalledWith('cycle-1', 'pip-2', 'Met all targets'));

    await user.click(screen.getByRole('button', { name: /Create PIP/i }));
    await user.type(screen.getByLabelText('PIP Goal'), 'Raise test coverage');
    await user.type(screen.getByLabelText('Success Criteria'), 'Maintain 85% coverage');
    await user.type(screen.getByLabelText('Day 30 Objective'), 'Audit flaky suites');
    await user.type(screen.getByLabelText('Day 60 Objective'), 'Add integration checks');
    await user.type(screen.getByLabelText('Day 90 Objective'), 'Sustain CI gate');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Create PIP' }));
    await waitFor(() => expect(createPip).toHaveBeenCalledTimes(1));
    pipAdminView.unmount();

    mockAuth(employeeUser);
    const ackPip = jest.spyOn(api, 'acknowledgePip').mockResolvedValue(activePlan);
    renderWithQuery(<GrowthPipPage />);
    expect(await screen.findByLabelText('PIP acknowledgement')).toBeInTheDocument();
    await user.type(screen.getByLabelText('PIP acknowledgement'), 'I acknowledge receipt');
    await user.click(screen.getByRole('button', { name: 'Acknowledge' }));
    await waitFor(() => expect(ackPip).toHaveBeenCalledWith('cycle-1', 'pip-1', 'I acknowledge receipt'));
  }, 15000);

  it('creates calibration sessions, saves adjustments, and finalizes compensation & 360 feedback', async () => {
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
      performance: 3,
      potential: 3,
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
    await user.click(screen.getByRole('button', { name: 'Finalize Review' }));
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
    expect(await screen.findByText('Aarav Mehta')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Increment %/i), '8');
    await user.click(screen.getByLabelText('Promotion'));
    await user.type(screen.getByLabelText('Recommendation reason for Aarav Mehta'), 'High impact');
    await user.click(screen.getByRole('button', { name: 'Recommend' }));
    await waitFor(() => expect(recommendComp).toHaveBeenCalledTimes(1));
    compView.unmount();

    mockAuth(managerUser);
    jest.spyOn(api, 'getMyPeerNominations').mockResolvedValue([]);
    jest.spyOn(api, 'getMyPeerFeedbackAggregate').mockResolvedValue({
      available: true,
      averageScore: 4.5,
      responseCount: 3,
    });
    jest
      .spyOn(api, 'getMyPeerFeedbackInvitations')
      .mockResolvedValue([{ id: 'nom-1', employeeId: 'emp-1', status: 'Approved', hasSubmitted: false }]);
    jest
      .spyOn(api, 'getPeerNominationsForEmployee')
      .mockResolvedValue([{ id: 'nom-2', reviewerId: 'emp-priya', status: 'PendingL1' }]);
    const decideNom = jest.spyOn(api, 'decidePeerNomination').mockResolvedValue({
      id: 'nom-2',
      reviewerId: 'emp-priya',
      status: 'Approved',
    });
    const submitFeedback = jest
      .spyOn(api, 'submitPeerFeedback')
      .mockResolvedValue({ id: 'nom-1', reviewerId: 'mgr-1', status: 'Submitted' });

    renderWithQuery(<Feedback360Page />);
    expect(await screen.findByText('4.50')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(decideNom).toHaveBeenCalledWith('cycle-1', 'nom-2', true));

    await chooseOption(user, screen.getByLabelText('Feedback score for A colleague'), '4 / 5');
    await user.type(screen.getByLabelText('Feedback comment for A colleague'), 'Great cross-team partner');
    await user.click(screen.getByRole('button', { name: 'Submit Feedback' }));
    await waitFor(() =>
      expect(submitFeedback).toHaveBeenCalledWith('cycle-1', 'nom-1', {
        score: 4,
        quote: 'Great cross-team partner',
      }),
    );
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
    expect(await screen.findByText('Calibrated Rating Distribution')).toBeInTheDocument();

    mockedUseAuth.mockReturnValue({
      devUsers: [employeeUser as never, managerUser as never],
      selectedUserId: employeeUser.id,
      currentUser: employeeUser as never,
      cycles: [activeCycle as never],
      activeCycle: activeCycle as never,
      isLoading: false,
      isPreviewMode: true,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      switchDevUser: jest.fn(),
      selectCycleId: jest.fn(),
    });
    const preview360 = renderWithQuery(<Feedback360Page />);
    expect(await screen.findByTestId('feedback-360-page')).toBeInTheDocument();
    preview360.unmount();

    const previewGoals = renderWithQuery(<MyGoalsPage />);
    expect(await screen.findByTestId('my-goals-page')).toBeInTheDocument();
    previewGoals.unmount();

    const previewSelf = renderWithQuery(<SelfReviewPage />);
    expect(await screen.findByTestId('self-review-page')).toBeInTheDocument();
    previewSelf.unmount();

    const previewMgr = renderWithQuery(<ManagerReviewsPage />);
    expect(await screen.findByTestId('manager-reviews-page')).toBeInTheDocument();
    previewMgr.unmount();

    const previewComp = renderWithQuery(<CompensationPage />);
    expect(await screen.findByTestId('compensation-page')).toBeInTheDocument();
    previewComp.unmount();

    const previewPip = renderWithQuery(<GrowthPipPage />);
    expect(await screen.findByTestId('growth-pip-page')).toBeInTheDocument();
    previewPip.unmount();

    const handleRefreshAccessStatus = jest.fn();
    renderWithQuery(
      <AccessRequestView
        status={{
          hasAccess: false,
          email: 'denied@andortech.com',
          fullName: 'Denied User',
          currentRole: null,
          requests: [
            {
              id: 'req-old',
              email: 'denied@andortech.com',
              fullName: 'Denied User',
              requestedRole: UserRole.Manager,
              reason: 'Need access',
              status: AccessRequestStatus.Denied,
              submittedAtUtc: '2026-12-10T00:00:00Z',
              decisionNote: 'Request Employee role instead',
            },
          ],
        }}
        onRefreshStatus={handleRefreshAccessStatus}
      />,
    );
    expect(screen.getByText(/Request Employee role instead/i)).toBeInTheDocument();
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
    expect(await screen.findByText('Final Calibrated Appraisal Summary')).toBeInTheDocument();
    expect(screen.getByText('Strong ownership')).toBeInTheDocument();
    calibratedSelf.unmount();

    jest.spyOn(api, 'getMyAppraisalReview').mockResolvedValue({
      ...baseReview,
      status: AppraisalReviewStatus.L1Submitted,
    });
    const sealedSelf = renderWithQuery(<SelfReviewPage />);
    expect(
      await screen.findByText(/Uncalibrated L1\/L2 scores and feedback stay sealed/i),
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
          comment: 'Clarify SLO target',
          createdAtUtc: '2026-12-10T00:00:00Z',
        },
      ],
    });
    const changesGoals = renderWithQuery(<MyGoalsPage />);
    expect(await screen.findByText('Clarify SLO target')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Activity & Feedback \(1\)/i }));
    expect(await screen.findByText('Activity & Feedback Timeline')).toBeInTheDocument();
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
    await user.click((await screen.findAllByRole('button', { name: 'Review' }))[0]);
    await user.click(await screen.findByRole('button', { name: /Approve All/i }));
    await waitFor(() =>
      expect(reviewGoals).toHaveBeenCalledWith(
        'cycle-1',
        'emp-1',
        GoalStatus.Approved,
        'Approved after review.',
      ),
    );
    await user.click(screen.getByRole('button', { name: /Request Changes/i }));
    await user.type(screen.getByPlaceholderText(/Please refine KPI targets/i), 'Add latency target');
    await user.click(screen.getByRole('button', { name: /Send Back for Revision/i }));
    await waitFor(() =>
      expect(reviewGoals).toHaveBeenCalledWith(
        'cycle-1',
        'emp-1',
        GoalStatus.ChangesRequested,
        'Add latency target',
      ),
    );
  }, 15000);

  it('exercises preview team goals and employee error/loading states for branch coverage', async () => {
    const user = userEvent.setup();
    mockedUseAuth.mockReturnValue({
      devUsers: [employeeUser as never, managerUser as never],
      selectedUserId: managerUser.id,
      currentUser: managerUser as never,
      cycles: [activeCycle as never],
      activeCycle: activeCycle as never,
      isLoading: false,
      isPreviewMode: true,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      switchDevUser: jest.fn(),
      selectCycleId: jest.fn(),
    });

    const previewTeam = renderWithQuery(<TeamGoalsPage />);
    expect(await screen.findByTestId('team-goals-page')).toBeInTheDocument();
    const reviewBtns = await screen.findAllByRole('button', { name: 'Review' });
    await user.click(reviewBtns[0]);
    await user.click(await screen.findByRole('button', { name: /Approve All/i }));
    previewTeam.unmount();

    mockAuth(employeeUser);
    jest.spyOn(api, 'getMyGoals').mockRejectedValue(new Error('Goals unavailable'));
    const goalsErr = renderWithQuery(<MyGoalsPage />);
    expect(await screen.findByText(/Unable to load/i)).toBeInTheDocument();
    goalsErr.unmount();

    jest.spyOn(api, 'getMyGoals').mockResolvedValue(approvedGoals);
    jest.spyOn(api, 'getMyAppraisalReview').mockRejectedValue(new Error('Review unavailable'));
    jest.spyOn(api, 'getCompetencyFrameworks').mockResolvedValue(frameworks);
    const selfErr = renderWithQuery(<SelfReviewPage />);
    expect(await screen.findByText(/Unable to load your self-review/i)).toBeInTheDocument();
    selfErr.unmount();

    mockAuth(managerUser);
    jest.spyOn(api, 'getTeamGoals').mockRejectedValue(new Error('Team unavailable'));
    const mgrErr = renderWithQuery(<ManagerReviewsPage />);
    expect(await screen.findByText(/Unable to load reporting-tree reviews/i)).toBeInTheDocument();
    mgrErr.unmount();

    const compErr = renderWithQuery(<CompensationPage />);
    expect(await screen.findByText(/Unable to load compensation review scope/i)).toBeInTheDocument();
    compErr.unmount();

    const calErr = renderWithQuery(<CalibrationPage />);
    expect(await screen.findByText(/Unable to load calibration roster/i)).toBeInTheDocument();
    calErr.unmount();

    const pipErr = renderWithQuery(<GrowthPipPage />);
    expect(await screen.findByText(/Unable to load PIP access scope/i)).toBeInTheDocument();
    pipErr.unmount();

    jest.spyOn(api, 'getGoalsAnalytics').mockRejectedValue(new Error('Analytics down'));
    jest.spyOn(api, 'getPeopleAnalytics').mockRejectedValue(new Error('Analytics down'));
    const anaErr = renderWithQuery(<AnalyticsPage />);
    expect(await screen.findByText(/Unable to load Python AnalyticsService summary/i)).toBeInTheDocument();
    anaErr.unmount();

    mockedUseAuth.mockReturnValue({
      devUsers: [employeeUser as never, managerUser as never, adminUser as never],
      selectedUserId: adminUser.id,
      currentUser: adminUser as never,
      cycles: [activeCycle as never],
      activeCycle: activeCycle as never,
      isLoading: false,
      isPreviewMode: true,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      switchDevUser: jest.fn(),
      selectCycleId: jest.fn(),
    });
    const previewAdmin = renderWithQuery(<AdminPortalPage />);
    expect(await screen.findByTestId('people-cycles-page')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Access Requests/i }));
    await user.click(screen.getByRole('button', { name: /Appraisal Cycles/i }));
    await user.click(screen.getByRole('button', { name: /Goal Governance/i }));
    await user.click(screen.getByRole('button', { name: /Competency Frameworks/i }));
    previewAdmin.unmount();

    jest.spyOn(api, 'submitAccessRequest').mockRejectedValue(new Error('Already pending'));
    const handleRefreshPending = jest.fn();
    const pendingView = renderWithQuery(
      <AccessRequestView
        status={{
          hasAccess: false,
          email: 'wait@andortech.com',
          fullName: 'Waiting User',
          currentRole: null,
          requests: [
            {
              id: 'req-wait',
              email: 'wait@andortech.com',
              fullName: 'Waiting User',
              requestedRole: UserRole.Employee,
              reason: 'Waiting for onboarding',
              status: AccessRequestStatus.Pending,
              submittedAtUtc: '2026-12-11T00:00:00Z',
            },
          ],
        }}
        onRefreshStatus={handleRefreshPending}
      />,
    );
    expect(screen.getByText(/Request Pending Administrator Review/i)).toBeInTheDocument();
    pendingView.unmount();

    const handleRefreshSubmitErr = jest.fn();
    const submitErrView = renderWithQuery(
      <AccessRequestView
        status={{
          hasAccess: false,
          email: 'err@andortech.com',
          fullName: 'Error User',
          currentRole: null,
          requests: [],
        }}
        onRefreshStatus={handleRefreshSubmitErr}
      />,
    );
    await user.type(screen.getByLabelText(/Team & Access Reason/i), 'Requesting access for Q1');
    await user.click(screen.getByRole('button', { name: 'Submit Access Request' }));
    expect(await screen.findByText('Already pending')).toBeInTheDocument();
    submitErrView.unmount();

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
    jest.spyOn(api, 'getCalibrationAdjustments').mockResolvedValue([
      {
        employeeId: 'emp-1',
        performance: 3,
        potential: 2,
        reason: 'Strong execution',
        createdAtUtc: '2026-12-10T00:00:00Z',
      },
    ]);
    jest.spyOn(api, 'getCalibrationAudit').mockResolvedValue([
      {
        action: 'CalibrationOverride',
        beforeJson: '{"performance":2,"potential":2}',
        afterJson: '{"performance":3,"potential":2}',
        reason: 'Strong execution',
        actorId: 'admin-1',
        createdAtUtc: '2026-12-10T00:00:00Z',
      },
    ]);

    const auditCal = renderWithQuery(<CalibrationPage />);
    await user.click(await screen.findByRole('button', { name: /Audit/i }));
    expect(await screen.findByText(/Calibration Audit/i)).toBeInTheDocument();
    auditCal.unmount();

    mockAuth(employeeUser);
    jest.spyOn(api, 'getMyPeerNominations').mockResolvedValue([
      { id: 'nom-x', status: 'PendingL1' },
      { id: 'nom-y', status: 'Rejected' },
      { id: 'nom-z', status: 'Approved' },
    ]);
    jest.spyOn(api, 'getMyPeerFeedbackAggregate').mockResolvedValue({
      available: false,
      averageScore: null,
      responseCount: 1,
    });
    jest
      .spyOn(api, 'getMyPeerFeedbackInvitations')
      .mockResolvedValue([{ id: 'nom-done', employeeId: 'mgr-1', status: 'Approved', hasSubmitted: true }]);
    const nomView = renderWithQuery(<Feedback360Page />);
    expect(await screen.findByText('Feedback Sealed')).toBeInTheDocument();
    expect(screen.getByText('Submitted')).toBeInTheDocument();
    nomView.unmount();
  }, 15000);
});
