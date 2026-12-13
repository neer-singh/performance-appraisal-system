import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Button } from '@/components/ui/Button';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { api, setApiDevUserId } from '@/lib/api';
import { PREVIEW_CYCLES, PREVIEW_USERS } from '@/lib/previewData';

jest.mock('@/lib/api', () => ({
  api: {
    getUsersSwitcher: jest.fn(),
    getMe: jest.fn(),
    getMyAccessStatus: jest.fn(),
    getCycles: jest.fn(),
  },
  setApiDevUserId: jest.fn(),
}));

const mockedApi = jest.mocked(api);
const users = PREVIEW_USERS;
const cycles = [...PREVIEW_CYCLES, { ...PREVIEW_CYCLES[0], id: 'cycle-previous' }];
const preferredUser = users.find((user) => user.employeeCode === 'EMP-004')!;

function AuthProbe() {
  const auth = useAuth();
  const handleSwitchUser = () => auth.switchDevUser(users[1].id);
  const handleSelectCycle = () => auth.selectCycleId(cycles[1].id);
  const handleRefreshStatus = () => auth.refreshAccessStatus();

  return (
    <>
      <output data-testid="user">{auth.currentUser?.id ?? 'none'}</output>
      <output data-testid="selected-user">{auth.selectedUserId ?? 'none'}</output>
      <output data-testid="cycle">{auth.activeCycle?.id ?? 'none'}</output>
      <output data-testid="preview">{String(auth.isPreviewMode)}</output>
      <output data-testid="loading">{String(auth.isLoading)}</output>
      <output data-testid="auth-error">{String(auth.authError)}</output>
      <output data-testid="pending-email">{auth.pendingAccess?.email ?? 'none'}</output>
      <output data-testid="dev-users">{auth.devUsers.length}</output>
      <Button onClick={handleSelectCycle}>Select cycle</Button>
      <Button onClick={handleRefreshStatus}>Refresh status</Button>
      <Button onClick={handleSwitchUser}>Switch user</Button>
    </>
  );
}

function renderAuth(identityMode?: 'development' | 'cloudflare') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider identityMode={identityMode}>
        <AuthProbe />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AuthProvider development identity', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    mockedApi.getUsersSwitcher.mockResolvedValue(users);
    mockedApi.getMe.mockResolvedValue(preferredUser);
    mockedApi.getCycles.mockResolvedValue(cycles);
  });

  it('selects the preferred employee, persists user and cycle choices, and switches persona', async () => {
    renderAuth();
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent(preferredUser.id));
    expect(screen.getByTestId('preview')).toHaveTextContent('false');
    expect(screen.getByTestId('cycle')).toHaveTextContent(cycles[0].id);
    expect(localStorage.getItem('pas_active_user_id')).toBe(preferredUser.id);

    fireEvent.click(screen.getByRole('button', { name: 'Select cycle' }));
    await waitFor(() => expect(screen.getByTestId('cycle')).toHaveTextContent(cycles[1].id));
    fireEvent.click(screen.getByRole('button', { name: 'Switch user' }));
    await waitFor(() => expect(screen.getByTestId('selected-user')).toHaveTextContent(users[1].id));
    expect(setApiDevUserId).toHaveBeenCalledWith(users[1].id);
    expect(screen.getByTestId('dev-users')).toHaveTextContent(String(users.length));
  });

  it('recovers to preview data when the development user directory is unavailable', async () => {
    mockedApi.getUsersSwitcher.mockRejectedValue(new Error('directory unavailable'));

    renderAuth();

    await waitFor(() => expect(screen.getByTestId('preview')).toHaveTextContent('true'));
    expect(screen.getByTestId('user')).toHaveTextContent(preferredUser.id);
    expect(screen.getByTestId('dev-users')).toHaveTextContent(String(users.length));
    expect(screen.getByTestId('auth-error')).toHaveTextContent('false');
    expect(mockedApi.getMe).not.toHaveBeenCalled();
  });

  it('handles an empty directory without inventing a selected user', async () => {
    mockedApi.getUsersSwitcher.mockResolvedValue([]);

    renderAuth();

    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));
    expect(screen.getByTestId('user')).toHaveTextContent('none');
    expect(screen.getByTestId('selected-user')).toHaveTextContent('none');
    expect(mockedApi.getMe).not.toHaveBeenCalled();
    expect(mockedApi.getCycles).not.toHaveBeenCalled();
  });

  it('uses the stored valid user and exposes a failed profile query without loading cycles', async () => {
    localStorage.setItem('pas_active_user_id', users[0].id);
    mockedApi.getMe.mockRejectedValue(new Error('profile unavailable'));

    renderAuth();

    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));
    expect(screen.getByTestId('selected-user')).toHaveTextContent(users[0].id);
    expect(screen.getByTestId('user')).toHaveTextContent('none');
  });

  it('exposes pendingAccess in cloudflare mode when user is unmapped and refreshes when approved', async () => {
    mockedApi.getMe.mockRejectedValue(new Error('403 Forbidden'));
    mockedApi.getMyAccessStatus.mockResolvedValue({
      hasAccess: false,
      email: 'new.user@andortech.com',
      fullName: 'New User',
      currentRole: null,
      requests: [],
    });

    renderAuth('cloudflare');

    await waitFor(() =>
      expect(screen.getByTestId('pending-email')).toHaveTextContent('new.user@andortech.com'),
    );
    expect(screen.getByTestId('auth-error')).toHaveTextContent('false');
    expect(mockedApi.getUsersSwitcher).not.toHaveBeenCalled();

    mockedApi.getMe.mockResolvedValue(preferredUser);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh status' }));
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent(preferredUser.id));
  });

  it('sets authError in cloudflare mode when both profile and access status fail', async () => {
    mockedApi.getMe.mockRejectedValue(new Error('401 Unauthorized'));
    mockedApi.getMyAccessStatus.mockRejectedValue(new Error('401 Unauthorized'));

    renderAuth('cloudflare');

    await waitFor(() => expect(screen.getByTestId('auth-error')).toHaveTextContent('true'));
    expect(screen.getByTestId('pending-email')).toHaveTextContent('none');
  });
});
