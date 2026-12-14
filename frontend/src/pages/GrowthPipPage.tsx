import { formatStatus } from '@/lib/utils';
import { PageShell } from '@/components/ui/Shell';
import { FormField } from '@/components/ui/Form';
import { Input, Label, Textarea } from '@/components/ui/Form';
import { Select } from '@/components/ui/Select';
import React, { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Plus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { isManagerOrAdmin } from '@/lib/appraisalUtils';
import { formatDateTime, formatShortDate, getErrorMessage } from '@/lib/utils';
import { BadgeTone, PipMilestoneStatus, PipStatus, UserRole } from '@/types/enums';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FieldError,
  Flex,
  Grid,
  LoadingSkeleton,
  Modal,
  PageHeader,
} from '@/components/ui';
import type { PipMilestoneDto, PipPlanDto } from '@/types/api';

export function GrowthPipPage() {
  return <LiveGrowthPipPage />;
}

const createPipSchema = z.object({
  goal: z.string().trim().min(1, 'PIP goal is required').max(1000, 'Maximum 1000 characters'),
  successCriteria: z
    .string()
    .trim()
    .min(1, 'Success criteria are required')
    .max(4000, 'Maximum 4000 characters'),
  day30Objective: z
    .string()
    .trim()
    .min(1, 'Day 30 objective is required')
    .max(1000, 'Maximum 1000 characters'),
  day60Objective: z
    .string()
    .trim()
    .min(1, 'Day 60 objective is required')
    .max(1000, 'Maximum 1000 characters'),
  day90Objective: z
    .string()
    .trim()
    .min(1, 'Day 90 objective is required')
    .max(1000, 'Maximum 1000 characters'),
});

type CreatePipFormValues = z.infer<typeof createPipSchema>;

const checkInSchema = z.object({
  note: z.string().trim().min(1, 'Coaching check-in note is required').max(4000, 'Maximum 4000 characters'),
});

type CheckInFormValues = z.infer<typeof checkInSchema>;

function PipMilestoneRow({
  planId,
  planStatus,
  milestone,
  isPending,
  handleChangeStatus,
}: {
  planId: string;
  planStatus: PipStatus;
  milestone: PipMilestoneDto;
  isPending: boolean;
  handleChangeStatus: (planId: string, milestoneId: string, status: PipMilestoneStatus) => void;
}) {
  const handleMilestoneStatusChange = (value: string) => {
    handleChangeStatus(planId, milestone.id, value as PipMilestoneStatus);
  };

  return (
    <Grid className="pp-pip-row">
      <Badge tone={BadgeTone.Slate}>Day {milestone.dayNumber}</Badge>
      <Flex direction="col">
        <Flex className="pp-label-sm">{milestone.objective}</Flex>
        <Flex className="pp-muted-xs">Due {formatShortDate(milestone.dueAtUtc)}</Flex>
      </Flex>
      <Select
        value={milestone.status}
        onValueChange={handleMilestoneStatusChange}
        aria-label={`Day ${milestone.dayNumber} status`}
        disabled={planStatus !== PipStatus.Active || isPending}
        data-testid="milestone-status-change-select"
        size="sm"
        className="w-auto"
        options={[
          { value: PipMilestoneStatus.Pending, label: 'Pending' },
          { value: PipMilestoneStatus.InProgress, label: 'In Progress' },
          { value: PipMilestoneStatus.Completed, label: 'Completed' },
        ]}
      />
    </Grid>
  );
}

