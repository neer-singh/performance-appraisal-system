import React, { useCallback, useEffect, useState } from 'react';
import { SessionContext } from '@/components/auth/sessionContext';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { AlertBanner } from '@/components/ui/Feedback';
import { FormField, Input } from '@/components/ui/Form';
import { Flex } from '@/components/ui/Layout';
import { AndorTechLogo } from '@/components/ui/BrandLockup';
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
    return <Flex className="pp-login-loading">Loading…</Flex>;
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
  const handleEnterKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !submitting) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };
  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    void handleSubmit(event);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Read what is in the fields now: a browser's autofill fills them without telling React.
    const fields = new FormData(event.currentTarget);
    const enteredUsername = String(fields.get('username') ?? username).trim();
    const enteredPassword = String(fields.get('password') ?? password);
    if (!enteredUsername || !enteredPassword) {
      setError('Enter your username and password.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const session = await loginWithPassword(enteredUsername, enteredPassword);
      onSignedIn(session.user);
    } catch (err) {
      setError(err instanceof LoginError ? err.message : 'Sign-in failed.');
      setSubmitting(false);
    }
  };

  return (
    <Flex direction="row" className="pp-login-screen">
      <Flex direction="col" justify="between" className="pp-login-aside" aria-hidden="true">
        <span className="pp-login-aside-eyebrow">PeoplePulse</span>
        <Flex direction="col" gap="4">
          <h2 className="pp-login-aside-title">
            Goals, reviews and growth
            <br />
            in one place.
          </h2>
          <p className="pp-login-aside-text">
            Set goals with your manager, track progress through the year and complete your appraisal on time.
          </p>
        </Flex>
        <span className="pp-muted-xs">© AndorTech · Performance Appraisal</span>
      </Flex>

      <Flex direction="col" align="center" justify="center" className="pp-login-main">
        <Flex direction="col" gap="6" className="pp-login-form">
          <Flex direction="col" gap="2">
            <AndorTechLogo className="pp-login-logo" />
            <span className="pp-login-eyebrow">PeoplePulse</span>
          </Flex>
          <Flex direction="col" gap="1">
            <h1 className="pp-login-title">Sign in</h1>
            <p className="pp-hint-sm">Use your AndorTech username, for example rakesh.</p>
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
                  onKeyDown={handleEnterKey}
                  autoFocus
                />
              </FormField>
              <FormField label="Password" htmlFor="login-password">
                <Input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  enterKeyHint="go"
                  value={password}
                  onChange={handlePasswordChange}
                  onKeyDown={handleEnterKey}
                />
              </FormField>
              <Button type="submit" size="lg" disabled={submitting} className="w-full">
                {submitting ? 'Signing in…' : 'Sign in'}
              </Button>
            </Flex>
          </form>
          <p className="pp-hint-xs">Forgot your password? Contact your administrator.</p>
        </Flex>
      </Flex>
    </Flex>
  );
}
