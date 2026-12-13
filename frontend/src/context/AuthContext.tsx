import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, setApiDevUserId } from '@/lib/api';
import { resolveIdentityMode } from '@/lib/identityMode';
import { PREVIEW_CYCLES, PREVIEW_USERS } from '@/lib/previewData';
import { CycleStatus, UserRole } from '@/types/enums';
import type { AppraisalCycle, EmployeeProfile, MyAccessStatusDto } from '@/types/api';

interface AuthContextValue {
  devUsers: EmployeeProfile[];
  selectedUserId: string | null;
  currentUser: EmployeeProfile | null;
  cycles: AppraisalCycle[];
  activeCycle: AppraisalCycle | null;
  isLoading: boolean;
  isPreviewMode: boolean;
  authError: boolean;
  pendingAccess: MyAccessStatusDto | null;
  refreshAccessStatus: () => void;
  switchDevUser: (userId: string) => void;
  selectCycleId: (cycleId: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const USER_STORAGE_KEY = 'pas_active_user_id';

export function AuthProvider({
  children,
  identityMode,
}: {
  children: React.ReactNode;
  identityMode?: 'development' | 'cloudflare';
}) {
  const isDevelopmentIdentity = (identityMode ?? resolveIdentityMode()) === 'development';
  const queryClient = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState<string | null>(() => {
    if (!isDevelopmentIdentity) return null;
    const stored = localStorage.getItem(USER_STORAGE_KEY);
    if (stored) setApiDevUserId(stored);
    return stored;
  });
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: ['users-switcher'],
    queryFn: api.getUsersSwitcher,
    enabled: isDevelopmentIdentity,
    retry: 0,
  });

  const isPreviewMode = isDevelopmentIdentity && usersQuery.isError;
  const effectiveUsers = useMemo(
    () => (!isDevelopmentIdentity ? [] : isPreviewMode ? PREVIEW_USERS : (usersQuery.data ?? [])),
    [isDevelopmentIdentity, isPreviewMode, usersQuery.data],
  );

  const activeUserId = useMemo(() => {
    if (!isDevelopmentIdentity) return null;
    if (selectedUserId && effectiveUsers.some((u) => u.id === selectedUserId)) {
      return selectedUserId;
    }
    if (effectiveUsers.length === 0) return selectedUserId;
    const preferred =
      effectiveUsers.find((u) => u.employeeCode === 'EMP-004') ??
      effectiveUsers.find((u) => u.role === UserRole.Employee) ??
      effectiveUsers[0];
    return preferred.id;
  }, [effectiveUsers, isDevelopmentIdentity, selectedUserId]);

  useEffect(() => {
    if (!isDevelopmentIdentity) {
      setApiDevUserId(null);
      localStorage.removeItem(USER_STORAGE_KEY);
      return;
    }
    if (!activeUserId) {
      setApiDevUserId(null);
      localStorage.removeItem(USER_STORAGE_KEY);
      return;
    }
    setApiDevUserId(activeUserId);
    localStorage.setItem(USER_STORAGE_KEY, activeUserId);
  }, [activeUserId, isDevelopmentIdentity]);

  const meQuery = useQuery({
    queryKey: ['me', isDevelopmentIdentity ? activeUserId : 'cloudflare-access'],
    queryFn: api.getMe,
    enabled: isDevelopmentIdentity ? Boolean(activeUserId) && !isPreviewMode : true,
    retry: false,
  });

  const accessStatusQuery = useQuery({
    queryKey: ['my-access-status'],
    queryFn: api.getMyAccessStatus,
    enabled: !isDevelopmentIdentity && meQuery.isError,
    retry: false,
  });

  const authenticatedUserId = isDevelopmentIdentity ? activeUserId : (meQuery.data?.id ?? null);
  const cyclesQuery = useQuery({
    queryKey: ['cycles', authenticatedUserId],
    queryFn: api.getCycles,
    enabled: Boolean(authenticatedUserId) && !isPreviewMode && !meQuery.isError,
    retry: false,
  });

  const cycles = isPreviewMode ? PREVIEW_CYCLES : (cyclesQuery.data ?? []);
  const activeCycle =
    cycles.find((c) => c.id === selectedCycleId) ??
    cycles.find((c) => c.status === CycleStatus.Active) ??
    cycles[0] ??
    null;

  const currentUser = isPreviewMode
    ? (effectiveUsers.find((u) => u.id === activeUserId) ?? effectiveUsers[0] ?? null)
    : (meQuery.data ?? null);

  const pendingAccess =
    !isDevelopmentIdentity && meQuery.isError && accessStatusQuery.data && !accessStatusQuery.data.hasAccess
      ? accessStatusQuery.data
      : null;

  const refreshAccessStatus = () => {
    void queryClient.invalidateQueries({ queryKey: ['me'] });
    void queryClient.invalidateQueries({ queryKey: ['my-access-status'] });
    void queryClient.invalidateQueries({ queryKey: ['cycles'] });
  };

  const switchDevUser = (userId: string) => {
    if (!isDevelopmentIdentity) return;
    setApiDevUserId(userId);
    localStorage.setItem(USER_STORAGE_KEY, userId);
    setSelectedUserId(userId);
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'users-switcher' });
  };

  return (
    <AuthContext.Provider
      value={{
        devUsers: isDevelopmentIdentity ? effectiveUsers : [],
        selectedUserId: isDevelopmentIdentity ? activeUserId : (currentUser?.id ?? null),
        currentUser,
        cycles,
        activeCycle,
        isLoading:
          (isDevelopmentIdentity && usersQuery.isLoading) ||
          (!isPreviewMode &&
            (isDevelopmentIdentity ? Boolean(activeUserId) : true) &&
            (meQuery.isLoading ||
              (!isDevelopmentIdentity && meQuery.isError && accessStatusQuery.isLoading) ||
              (Boolean(authenticatedUserId) && cyclesQuery.isLoading))),
        isPreviewMode,
        authError: !isDevelopmentIdentity && meQuery.isError && accessStatusQuery.isError,
        pendingAccess,
        refreshAccessStatus,
        switchDevUser,
        selectCycleId: setSelectedCycleId,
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
