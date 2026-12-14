import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { AdminPortalPage } from '@/pages/AdminPortalPage';
import { getPreviewTeamRows, PREVIEW_CYCLES, PREVIEW_DEPARTMENTS, PREVIEW_USERS } from '@/test/fixtures';
import { AccessRequestStatus, CycleStatus, UserRole } from '@/types/enums';
import { chooseOption } from '@/test/selectHelpers';

jest.mock('@/context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('@/lib/api', () => ({
  api: {
    getAdminUsers: jest.fn(),
    getAdminAccessRequests: jest.fn(),
    reviewAccessRequest: jest.fn(),
    getDepartments: jest.fn(),
    getTeamGoals: jest.fn(),
    getCompetencyFrameworks: jest.fn(),
    saveCompetencyFramework: jest.fn(),
    createUser: jest.fn(),
    updateUser: jest.fn(),
    createCycle: jest.fn(),
    activateCycle: jest.fn(),
    unlockEmployeeGoals: jest.fn(),
    getDirectory: jest.fn(),
    updateCycle: jest.fn(),
    deleteCycle: jest.fn(),
    closeCycle: jest.fn(),
    reopenCycle: jest.fn(),
    getCyclePending: jest.fn(),
    updateCompetencyFramework: jest.fn(),
    deleteCompetencyFramework: jest.fn(),
  },
}));

const mockedUseAuth = jest.mocked(useAuth);
const mockedApi = jest.mocked(api);
const isoDay = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const today = isoDay(0);
const inThirtyDays = isoDay(30);
const draftCycle = {
  id: 'cycle-draft',
  name: 'Mid-Year Review',
  fiscalYear: 'FY 2026-27',
  status: CycleStatus.Draft,
  goalSettingStart: '2026-07-01',
  goalSettingEnd: '2026-07-31',
  snapshotCount: 0,
};

function renderAdmin() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AdminPortalPage />
    </QueryClientProvider>,
  );
}

async function pickManager(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Reports to/i), 'Nir');
  await user.click(await screen.findByRole('button', { name: /Niraj Singh\s*Lead/ }));
}

