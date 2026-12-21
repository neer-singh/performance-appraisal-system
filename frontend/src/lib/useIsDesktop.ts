import { useSyncExternalStore } from 'react';

const QUERY = '(min-width: 1024px)';

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia?.(QUERY);
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
};

/** True from the `lg` breakpoint up, so header controls render in only one place. */
export const useIsDesktop = () =>
  useSyncExternalStore(subscribe, () => window.matchMedia?.(QUERY).matches ?? true);