function LivePipPlanCard({
  plan,
  employeeName,
  currentUserId,
  authorNames,
  canCosign,
  canClose,
  acknowledgement,
  closeReason,
  isAckPending,
  isCosignPending,
  isMilestonePending,
  isClosePending,
  onAcknowledgementChange,
  onAcknowledge,
  onCosign,
  handleMilestoneStatusChange,
  onOpenCheckIn,
  onCloseReasonChange,
  onClosePlan,
}: {
  plan: PipPlanDto;
  employeeName: string;
  currentUserId?: string;
  authorNames: Map<string, string>;
  canCosign: boolean;
  canClose: boolean;
  acknowledgement: string;
  closeReason: string;
  isAckPending: boolean;
  isCosignPending: boolean;
  isMilestonePending: boolean;
  isClosePending: boolean;
  onAcknowledgementChange: (planId: string, value: string) => void;
  onAcknowledge: (planId: string, acknowledgement: string) => void;
  onCosign: (planId: string) => void;
  handleMilestoneStatusChange: (planId: string, milestoneId: string, status: PipMilestoneStatus) => void;
  onOpenCheckIn: (planId: string) => void;
  onCloseReasonChange: (planId: string, reason: string) => void;
  onClosePlan: (planId: string, action: 'complete' | 'cancel', reason: string) => void;
}) {
  const isEmployee = currentUserId === plan.employeeId;

  const handleAcknowledgementInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    onAcknowledgementChange(plan.id, event.target.value);
  };

  const handleAcknowledgePlan = () => {
    onAcknowledge(plan.id, acknowledgement);
  };

  const handleCosignPlan = () => {
    onCosign(plan.id);
  };

  const handleOpenPlanCheckIn = () => {
    onOpenCheckIn(plan.id);
  };

  const handleCloseReasonInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    onCloseReasonChange(plan.id, event.target.value);
  };

  const handleCompletePipPlan = () => {
    onClosePlan(plan.id, 'complete', closeReason);
  };

  const handleCancelPipPlan = () => {
    onClosePlan(plan.id, 'cancel', closeReason);
  };

  return (
    <Card>
      <CardHeader>
        <Flex direction="row" align="start" justify="between" wrap="wrap" gap="3">
          <Flex direction="col">
            <CardTitle>{plan.goal}</CardTitle>
            <CardDescription>
              {employeeName} · Started {formatShortDate(plan.startedAtUtc)}
            </CardDescription>
          </Flex>
          <Badge
            tone={
              plan.status === PipStatus.Active
                ? BadgeTone.Emerald
                : plan.status === PipStatus.PendingApprovals
                  ? BadgeTone.Amber
                  : BadgeTone.Slate
            }
          >
            {formatStatus(plan.status)}
          </Badge>
        </Flex>
      </CardHeader>
      <CardContent className="gap-5">
        <Flex direction="row" className="pp-pip-panel">
          <strong>Success criteria:</strong> {plan.successCriteria}
        </Flex>
        {plan.status === PipStatus.PendingApprovals && (
          <Grid cols="1-md-2" gap="3" className="pp-pip-alert">
            <Flex direction="col" className="text-sm">
              <Flex className="font-semibold">Employee acknowledgement</Flex>
              <Flex className="text-xs">{plan.employeeAcknowledgedAtUtc ? 'Acknowledged' : 'Pending'}</Flex>
              {isEmployee && !plan.employeeAcknowledgedAtUtc && (
                <Flex direction="row" gap="2" className="mt-2">
                  <Input
                    aria-label="PIP acknowledgement"
                    value={acknowledgement}
                    onChange={handleAcknowledgementInput}
                    placeholder="I acknowledge receipt"
                    className="pp-grow"
                    size="sm"
                  />
                  <Button
                    size="sm"
                    disabled={!acknowledgement.trim() || isAckPending}
                    onClick={handleAcknowledgePlan}
                  >
                    Acknowledge
                  </Button>
                </Flex>
              )}
            </Flex>
            <Flex direction="col" className="text-sm">
              <Flex className="font-semibold">HR/Admin co-sign</Flex>
              <Flex className="text-xs">{plan.cosignedAtUtc ? 'Co-signed' : 'Pending'}</Flex>
              {canCosign && (
                <Button size="sm" className="mt-2" disabled={isCosignPending} onClick={handleCosignPlan}>
                  HR Co-sign
                </Button>
              )}
            </Flex>
          </Grid>
        )}
        <Flex direction="col">
          <h3 className="pp-pip-heading">Milestones</h3>
          <Flex className="gap-2" direction="col">
            {plan.milestones.map((milestone) => (
              <PipMilestoneRow
                key={milestone.id}
                planId={plan.id}
                planStatus={plan.status}
                milestone={milestone}
                isPending={isMilestonePending}
                handleChangeStatus={handleMilestoneStatusChange}
              />
            ))}
          </Flex>
        </Flex>
        {plan.status === PipStatus.Active && (
          <Flex direction="col">
            <Flex direction="row" align="center" justify="between" wrap="wrap" gap="2">
              <h3 className="pp-heading-sm">Coaching Check-Ins</h3>
              <Button size="sm" variant="secondary" onClick={handleOpenPlanCheckIn}>
                <Plus className="pp-icon" />
                Log Check-In
              </Button>
            </Flex>
            <Flex className="pp-pip-actions" direction="col">
              {plan.checkIns.map((entry) => (
                <Flex direction="col" key={entry.id} className="pp-tile">
                  <Flex direction="row" justify="between" className="pp-pip-label">
                    <span>
                      {entry.authorId === currentUserId
                        ? 'You'
                        : (authorNames.get(entry.authorId) ?? 'Manager or HR')}
                    </span>
                    <span>{formatDateTime(entry.createdAtUtc)}</span>
                  </Flex>
                  <p>{entry.note}</p>
                </Flex>
              ))}
              {plan.checkIns.length === 0 && <p className="pp-muted-xs">No check-ins recorded.</p>}
            </Flex>
          </Flex>
        )}
        {canClose && (
          <Flex direction="row" align="center" wrap="wrap" gap="2" className="pp-pip-section">
            <Input
              aria-label="PIP close reason"
              value={closeReason}
              onChange={handleCloseReasonInput}
              placeholder="Reason to close PIP"
              className="pp-pip-field"
              size="sm"
            />
            <Button
              size="sm"
              disabled={
                !closeReason.trim() ||
                isClosePending ||
                plan.milestones.some((milestone) => milestone.status !== PipMilestoneStatus.Completed)
              }
              onClick={handleCompletePipPlan}
            >
              Complete
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!closeReason.trim() || isClosePending}
              onClick={handleCancelPipPlan}
            >
              Cancel PIP
            </Button>
          </Flex>
        )}
      </CardContent>
    </Card>
  );
}

