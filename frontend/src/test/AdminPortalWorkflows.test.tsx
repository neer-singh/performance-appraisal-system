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
  },
}));

const mockedUseAuth = jest.mocked(useAuth);
const mockedApi = jest.mocked(api);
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

describe('admin portal workflows', () => {
  beforeEach(() => {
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

    const role = screen.getAllByRole('combobox')[0];
    await chooseOption(user, role, 'Manager');
    await user.click(screen.getByRole('button', { name: /^Remove / }));
    await chooseOption(user, role, 'Employee');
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

    await user.click(screen.getByRole('button', { name: /Goal Governance & Unlock/i }));
    await user.click((await screen.findAllByRole('button', { name: 'Unlock' }))[0]);
    const reason = screen.getByPlaceholderText(/Role transition/i);
    await user.type(reason, 'No');
    expect(screen.getByRole('button', { name: /Confirm Unlock & Log Audit/i })).toBeDisabled();
    await user.clear(reason);
    await user.type(reason, 'Approved role transition');
    await user.click(screen.getByRole('button', { name: /Confirm Unlock & Log Audit/i }));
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
    await user.click(screen.getByRole('button', { name: /Appraisal Cycles/i }));
    expect(screen.getByText('Mid-Year Review')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Activate & Snapshot Org/i }));
    await waitFor(() => expect(mockedApi.activateCycle).toHaveBeenCalledWith('cycle-draft'));

    await user.click(screen.getByRole('button', { name: 'Create Appraisal Cycle' }));
    await user.type(screen.getByPlaceholderText(/FY 2026-27 Mid-Year Review/i), 'Quarterly Review');
    const dateInputs = screen.getAllByDisplayValue('2026-07-01');
    await user.clear(dateInputs[0]);
    await user.type(dateInputs[0], '2026-08-01');
    const endInput = screen.getAllByDisplayValue('2026-07-31')[0];
    await user.clear(endInput);
    await user.type(endInput, '2026-07-01');
    await user.tab();
    expect(await screen.findByText('End date must be on or after start date')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Draft Cycle' })).toBeDisabled();

    await user.clear(endInput);
    await user.type(endInput, '2026-08-31');
    await user.tab();
    await user.click(screen.getByRole('button', { name: 'Create Draft Cycle' }));
    await waitFor(() =>
      expect(mockedApi.createCycle).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Quarterly Review',
          goalSettingStart: '2026-08-01',
          goalSettingEnd: '2026-08-31',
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
    await user.click(screen.getByRole('button', { name: /Competency Frameworks/i }));
    await user.click(screen.getByRole('button', { name: /Add Competency Framework/i }));
    await user.type(screen.getByPlaceholderText(/Engineering Leadership Rubric/i), 'Engineering Core Skills');

    await user.click(screen.getByRole('button', { name: /Add Criterion/i }));
    await user.click(screen.getAllByRole('button', { name: 'Remove' })[4]);
    for (let index = 1; index <= 4; index += 1) {
      await user.type(screen.getByPlaceholderText(`Criterion ${index} name *`), `Skill ${index}`);
      if (index === 1) {
        await user.clear(screen.getAllByPlaceholderText(/Behavioral anchors/i)[0]);
        await user.type(screen.getAllByPlaceholderText(/Behavioral anchors/i)[0], '1: Developing; 5: Expert');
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
          items: expect.arrayContaining([expect.objectContaining({ name: 'Skill 1' })]),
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
    await user.click(await screen.findByRole('button', { name: /Access Requests \(2\)/i }));

    await user.click(screen.getAllByRole('button', { name: 'Approve' })[0]);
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

    await user.click(screen.getByRole('button', { name: /Competency Frameworks/i }));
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
});