describe('admin portal workflows', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(mockedApi.createUser).mockResolvedValue({} as never);
    jest.mocked(mockedApi.updateUser).mockResolvedValue({} as never);
    jest.mocked(mockedApi.createCycle).mockResolvedValue({} as never);
    jest.mocked(mockedApi.activateCycle).mockResolvedValue({} as never);
    jest.mocked(mockedApi.unlockEmployeeGoals).mockResolvedValue({} as never);
    jest.mocked(mockedApi.getAdminUsers).mockResolvedValue(PREVIEW_USERS as never);
    jest.mocked(mockedApi.getAdminAccessRequests).mockResolvedValue([] as never);
    jest.mocked(mockedApi.reviewAccessRequest).mockResolvedValue({} as never);
    jest.mocked(mockedApi.getDepartments).mockResolvedValue(PREVIEW_DEPARTMENTS as never);
    jest.mocked(mockedApi.getTeamGoals).mockResolvedValue(getPreviewTeamRows('emp-prangya') as never);
    jest.mocked(mockedApi.getCompetencyFrameworks).mockResolvedValue([] as never);
    jest.mocked(mockedApi.saveCompetencyFramework).mockResolvedValue({} as never);
    jest
      .mocked(mockedApi.getDirectory)
      .mockResolvedValue([
        { id: 'emp-niraj', fullName: 'Niraj Singh', designation: 'Lead', departmentName: 'Engineering' },
      ] as never);
    mockedUseAuth.mockReturnValue({
      cycles: [...PREVIEW_CYCLES, draftCycle],
      activeCycle: PREVIEW_CYCLES[0],
      selectedUserId: 'emp-prangya',
    } as never);
  });

  it('creates an employee after assigning the required manager', async () => {
    const user = userEvent.setup();
    renderAdmin();
    await user.click(screen.getByRole('button', { name: 'Add User' }));

    await pickManager(user);
    expect(screen.getByRole('button', { name: /^Remove .*Niraj/ })).toBeInTheDocument();

    await user.clear(screen.getByPlaceholderText('EMP-006'));
    await user.type(screen.getByPlaceholderText('EMP-006'), 'EMP-006');
    await user.type(screen.getByPlaceholderText('e.g., Rohan Verma'), 'Rohan Verma');
    await user.type(screen.getByPlaceholderText('rohan@andortech.com'), 'rohan@example.test');
    await user.type(screen.getByPlaceholderText('QA Engineer'), 'QA Engineer');
    await user.click(screen.getByRole('button', { name: 'Create User' }));

    await waitFor(() => {
      expect(mockedApi.createUser).toHaveBeenCalledWith(
        expect.objectContaining({
          employeeCode: 'EMP-006',
          fullName: 'Rohan Verma',
          email: 'rohan@example.test',
          designation: 'QA Engineer',
          role: UserRole.Employee,
          l1ManagerId: 'emp-niraj',
        }),
      );
    });
    expect(screen.queryByRole('heading', { name: 'Add User to Organization' })).not.toBeInTheDocument();
  });

  it('updates directory records and validates audit reasons for governance unlocks', async () => {
    const user = userEvent.setup();
    renderAdmin();
    await user.click((await screen.findAllByRole('button', { name: /Edit Role \/ Manager/i }))[2]);
    const userName = screen.getAllByRole('textbox')[0];
    await user.clear(userName);
    await user.type(userName, 'Kavita Rao Updated');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => {
      expect(mockedApi.updateUser).toHaveBeenCalledWith(
        'emp-kavita',
        expect.objectContaining({ fullName: 'Kavita Rao Updated' }),
      );
    });

    await user.click(screen.getByRole('tab', { name: 'Goal plans' }));
    await user.click((await screen.findAllByRole('button', { name: 'Reopen goals' }))[0]);
    const reason = screen.getByPlaceholderText(/Role transition/i);
    await user.type(reason, 'No');
    expect(screen.getAllByRole('button', { name: 'Reopen goals' }).at(-1)!).toBeDisabled();
    await user.clear(reason);
    await user.type(reason, 'Approved role transition');
    await user.click(screen.getAllByRole('button', { name: 'Reopen goals' }).at(-1)!);
    await waitFor(() => {
      expect(mockedApi.unlockEmployeeGoals).toHaveBeenCalledWith(
        PREVIEW_CYCLES[0].id,
        expect.any(String),
        'Approved role transition',
      );
    });
  });

  it('activates a draft cycle and enforces a valid appraisal window', async () => {
    const user = userEvent.setup();
    renderAdmin();
    await user.click(screen.getByRole('tab', { name: /Appraisal cycles/i }));
    expect(screen.getByText('Mid-Year Review')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Activate cycle/i }));
    await user.click(screen.getByRole('button', { name: 'Activate' }));
    await waitFor(() => expect(mockedApi.activateCycle).toHaveBeenCalledWith('cycle-draft'));

    await user.click(screen.getByRole('button', { name: 'Create Appraisal Cycle' }));
    await user.type(screen.getByPlaceholderText(/FY 2026-27 Mid-Year Review/i), 'Quarterly Review');
    const dateInputs = screen.getAllByDisplayValue(today);
    await user.clear(dateInputs[0]);
    await user.type(dateInputs[0], '2030-08-01');
    const endInput = screen.getAllByDisplayValue(inThirtyDays)[0];
    await user.clear(endInput);
    await user.type(endInput, '2030-07-01');
    await user.tab();
    expect(await screen.findByText('End date must be on or after start date')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Draft Cycle' })).toBeDisabled();

    await user.clear(endInput);
    await user.type(endInput, '2030-08-31');
    await user.tab();
    await user.click(screen.getByRole('button', { name: 'Create Draft Cycle' }));
    await waitFor(() =>
      expect(mockedApi.createCycle).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Quarterly Review',
          goalSettingStart: '2030-08-01',
          goalSettingEnd: '2030-08-31',
        }),
      ),
    );
  });

  it('creates a scoped competency rubric with between four and six criteria', async () => {
    const user = userEvent.setup();
    mockedUseAuth.mockReturnValue({
      cycles: [...PREVIEW_CYCLES, draftCycle],
      activeCycle: PREVIEW_CYCLES[0],
      selectedUserId: 'emp-prangya',
    } as never);

    renderAdmin();
    await user.click(screen.getByRole('tab', { name: /Competencies/i }));
    await user.click(screen.getByRole('button', { name: /Add Competency Framework/i }));
    await user.type(screen.getByPlaceholderText(/Engineering Leadership Rubric/i), 'Engineering Core Skills');

    await user.click(screen.getByRole('button', { name: /Add Criterion/i }));
    await user.click(screen.getAllByRole('button', { name: 'Remove' })[4]);
    for (let index = 1; index <= 4; index += 1) {
      await user.type(screen.getByPlaceholderText(`Criterion ${index} name *`), `Skill ${index}`);
      if (index === 1) {
        const top = screen.getAllByLabelText('Rating 5 · Outstanding')[0];
        await user.clear(top);
        await user.type(top, 'Expert');
      }
    }

    const scopeSelects = screen.getAllByRole('combobox');
    await chooseOption(user, scopeSelects[0], 'Manager');
    await chooseOption(user, scopeSelects[1], PREVIEW_DEPARTMENTS[0].name);
    await user.click(screen.getByRole('button', { name: 'Save Framework' }));

    await waitFor(() => {
      expect(mockedApi.saveCompetencyFramework).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Engineering Core Skills',
          role: UserRole.Manager,
          departmentId: PREVIEW_DEPARTMENTS[0].id,
          items: expect.arrayContaining([
            expect.objectContaining({
              name: 'Skill 1',
              behavioralAnchors: '1: Needs guidance; 3: Consistently meets bar; 5: Expert',
            }),
          ]),
        }),
      );
    });
    expect(screen.queryByRole('heading', { name: 'Create Competency Framework' })).not.toBeInTheDocument();
  });

  it('approves and denies pending self-service access requests', async () => {
    const user = userEvent.setup();
    mockedUseAuth.mockReturnValue({
      cycles: [...PREVIEW_CYCLES, draftCycle],
      activeCycle: PREVIEW_CYCLES[0],
      selectedUserId: 'emp-prangya',
    } as never);
    jest.mocked(mockedApi.getAdminAccessRequests).mockResolvedValue([
      {
        id: 'req-1',
        email: 'rohan@andortech.com',
        fullName: 'Rohan Verma',
        requestedRole: UserRole.Employee,
        reason: 'Engineering IC onboarding',
        status: AccessRequestStatus.Pending,
        submittedAtUtc: '2026-12-11T10:00:00Z',
      },
      {
        id: 'req-2',
        email: 'temp@andortech.com',
        fullName: 'Temp Contractor',
        requestedRole: UserRole.Employee,
        reason: 'Temporary access',
        status: AccessRequestStatus.Pending,
        submittedAtUtc: '2026-12-11T09:00:00Z',
      },
    ] as never);

    renderAdmin();
    await user.click(await screen.findByRole('tab', { name: /Access requests \(2\)/i }));

    await user.click(screen.getAllByRole('button', { name: 'Approve' })[0]);
    await pickManager(user);
    await user.click(screen.getByRole('button', { name: /Approve & Onboard User/i }));

    await waitFor(() =>
      expect(mockedApi.reviewAccessRequest).toHaveBeenCalledWith(
        'req-1',
        expect.objectContaining({
          decision: 'Approved',
          assignedRole: UserRole.Employee,
          departmentId: PREVIEW_DEPARTMENTS[0].id,
        }),
      ),
    );

    await user.click(screen.getAllByRole('button', { name: 'Deny' })[1]);
    await user.type(screen.getByPlaceholderText(/External contractor/i), 'Contractor ineligible');
    await user.click(screen.getByRole('button', { name: 'Confirm Deny' }));

    await waitFor(() =>
      expect(mockedApi.reviewAccessRequest).toHaveBeenCalledWith(
        'req-2',
        expect.objectContaining({
          decision: 'Denied',
          decisionNote: 'Contractor ineligible',
        }),
      ),
    );
  });

  it('shows the server reason when saving a user, cycle or framework fails', async () => {
    const user = userEvent.setup();
    jest.mocked(mockedApi.createUser).mockRejectedValue(new Error('Email address is already in use.'));
    jest.mocked(mockedApi.updateUser).mockRejectedValue(new Error('Update refused'));
    jest.mocked(mockedApi.createCycle).mockRejectedValue(new Error('Cycle refused'));
    jest.mocked(mockedApi.saveCompetencyFramework).mockRejectedValue(new Error('Framework refused'));
    renderAdmin();

    await user.click(screen.getByRole('button', { name: 'Add User' }));
    await user.type(screen.getByPlaceholderText('e.g., Rohan Verma'), 'Rohan Verma');
    await user.type(screen.getByPlaceholderText('rohan@andortech.com'), 'rohan@example.test');
    await user.type(screen.getByPlaceholderText('QA Engineer'), 'QA Engineer');
    await pickManager(user);
    await user.click(screen.getByRole('button', { name: 'Create User' }));
    expect(await screen.findByText(/already in use/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click((await screen.findAllByRole('button', { name: /Edit Role \/ Manager/i }))[2]);
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByText(/Update refused/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'Create Appraisal Cycle' }));
    await user.type(screen.getByPlaceholderText(/FY 2026-27 Mid-Year Review/i), 'Quarterly Review');
    await user.click(screen.getByRole('button', { name: 'Create Draft Cycle' }));
    expect((await screen.findAllByText(/Cycle refused/)).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('tab', { name: /Competencies/i }));
    expect(await screen.findByRole('button', { name: /Add Competency Framework/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Add Competency Framework/i }));
    expect(screen.getByText('To save, name criterion 1, 2, 3, 4.')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText(/Engineering Leadership Rubric/i), 'Core');
    for (let index = 1; index <= 4; index += 1) {
      await user.type(screen.getByPlaceholderText(`Criterion ${index} name *`), `Skill ${index}`);
    }
    await user.click(screen.getByRole('button', { name: 'Save Framework' }));
    expect((await screen.findAllByText(/Framework refused/)).length).toBeGreaterThan(0);
  });

  it('edits and soft-deletes draft cycles and frameworks, and filters people', async () => {
    const user = userEvent.setup();
    jest.mocked(mockedApi.updateCycle).mockResolvedValue(undefined as never);
    jest.mocked(mockedApi.deleteCycle).mockRejectedValueOnce(new Error('Delete refused'));
    jest.mocked(mockedApi.deleteCompetencyFramework).mockResolvedValue(undefined as never);
    jest.mocked(mockedApi.updateCompetencyFramework).mockResolvedValue({} as never);
    jest.mocked(mockedApi.getCompetencyFrameworks).mockResolvedValue([
      {
        id: 'fw-1',
        name: 'Core',
        items: [1, 2, 3, 4].map((n) => ({
          id: `i${n}`,
          name: `Skill ${n}`,
          behavioralAnchors: '1: Low; 5: High',
        })),
      },
    ] as never);
    renderAdmin();

    const filter = screen.getByRole('textbox', { name: 'Search people' });
    await user.type(filter, 'nobody-at-all');
    expect(screen.queryAllByRole('button', { name: /Edit Role \/ Manager/i })).toHaveLength(0);
    await user.clear(filter);

    await user.click(screen.getByRole('tab', { name: /Appraisal cycles/i }));
    await user.click(screen.getAllByRole('button', { name: 'Edit' }).at(-1)!);
    await user.click(screen.getByRole('button', { name: 'Save cycle' }));
    await waitFor(() =>
      expect(mockedApi.updateCycle).toHaveBeenCalledWith(
        'cycle-draft',
        expect.objectContaining({ name: 'Mid-Year Review' }),
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Activate cycle' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockedApi.activateCycle).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.type(screen.getByRole('textbox', { name: 'Reason for deleting' }), 'Created twice');
    await user.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!);
    expect(await screen.findByText(/Delete refused/)).toBeInTheDocument();
    expect(mockedApi.deleteCycle).toHaveBeenCalledWith('cycle-draft', 'Created twice');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('tab', { name: /Competencies/i }));
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save Framework' }));
    await waitFor(() =>
      expect(mockedApi.updateCompetencyFramework).toHaveBeenCalledWith(
        'fw-1',
        expect.objectContaining({ name: 'Core' }),
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.type(screen.getByRole('textbox', { name: 'Reason for deleting' }), 'No longer used');
    await user.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!);
    await waitFor(() =>
      expect(mockedApi.deleteCompetencyFramework).toHaveBeenCalledWith('fw-1', 'No longer used'),
    );
  });

  it('closes an active cycle after showing unfinished work, and reopens a closed one', async () => {
    const user = userEvent.setup();
    mockedUseAuth.mockReturnValue({
      cycles: [
        { ...draftCycle, id: 'open', name: 'Open one', status: CycleStatus.Active },
        { ...draftCycle, id: 'shut', name: 'Shut one', status: CycleStatus.Closed },
      ],
      activeCycle: PREVIEW_CYCLES[0],
      selectedUserId: 'emp-prangya',
    } as never);
    jest
      .mocked(mockedApi.getCyclePending)
      .mockResolvedValue({ goalPlans: 2, reviews: 1, feedback: 0, compensation: 0 } as never);
    jest.mocked(mockedApi.closeCycle).mockRejectedValueOnce(new Error('Close refused'));
    jest.mocked(mockedApi.reopenCycle).mockResolvedValue(undefined as never);
    renderAdmin();
    await user.click(screen.getByRole('tab', { name: /Appraisal cycles/i }));

    await user.click(screen.getByRole('button', { name: 'Close cycle' }));
    expect(await screen.findByText(/goal plans: 2, reviews: 1/)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Close cycle' }).at(-1)!);
    expect(await screen.findByText(/Close refused/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'Reopen cycle' }));
    await user.type(screen.getByRole('textbox', { name: 'Reason for reopening' }), 'Late corrections');
    await user.click(screen.getByRole('button', { name: 'Reopen' }));
    await waitFor(() => expect(mockedApi.reopenCycle).toHaveBeenCalledWith('shut', 'Late corrections'));
  });
});
