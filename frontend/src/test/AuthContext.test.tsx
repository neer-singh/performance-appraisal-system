import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Button } from '@/components/ui/Button';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { CycleStatus, UserRole } from '@/types/enums';

jest.mock('@/lib/api', () => ({
  api: { getMe: jest.fn(), getCycles: jest.fn() },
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

  return (
    <>
      <output data-testid="user">{auth.currentUser?.id ?? 'none'}</output>
      <output data-testid="selected-user">{auth.selectedUserId ?? 'none'}</output>
      <output data-testid="cycle">{auth.activeCycle?.id ?? 'none'}</output>
      <output data-testid="loading">{String(auth.isLoading)}</output>
      <output data-testid="auth-error">{String(auth.authError)}</output>
      <Button onClick={handleSelectCycle}>Select cycle</Button>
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

  it('reports an auth error when the profile cannot be loaded', async () => {
    mockedApi.getMe.mockRejectedValue(new Error('401 Unauthorized'));

    renderAuth();

    await waitFor(() => expect(screen.getByTestId('auth-error')).toHaveTextContent('true'));
    expect(mockedApi.getCycles).not.toHaveBeenCalled();
  });
});
