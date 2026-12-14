import React, { createContext, useContext, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { CycleStatus } from '@/types/enums';
import type { AppraisalCycle, EmployeeProfile, MyAccessStatusDto } from '@/types/api';

interface AuthContextValue {
  selectedUserId: string | null;
  currentUser: EmployeeProfile | null;
  cycles: AppraisalCycle[];
  activeCycle: AppraisalCycle | null;
  isLoading: boolean;
  authError: boolean;
  pendingAccess: MyAccessStatusDto | null;
  refreshAccessStatus: () => void;
  selectCycleId: (cycleId: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** The gateway session (password sign-in or Cloudflare Access) decides who the user is. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);

  const meQuery = useQuery({ queryKey: ['me'], queryFn: api.getMe, retry: false });

  const accessStatusQuery = useQuery({
    queryKey: ['my-access-status'],
    queryFn: api.getMyAccessStatus,
    enabled: meQuery.isError,
    retry: false,
  });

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

  const pendingAccess =
    meQuery.isError && accessStatusQuery.data && !accessStatusQuery.data.hasAccess
      ? accessStatusQuery.data
      : null;

  const refreshAccessStatus = () => {
    void queryClient.invalidateQueries({ queryKey: ['me'] });
    void queryClient.invalidateQueries({ queryKey: ['my-access-status'] });
    void queryClient.invalidateQueries({ queryKey: ['cycles'] });
  };

  return (
    <AuthContext.Provider
      value={{
        selectedUserId: userId,
        currentUser: meQuery.data ?? null,
        cycles,
        activeCycle,
        isLoading:
          meQuery.isLoading ||
          (meQuery.isError && accessStatusQuery.isLoading) ||
          (Boolean(userId) && cyclesQuery.isLoading),
        authError: meQuery.isError && accessStatusQuery.isError,
        pendingAccess,
        refreshAccessStatus,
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
