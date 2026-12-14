import React, { useCallback, useEffect, useState } from 'react';
import { SessionContext } from '@/components/auth/sessionContext';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { AlertBanner } from '@/components/ui/Feedback';
import { FormField, Input } from '@/components/ui/Form';
import { Flex } from '@/components/ui/Layout';
import { DesktopBrandPill } from '@/components/ui/BrandLockup';
import { SESSION_EXPIRED_EVENT } from '@/lib/api';
import {
  LoginError,
  loginWithPassword,
  logoutSession,
  refreshSession,
  type SessionUser,
} from '@/lib/session';

type GateState =
  | { status: 'checking' }
  | { status: 'signed-out'; notice?: string }
  | { status: 'signed-in'; user: SessionUser };

export function PasswordLoginGate({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<GateState>({ status: 'checking' });

  useEffect(() => {
    let cancelled = false;
    void refreshSession().then((session) => {
      if (!cancelled)
        setState(session ? { status: 'signed-in', user: session.user } : { status: 'signed-out' });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onExpired = () => {
      queryClient.clear();
      setState({ status: 'signed-out', notice: 'Your session ended. Sign in again.' });
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [queryClient]);

  const signOut = useCallback(async () => {
    await logoutSession();
    queryClient.clear();
    setState({ status: 'signed-out' });
  }, [queryClient]);

  if (state.status === 'checking') {
    return (
      <Flex className="min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Loading…
      </Flex>
    );
  }

  const handleSignedIn = (user: SessionUser) => {
    queryClient.clear();
    setState({ status: 'signed-in', user });
  };

  if (state.status === 'signed-out') {
    return <LoginPage notice={state.notice} onSignedIn={handleSignedIn} />;
  }

  return (
    <SessionContext.Provider value={{ user: state.user, signOut }}>
      {/* Keyed by user so every provider and cache below starts fresh for the next person. */}
      <React.Fragment key={state.user.id}>{children}</React.Fragment>
    </SessionContext.Provider>
  );
}

export function LoginPage({
  notice,
  onSignedIn,
}: {
  notice?: string;
  onSignedIn: (user: SessionUser) => void;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleUsernameChange = (event: React.ChangeEvent<HTMLInputElement>) =>
    setUsername(event.target.value);
  const handlePasswordChange = (event: React.ChangeEvent<HTMLInputElement>) =>
    setPassword(event.target.value);
  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    void handleSubmit(event);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!username.trim() || !password) {
      setError('Enter your username and password.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const session = await loginWithPassword(username.trim(), password);
      onSignedIn(session.user);
    } catch (err) {
      setError(err instanceof LoginError ? err.message : 'Sign-in failed.');
      setSubmitting(false);
    }
  };

  return (
    <Flex className="min-h-screen items-center justify-center bg-sidebar-deep p-4">
      <Flex direction="col" gap="5" className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-xl">
        <DesktopBrandPill />
        <Flex direction="col" gap="1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-foreground">Sign in</h1>
          <p className="text-sm text-muted-foreground">Use your AndorTech username, for example rakesh.</p>
        </Flex>
        {notice && !error && <AlertBanner tone="info">{notice}</AlertBanner>}
        {error && <AlertBanner tone="error">{error}</AlertBanner>}
        <form onSubmit={handleFormSubmit} noValidate>
          <Flex direction="col" gap="4">
            <FormField label="Username" htmlFor="login-username">
              <Input
                id="login-username"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={handleUsernameChange}
                autoFocus
              />
            </FormField>
            <FormField label="Password" htmlFor="login-password">
              <Input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={handlePasswordChange}
              />
            </FormField>
            <Button type="submit" size="lg" disabled={submitting} className="w-full">
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </Flex>
        </form>
      </Flex>
    </Flex>
  );
}
