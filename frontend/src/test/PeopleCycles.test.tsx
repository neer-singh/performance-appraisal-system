import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { PEOPLE_CSV_TEMPLATE, parseCsv, readPeopleCsv, toIsoDate } from '@/lib/peopleCsv';
import { AdminPortalPage } from '@/pages/AdminPortalPage';
import { PREVIEW_CYCLES, PREVIEW_DEPARTMENTS, PREVIEW_USERS, getPreviewTeamRows } from '@/test/fixtures';
import { CycleStatus } from '@/types/enums';

jest.mock('@/context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('@/lib/api', () => ({
  api: {
    getAdminUsers: jest.fn(),
    getAdminAccessRequests: jest.fn(),
    getDepartments: jest.fn(),
    getCycles: jest.fn(),
    getTeamGoals: jest.fn(),
    getCompetencyFrameworks: jest.fn(),
    updateCompetencyFramework: jest.fn(),
    saveCompetencyFramework: jest.fn(),
    importPeople: jest.fn(),
    createCycle: jest.fn(),
    updateCycle: jest.fn(),
    activateCycle: jest.fn(),
    unlockEmployeeGoals: jest.fn(),
    getLookup: jest.fn(),
  },
}));

const mockedApi = jest.mocked(api);
const draftCycle = {
  id: 'cycle-draft',
  name: 'Mid-year review',
  fiscalYear: 'FY 2026',
  status: CycleStatus.Draft,
  goalSettingStart: '2026-07-01',
  goalSettingEnd: '2026-07-31',
  reviewPeriodStart: '2025-09-01',
  reviewPeriodEnd: '2026-03-31',
  cycleType: 'MidYear' as const,
  minKras: 1,
  maxKras: 8,
  snapshotCount: 0,
  createdAtUtc: '2026-01-01T00:00:00Z',
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AdminPortalPage />
    </QueryClientProvider>,
  );
}

describe('people CSV helpers', () => {
  it('reads quoted cells, dates and the template', () => {
    expect(parseCsv('a,"b, c",d\r\n1,2,3\r\n')).toEqual([
      ['a', 'b, c', 'd'],
      ['1', '2', '3'],
    ]);
    expect(toIsoDate('03-06-2024')).toBe('2024-06-03');
    expect(toIsoDate('2024-06-03')).toBe('2024-06-03');
    expect(toIsoDate('31/02/2024')).toBeUndefined();
    const parsed = readPeopleCsv(PEOPLE_CSV_TEMPLATE);
    expect(parsed.problems).toEqual([]);
    expect(parsed.rows[0]).toMatchObject({
      employeeCode: 'EMP-101',
      project: 'Honeywell-ODC',
      managerCode: 'EMP-010',
      joinedOn: '2024-06-03',
      keyResponsibilities: 'Lead the UI team; mentor juniors',
    });
  });

  it('reports a missing column and a bad date', () => {
    expect(readPeopleCsv('Employee ID,Full name\r\nE1,Asha').problems[0]).toMatch(/Missing column/);
    const header = PEOPLE_CSV_TEMPLATE.split('\r\n')[0];
    const bad = readPeopleCsv(`${header}\r\nE1,Asha,a@x.com,Dev,P,,Employee,,not-a-date,`);
    expect(bad.problems[0]).toMatch(/Row 2/);
  });
});

