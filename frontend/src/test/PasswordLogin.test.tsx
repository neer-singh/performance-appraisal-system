import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { PasswordLoginGate } from '@/components/auth/PasswordLoginGate';
import { useSession } from '@/components/auth/sessionContext';
import { Button } from '@/components/ui/Button';
import { Flex } from '@/components/ui/Layout';
import { SESSION_EXPIRED_EVENT, httpClient } from '@/lib/api';
import {
  authClient,
  getAccessToken,
  loginWithPassword,
  logoutSession,
  refreshSession,
  setAccessToken,
} from '@/lib/session';

const user = { id: 'u-1', fullName: 'Rakesh Mandal', email: 'rakesh@andortech.com', role: 'Employee' };
const session = (token = 'token-1') => ({ accessToken: token, expiresInSeconds: 900, user });

type Reply = { status: number; data?: unknown };
type Route = (config: InternalAxiosRequestConfig) => Reply;

function adapterFor(route: Route): AxiosAdapter {
  return async (config) => {
    const reply = route(config);
    const response = {
      data: reply.data,
      status: reply.status,
      statusText: String(reply.status),
      headers: {},
      config,
    };
    if (reply.status >= 400) {
      throw new AxiosError(`HTTP ${reply.status}`, undefined, config, undefined, response);
    }
    return response;
  };
}

const originalAuthAdapter = authClient.defaults.adapter;
const originalHttpAdapter = httpClient.defaults.adapter;

beforeEach(() => setAccessToken(null));
afterEach(() => {
  authClient.defaults.adapter = originalAuthAdapter;
  httpClient.defaults.adapter = originalHttpAdapter;
  setAccessToken(null);
});

describe('session client', () => {
  it('signs in, keeps the token in memory and maps failures to friendly messages', async () => {
    const calls: string[] = [];
    let status = 200;
    authClient.defaults.adapter = adapterFor((config) => {
      calls.push(`${config.method} ${config.url} ${String(config.data)}`);
      return status === 200 ? { status, data: session() } : { status };
    });

    await expect(loginWithPassword('rakesh', 'pw')).resolves.toMatchObject({ user });
    expect(getAccessToken()).toBe('token-1');
    expect(calls[0]).toBe('post /api/auth/login {"username":"rakesh","password":"pw"}');

    status = 401;
    await expect(loginWithPassword('rakesh', 'bad')).rejects.toThrow('Invalid username or password.');
    status = 429;
    await expect(loginWithPassword('rakesh', 'bad')).rejects.toThrow('Too many attempts');
    status = 503;
    await expect(loginWithPassword('rakesh', 'bad')).rejects.toThrow('Sign-in is unavailable');
  });

  it('shares one refresh call, clears the token when refresh fails and logs out with the bearer', async () => {
    let refreshCount = 0;
    let refreshOk = true;
    let logoutAuth: unknown;
    authClient.defaults.adapter = adapterFor((config) => {
      if (config.url === '/api/auth/refresh') {
        refreshCount += 1;
        return refreshOk ? { status: 200, data: session('token-2') } : { status: 401 };
      }
      logoutAuth = AxiosHeaders.from(config.headers).get('Authorization');
      return { status: 500 };
    });

    const [a, b] = await Promise.all([refreshSession(), refreshSession()]);
    expect(refreshCount).toBe(1);
    expect(a?.accessToken).toBe('token-2');
    expect(b).toBe(a);

    await logoutSession();
    expect(logoutAuth).toBe('Bearer token-2');
    expect(getAccessToken()).toBeNull();

    await logoutSession();
    refreshOk = false;
    setAccessToken('stale');
    await expect(refreshSession()).resolves.toBeNull();
    expect(getAccessToken()).toBeNull();
  });
});

