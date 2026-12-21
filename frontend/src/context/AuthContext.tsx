import React, { createContext, useContext, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { CycleStatus } from '@/types/enums';
import type { AppraisalCycle, EmployeeProfile } from '@/types/api';

interface AuthContextValue {
  selectedUserId: string | null;
  currentUser: EmployeeProfile | null;
  cycles: AppraisalCycle[];
  activeCycle: AppraisalCycle | null;
  isLoading: boolean;
  authError: boolean;
  selectCycleId: (cycleId: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** The gateway session (password sign-in or Cloudflare Access) decides who the user is. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);

  const meQuery = useQuery({ queryKey: ['me'], queryFn: api.getMe, retry: false });

  const userId = meQuery.data?.id ?? null;
  const cyclesQuery = useQuery({
    queryKey: ['cycles', userId],
    queryFn: api.getCycles,
    enabled: Boolean(userId) && !meQuery.isError,
    retry: false,
  });

  const cycles = cyclesQuery.data ?? [];
  const activeCycle =
    cycles.find((c) => c.id === selectedCycleId) ??
    cycles.find((c) => c.status === CycleStatus.Active) ??
    cycles[0] ??
    null;

  return (
    <AuthContext.Provider
      value={{
        selectedUserId: userId,
        currentUser: meQuery.data ?? null,
        cycles,
        activeCycle,
        isLoading: meQuery.isLoading || (Boolean(userId) && cyclesQuery.isLoading),
        authError: meQuery.isError,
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
