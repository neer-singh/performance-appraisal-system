import React, { createContext, useContext, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, setApiDevUserId } from '../lib/api';
import type { AppraisalCycle, EmployeeProfile } from '../types/api';

interface AuthContextValue {
  devUsers: EmployeeProfile[];
  selectedUserId: string | null;
  currentUser: EmployeeProfile | null;
  cycles: AppraisalCycle[];
  activeCycle: AppraisalCycle | null;
  isLoading: boolean;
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
    retry: 1,
  });

  useEffect(() => {
    const users = usersQuery.data;
    if (!users || users.length === 0) return;

    const currentStillExists = selectedUserId && users.some((u) => u.id === selectedUserId);
    if (!currentStillExists) {
      const preferred =
        users.find((u) => u.employeeCode === 'EMP-004') ??
        users.find((u) => u.role === 'Employee') ??
        users[0];
      setApiDevUserId(preferred.id);
      localStorage.setItem(USER_STORAGE_KEY, preferred.id);
      setSelectedUserId(preferred.id);
    }
  }, [usersQuery.data, selectedUserId]);

  const meQuery = useQuery({
    queryKey: ['me', selectedUserId],
    queryFn: api.getMe,
    enabled: Boolean(selectedUserId),
    retry: false,
  });

  const cyclesQuery = useQuery({
    queryKey: ['cycles', selectedUserId],
    queryFn: api.getCycles,
    enabled: Boolean(selectedUserId) && !meQuery.isError,
    retry: false,
  });

  const cycles = cyclesQuery.data ?? [];
  const activeCycle =
    cycles.find((c) => c.id === selectedCycleId) ??
    cycles.find((c) => c.status === 'Active') ??
    cycles[0] ??
    null;

  const switchDevUser = (userId: string) => {
    setApiDevUserId(userId);
    localStorage.setItem(USER_STORAGE_KEY, userId);
    setSelectedUserId(userId);
    queryClient.invalidateQueries();
  };

  return (
    <AuthContext.Provider
      value={{
        devUsers: usersQuery.data ?? [],
        selectedUserId,
        currentUser: meQuery.data ?? null,
        cycles,
        activeCycle,
        isLoading: usersQuery.isLoading || (Boolean(selectedUserId) && (meQuery.isLoading || cyclesQuery.isLoading)),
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
