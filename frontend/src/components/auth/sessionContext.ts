import { createContext, useContext } from 'react';
import type { SessionUser } from '@/lib/session';

export interface SessionContextValue {
  user: SessionUser;
  signOut: () => Promise<void>;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

/** The signed-in user and sign-out action, or null when the app is not in password mode. */
export function useSession(): SessionContextValue | null {
  return useContext(SessionContext);
}
