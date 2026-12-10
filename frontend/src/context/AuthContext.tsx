import React, { createContext, useContext, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, setApiDevUserId } from '../lib/api';
import type { AppraisalCycle, DevUserOption, EmployeeProfile } from '../types/api';

interface AuthContextValue {
  devUsers: DevUserOption[];
  selectedUserId: string | null;
  currentUser: EmployeeProfile | null;
  cycles: AppraisalCycle[];
  activeCycle: AppraisalCycle | null;
  isLoading: boolean;
  switchDevUser: (userId: string) => void;
  selectCycleId: (cycleId: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const DEV_USER_STORAGE_KEY = 'pas_dev_user_id';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState<string | null>(() => {
    const stored = localStorage.getItem(DEV_USER_STORAGE_KEY);
    if (stored) setApiDevUserId(stored);
    return stored;
  });
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);

  const devUsersQuery = useQuery({
    queryKey: ['dev-users'],
    queryFn: api.getDevUsers,
    retry: false,
  });

  useEffect(() => {
    if (!selectedUserId && devUsersQuery.data && devUsersQuery.data.length > 0) {
      // Default to Rohan Kulkarni (Draft 80%) or Aarav Mehta if present
      const preferred =
        devUsersQuery.data.find((u) => u.employeeCode === 'EMP-007') ??
        devUsersQuery.data.find((u) => u.role === 'Employee') ??
        devUsersQuery.data[0];
      setApiDevUserId(preferred.id);
      localStorage.setItem(DEV_USER_STORAGE_KEY, preferred.id);
      setSelectedUserId(preferred.id);
    }
  }, [devUsersQuery.data, selectedUserId]);

  const meQuery = useQuery({
    queryKey: ['me', selectedUserId],
    queryFn: api.getMe,
    enabled: Boolean(selectedUserId),
  });

  const cyclesQuery = useQuery({
    queryKey: ['cycles', selectedUserId],
    queryFn: api.getCycles,
    enabled: Boolean(selectedUserId),
  });

  const cycles = cyclesQuery.data ?? [];
  const activeCycle =
    cycles.find((c) => c.id === selectedCycleId) ??
    cycles.find((c) => c.status === 'Active') ??
    cycles[0] ??
    null;

  const switchDevUser = (userId: string) => {
    setApiDevUserId(userId);
    localStorage.setItem(DEV_USER_STORAGE_KEY, userId);
    setSelectedUserId(userId);
    queryClient.invalidateQueries();
  };

  return (
    <AuthContext.Provider
      value={{
        devUsers: devUsersQuery.data ?? [],
        selectedUserId,
        currentUser: meQuery.data ?? null,
        cycles,
        activeCycle,
        isLoading: devUsersQuery.isLoading || meQuery.isLoading || cyclesQuery.isLoading,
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