describe('api client with a password session', () => {
  it('sends the bearer token, renews once on 401 and signals an ended session', async () => {
    setAccessToken('old');
    const seen: Array<string | null> = [];
    let apiFails = 1;
    httpClient.defaults.adapter = adapterFor((config) => {
      seen.push(AxiosHeaders.from(config.headers).get('Authorization') as string | null);
      if (apiFails > 0) {
        apiFails -= 1;
        return { status: 401 };
      }
      return { status: 200, data: { ok: true } };
    });
    let refreshOk = true;
    authClient.defaults.adapter = adapterFor(() =>
      refreshOk ? { status: 200, data: session('new') } : { status: 401 },
    );

    const ok = await httpClient.get('/api/org/me');
    expect(ok.data).toEqual({ ok: true });
    expect(seen).toEqual(['Bearer old', 'Bearer new']);

    const expired = jest.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);
    apiFails = 1;
    refreshOk = false;
    await expect(httpClient.get('/api/org/me')).rejects.toBeInstanceOf(AxiosError);
    expect(expired).toHaveBeenCalledTimes(1);

    // Without a session a 401 is passed straight through.
    apiFails = 1;
    await expect(httpClient.get('/api/org/me')).rejects.toBeInstanceOf(AxiosError);
    window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
  });

  it('does not retry a request twice', async () => {
    setAccessToken('t');
    let attempts = 0;
    httpClient.defaults.adapter = adapterFor(() => {
      attempts += 1;
      return { status: 401 };
    });
    authClient.defaults.adapter = adapterFor(() => ({ status: 200, data: session('t2') }));

    await expect(httpClient.get('/api/x')).rejects.toBeInstanceOf(AxiosError);
    expect(attempts).toBe(2);
  });
});

function SignedInProbe() {
  const current = useSession();
  const handleSignOut = () => {
    void current?.signOut();
  };
  return (
    <Flex direction="row">
      <span>Hello {current?.user.fullName}</span>
      <Button onClick={handleSignOut}>Sign out now</Button>
    </Flex>
  );
}

function renderGate() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <PasswordLoginGate>
        <SignedInProbe />
      </PasswordLoginGate>
    </QueryClientProvider>,
  );
}

describe('PasswordLoginGate', () => {
  it('shows the sign-in page, validates input, signs in and signs out', async () => {
    let loginOk = false;
    authClient.defaults.adapter = adapterFor((config) => {
      if (config.url === '/api/auth/refresh') return { status: 401 };
      if (config.url === '/api/auth/login')
        return loginOk ? { status: 200, data: session() } : { status: 401 };
      return { status: 200, data: {} };
    });

    renderGate();
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter your username and password.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: ' rakesh ' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Invalid username or password.')).toBeTruthy();

    loginOk = true;
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Hello Rakesh Mandal')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out now' }));
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();
  });

  it('signs in with Enter when the browser filled the fields without telling React', async () => {
    authClient.defaults.adapter = adapterFor((config) => {
      if (config.url === '/api/auth/refresh') return { status: 401 };
      if (config.url === '/api/auth/login') return { status: 200, data: session() };
      return { status: 200, data: {} };
    });

    renderGate();
    const username = (await screen.findByLabelText('Username')) as HTMLInputElement;
    const password = screen.getByLabelText('Password') as HTMLInputElement;
    username.value = 'rakesh'; // what autofill does: no change event
    password.value = 'saved-password';
    fireEvent.submit(password.form as HTMLFormElement); // pressing Enter in the field submits its form
    expect(await screen.findByText('Hello Rakesh Mandal')).toBeTruthy();
  });

  it('restores a session from the refresh cookie and returns to sign-in when it ends', async () => {
    authClient.defaults.adapter = adapterFor(() => ({ status: 200, data: session() }));

    renderGate();
    expect(await screen.findByText('Hello Rakesh Mandal')).toBeTruthy();

    act(() => {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    });
    await waitFor(() => expect(screen.getByText('Your session ended. Sign in again.')).toBeTruthy());
  });

  it('returns null outside password mode', () => {
    function Probe() {
      return <span>{useSession() === null ? 'no session' : 'session'}</span>;
    }
    render(<Probe />);
    expect(screen.getByText('no session')).toBeTruthy();
  });
});