function LiveGrowthPipPage() {
  const { activeCycle, currentUser, selectedUserId } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [checkInPlanId, setCheckInPlanId] = useState<string | null>(null);
  const [acknowledgements, setAcknowledgements] = useState<Record<string, string>>({});
  const [closeReasons, setCloseReasons] = useState<Record<string, string>>({});
  const createForm = useForm<CreatePipFormValues>({
    resolver: zodResolver(createPipSchema),
    mode: 'onChange',
    defaultValues: {
      goal: '',
      successCriteria: '',
      day30Objective: '',
      day60Objective: '',
      day90Objective: '',
    },
  });
  const checkInForm = useForm<CheckInFormValues>({
    resolver: zodResolver(checkInSchema),
    mode: 'onChange',
    defaultValues: { note: '' },
  });
  const canManagePips = isManagerOrAdmin(currentUser?.role);
  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, selectedUserId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId && canManagePips),
  });
  const reports = teamQuery.data ?? [];
  const employeeId =
    selectedEmployeeId ||
    (currentUser?.role === UserRole.Employee ? currentUser.id : reports[0]?.employeeId) ||
    '';
  const plansQuery = useQuery({
    queryKey: ['employee-pips', cycleId, employeeId, selectedUserId],
    queryFn: () => api.getEmployeePips(cycleId, employeeId),
    enabled: Boolean(cycleId && employeeId),
  });
  const refreshPlans = async () => {
    await queryClient.invalidateQueries({ queryKey: ['employee-pips', cycleId, employeeId] });
  };
  const createMutation = useMutation({
    mutationFn: (values: CreatePipFormValues) => api.createPip(cycleId, employeeId, values),
    onSuccess: async () => {
      setCreateOpen(false);
      createForm.reset();
      await refreshPlans();
    },
  });
  const acknowledgeMutation = useMutation({
    mutationFn: ({ planId, acknowledgement }: { planId: string; acknowledgement: string }) =>
      api.acknowledgePip(cycleId, planId, acknowledgement),
    onSuccess: refreshPlans,
  });
  const cosignMutation = useMutation({
    mutationFn: (planId: string) => api.cosignPip(cycleId, planId),
    onSuccess: refreshPlans,
  });
  const milestoneMutation = useMutation({
    mutationFn: ({
      planId,
      milestoneId,
      status,
    }: {
      planId: string;
      milestoneId: string;
      status: PipMilestoneStatus;
    }) => api.updatePipMilestone(cycleId, planId, milestoneId, { status }),
    onSuccess: refreshPlans,
  });
  const checkInMutation = useMutation({
    mutationFn: ({ planId, note }: { planId: string; note: string }) =>
      api.addPipCheckIn(cycleId, planId, { note }),
    onSuccess: async () => {
      setCheckInPlanId(null);
      checkInForm.reset();
      await refreshPlans();
    },
  });
  const closeMutation = useMutation({
    mutationFn: ({
      planId,
      action,
      reason,
    }: {
      planId: string;
      action: 'complete' | 'cancel';
      reason: string;
    }) =>
      action === 'complete'
        ? api.completePip(cycleId, planId, reason)
        : api.cancelPip(cycleId, planId, reason),
    onSuccess: refreshPlans,
  });

  const handleOpenCreatePipModal = () => {
    setCreateOpen(true);
  };

  const handleCloseCreatePipModal = () => {
    setCreateOpen(false);
    createForm.reset();
  };

  const handleSelectPipEmployee = (value: string) => {
    setSelectedEmployeeId(value);
  };

  const handleSubmitCreatePipForm = (values: CreatePipFormValues) => {
    createMutation.mutate(values);
  };

  const handleOpenCheckInModal = (planId: string) => {
    setCheckInPlanId(planId);
  };

  const handleCloseCheckInModal = () => {
    setCheckInPlanId(null);
    checkInForm.reset();
  };

  const handleSubmitCheckInForm = (values: CheckInFormValues) => {
    if (checkInPlanId) {
      checkInMutation.mutate({ planId: checkInPlanId, note: values.note });
    }
  };

  const handleUpdateAcknowledgementText = (planId: string, value: string) => {
    setAcknowledgements((previous) => ({ ...previous, [planId]: value }));
  };

  const handleAcknowledgeEmployeePip = (planId: string, acknowledgement: string) => {
    acknowledgeMutation.mutate({ planId, acknowledgement });
  };

  const handleCosignEmployeePip = (planId: string) => {
    cosignMutation.mutate(planId);
  };

  const handleUpdateMilestoneStatus = (planId: string, milestoneId: string, status: PipMilestoneStatus) => {
    milestoneMutation.mutate({ planId, milestoneId, status });
  };

  const handleUpdateCloseReasonText = (planId: string, reason: string) => {
    setCloseReasons((previous) => ({ ...previous, [planId]: reason }));
  };

  const handleClosePipPlan = (planId: string, action: 'complete' | 'cancel', reason: string) => {
    closeMutation.mutate({ planId, action, reason });
  };

  if (!cycleId) {
    return <AlertBanner tone="warning">No active appraisal cycle is available.</AlertBanner>;
  }
  if (canManagePips && teamQuery.isLoading) return <LoadingSkeleton className="h-72" />;
  if (canManagePips && teamQuery.isError) {
    return <AlertBanner tone="error">Unable to load PIP access scope.</AlertBanner>;
  }
  if (!employeeId) {
    return <AlertBanner>No employees are available in your authorized PIP scope.</AlertBanner>;
  }

  const plans = plansQuery.data ?? [];
  const authorNames = new Map((teamQuery.data ?? []).map((person) => [person.employeeId, person.fullName]));
  const mutationError = [
    acknowledgeMutation.error,
    cosignMutation.error,
    milestoneMutation.error,
    checkInMutation.error,
    closeMutation.error,
  ].find((error) => error !== null);
  const activePlan = plans.some((plan) => plan.status === PipStatus.Active);
  const employeeName =
    currentUser?.role === UserRole.Employee
      ? currentUser.fullName
      : (reports.find((person) => person.employeeId === employeeId)?.fullName ?? 'Employee');

  return (
    <PageShell data-testid="growth-pip-page">
      <PageHeader
        title="Growth & Coaching Plan (PIP)"
        subtitle="Confidential, cycle-scoped plans and check-ins."
        actions={
          <>
            <Badge tone={BadgeTone.Amber}>Confidential</Badge>
            {canManagePips && (
              <Button onClick={handleOpenCreatePipModal}>
                <Plus className="pp-icon" />
                <span>Create PIP</span>
              </Button>
            )}
          </>
        }
      />

      {canManagePips && (
        <Label className="pp-narrow-form">
          Employee in your authorized scope
          <Select
            value={employeeId}
            onValueChange={handleSelectPipEmployee}
            aria-label="Select PIP employee"
            data-testid="pip-employee-select"
            options={[
              ...reports.map((person) => ({
                value: person.employeeId,
                label: `${person.fullName} · ${person.designation}`,
              })),
            ]}
          />
        </Label>
      )}
      {plansQuery.isLoading && <LoadingSkeleton className="h-48" />}
      {plansQuery.isError && <AlertBanner tone="error">Unable to load confidential PIP records.</AlertBanner>}
      {!plansQuery.isLoading && !plansQuery.isError && !activePlan && plans.length === 0 && (
        <AlertBanner>
          {currentUser?.role === UserRole.Employee
            ? 'No PIP is associated with your account.'
            : `No PIP plans for ${employeeName}.`}
        </AlertBanner>
      )}
      {mutationError && (
        <AlertBanner tone="error">{getErrorMessage(mutationError, 'PIP operation failed.')}</AlertBanner>
      )}

      {plans.map((plan: PipPlanDto) => (
        <LivePipPlanCard
          key={plan.id}
          plan={plan}
          employeeName={employeeName}
          currentUserId={currentUser?.id}
          authorNames={authorNames}
          canCosign={
            currentUser?.role === UserRole.Admin && currentUser.id !== plan.createdById && !plan.cosignedAtUtc
          }
          canClose={canManagePips && plan.status === PipStatus.Active}
          acknowledgement={acknowledgements[plan.id] ?? ''}
          closeReason={closeReasons[plan.id] ?? ''}
          isAckPending={acknowledgeMutation.isPending}
          isCosignPending={cosignMutation.isPending}
          isMilestonePending={milestoneMutation.isPending}
          isClosePending={closeMutation.isPending}
          onAcknowledgementChange={handleUpdateAcknowledgementText}
          onAcknowledge={handleAcknowledgeEmployeePip}
          onCosign={handleCosignEmployeePip}
          handleMilestoneStatusChange={handleUpdateMilestoneStatus}
          onOpenCheckIn={handleOpenCheckInModal}
          onCloseReasonChange={handleUpdateCloseReasonText}
          onClosePlan={handleClosePipPlan}
        />
      ))}

      <Card>
        <CardContent className="pp-pip-item">
          <Lock className="pp-pip-item-icon" />
          <Flex direction="col">
            <Flex className="pp-bold-xs">Privacy &amp; Access Notice</Flex>
            <p className="pp-pip-item-note">
              PIP records are available only to the employee, assigned L1/L2 managers, and HR/Admin. Access is
              enforced by the service.
            </p>
          </Flex>
        </CardContent>
      </Card>

      <Modal
        open={createOpen}
        onClose={handleCloseCreatePipModal}
        title={`Create PIP for ${employeeName}`}
        description="All three milestone objectives are required. The plan activates only after employee acknowledgement and HR co-sign."
      >
        <form className="space-y-3" onSubmit={createForm.handleSubmit(handleSubmitCreatePipForm)}>
          <FormField
            label="PIP Goal"
            htmlFor="create-goal-input"
            error={createForm.formState.errors.goal?.message}
          >
            <Input id="create-goal-input" {...createForm.register('goal')} />
          </FormField>
          <FormField
            label="Success Criteria"
            htmlFor="create-success-criteria-input"
            error={createForm.formState.errors.successCriteria?.message}
          >
            <Textarea id="create-success-criteria-input" {...createForm.register('successCriteria')} />
          </FormField>
          {([30, 60, 90] as const).map((day) => {
            const key = `day${day}Objective` as const;
            const fieldError = createForm.formState.errors[key];
            return (
              <Label key={day} className="pp-stack">
                Day {day} Objective
                <Input {...createForm.register(key)} />
                <FieldError message={fieldError?.message} />
              </Label>
            );
          })}
          {createMutation.isError && (
            <AlertBanner tone="error">
              {getErrorMessage(createMutation.error, 'Unable to create the plan.')}
            </AlertBanner>
          )}
          <Flex direction="row" justify="end" gap="2">
            <Button type="button" variant="secondary" onClick={handleCloseCreatePipModal}>
              Cancel
            </Button>
            <Button type="submit" disabled={!createForm.formState.isValid || createMutation.isPending}>
              Create PIP
            </Button>
          </Flex>
        </form>
      </Modal>
      <Modal
        open={checkInPlanId !== null}
        onClose={handleCloseCheckInModal}
        title="Log Coaching Check-In"
        description="This confidential note is visible only to authorized PIP participants."
      >
        <form className="space-y-3" onSubmit={checkInForm.handleSubmit(handleSubmitCheckInForm)}>
          <Flex direction="col">
            <Textarea
              {...checkInForm.register('note')}
              rows={4}
              placeholder="Record progress, support provided, blockers, and next steps."
            />
            <FieldError message={checkInForm.formState.errors.note?.message} />
          </Flex>
          <Flex direction="row" justify="end" gap="2">
            <Button type="button" variant="secondary" onClick={handleCloseCheckInModal}>
              Cancel
            </Button>
            <Button type="submit" disabled={!checkInForm.formState.isValid || checkInMutation.isPending}>
              Save Check-In
            </Button>
          </Flex>
        </form>
      </Modal>
    </PageShell>
  );
}
