import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LockOpen } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { isGoalUnlockable } from '@/lib/appraisalUtils';
import { getErrorMessage } from '@/lib/utils';
import type { TeamGoalRowDto } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Toast } from '@/components/ui/Toast';
import {
  AlertBanner,
  Flex,
  LoadingSkeleton,
  Modal,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '@/components/ui';

function GoalPlanRow({
  row,
  handleUnlock,
}: {
  row: TeamGoalRowDto;
  handleUnlock: (row: TeamGoalRowDto) => void;
}) {
  const handleUnlockRow = () => handleUnlock(row);
  return (
    <TableRow>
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
      <TableCell>
        {isGoalUnlockable(row.status) && (
          <Button type="button" variant="secondary" size="sm" onClick={handleUnlockRow}>
            <LockOpen className="pp-icon-sm" /> Reopen goals
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

export function GoalPlansTab() {
  const { activeCycle } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId),
  });
  const [target, setTarget] = useState<TeamGoalRowDto | null>(null);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const unlockMutation = useMutation({
    mutationFn: () => api.unlockEmployeeGoals(cycleId, target!.employeeId, reason.trim()),
    onSuccess: async () => {
      setTarget(null);
      setReason('');
      await queryClient.invalidateQueries();
    },
    onError: (err) => setProblem(getErrorMessage(err, 'Could not reopen the goals.')),
  });

  const handleUnlock = (row: TeamGoalRowDto) => {
    setProblem(null);
    setTarget(row);
  };
  const handleCloseUnlock = () => setTarget(null);
  const handleReasonInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => setReason(e.target.value);
  const handleConfirmUnlock = () => unlockMutation.mutate();

  if (!cycleId) return <p className="pp-hint-sm">Activate a review cycle to see goal plans.</p>;
  if (teamQuery.isLoading) return <LoadingSkeleton className="h-32" />;
  if (teamQuery.isError) return <AlertBanner tone="error">Unable to load goal plans.</AlertBanner>;

  return (
    <Flex direction="col" gap="3">
      <p className="pp-muted-xs">
        Reopen an approved goal plan so the employee can edit it again. The reason is recorded.
      </p>
      <TableContainer>
        <Table aria-label="Goal plans">
          <TableHeader>
            <TableRow>
              <TableHead>Name and ID</TableHead>
              <TableHead>Project or team</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Goals</TableHead>
              <TableHead>Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(teamQuery.data ?? []).map((row) => (
              <GoalPlanRow key={row.employeeId} row={row} handleUnlock={handleUnlock} />
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Modal
        open={Boolean(target)}
        onClose={handleCloseUnlock}
        title={`Reopen goals for ${target?.fullName ?? ''}`}
        description="The employee can edit and submit the goals again. Give a reason (at least 5 letters)."
      >
        <Flex direction="col" gap="3">
          <Textarea aria-label="Reason for reopening" rows={3} value={reason} onChange={handleReasonInput} />
          {problem && <Toast tone="error">{problem}</Toast>}
          <Flex direction="row" justify="end" gap="2">
            <Button type="button" variant="secondary" onClick={handleCloseUnlock}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirmUnlock}
              disabled={reason.trim().length < 5 || unlockMutation.isPending}
            >
              Reopen goals
            </Button>
          </Flex>
        </Flex>
      </Modal>
    </Flex>
  );
}
