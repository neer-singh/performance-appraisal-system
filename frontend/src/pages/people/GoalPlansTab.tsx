import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import {
  AlertBanner,
  Flex,
  LoadingSkeleton,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';

export function GoalPlansTab() {
  const { activeCycle } = useAuth();
  const cycleId = activeCycle?.id ?? '';
  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId),
  });

  if (!cycleId) return <p className="pp-hint-sm">Activate a review cycle to see goal plans.</p>;
  if (teamQuery.isLoading) return <LoadingSkeleton className="h-32" />;
  if (teamQuery.isError) return <AlertBanner tone="error">Unable to load goal plans.</AlertBanner>;

  return (
    <TableContainer>
      <Table aria-label="Goal plans">
        <TableHeader>
          <TableRow>
            <TableHead>Name and ID</TableHead>
            <TableHead>Project or team</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Goals</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {(teamQuery.data ?? []).map((row) => (
            <TableRow key={row.employeeId}>
              <TableCell>
                <Flex direction="col">
                  <span className="pp-name">{row.fullName}</span>
                  <span className="pp-muted-xs">{row.employeeCode}</span>
                </Flex>
              </TableCell>
              <TableCell>{row.departmentName}</TableCell>
              <TableCell>
                <StatusPill status={row.status} />
              </TableCell>
              <TableCell>{row.kraCount}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
