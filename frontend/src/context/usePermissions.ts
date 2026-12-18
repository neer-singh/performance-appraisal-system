import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

export function usePermissions() {
  const { currentUser } = useAuth();
  const query = useQuery({
    queryKey: ['permissions', currentUser?.id],
    queryFn: api.getMyPermissions,
    enabled: Boolean(currentUser?.id),
  });
  const held = new Set(query.data?.permissions ?? []);
  return { can: (permission: string) => held.has(permission), isLoading: query.isLoading };
}

/** Pages that are not "Working" show a notice instead of their content. */
export function useFeatureStatus() {
  const query = useQuery({ queryKey: ['features'], queryFn: api.getFeatures, staleTime: 60_000 });
  return (key: string) => query.data?.find((feature) => feature.key === key)?.status ?? 'Working';
}
