import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuth } from '@/context/AuthContext';
import { api, httpClient } from '@/lib/api';
import { Flex } from '@/components/ui/Layout';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { CalibrationPage } from '@/pages/CalibrationPage';
import { CompensationPage } from '@/pages/CompensationPage';
import { Feedback360Page } from '@/pages/Feedback360Page';
import { GrowthPipPage } from '@/pages/GrowthPipPage';
import { ManagerReviewsPage } from '@/pages/ManagerReviewsPage';
import { SelfReviewPage } from '@/pages/SelfReviewPage';
import { TeamGoalsPage } from '@/pages/TeamGoalsPage';
import { UserRole } from '@/types/enums';
import { chooseOption } from '@/test/selectHelpers';

jest.mock('@/context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('@/components/charts/EChartBox', () => ({
  EChartBox: ({ height }: { height?: number }) => <Flex data-testid="chart" style={{ height }} />,
}));

const mockedUseAuth = jest.mocked(useAuth);
const originalAdapter = httpClient.defaults.adapter;
const manager = {
  id: 'emp-kavita',
  role: UserRole.Manager,
  fullName: 'Kavita Rao',
};

function renderScreen(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('preview and analytics screens', () => {
  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    mockedUseAuth.mockReturnValue({
      devUsers: [manager as never],
      selectedUserId: manager.id,
      currentUser: manager as never,
      cycles: [],
      activeCycle: { id: 'cycle-1', fiscalYear: 'FY 2026-27' } as never,
      isLoading: false,
      isPreviewMode: true,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      switchDevUser: jest.fn(),
      selectCycleId: jest.fn(),
    });
  });

  it('updates calibration bands, switches roster views, and locks and unlocks editing', async () => {
    const user = userEvent.setup();
    renderScreen(<CalibrationPage />);

    expect(await screen.findByTestId('calibration-page')).toBeInTheDocument();
    const ratings = screen.getAllByLabelText('Calibrated rating for Aarav Mehta');
    await chooseOption(user, ratings[0], /^5 · Role Model/);
    expect(screen.getAllByText('5 · Role Model').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Lock Calibration/i }));
    expect(ratings[0]).toBeDisabled();
    expect(screen.getByText('Locked')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Unlock Calibration/i }));
    expect(ratings[0]).toBeEnabled();

    await user.click(screen.getByRole('tab', { name: /Roster \(3\)/i }));
    expect(screen.getByText('Roster Calibration & Moderation')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: '9-Box' }));
    expect(screen.getByText('3×3 9-Box Talent Matrix')).toBeInTheDocument();
  });

  it('renders preview analytics and role-gates live analytics', async () => {
    renderScreen(<AnalyticsPage />);
    expect(await screen.findByTestId('people-analytics-page')).toBeInTheDocument();
    expect(screen.getByText('Rating Bell Curve (Demo Only)')).toBeInTheDocument();
    expect(screen.getAllByTestId('chart')).toHaveLength(3);

    mockedUseAuth.mockReturnValue({
      devUsers: [manager as never],
      selectedUserId: manager.id,
      currentUser: { ...manager, role: UserRole.Employee } as never,
      cycles: [],
      activeCycle: { id: 'cycle-1', fiscalYear: 'FY 2026-27' } as never,
      isLoading: false,
      isPreviewMode: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      switchDevUser: jest.fn(),
      selectCycleId: jest.fn(),
    });
    const { unmount } = renderScreen(<AnalyticsPage />);
    await waitFor(() => {
      expect(screen.getByText('People analytics are available to managers and HR only.')).toBeInTheDocument();
    });
    unmount();
  });

  it('filters team rows and submits a non-empty change request from the review drawer', async () => {
    const user = userEvent.setup();
    renderScreen(<TeamGoalsPage />);
    expect(await screen.findByTestId('team-goals-page')).toBeInTheDocument();
    expect(screen.getByText('Total Reports')).toBeInTheDocument();
    expect(screen.getAllByText('Aarav Mehta').length).toBeGreaterThan(0);

    const search = screen.getByPlaceholderText('Search employee or department...');
    await user.type(search, 'no match');
    expect(screen.queryByText('Aarav Mehta')).not.toBeInTheDocument();
    await user.clear(search);

    await user.click(screen.getAllByRole('button', { name: 'Review' })[0]);
    expect(await screen.findByRole('dialog')).toHaveTextContent('Aarav Mehta — Goal Plan');
    await user.click(screen.getByRole('button', { name: /Request Changes/i }));
    const sendBack = screen.getByRole('button', { name: 'Send Back for Revision' });
    expect(sendBack).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText(/Please refine KPI targets/i), {
      target: { value: '  Refine the target values  ' },
    });
    expect(sendBack).toBeEnabled();
    await user.click(sendBack);
    await waitFor(() => {
      expect(screen.getAllByText('Changes Requested').length).toBeGreaterThan(0);
      expect(screen.queryByRole('heading', { name: 'Request Changes on Goal Plan' })).not.toBeInTheDocument();
    });
  });

  it('adds a peer nomination and defaults an empty team to Engineering', async () => {
    const user = userEvent.setup();
    renderScreen(<Feedback360Page />);

    await user.click(screen.getByRole('button', { name: /Nominate Peer/i }));
    await user.type(screen.getByLabelText('Peer Full Name'), '  Morgan Lee  ');
    await user.click(screen.getByRole('button', { name: 'Send Nomination' }));

    expect(screen.getByText('Peer Rater Nominations (5)')).toBeInTheDocument();
    expect(screen.getByText('Morgan Lee')).toBeInTheDocument();
    expect(screen.getByText('Engineering')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('clamps compensation adjustments and toggles eligible recommendations', async () => {
    const user = userEvent.setup();
    renderScreen(<CompensationPage />);

    const incrementInputs = screen.getAllByLabelText('Increment percentage for Aarav Mehta');
    await user.clear(incrementInputs[0]);
    await user.type(incrementInputs[0], '14');
    expect(incrementInputs[0]).toHaveValue(11);

    const kavitaCheckboxes = screen.getAllByLabelText('Select Kavita Rao');
    await user.click(kavitaCheckboxes[0]);
    expect(screen.getByRole('button', { name: /Approve Selected \(1\)/i })).toBeEnabled();

    const priyaCheckboxes = screen.getAllByLabelText('Select Priya Nair');
    expect(priyaCheckboxes[0]).toBeDisabled();
  });

  it('saves coaching check-ins and switches between milestones, check-ins, and access details', async () => {
    const user = userEvent.setup();
    renderScreen(<GrowthPipPage />);

    await user.click(screen.getByRole('tab', { name: /Check-Ins/ }));
    expect(screen.getByText('Weekly 1:1 Check-In Log')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Access' }));
    expect(screen.getByText('Privacy & Access Notice')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Milestones/ }));
    expect(screen.getByText('Milestone Action Plan (60-Day Coaching Plan)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Log Check-In/i }));
    await user.type(
      screen.getByPlaceholderText(/Summarize milestone progress/i),
      '  Reviewed upcoming service objectives  ',
    );
    await user.click(screen.getByRole('button', { name: 'Save Check-In' }));
    expect(screen.getByText('Reviewed upcoming service objectives')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('updates self-review scores and locks ratings after confirming submission', async () => {
    const user = userEvent.setup();
    renderScreen(<SelfReviewPage />);

    expect(await screen.findByTestId('self-review-page')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: '5' })[0]);
    expect(screen.getByText('4.36 / 5.00')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Submit Self-Review' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Submit Self-Review' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Submission' }));
    expect(await screen.findByRole('button', { name: 'Self-Review Submitted' })).toBeDisabled();
    expect(screen.getAllByRole('button', { name: '5' })[0]).toBeDisabled();
  });

  it('switches L2 review sections, edits the rating, and confirms or returns a review', async () => {
    const user = userEvent.setup();
    renderScreen(<ManagerReviewsPage />);

    expect(await screen.findByTestId('manager-reviews-page')).toBeInTheDocument();
    await chooseOption(user, screen.getByLabelText('Select employee review'), /^Priya Nair/);
    expect(screen.getByText(/Reviewing: Priya Nair/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Competencies (4)' }));
    expect(screen.getByText('Core Competency Behavioral Rubric')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'KRA Ratings' }));
    await chooseOption(user, screen.getByLabelText('L2 rating'), '5 / 5');
    await user.clear(screen.getByLabelText('L2 skip-level commentary'));
    await user.type(screen.getByLabelText('L2 skip-level commentary'), 'Validated the release evidence.');

    await user.click(screen.getByRole('button', { name: 'Save Draft' }));
    expect(screen.getByText('L2 review draft saved locally.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Return to L1/i }));
    expect(screen.getByText(/Review returned to L1 Manager/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm L2 Review' }));
    expect(screen.getByText(/L2 Skip-Level review confirmed at 5\/5 for Priya Nair/)).toBeInTheDocument();
  });

  it('renders the live calibration empty state when no sessions or reports exist', async () => {
    mockedUseAuth.mockReturnValue({
      devUsers: [manager as never],
      selectedUserId: manager.id,
      currentUser: manager as never,
      cycles: [],
      activeCycle: { id: 'cycle-1', fiscalYear: 'FY 2026-27' } as never,
      isLoading: false,
      isPreviewMode: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      switchDevUser: jest.fn(),
      selectCycleId: jest.fn(),
    });
    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([] as never);
    jest.spyOn(api, 'getCalibrationSessions').mockResolvedValue([] as never);

    renderScreen(<CalibrationPage />);

    expect(await screen.findByTestId('calibration-page')).toBeInTheDocument();
    expect(
      screen.getByText('An Admin must create a calibration session before adjustments can be saved.'),
    ).toBeInTheDocument();
    expect(screen.getByText('No employees in your calibration scope.')).toBeInTheDocument();
  });

  it('renders the live PIP scope empty state for managers without reports', async () => {
    mockedUseAuth.mockReturnValue({
      devUsers: [manager as never],
      selectedUserId: manager.id,
      currentUser: manager as never,
      cycles: [],
      activeCycle: { id: 'cycle-1', fiscalYear: 'FY 2026-27' } as never,
      isLoading: false,
      isPreviewMode: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      switchDevUser: jest.fn(),
      selectCycleId: jest.fn(),
    });
    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([] as never);

    renderScreen(<GrowthPipPage />);

    expect(
      await screen.findByText('No employees are available in your authorized PIP scope.'),
    ).toBeInTheDocument();
  });

  it('shows live feedback invitations and lets employees submit peer nominations', async () => {
    const user = userEvent.setup();
    const employee = { ...manager, id: 'emp-self', fullName: 'Alex Employee', role: UserRole.Employee };
    mockedUseAuth.mockReturnValue({
      devUsers: [manager as never, employee as never],
      selectedUserId: employee.id,
      currentUser: employee as never,
      cycles: [],
      activeCycle: { id: 'cycle-1', fiscalYear: 'FY 2026-27' } as never,
      isLoading: false,
      isPreviewMode: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      switchDevUser: jest.fn(),
      selectCycleId: jest.fn(),
    });
    jest.spyOn(api, 'getMyPeerNominations').mockResolvedValue([] as never);
    jest.spyOn(api, 'getMyPeerFeedbackAggregate').mockResolvedValue({
      available: false,
      averageScore: 0,
      responseCount: 0,
    } as never);
    jest.spyOn(api, 'getMyPeerFeedbackInvitations').mockResolvedValue([] as never);
    const nominatePeers = jest.spyOn(api, 'nominatePeers').mockResolvedValue(undefined as never);

    renderScreen(<Feedback360Page />);

    expect(await screen.findByTestId('feedback-360-page')).toBeInTheDocument();
    expect(screen.getByText('No approved peer-feedback invitations.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Nominate Peers/i }));
    await user.click(screen.getByLabelText(/Kavita Rao/));
    await user.click(screen.getByRole('button', { name: /Submit 1 Nomination/i }));
    await waitFor(() => expect(nominatePeers).toHaveBeenCalledWith('cycle-1', ['emp-kavita']));
  });

  it('renders the live compensation dashboard for an empty authorized roster', async () => {
    mockedUseAuth.mockReturnValue({
      devUsers: [manager as never],
      selectedUserId: manager.id,
      currentUser: manager as never,
      cycles: [],
      activeCycle: { id: 'cycle-1', fiscalYear: 'FY 2026-27' } as never,
      isLoading: false,
      isPreviewMode: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      switchDevUser: jest.fn(),
      selectCycleId: jest.fn(),
    });
    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([] as never);
    jest.spyOn(api, 'getCycleCompensation').mockResolvedValue([] as never);

    renderScreen(<CompensationPage />);

    expect(await screen.findByTestId('compensation-page')).toBeInTheDocument();
    expect(screen.getByText('0.0%')).toBeInTheDocument();
    expect(screen.getByText('Merit & Promotion Recommendations')).toBeInTheDocument();
  });

  it('shows live access and missing-cycle safeguards for role-restricted workflows', async () => {
    const liveContext = {
      devUsers: [],
      selectedUserId: 'employee-1',
      currentUser: { ...manager, id: 'employee-1', role: UserRole.Employee } as never,
      cycles: [],
      activeCycle: null,
      isLoading: false,
      isPreviewMode: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      switchDevUser: jest.fn(),
      selectCycleId: jest.fn(),
    };

    mockedUseAuth.mockReturnValue(liveContext as never);
    const compensation = renderScreen(<CompensationPage />);
    expect(await screen.findByText('No active appraisal cycle is available.')).toBeInTheDocument();
    compensation.unmount();

    const pip = renderScreen(<GrowthPipPage />);
    expect(await screen.findByText('No active appraisal cycle is available.')).toBeInTheDocument();
    pip.unmount();

    const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => ({
      data: [],
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });
    httpClient.defaults.adapter = adapter;
    const selfReview = renderScreen(<SelfReviewPage />);
    expect(
      await screen.findByText(/Self-review opens after your goal plan is approved/i),
    ).toBeInTheDocument();
    selfReview.unmount();

    mockedUseAuth.mockReturnValue({
      ...liveContext,
      currentUser: { ...manager, role: UserRole.Employee } as never,
      activeCycle: { id: 'cycle-1', fiscalYear: 'FY 2026-27' } as never,
    } as never);
    const calibration = renderScreen(<CalibrationPage />);
    expect(await screen.findByText('Calibration is available to managers and HR only.')).toBeInTheDocument();
    calibration.unmount();

    mockedUseAuth.mockReturnValue({
      ...liveContext,
      currentUser: { ...manager, role: UserRole.Admin } as never,
    } as never);
    const feedback = renderScreen(<Feedback360Page />);
    expect(
      await screen.findByText('360° feedback is available to employees and managers.'),
    ).toBeInTheDocument();
    feedback.unmount();
  });
});
