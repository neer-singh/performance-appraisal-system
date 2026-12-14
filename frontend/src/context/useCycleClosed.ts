import { useAuth } from '@/context/AuthContext';
import { CycleStatus } from '@/types/enums';

/** A closed cycle is read-only: screens hide their actions. The server enforces it as well. */
export function useCycleClosed() {
  return useAuth().activeCycle?.status === CycleStatus.Closed;
}
