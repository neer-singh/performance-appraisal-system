import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { IdpPage } from '@/pages/IdpPage';
import { UserRole } from '@/types/enums';

jest.mock('@/context/AuthContext', () => ({ useAuth: jest.fn() }));
let canReview = false;
jest.mock('@/context/usePermissions', () => ({
  usePermissions: () => ({ can: () => canReview, isLoading: false }),
}));
jest.mock('@/lib/api', () => ({
  api: {
    getTeamGoals: jest.fn(),
    getPerson: jest.fn(),
    getMyIdp: jest.fn(),
    getEmployeeIdp: jest.fn(),
    saveMyIdp: jest.fn(),
    signIdp: jest.fn(),
    getMySkills: jest.fn(),
    getEmployeeSkills: jest.fn(),
  },
}));

const mockedApi = jest.mocked(api);
const person = {
  id: 'me',
  employeeCode: 'EMP-004',
  fullName: 'Niraj Singh',
  email: 'n@x.com',
  designation: 'UI Lead',
  departmentId: 'd',
  departmentName: 'ODC',
  l1ManagerName: 'Prangya',
  role: UserRole.Employee,
};
const emptyPlan = {
  cycleId: 'c1',
  employeeId: 'me',
  shortTermGoals: '',
  longTermGoals: '',
  strengths: '',
  areasForImprovement: '',
  developmentActivities: '',
  supportNeeded: '',
  progressTracking: '',
};

function renderIdp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <IdpPage />
    </QueryClientProvider>,
  );
}

describe('development plan', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    canReview = false;
    jest
      .mocked(useAuth)
      .mockReturnValue({ currentUser: person, activeCycle: { id: 'c1', name: 'Mid-year' } } as never);
    mockedApi.getTeamGoals.mockResolvedValue([] as never);
    mockedApi.getPerson.mockResolvedValue(person as never);
    mockedApi.getMyIdp.mockResolvedValue(emptyPlan as never);
    mockedApi.getMySkills.mockResolvedValue([{ skillName: 'React', years: 5, rating: 4 }] as never);
    mockedApi.saveMyIdp.mockResolvedValue(emptyPlan as never);
    mockedApi.signIdp.mockResolvedValue(emptyPlan as never);
  });

  it('lets the employee write, save and sign the plan', async () => {
    const user = userEvent.setup();
    renderIdp();
    expect(await screen.findByText('Individual Development Plan (IDP)')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: '4 out of 5 for React' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Short term goals'), 'Learn Azure');
    await user.click(screen.getByRole('button', { name: /Save draft/ }));
    await waitFor(() =>
      expect(mockedApi.saveMyIdp).toHaveBeenCalledWith(
        'c1',
        expect.objectContaining({ shortTermGoals: 'Learn Azure' }),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Sign and send to manager' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Sign and send to manager|Confirm|Yes/ }));
    await waitFor(() => expect(mockedApi.signIdp).toHaveBeenCalledWith('c1', 'me', ''));
  });

  it('shows a signed plan read-only and lets a manager sign it off', async () => {
    canReview = true;
    const user = userEvent.setup();
    jest.mocked(useAuth).mockReturnValue({
      currentUser: { ...person, id: 'boss' },
      activeCycle: { id: 'c1', name: 'Mid-year' },
    } as never);
    mockedApi.getTeamGoals.mockResolvedValue([
      { employeeId: 'me', employeeCode: 'EMP-004', fullName: 'Niraj Singh' },
    ] as never);
    mockedApi.getEmployeeSkills.mockResolvedValue([] as never);
    mockedApi.getEmployeeIdp.mockResolvedValue({
      ...emptyPlan,
      shortTermGoals: 'Learn Azure',
      employeeSignedAtUtc: '2026-03-13T00:00:00Z',
    } as never);
    renderIdp();
    await screen.findByText('Individual Development Plan (IDP)');
    await user.click(screen.getByRole('combobox', { name: 'Whose plan' }));
    await user.click(await screen.findByRole('option', { name: /Niraj Singh/ }));
    expect(await screen.findByText('Learn Azure')).toBeInTheDocument();
    expect(screen.queryByLabelText('Short term goals')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sign off as manager' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Sign off|Confirm|Yes/ }));
    await waitFor(() => expect(mockedApi.signIdp).toHaveBeenCalledWith('c1', 'me', ''));
  });
});
