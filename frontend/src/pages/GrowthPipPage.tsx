import { NavTab } from '@/types/enums';
import { useOpenPerson } from '@/lib/openPerson';
import { usePermissions } from '@/context/usePermissions';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Toast } from '@/components/ui/Toast';
import { formatStatus } from '@/lib/utils';
import { PageShell } from '@/components/ui/Shell';
import { FormField } from '@/components/ui/Form';
import { Input, Label, Textarea } from '@/components/ui/Form';
import { Select } from '@/components/ui/Select';
import React, { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { formatDateTime, formatShortDate, getErrorMessage } from '@/lib/utils';
import { BadgeTone, PipMilestoneStatus, PipStatus } from '@/types/enums';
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import { Steps } from '@/components/ui/Steps';
import type { PipMilestoneDto, PipPlanDto } from '@/types/api';

export function GrowthPipPage() {
  return <LiveGrowthPipPage />;
}

const MAX_STEPS = 12;
const BLANK_STEP = { objective: '', startDate: '', endDate: '' };

const createPipSchema = z.object({
  goal: z.string().trim().min(1, 'Improvement Plan goal is required').max(1000, 'Maximum 1000 characters'),
  successCriteria: z
    .string()
    .trim()
    .min(1, 'Success criteria are required')
    .max(4000, 'Maximum 4000 characters'),
  steps: z
    .array(
      z
        .object({
          objective: z.string().trim().min(1, 'Say what to do').max(1000, 'Maximum 1000 characters'),
          startDate: z.string().min(1, 'Start date is required'),
          endDate: z.string().min(1, 'End date is required'),
        })
        .refine((step) => !step.endDate || step.endDate >= step.startDate, {
          message: 'The end date cannot be before the start date.',
          path: ['endDate'],
        }),
    )
    .min(1)
    .max(MAX_STEPS),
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
  canEdit,
  handleChangeStatus,
}: {
  canEdit: boolean;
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
    <TableRow>
      <TableCell>{milestone.objective}</TableCell>
      <TableCell>{formatShortDate(milestone.startDate)}</TableCell>
      <TableCell>{formatShortDate(milestone.dueAtUtc)}</TableCell>
      <TableCell>
        <Select
          value={milestone.status}
          onValueChange={handleMilestoneStatusChange}
          aria-label={`Status of ${milestone.objective}`}
          disabled={!canEdit || planStatus !== PipStatus.Active || isPending}
          data-testid="milestone-status-change-select"
          size="sm"
          className="w-auto"
          options={[
            { value: PipMilestoneStatus.Pending, label: 'Pending' },
            { value: PipMilestoneStatus.InProgress, label: 'In Progress' },
            { value: PipMilestoneStatus.Completed, label: 'Completed' },
          ]}
        />
      </TableCell>
    </TableRow>
  );
}

const planStage = (plan: PipPlanDto) => {
  if (plan.status === PipStatus.Active) return 3;
  if (plan.status !== PipStatus.PendingApprovals) return 4;
  return plan.cosignedAtUtc ? 2 : 1;
};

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
        <Flex direction="row" align="start" justify="between" wrap="wrap" gap="4">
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
      <CardContent className="gap-4">
        <Steps
          label="Plan stages"
          steps={['Created', 'Admin approval', 'Employee acknowledgement', 'In progress', 'Closed']}
          current={planStage(plan)}
        />
        <Flex direction="row" className="pp-pip-panel">
          <strong>Success criteria:</strong> {plan.successCriteria}
        </Flex>
        {plan.status === PipStatus.PendingApprovals && (
          <Grid cols="1-md-2" gap="4" className="pp-pip-alert">
            <Flex direction="col" className="text-sm">
              <Flex className="font-semibold">Admin approval</Flex>
              <Flex className="text-xs">
                {plan.cosignedAtUtc
                  ? `Approved ${formatShortDate(plan.cosignedAtUtc)}`
                  : 'Waiting for an admin'}
              </Flex>
              {canCosign && (
                <Button size="sm" className="mt-2" disabled={isCosignPending} onClick={handleCosignPlan}>
                  Approve plan
                </Button>
              )}
            </Flex>
            <Flex direction="col" className="text-sm">
              <Flex className="font-semibold">Employee acknowledgement</Flex>
              <Flex className="text-xs">
                {plan.employeeAcknowledgedAtUtc
                  ? 'Acknowledged'
                  : plan.cosignedAtUtc
                    ? `Waiting. It counts as acknowledged automatically 48 hours after approval (${formatShortDate(new Date(new Date(plan.cosignedAtUtc).getTime() + 48 * 3600 * 1000).toISOString())}).`
                    : 'Starts after the admin approves'}
              </Flex>
              {isEmployee && plan.cosignedAtUtc && !plan.employeeAcknowledgedAtUtc && (
                <Flex direction="row" gap="2" className="mt-2">
                  <Input
                    aria-label="Improvement Plan acknowledgement"
                    value={acknowledgement}
                    onChange={handleAcknowledgementInput}
                    placeholder="I have read this plan"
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
          </Grid>
        )}
        <Flex direction="col">
          <Flex direction="row" align="center" justify="between" gap="2">
            <h3 className="pp-pip-heading">Steps</h3>
            <Badge tone={BadgeTone.Crimson}>Confidential</Badge>
          </Flex>
          <TableContainer>
            <Table aria-label="Steps">
              <TableHeader>
                <TableRow>
                  <TableHead>Step</TableHead>
                  <TableHead>Start</TableHead>
                  <TableHead>End</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plan.milestones.map((milestone) => (
                  <PipMilestoneRow
                    key={milestone.id}
                    planId={plan.id}
                    planStatus={plan.status}
                    milestone={milestone}
                    isPending={isMilestonePending}
                    canEdit={!isEmployee}
                    handleChangeStatus={handleMilestoneStatusChange}
                  />
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Flex>
        {plan.status === PipStatus.Active && (
          <Flex direction="col">
            <Flex direction="row" align="center" justify="between" wrap="wrap" gap="2">
              <h3 className="pp-heading-sm">Coaching Check-Ins</h3>
              <Button size="sm" onClick={handleOpenPlanCheckIn}>
                <Plus className="pp-icon" />
                Log Check-In
              </Button>
            </Flex>
            {plan.checkIns.length === 0 ? (
              <p className="pp-muted-xs">No check-ins recorded.</p>
            ) : (
              <TableContainer>
                <Table aria-label="Coaching check-ins">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>By</TableHead>
                      <TableHead>Note</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {plan.checkIns.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell>{formatDateTime(entry.createdAtUtc)}</TableCell>
                        <TableCell>
                          {entry.authorId === currentUserId
                            ? 'You'
                            : (authorNames.get(entry.authorId) ?? 'Manager or Admin')}
                        </TableCell>
                        <TableCell>{entry.note}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Flex>
        )}
        {canClose && (
          <Flex direction="row" align="center" wrap="wrap" gap="2" className="pp-pip-section">
            <Input
              aria-label="Improvement Plan close reason"
              value={closeReason}
              onChange={handleCloseReasonInput}
              placeholder="Reason to close Improvement Plan"
              className="pp-pip-field"
              size="sm"
            />
            <ConfirmButton
              size="sm"
              question="Complete this Improvement Plan?"
              detail="The plan is closed as completed and cannot be reopened."
              disabled={
                !closeReason.trim() ||
                isClosePending ||
                plan.milestones.some((milestone) => milestone.status !== PipMilestoneStatus.Completed)
              }
              onConfirm={handleCompletePipPlan}
            >
              Complete
            </ConfirmButton>
            <ConfirmButton
              size="sm"
              variant="secondary"
              question="Cancel this Improvement Plan?"
              detail="The plan is closed as cancelled and cannot be reopened."
              disabled={!closeReason.trim() || isClosePending}
              onConfirm={handleCancelPipPlan}
            >
              Cancel Improvement Plan
            </ConfirmButton>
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
  const asked = useOpenPerson(NavTab.GrowthPip);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(asked?.id ?? '');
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
      steps: [BLANK_STEP],
    },
  });
  const stepList = useFieldArray({ control: createForm.control, name: 'steps' });
  const handleAddStep = () => stepList.append(BLANK_STEP);
  const checkInForm = useForm<CheckInFormValues>({
    resolver: zodResolver(checkInSchema),
    mode: 'onChange',
    defaultValues: { note: '' },
  });
  const { can } = usePermissions();
  const canManagePips = can('pip.manage');
  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, selectedUserId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId && canManagePips),
  });
  const reports = teamQuery.data ?? [];
  const employeeId = selectedEmployeeId || (canManagePips ? reports[0]?.employeeId : currentUser?.id) || '';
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
    return <AlertBanner tone="error">Unable to load Improvement Plan access scope.</AlertBanner>;
  }
  if (!employeeId) {
    return <AlertBanner>No employees are available in your authorized Improvement Plan scope.</AlertBanner>;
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
  const employeeName = !canManagePips
    ? (currentUser?.fullName ?? 'Employee')
    : (reports.find((person) => person.employeeId === employeeId)?.fullName ?? 'Employee');

  return (
    <PageShell data-testid="growth-pip-page">
      <PageHeader
        title="Performance Improvement Plan (PIP)"
        subtitle="A private, time-bound plan to help someone improve."
        actions={
          <>
            {canManagePips && (
              <Button onClick={handleOpenCreatePipModal}>
                <Plus className="pp-icon" />
                <span>Create Improvement Plan</span>
              </Button>
            )}
          </>
        }
      />

      {canManagePips && (
        <Label className="pp-narrow-form">
          Select Improvement Plan employee
          <Select
            value={employeeId}
            onValueChange={handleSelectPipEmployee}
            aria-label="Select Improvement Plan employee"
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
      {plansQuery.isError && (
        <AlertBanner tone="error">Unable to load confidential Improvement Plan records.</AlertBanner>
      )}
      {!plansQuery.isLoading && !plansQuery.isError && !activePlan && plans.length === 0 && (
        <AlertBanner>
          {!canManagePips
            ? 'No Improvement Plan is associated with your account.'
            : `No Improvement Plan yet for ${employeeName}.`}
        </AlertBanner>
      )}
      {mutationError && (
        <Toast tone="error">{getErrorMessage(mutationError, 'Improvement Plan operation failed.')}</Toast>
      )}

      {plans.map((plan: PipPlanDto) => (
        <LivePipPlanCard
          key={plan.id}
          plan={plan}
          employeeName={employeeName}
          currentUserId={currentUser?.id}
          authorNames={authorNames}
          canCosign={can('pip.cosign') && currentUser?.id !== plan.createdById && !plan.cosignedAtUtc}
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

      <Modal
        open={createOpen}
        onClose={handleCloseCreatePipModal}
        title={`Create Improvement Plan for ${employeeName}`}
        description="Add each step with its start and end date. An admin must approve it first. Only then does the employee see it and acknowledge it."
      >
        <form className="space-y-3" onSubmit={createForm.handleSubmit(handleSubmitCreatePipForm)}>
          <FormField
            label="Improvement Plan Goal"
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
          {stepList.fields.map((field, index) => {
            const errors = createForm.formState.errors.steps?.[index];
            // Say what is missing only for a field the person has already visited.
            const touched = createForm.formState.touchedFields.steps?.[index];
            return (
              <Grid key={field.id} cols="1-sm-3" gap="4">
                <Label className="pp-stack">
                  Step {index + 1}
                  <Input
                    aria-label={`Step ${index + 1}`}
                    {...createForm.register(`steps.${index}.objective`)}
                  />
                  <FieldError message={touched?.objective ? errors?.objective?.message : undefined} />
                </Label>
                <Label className="pp-stack">
                  Start date
                  <Input
                    type="date"
                    aria-label={`Step ${index + 1} start date`}
                    {...createForm.register(`steps.${index}.startDate`)}
                  />
                  <FieldError message={touched?.startDate ? errors?.startDate?.message : undefined} />
                </Label>
                <Label className="pp-stack">
                  End date
                  <Input
                    type="date"
                    aria-label={`Step ${index + 1} end date`}
                    {...createForm.register(`steps.${index}.endDate`)}
                  />
                  <FieldError message={touched?.endDate ? errors?.endDate?.message : undefined} />
                </Label>
              </Grid>
            );
          })}
          {stepList.fields.length < MAX_STEPS && (
            <Flex direction="row">
              <Button type="button" variant="secondary" size="sm" onClick={handleAddStep}>
                Add step
              </Button>
            </Flex>
          )}
          {createMutation.isError && (
            <Toast tone="error">{getErrorMessage(createMutation.error, 'Unable to create the plan.')}</Toast>
          )}
          <Flex direction="row" justify="end" gap="2">
            <Button type="button" variant="secondary" onClick={handleCloseCreatePipModal}>
              Cancel
            </Button>
            <Button type="submit" disabled={!createForm.formState.isValid || createMutation.isPending}>
              Create Improvement Plan
            </Button>
          </Flex>
        </form>
      </Modal>
      <Modal open={checkInPlanId !== null} onClose={handleCloseCheckInModal} title="Log Coaching Check-In">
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
