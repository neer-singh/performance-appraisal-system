import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatShortDate, getErrorMessage } from '@/lib/utils';
import type { AppraisalReviewDto } from '@/types/api';
import { Button, Flex, Grid, Section } from '@/components/ui';
import { Toast } from '@/components/ui/Toast';

/** Both signatures of one review: each side signs once, after its own step is done. */
export function SignOffSection({
  cycleId,
  employeeId,
  review,
  employeeName,
  managerName,
  isSelf,
  queryKey,
}: {
  cycleId: string;
  employeeId: string;
  review: AppraisalReviewDto;
  employeeName: string;
  managerName?: string | null;
  isSelf: boolean;
  queryKey: QueryKey;
}) {
  const queryClient = useQueryClient();
  const sign = useMutation({
    mutationFn: () => api.signReview(cycleId, employeeId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });
  const canEmployeeSign = isSelf && Boolean(review.calibratedAtUtc) && !review.employeeSignedAtUtc;
  const canManagerSign = !isSelf && Boolean(review.l1SubmittedAtUtc) && !review.managerSignedAtUtc;
  const handleSign = () => sign.mutate();
  const sides = [
    {
      label: 'Employee signature',
      name: employeeName,
      at: review.employeeSignedAtUtc,
      can: canEmployeeSign,
      button: 'Sign as employee',
    },
    {
      label: 'Manager signature',
      name: managerName ?? 'Manager',
      at: review.managerSignedAtUtc,
      can: canManagerSign,
      button: 'Sign as manager',
    },
  ];

  return (
    <Section title="Sign-off">
      <Grid cols="1-sm-2" gap="4">
        {sides.map((side) => (
          <Flex key={side.label} direction="col" gap="2">
            <span className="pp-label-muted">{side.label}</span>
            {side.at ? (
              <span className="pp-sign-done">
                {side.name} · {formatShortDate(side.at)}
              </span>
            ) : (
              <span className="pp-muted-xs">Not signed yet.</span>
            )}
            {side.can && (
              <Button
                type="button"
                className="pp-print-hide self-end"
                onClick={handleSign}
                disabled={sign.isPending}
              >
                {side.button}
              </Button>
            )}
          </Flex>
        ))}
      </Grid>
      {sign.isError && <Toast tone="error">{getErrorMessage(sign.error, 'Could not sign the form.')}</Toast>}
    </Section>
  );
}
