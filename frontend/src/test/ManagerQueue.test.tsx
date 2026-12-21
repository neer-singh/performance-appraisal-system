import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { ManagerReviewsPage } from '@/pages/ManagerReviewsPage';

jest.mock('@/context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('@/pages/review/ManagerReviewEditor', () => ({
  ManagerReviewEditor: ({ selectedEmployee }: { selectedEmployee: { fullName: string } }) => (
    <p>editing {selectedEmployee.fullName}</p>
  ),
}));

describe('second-level queue', () => {
  it('lists reviews waiting for the senior manager and opens one', async () => {
    jest.mocked(useAuth).mockReturnValue({ activeCycle: { id: 'c1' }, selectedUserId: 'me' } as never);
    jest.spyOn(api, 'getTeamGoals').mockResolvedValue([
      { employeeId: 'a', fullName: 'Asha', relationship: 'Direct', status: 'Approved' },
      {
        employeeId: 'b',
        fullName: 'Bala',
        relationship: 'Skip-Level',
        status: 'Approved',
        l1ManagerName: 'Meera',
      },
    ] as never);
    jest
      .spyOn(api, 'getTeamReviewStatuses')
      .mockResolvedValue([{ employeeId: 'b', status: 'L1Submitted', selfSkipped: false }]);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ManagerReviewsPage />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Open Bala' }));
    expect(screen.getByText('editing Bala')).not.toBeNull();
    await user.type(screen.getByLabelText('Search your team'), 'ash');
    expect(screen.getByText('Meera')).not.toBeNull();
  });
});
