import axios from 'axios';

/** The signed-in user as the gateway returns it from /api/auth/login and /api/auth/refresh. */
export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
}

export interface AuthSession {
  accessToken: string;
  expiresInSeconds: number;
  user: SessionUser;
}

/**
 * Username/password sessions. The short-lived access token lives only in memory; the
 * refresh token is an HttpOnly cookie set by the gateway, so a page reload restores the
 * session through /api/auth/refresh without the token ever touching localStorage.
 */
export const authClient = axios.create({
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

let accessToken: string | null = null;
let refreshInFlight: Promise<AuthSession | null> | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export class LoginError extends Error {}

export async function loginWithPassword(username: string, password: string): Promise<AuthSession> {
  try {
    const { data } = await authClient.post<AuthSession>('/api/auth/login', { username, password });
    accessToken = data.accessToken;
    return data;
  } catch (err) {
    const status = axios.isAxiosError(err) ? (err.response?.status ?? 0) : 0;
    if (status === 401) throw new LoginError('Invalid username or password.');
    if (status === 429) throw new LoginError('Too many attempts. Wait a minute and try again.');
    throw new LoginError('Sign-in is unavailable right now. Try again shortly.');
  }
}

/** Swaps the refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshSession(): Promise<AuthSession | null> {
  refreshInFlight ??= authClient
    .post<AuthSession>('/api/auth/refresh')
    .then(({ data }) => {
      accessToken = data.accessToken;
      return data;
    })
    .catch(() => {
      accessToken = null;
      return null;
    })
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

export async function logoutSession(): Promise<void> {
  const token = accessToken;
  accessToken = null;
  try {
    await authClient.post('/api/auth/logout', undefined, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  } catch {
    // The local session is already gone; a failed server call only leaves a refresh token to expire.
  }
}
