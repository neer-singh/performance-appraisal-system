import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { useAuth } from '@/context/AuthContext';
import { api, httpClient } from '@/lib/api';
import { Flex } from '@/components/ui/Layout';
import { CalibrationPage } from '@/pages/CalibrationPage';
import { CompensationPage } from '@/pages/CompensationPage';
import { GrowthPipPage } from '@/pages/GrowthPipPage';
import { SelfReviewPage } from '@/pages/SelfReviewPage';
import { UserRole } from '@/types/enums';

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
      selectedUserId: manager.id,
      currentUser: manager as never,
      cycles: [],
      activeCycle: { id: 'cycle-1', fiscalYear: 'FY 2026-27' } as never,
      isLoading: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      selectCycleId: jest.fn(),
    });
  });

  it('renders the live calibration empty state when no sessions or reports exist', async () => {
    mockedUseAuth.mockReturnValue({
      selectedUserId: manager.id,
      currentUser: manager as never,
      cycles: [],
      activeCycle: { id: 'cycle-1', fiscalYear: 'FY 2026-27' } as never,
      isLoading: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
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
      selectedUserId: manager.id,
      currentUser: manager as never,
      cycles: [],
      activeCycle: { id: 'cycle-1', fiscalYear: 'FY 2026-27' } as never,
      isLoading: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
      selectCycleId: jest.fn(),
    });
    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([] as never);

    renderScreen(<GrowthPipPage />);

    expect(
      await screen.findByText('No employees are available in your authorized PIP scope.'),
    ).toBeInTheDocument();
  });

  it('renders the live compensation dashboard for an empty authorized roster', async () => {
    mockedUseAuth.mockReturnValue({
      selectedUserId: manager.id,
      currentUser: manager as never,
      cycles: [],
      activeCycle: { id: 'cycle-1', fiscalYear: 'FY 2026-27' } as never,
      isLoading: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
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
      selectedUserId: 'employee-1',
      currentUser: { ...manager, id: 'employee-1', role: UserRole.Employee } as never,
      cycles: [],
      activeCycle: null,
      isLoading: false,
      authError: false,
      pendingAccess: null,
      refreshAccessStatus: jest.fn(),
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
  });
});
