import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { CycleProgressSection } from '@/pages/analytics/CycleProgressSection';

jest.mock('@/lib/api', () => ({ api: { getCycleProgress: jest.fn() } }));

const base = {
  employeeId: 'x',
  employeeCode: 'E',
  fullName: 'N',
  project: 'P',
  manager: 'Boss',
  goals: 'NotStarted',
  selfReview: 'NotStarted',
  managerReviewed: false,
  needsSeniorReview: false,
  seniorReviewed: false,
  calibrated: false,
  employeeSigned: false,
  managerSigned: false,
  idp: 'NotStarted',
};
const rows = [
  {
    ...base,
    employeeId: '1',
    employeeCode: 'E-1',
    fullName: 'Asha',
    project: 'Honeywell-ODC',
    goals: 'Approved',
    selfReview: 'Done',
    managerReviewed: true,
    calibrated: true,
    employeeSigned: true,
    managerSigned: true,
    idp: 'SignedOff',
  },
  {
    ...base,
    employeeId: '2',
    employeeCode: 'E-2',
    fullName: 'Ravi',
    project: 'Honeywell-ODC',
    goals: 'Draft',
  },
  {
    ...base,
    employeeId: '3',
    employeeCode: 'E-3',
    fullName: 'Meera',
    project: 'Platform',
    goals: 'Approved',
    needsSeniorReview: true,
  },
];

describe('cycle progress', () => {
  beforeEach(() => {
    jest.mocked(api.getCycleProgress).mockResolvedValue(rows as never);
  });

  it('counts each step and filters by who is still waiting', async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <CycleProgressSection cycleId="c1" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Asha')).toBeInTheDocument();
    // two of the three have approved goals; senior review only applies to the one person with a senior manager
    expect(screen.getByText('2 of 3')).toBeInTheDocument();
    expect(screen.getByText('0 of 1')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Still waiting on' }));
    await user.click(await screen.findByRole('option', { name: 'Waiting on: Goals approved' }));
    expect(screen.getByText('Ravi')).toBeInTheDocument();
    expect(screen.queryByText('Asha')).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText('Search progress'));
    await user.type(screen.getByLabelText('Search progress'), 'zzz');
    expect(await screen.findByText('No one matches these filters.')).toBeInTheDocument();
  });
});
