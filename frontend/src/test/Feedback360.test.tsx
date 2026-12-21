import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { Feedback360Page } from '@/pages/Feedback360Page';
import { UserRole } from '@/types/enums';

jest.mock('@/context/AuthContext', () => ({ useAuth: jest.fn() }));

function renderAs(role: UserRole) {
  jest.mocked(useAuth).mockReturnValue({
    currentUser: { id: 'me', fullName: 'Me', role },
    activeCycle: { id: 'c1', fiscalYear: 'FY 2026-27' },
  } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Feedback360Page />
    </QueryClientProvider>,
  );
}

const person = (id: string, fullName: string) => ({
  id,
  fullName,
  designation: 'Engineer',
  departmentName: 'Platform',
});

describe('360 feedback', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('gives an employee only the feedback asked of them', async () => {
    jest
      .spyOn(api, 'getMyFeedbackTasks')
      .mockResolvedValue([{ id: 'r1', employeeName: 'Asha', submittedAtUtc: null }]);
    const submit = jest.spyOn(api, 'submitFeedback').mockResolvedValue({ id: 'r1', employeeName: 'Asha' });
    const user = userEvent.setup();
    renderAs(UserRole.Employee);

    await user.click(await screen.findByRole('button', { name: 'Give feedback on Asha' }));
    await user.type(await screen.findByLabelText('Feedback comment for Asha'), 'Helpful');
    await user.click(screen.getByRole('radio', { name: '3 out of 5 for Asha' }));
    await user.click(screen.getByRole('button', { name: 'Submit Feedback' }));

    await waitFor(() => expect(submit).toHaveBeenCalledWith('c1', 'r1', { score: 3, comment: 'Helpful' }));
    expect(screen.queryByText('Request feedback')).not.toBeInTheDocument();
  });

  it('lets a manager search for people and request feedback', async () => {
    jest.spyOn(api, 'getMyFeedbackTasks').mockResolvedValue([]);
    jest.spyOn(api, 'getFeedbackResults').mockResolvedValue([]);
    const search = jest
      .spyOn(api, 'getDirectory')
      .mockImplementation(async (q) =>
        q.startsWith('R') ? [person('e1', 'Rakesh')] : [person('p1', 'Niraj')],
      );
    const request = jest.spyOn(api, 'requestFeedback').mockResolvedValue([]);
    const user = userEvent.setup();
    renderAs(UserRole.Manager);

    await user.type(await screen.findByLabelText('About whom'), 'Rak');
    await user.click(await screen.findByRole('button', { name: /Rakesh\s*Engineer/ }));
    await user.type(await screen.findByLabelText('Ask these people'), 'Nir');
    await user.click(await screen.findByRole('button', { name: /Niraj\s*Engineer/ }));
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() => expect(request).toHaveBeenCalledWith('c1', 'e1', { providerIds: ['p1'], note: '' }));
    expect(search).toHaveBeenCalledWith('Rak', true);
  });
});
