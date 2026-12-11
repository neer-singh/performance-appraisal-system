import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, setApiDevUserId } from '@/lib/api';
import { PREVIEW_CYCLES, PREVIEW_USERS } from '@/lib/previewData';
import { CycleStatus, UserRole } from '@/types/enums';
import type { AppraisalCycle, EmployeeProfile } from '@/types/api';

interface AuthContextValue {
  devUsers: EmployeeProfile[];
  selectedUserId: string | null;
  currentUser: EmployeeProfile | null;
  cycles: AppraisalCycle[];
  activeCycle: AppraisalCycle | null;
  isLoading: boolean;
  isPreviewMode: boolean;
  switchDevUser: (userId: string) => void;
  selectCycleId: (cycleId: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const USER_STORAGE_KEY = 'pas_active_user_id';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState<string | null>(() => {
    const stored = localStorage.getItem(USER_STORAGE_KEY);
    if (stored) setApiDevUserId(stored);
    return stored;
  });
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: ['users-switcher'],
    queryFn: api.getUsersSwitcher,
    retry: 0,
  });

  const isPreviewMode = usersQuery.isError;
  const effectiveUsers = useMemo(
    () => (isPreviewMode ? PREVIEW_USERS : (usersQuery.data ?? [])),
    [isPreviewMode, usersQuery.data],
  );

  const activeUserId = useMemo(() => {
    if (selectedUserId && effectiveUsers.some((u) => u.id === selectedUserId)) {
      return selectedUserId;
    }
    if (effectiveUsers.length === 0) return selectedUserId;
    const preferred =
      effectiveUsers.find((u) => u.employeeCode === 'EMP-004') ??
      effectiveUsers.find((u) => u.role === UserRole.Employee) ??
      effectiveUsers[0];
    return preferred.id;
  }, [effectiveUsers, selectedUserId]);

  useEffect(() => {
    if (!activeUserId) return;
    setApiDevUserId(activeUserId);
    localStorage.setItem(USER_STORAGE_KEY, activeUserId);
  }, [activeUserId]);

  const meQuery = useQuery({
    queryKey: ['me', activeUserId],
    queryFn: api.getMe,
    enabled: Boolean(activeUserId) && !isPreviewMode,
    retry: false,
  });

  const cyclesQuery = useQuery({
    queryKey: ['cycles', activeUserId],
    queryFn: api.getCycles,
    enabled: Boolean(activeUserId) && !isPreviewMode && !meQuery.isError,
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

  const switchDevUser = (userId: string) => {
    setApiDevUserId(userId);
    localStorage.setItem(USER_STORAGE_KEY, userId);
    setSelectedUserId(userId);
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'users-switcher' });
  };

  return (
    <AuthContext.Provider
      value={{
        devUsers: effectiveUsers,
        selectedUserId: activeUserId,
        currentUser,
        cycles,
        activeCycle,
        isLoading:
          usersQuery.isLoading ||
          (!isPreviewMode && Boolean(activeUserId) && (meQuery.isLoading || cyclesQuery.isLoading)),
        isPreviewMode,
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
