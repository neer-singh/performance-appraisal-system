import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock, RefreshCw, ShieldAlert } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Flex,
  FormActions,
  FormField,
  FormSelect,
  Stack,
  Textarea,
  type SelectOption,
} from '@/components/ui';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import type { MyAccessStatusDto } from '@/types/api';
import { AccessRequestStatus, BadgeTone, UserRole } from '@/types/enums';

const ROLE_OPTIONS: SelectOption[] = [
  { value: UserRole.Employee, label: 'Employee' },
  { value: UserRole.Manager, label: 'Manager' },
  { value: UserRole.Admin, label: 'Admin' },
];

const accessRequestSchema = z.object({
  requestedRole: z.enum([UserRole.Employee, UserRole.Manager, UserRole.Admin]),
  reason: z
    .string()
    .trim()
    .min(5, 'Please provide at least 5 characters explaining your workspace role or team.')
    .max(500, 'Reason must be at most 500 characters.'),
});

type AccessRequestFormValues = z.infer<typeof accessRequestSchema>;

const REQUEST_STATUS_TONES: Record<AccessRequestStatus, BadgeTone> = {
  [AccessRequestStatus.Pending]: BadgeTone.Amber,
  [AccessRequestStatus.Approved]: BadgeTone.Emerald,
  [AccessRequestStatus.Denied]: BadgeTone.Crimson,
};

export function AccessRequestView({
  status,
  onRefreshStatus,
}: {
  status: MyAccessStatusDto;
  onRefreshStatus: () => void;
}) {
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const form = useForm<AccessRequestFormValues>({
    resolver: zodResolver(accessRequestSchema),
    mode: 'onChange',
    defaultValues: {
      requestedRole: UserRole.Employee,
      reason: '',
    },
  });

  const submitMutation = useMutation({
    mutationFn: (values: AccessRequestFormValues) =>
      api.submitAccessRequest({
        requestedRole: values.requestedRole,
        reason: values.reason.trim(),
      }),
    onSuccess: async () => {
      setErrorMsg(null);
      setSuccessMsg('Your access request has been submitted for administrator review.');
      form.reset({ requestedRole: UserRole.Employee, reason: '' });
      await queryClient.invalidateQueries({ queryKey: ['my-access-status'] });
    },
    onError: (err) => {
      setSuccessMsg(null);
      setErrorMsg(getErrorMessage(err, 'Failed to submit access request.'));
    },
  });

  const pendingRequest = status.requests.find((req) => req.status === AccessRequestStatus.Pending) ?? null;

  const handleSubmitAccessRequest = (values: AccessRequestFormValues) => {
    submitMutation.mutate(values);
  };

  const handleRefreshAccessStatus = () => {
    onRefreshStatus();
  };

  return (
    <Flex data-testid="access-request-view" direction="col" gap="6" className="mx-auto max-w-2xl">
      <Card>
        <CardHeader>
          <Flex direction="row" align="center" justify="between" wrap="wrap" gap="3">
            <Flex direction="row" align="center" gap="3">
              <Flex
                align="center"
                justify="center"
                className="h-10 w-10 rounded-xl bg-amber-50 text-amber-600"
              >
                <ShieldAlert className="h-5 w-5" />
              </Flex>
              <Flex direction="col">
                <CardTitle>Workspace Access Approval Required</CardTitle>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Signed in via Cloudflare Access as <strong>{status.fullName}</strong> ({status.email})
                </p>
              </Flex>
            </Flex>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleRefreshAccessStatus}
              className="gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh Status
            </Button>
          </Flex>
        </CardHeader>
        <CardContent className="gap-4">
          {errorMsg && <AlertBanner tone="error">{errorMsg}</AlertBanner>}
          {successMsg && <AlertBanner tone="success">{successMsg}</AlertBanner>}

          {pendingRequest ? (
            <Flex
              direction="col"
              gap="2"
              className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950"
            >
              <Flex direction="row" align="center" justify="between" wrap="wrap" gap="2">
                <Flex direction="row" align="center" gap="2" className="font-semibold">
                  <Clock className="h-4 w-4 text-amber-600" />
                  <span>Request Pending Administrator Review</span>
                </Flex>
                <Badge tone={BadgeTone.Amber}>{pendingRequest.status}</Badge>
              </Flex>
              <p className="text-xs text-amber-900">
                Requested Role: <strong>{pendingRequest.requestedRole}</strong> &bull; Submitted{' '}
                {new Date(pendingRequest.submittedAtUtc).toLocaleString()}
              </p>
              <p className="text-xs text-amber-900">Reason: {pendingRequest.reason}</p>
            </Flex>
          ) : (
            <form onSubmit={form.handleSubmit(handleSubmitAccessRequest)} noValidate>
              <Stack>
                <p className="text-xs text-muted-foreground">
                  Your verified email is not linked to an active employee record yet. Submit a request below
                  so an administrator can assign your department, reporting manager, and role.
                </p>

                <FormField label="Requested Role" htmlFor="requested-role">
                  <FormSelect
                    id="requested-role"
                    control={form.control}
                    name="requestedRole"
                    options={ROLE_OPTIONS}
                    data-testid="access-request-role-select"
                  />
                </FormField>

                <FormField
                  label="Team & Access Reason"
                  htmlFor="access-reason"
                  error={form.formState.errors.reason?.message}
                >
                  <Textarea
                    id="access-reason"
                    placeholder="Example: Engineering IC reporting to Kavita Rao for FY 2026-27 cycle."
                    {...form.register('reason')}
                    data-testid="access-request-reason-input"
                  />
                </FormField>

                <FormActions>
                  <Button type="submit" disabled={submitMutation.isPending}>
                    {submitMutation.isPending ? 'Submitting...' : 'Submit Access Request'}
                  </Button>
                </FormActions>
              </Stack>
            </form>
          )}

          {status.requests.length > 0 && (
            <Flex direction="col" gap="2" className="border-t border-zinc-200 pt-4">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Request History</h2>
              {status.requests.map((req) => (
                <Flex
                  key={req.id}
                  direction="col"
                  gap="1"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-700"
                >
                  <Flex direction="row" align="center" justify="between" gap="2">
                    <span className="font-semibold text-zinc-900">
                      Requested {req.requestedRole}
                      {req.assignedRole ? ` (Assigned: ${req.assignedRole})` : ''}
                    </span>
                    <Badge tone={REQUEST_STATUS_TONES[req.status]}>{req.status}</Badge>
                  </Flex>
                  <p>{req.reason}</p>
                  {req.decisionNote && (
                    <p className="text-zinc-600">
                      Reviewer Note: <strong>{req.decisionNote}</strong>
                    </p>
                  )}
                </Flex>
              ))}
            </Flex>
          )}
        </CardContent>
      </Card>
    </Flex>
  );
}