describe('People & Cycles', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedApi.getAdminUsers.mockResolvedValue(
      PREVIEW_USERS.map((u, i) =>
        i === 1 ? { ...u, keyResponsibilities: 'Lead the UI team\nMentor juniors' } : u,
      ) as never,
    );
    mockedApi.getAdminAccessRequests.mockResolvedValue([] as never);
    mockedApi.getDepartments.mockResolvedValue(PREVIEW_DEPARTMENTS as never);
    mockedApi.getCycles.mockResolvedValue([...PREVIEW_CYCLES, draftCycle] as never);
    mockedApi.getTeamGoals.mockResolvedValue(getPreviewTeamRows('emp-prangya') as never);
    mockedApi.getCompetencyFrameworks.mockResolvedValue([
      { id: 'f1', name: 'Core', isActive: true, items: [{ id: 'i1', name: 'Teamwork' }] },
    ] as never);
    mockedApi.getLookup.mockResolvedValue(['Lead Engineer'] as never);
    mockedApi.importPeople.mockResolvedValue({
      created: 1,
      errors: [{ row: 3, message: 'Email exists' }],
    } as never);
    mockedApi.updateCompetencyFramework.mockResolvedValue({} as never);
    mockedApi.createCycle.mockResolvedValue({} as never);
    mockedApi.activateCycle.mockResolvedValue({} as never);
    mockedApi.unlockEmployeeGoals.mockResolvedValue({} as never);
    jest.mocked(useAuth).mockReturnValue({ activeCycle: PREVIEW_CYCLES[0] } as never);
  });

  it('lists people like the review form and opens their details', async () => {
    const user = userEvent.setup();
    renderPage();
    const second = PREVIEW_USERS[1];
    expect(
      await screen.findByRole('button', { name: `Show details of ${second.fullName}` }),
    ).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Job title' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Project or team' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: `Show details of ${second.fullName}` }));
    expect(await screen.findByText('Mentor juniors')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Search people'), 'zzzz');
    expect(await screen.findByText('No one matches this search.')).toBeInTheDocument();
  });

  it('imports people from a CSV sheet and lists skipped rows', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /Import from sheet/ }));
    const dialog = await screen.findByRole('dialog');
    const file = new File([PEOPLE_CSV_TEMPLATE], 'people.csv', { type: 'text/csv' });
    await user.upload(within(dialog).getByLabelText('People CSV file'), file);
    expect(await within(dialog).findByText('1 people found in the file.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(mockedApi.importPeople).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/1 people added/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Row 3: Email exists/)).toBeInTheDocument();
  });

  it('creates a review cycle with a review period and checks the dates', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Review cycles' }));
    expect(await screen.findByText(/Review period: Sep 2025 to Mar 2026/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /New review cycle/ }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Cycle name'), 'Mid-year 2026');
    const end = within(dialog).getByLabelText('Review period ends');
    await user.clear(end);
    await user.type(end, '2000-01-01');
    await user.click(within(dialog).getByRole('button', { name: 'Create cycle' }));
    expect(await screen.findByText('The review period must end after it starts.')).toBeInTheDocument();
    expect(mockedApi.createCycle).not.toHaveBeenCalled();
    await user.clear(end);
    await user.type(end, '2099-12-31');
    await user.click(within(dialog).getByRole('button', { name: 'Create cycle' }));
    await waitFor(() => expect(mockedApi.createCycle).toHaveBeenCalledTimes(1));
    expect(mockedApi.createCycle).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Mid-year 2026', cycleType: 'MidYear', reviewPeriodEnd: '2099-12-31' }),
    );
  });

  it('activates a draft cycle', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Review cycles' }));
    await user.click(await screen.findByRole('button', { name: 'Activate' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Activate' }));
    await waitFor(() => expect(mockedApi.activateCycle).toHaveBeenCalledWith('cycle-draft'));
  });

  it('shows competencies and reopens goals with a reason', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Competencies' }));
    expect(await screen.findByDisplayValue('Teamwork')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Use the 9 standard competencies' }));
    expect(screen.getByDisplayValue('Technical/Job Knowledge')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save competencies' }));
    await waitFor(() => expect(mockedApi.updateCompetencyFramework).toHaveBeenCalledTimes(1));
    expect(mockedApi.updateCompetencyFramework.mock.calls[0][1].items).toHaveLength(9);
    await user.click(screen.getByRole('tab', { name: 'Goal plans' }));
    const buttons = await screen.findAllByRole('button', { name: /Reopen goals/ });
    await user.click(buttons[0]);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Reason for reopening'), 'Scope changed');
    await user.click(within(dialog).getByRole('button', { name: 'Reopen goals' }));
    await waitFor(() => expect(mockedApi.unlockEmployeeGoals).toHaveBeenCalled());
  });
});
