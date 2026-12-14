import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Button } from '@/components/ui/Button';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { CycleStatus, UserRole } from '@/types/enums';

jest.mock('@/lib/api', () => ({
  api: { getMe: jest.fn(), getMyAccessStatus: jest.fn(), getCycles: jest.fn() },
}));

const mockedApi = jest.mocked(api);
const me = { id: 'emp-1', fullName: 'Asha Rao', role: UserRole.Employee } as never;
const cycles = [
  { id: 'cycle-active', status: CycleStatus.Active },
  { id: 'cycle-previous', status: CycleStatus.Draft },
] as never;

function AuthProbe() {
  const auth = useAuth();
  const handleSelectCycle = () => auth.selectCycleId('cycle-previous');
  const handleRefreshStatus = () => auth.refreshAccessStatus();

  return (
    <>
      <output data-testid="user">{auth.currentUser?.id ?? 'none'}</output>
      <output data-testid="selected-user">{auth.selectedUserId ?? 'none'}</output>
      <output data-testid="cycle">{auth.activeCycle?.id ?? 'none'}</output>
      <output data-testid="loading">{String(auth.isLoading)}</output>
      <output data-testid="auth-error">{String(auth.authError)}</output>
      <output data-testid="pending-email">{auth.pendingAccess?.email ?? 'none'}</output>
      <Button onClick={handleSelectCycle}>Select cycle</Button>
      <Button onClick={handleRefreshStatus}>Refresh status</Button>
    </>
  );
}

function renderAuth() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AuthProvider session identity', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedApi.getMe.mockResolvedValue(me);
    mockedApi.getCycles.mockResolvedValue(cycles);
  });

  it('loads the signed-in user and lets them pick a cycle', async () => {
    renderAuth();

    await waitFor(() => expect(screen.getByTestId('cycle')).toHaveTextContent('cycle-active'));
    expect(screen.getByTestId('user')).toHaveTextContent('emp-1');
    expect(screen.getByTestId('selected-user')).toHaveTextContent('emp-1');
    fireEvent.click(screen.getByRole('button', { name: 'Select cycle' }));
    await waitFor(() => expect(screen.getByTestId('cycle')).toHaveTextContent('cycle-previous'));
  });

  it('shows pending access for an unmapped user and refreshes once approved', async () => {
    mockedApi.getMe.mockRejectedValue(new Error('403 Forbidden'));
    mockedApi.getMyAccessStatus.mockResolvedValue({
      hasAccess: false,
      email: 'new.user@andortech.com',
      fullName: 'New User',
      currentRole: null,
      requests: [],
    });

    renderAuth();

    await waitFor(() =>
      expect(screen.getByTestId('pending-email')).toHaveTextContent('new.user@andortech.com'),
    );
    expect(screen.getByTestId('auth-error')).toHaveTextContent('false');
    expect(mockedApi.getCycles).not.toHaveBeenCalled();

    mockedApi.getMe.mockResolvedValue(me);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh status' }));
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('emp-1'));
  });

  it('reports an auth error when both profile and access status fail', async () => {
    mockedApi.getMe.mockRejectedValue(new Error('401 Unauthorized'));
    mockedApi.getMyAccessStatus.mockRejectedValue(new Error('401 Unauthorized'));

    renderAuth();

    await waitFor(() => expect(screen.getByTestId('auth-error')).toHaveTextContent('true'));
    expect(screen.getByTestId('pending-email')).toHaveTextContent('none');
  });
});
