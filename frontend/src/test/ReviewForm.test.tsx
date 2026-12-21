import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { chooseOption } from '@/test/selectHelpers';
import { OVERALL_RATINGS, suggestOverallRating } from '@/lib/reviewForm';
import { ReviewFormPage } from '@/pages/ReviewFormPage';
import { UserRole } from '@/types/enums';

jest.mock('@/context/AuthContext', () => ({ useAuth: jest.fn() }));
let mockManager = false;
jest.mock('@/context/usePermissions', () => ({
  usePermissions: () => ({
    can: (permission: string) => mockManager && permission !== 'reviews.private',
    isLoading: false,
  }),
}));
jest.mock('@/lib/api', () => ({
  api: {
    getTeamGoals: jest.fn(),
    getPerson: jest.fn(),
    getMyGoals: jest.fn(),
    getEmployeeGoals: jest.fn(),
    getMyAppraisalReview: jest.fn(),
    getEmployeeAppraisalReview: jest.fn(),
    getCompetencyFrameworks: jest.fn(),
    signReview: jest.fn(),
  },
}));

const mockedApi = jest.mocked(api);
const person = {
  id: 'me',
  employeeCode: 'EMP-004',
  fullName: 'Niraj Singh',
  email: 'n@x.com',
  designation: 'Senior Software Engineer',
  departmentId: 'd',
  departmentName: 'Honeywell-ODC',
  l1ManagerName: 'Shekhar Vagu',
  role: UserRole.Employee,
  keyResponsibilities: 'Lead the UI team\nMentor juniors',
};
const review = {
  id: 'r1',
  cycleId: 'c1',
  employeeId: 'me',
  goalPlanId: 'g',
  status: 'L2Submitted',
  l1SubmittedAtUtc: '2026-02-24T00:00:00Z',
  calibratedAtUtc: '2026-03-01T00:00:00Z',
  l1Strengths: 'Strong delivery',
  l1GrowthAreas: 'Cross-team RFCs',
  developmentPlan: 'Azure training',
  overallRating: 'Exceeds Expectations',
  overallComments: 'Great half-year',
  kraWeightPercent: 70,
  competencyWeightPercent: 30,
  selfRatings: [],
  managerKraRatings: [],
  competencyRatings: [{ competencyItemId: 'i1', reviewerId: 'm', level: 'L1', score: 4 }],
};

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ReviewFormPage />
    </QueryClientProvider>,
  );
}

describe('review form', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockManager = false;
    jest.mocked(useAuth).mockReturnValue({
      currentUser: person,
      activeCycle: {
        id: 'c1',
        name: 'Mid-year',
        reviewPeriodStart: '2025-09-01',
        reviewPeriodEnd: '2026-03-31',
      },
    } as never);
    mockedApi.getTeamGoals.mockResolvedValue([] as never);
    mockedApi.getPerson.mockResolvedValue(person as never);
    mockedApi.getMyGoals.mockResolvedValue({
      status: 'Approved',
      kras: [
        {
          id: 'k1',
          title: 'Quality releases',
          description: 'd',
          category: 'Objective',
          status: 'Completed',
          managerRating: 4,
        },
      ],
    } as never);
    mockedApi.getMyAppraisalReview.mockResolvedValue(review as never);
    mockedApi.getCompetencyFrameworks.mockResolvedValue([
      { id: 'f', name: 'Core', isActive: true, items: [{ id: 'i1', name: 'Teamwork' }] },
    ] as never);
    mockedApi.signReview.mockResolvedValue(review as never);
  });

  it('fills the form from the live data and lets the employee sign once it is final', async () => {
    const user = userEvent.setup();
    renderForm();
    expect(await screen.findByText(/Niraj Singh · EMP-004/)).toBeInTheDocument();
    expect(screen.getByText('Honeywell-ODC')).toBeInTheDocument();
    expect(screen.getByText('Shekhar Vagu')).toBeInTheDocument();
    expect(screen.getByText('Sep 2025 to Mar 2026')).toBeInTheDocument();
    expect(screen.getByText('Mentor juniors')).toBeInTheDocument();
    expect(screen.getByText('Goal 1: Quality releases')).toBeInTheDocument();
    expect(screen.getByText('Teamwork')).toBeInTheDocument();
    expect(screen.getByText('Azure training')).toBeInTheDocument();
    expect(screen.getByText('Great half-year')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sign as employee' }));
    await waitFor(() => expect(mockedApi.signReview).toHaveBeenCalledWith('c1', 'me'));
    expect(screen.queryByRole('button', { name: 'Sign as manager' })).not.toBeInTheDocument();
  });

  it('does not offer the employee signature before the review is final', async () => {
    mockedApi.getMyAppraisalReview.mockResolvedValue({ ...review, calibratedAtUtc: null } as never);
    renderForm();
    expect(await screen.findByText(/Niraj Singh · EMP-004/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign as employee' })).not.toBeInTheDocument();
  });

  it('lets the manager fill the ratings on the form when it is their turn', async () => {
    const user = userEvent.setup();
    mockManager = true;
    mockedApi.getTeamGoals.mockResolvedValue([
      { employeeId: 'e2', fullName: 'Aarav Mehta', employeeCode: 'EMP-005', relationship: 'Direct (L1)' },
    ] as never);
    mockedApi.getEmployeeGoals.mockResolvedValue({ status: 'Approved', kras: [] } as never);
    mockedApi.getEmployeeAppraisalReview.mockResolvedValue({ ...review, status: 'SelfSubmitted' } as never);
    renderForm();
    await screen.findByText(/Niraj Singh · EMP-004/);
    await chooseOption(user, screen.getByLabelText('Whose form'), 'Aarav Mehta (EMP-005)');
    expect(await screen.findByRole('button', { name: 'Submit Manager Review' })).toBeInTheDocument();
    expect(screen.getByLabelText('Rating for Teamwork')).toBeInTheDocument();
  });

  it('suggests an overall rating from the score', () => {
    expect(OVERALL_RATINGS).toHaveLength(5);
    expect(suggestOverallRating(4.6)).toBe('Outstanding');
    expect(suggestOverallRating(3.67)).toBe('Exceeds Expectations');
    expect(suggestOverallRating(2.5)).toBe('Meets Expectations');
    expect(suggestOverallRating(1.6)).toBe('Needs Improvement');
    expect(suggestOverallRating(1)).toBe('Unsatisfactory');
    expect(suggestOverallRating(null)).toBeNull();
  });
});
