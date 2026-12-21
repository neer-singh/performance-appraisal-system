import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { AdminOpenCard } from '@/pages/people/AdminOpenCard';
import { DeleteRestoreTab } from '@/pages/people/DeleteRestoreTab';
import { ProjectListCard } from '@/pages/people/ProjectListCard';
import { CompetencyRatingsTable } from '@/pages/idp/CompetencyRatingsTable';
import { PeerFeedbackSection } from '@/pages/review/PeerFeedbackSection';
import { AppraisalReviewStatus } from '@/types/enums';
import type { EmployeeProfile } from '@/types/api';

jest.mock('@/context/AuthContext', () => ({ useAuth: jest.fn() }));

const show = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {ui}
    </QueryClientProvider>,
  );
const asha = { id: 'e1', fullName: 'Asha Rao', employeeCode: 'E-1', isActive: true } as EmployeeProfile;
const gone = { id: 'r1', label: 'Old goal', by: 'Admin', reason: 'Twice', deletedAtUtc: '2026-12-01' };

beforeEach(() => {
  jest.restoreAllMocks();
  jest.mocked(useAuth).mockReturnValue({
    activeCycle: { id: 'c1' },
    cycles: [{ id: 'd1', fiscalYear: 'FY 2027-28', status: 'Draft' }],
    currentUser: { id: 'me' },
  } as never);
});

describe('admin cards', () => {
  it('deletes a picked record with a reason and restores one', async () => {
    const user = userEvent.setup();
    jest.spyOn(api, 'getTrashItems').mockResolvedValue([{ id: 'g1', label: 'Wiki goal' }]);
    jest.spyOn(api, 'getDeletedRecords').mockResolvedValue([gone]);
    jest.spyOn(api, 'getDeletedOrgRecords').mockResolvedValue([]);
    const remove = jest.spyOn(api, 'deleteRecord').mockResolvedValue(gone);
    const restore = jest.spyOn(api, 'restoreRecord').mockResolvedValue(gone);
    show(<DeleteRestoreTab />);

    await user.type(screen.getByLabelText('Which one'), 'wiki');
    await user.click(await screen.findByRole('button', { name: 'Wiki goal' }));
    await user.type(screen.getByLabelText('Reason for deleting'), 'Added twice');
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(remove).toHaveBeenCalledWith('c1', { kind: 'goal', itemId: 'g1', reason: 'Added twice' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Restore Old goal' }));
    await waitFor(() => expect(restore).toHaveBeenCalledWith('r1'));
  });

  it('lists projects, adds one and deletes one', async () => {
    const user = userEvent.setup();
    jest.spyOn(api, 'getDepartments').mockResolvedValue([{ id: 'd1', name: 'Atlas' } as never]);
    const add = jest.spyOn(api, 'addDepartment').mockResolvedValue({} as never);
    const remove = jest.spyOn(api, 'deleteDepartment').mockRejectedValue(new Error('People are still here'));
    show(<ProjectListCard />);

    await user.type(screen.getByLabelText('New project or team'), 'Beacon');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(add).toHaveBeenCalledWith('Beacon'));
    const row = (await screen.findByText('Atlas')).closest('tr')!;
    await user.click(within(row).getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('d1'));
  });

  it('opens the chosen page for the chosen person', async () => {
    const user = userEvent.setup();
    show(<AdminOpenCard people={[asha]} />);
    await user.type(screen.getByLabelText('Whose record'), 'zz');
    expect(screen.getByText('Nobody matches.')).not.toBeNull();
    await user.clear(screen.getByLabelText('Whose record'));
    await user.type(screen.getByLabelText('Whose record'), 'ash');
    await user.click(screen.getByRole('button', { name: 'Asha Rao' }));
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(window.location.hash).toBe('#team-alignment');
    window.location.hash = '';
    sessionStorage.clear();
  });

  it('shows competency ratings and 360 feedback for a person', async () => {
    jest
      .spyOn(api, 'getCompetencyFrameworks')
      .mockResolvedValue([{ items: [{ id: 'i1', name: 'Teamwork' }] } as never]);
    jest.spyOn(api, 'getMyAppraisalReview').mockResolvedValue({
      status: AppraisalReviewStatus.SelfSubmitted,
      competencyRatings: [{ competencyItemId: 'i1', level: 'Self', score: 4 }],
    } as never);
    jest
      .spyOn(api, 'getFeedbackResults')
      .mockResolvedValue([{ id: 'f1', providerName: 'Ravi', score: 4, comment: 'Helps others' } as never]);
    show(
      <>
        <CompetencyRatingsTable cycleId="c1" person={asha} isSelf />
        <PeerFeedbackSection cycleId="c1" employeeId="e1" name="Asha Rao" />
      </>,
    );
    expect(await screen.findByText('Teamwork')).not.toBeNull();
    expect(screen.getByText('After final rating')).not.toBeNull();
    expect(await screen.findByText('Helps others')).not.toBeNull();
  });
});
