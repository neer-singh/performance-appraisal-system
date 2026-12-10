import React, { createContext, useContext, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, setApiBearerToken, setApiDevUserId } from '../lib/api';
import { clearSsoToken, completeSsoCallbackIfPresent, getStoredSsoToken } from '../lib/oidc';
import type { AppraisalCycle, DevUserOption, EmployeeProfile } from '../types/api';

interface AuthContextValue {
  devUsers: DevUserOption[];
  selectedUserId: string | null;
  currentUser: EmployeeProfile | null;
  cycles: AppraisalCycle[];
  activeCycle: AppraisalCycle | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  showSsoGate: boolean;
  domainError: string | null;
  switchDevUser: (userId: string) => void;
  selectCycleId: (cycleId: string) => void;
  openSsoScreen: () => void;
  enterDevMode: () => void;
  signOutSso: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const DEV_USER_STORAGE_KEY = 'pas_dev_user_id';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [ssoToken, setSsoToken] = useState<string | null>(() => {
    const t = getStoredSsoToken();
    if (t) setApiBearerToken(t);
    return t;
  });
  const [selectedUserId, setSelectedUserId] = useState<string | null>(() => {
    const stored = localStorage.getItem(DEV_USER_STORAGE_KEY);
    if (stored) setApiDevUserId(stored);
    return stored;
  });
  const [forceSsoPreview, setForceSsoPreview] = useState(
    () => import.meta.env.VITE_AUTH_MODE === 'oidc'
  );
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);
  const [ssoCallbackError, setSsoCallbackError] = useState<string | null>(null);

  useEffect(() => {
    void completeSsoCallbackIfPresent()
      .then((token) => {
        if (token) {
          setApiBearerToken(token);
          setSsoToken(token);
          setForceSsoPreview(false);
          queryClient.invalidateQueries();
        }
      })
      .catch((err: unknown) => {
        setSsoCallbackError(err instanceof Error ? err.message : 'SSO sign-in failed.');
      });
  }, [queryClient]);

  const devUsersQuery = useQuery({
    queryKey: ['dev-users'],
    queryFn: api.getDevUsers,
    retry: false,
    enabled: import.meta.env.VITE_AUTH_MODE !== 'oidc',
  });

  useEffect(() => {
    if (!ssoToken && !forceSsoPreview && !selectedUserId && devUsersQuery.data && devUsersQuery.data.length > 0) {
      const preferred =
        devUsersQuery.data.find((u) => u.employeeCode === 'EMP-007') ??
        devUsersQuery.data.find((u) => u.role === 'Employee') ??
        devUsersQuery.data[0];
      setApiDevUserId(preferred.id);
      localStorage.setItem(DEV_USER_STORAGE_KEY, preferred.id);
      setSelectedUserId(preferred.id);
    }
  }, [devUsersQuery.data, selectedUserId, ssoToken, forceSsoPreview]);

  const authReady = Boolean(ssoToken) || (!forceSsoPreview && Boolean(selectedUserId));

  const meQuery = useQuery({
    queryKey: ['me', ssoToken ? 'sso' : selectedUserId],
    queryFn: api.getMe,
    enabled: authReady,
    retry: false,
  });

  const cyclesQuery = useQuery({
    queryKey: ['cycles', ssoToken ? 'sso' : selectedUserId],
    queryFn: api.getCycles,
    enabled: authReady && !meQuery.isError,
    retry: false,
  });

  const domainError =
    ssoCallbackError ??
    (meQuery.error instanceof ApiError && meQuery.error.status === 403 ? meQuery.error.message : null);

  const cycles = cyclesQuery.data ?? [];
  const activeCycle =
    cycles.find((c) => c.id === selectedCycleId) ??
    cycles.find((c) => c.status === 'Active') ??
    cycles[0] ??
    null;

  const switchDevUser = (userId: string) => {
    clearSsoToken();
    setApiBearerToken(null);
    setSsoToken(null);
    setForceSsoPreview(false);
    setApiDevUserId(userId);
    localStorage.setItem(DEV_USER_STORAGE_KEY, userId);
    setSelectedUserId(userId);
    queryClient.invalidateQueries();
  };

  const openSsoScreen = () => {
    setForceSsoPreview(true);
  };

  const enterDevMode = () => {
    setForceSsoPreview(false);
    setSsoCallbackError(null);
  };

  const signOutSso = () => {
    clearSsoToken();
    setApiBearerToken(null);
    setSsoToken(null);
    setForceSsoPreview(true);
    queryClient.clear();
  };

  const devAvailable = Boolean(devUsersQuery.data && devUsersQuery.data.length > 0);
  const showSsoGate =
    Boolean(domainError) ||
    (!ssoToken && (forceSsoPreview || (!devUsersQuery.isLoading && !devAvailable)));

  return (
    <AuthContext.Provider
      value={{
        devUsers: devUsersQuery.data ?? [],
        selectedUserId,
        currentUser: meQuery.data ?? null,
        cycles,
        activeCycle,
        isLoading: devUsersQuery.isLoading || (authReady && (meQuery.isLoading || cyclesQuery.isLoading)),
        isAuthenticated: Boolean(meQuery.data),
        showSsoGate,
        domainError,
        switchDevUser,
        selectCycleId: setSelectedCycleId,
        openSsoScreen,
        enterDevMode,
        signOutSso,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
