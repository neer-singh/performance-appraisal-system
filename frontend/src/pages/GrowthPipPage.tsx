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
  SegmentedTabs,
} from '@/components/ui';
import type { PipMilestoneDto, PipPlanDto } from '@/types/api';

enum PreviewPipTab {
  Milestones = 'milestones',
  Checkins = 'checkins',
  Access = 'access',
}

interface Milestone {
  id: string;
  title: string;
  description: string;
  status: 'Met' | 'On Track' | 'Pending';
  owner: string;
  dateLabel: string;
}

interface CheckInNote {
  id: string;
  date: string;
  author: string;
  note: string;
}

const MILESTONES: Milestone[] = [
  {
    id: 'm1',
    title: 'Milestone 1: On-Call Incident Triage SLA (< 15 min)',
    description: 'Zero breached Sev-1 SLAs across two sprints.',
    status: 'Met',
    owner: 'Kavita Rao',
    dateLabel: 'Completed 18 Jun 2026',
  },
  {
    id: 'm2',
    title: 'Milestone 2: Weekly PR Throughput & Coverage (>= 85%)',
    description: 'Deliver scoped bug fixes and unit test assertions in every sprint.',
    status: 'On Track',
    owner: 'Kavita Rao',
    dateLabel: 'Due 02 Jul 2026',
  },
  {
    id: 'm3',
    title: 'Milestone 3: Production Runbook Ownership',
    description: 'Document recovery steps for gateway circuit breakers and hand off review.',
    status: 'Pending',
    owner: 'Kavita Rao',
    dateLabel: 'Due 18 Jul 2026',
  },
];

const INITIAL_NOTES: CheckInNote[] = [
  {
    id: 'n1',
    date: '18 Jun 2026',
    author: 'Kavita Rao',
    note: 'Milestone 1 cleared — triage response averaged 9 minutes across 4 alerts.',
  },
  {
    id: 'n2',
    date: '11 Jun 2026',
    author: 'Kavita Rao',
    note: 'Paired on test coverage refactor; PR test delta reached 87%.',
  },
  {
    id: 'n3',
    date: '04 Jun 2026',
    author: 'Prangya Mishra',
    note: 'HR co-sign logged and 60-day coaching schedule acknowledged.',
  },
];

const STAGES = ['Initiated', 'HR Review', 'Active Coaching', 'Mid-Point', 'Final Outcome'];

export function GrowthPipPage() {
  const { isPreviewMode } = useAuth();
  return isPreviewMode ? <PreviewGrowthPipPage /> : <LiveGrowthPipPage />;
}

function PreviewGrowthPipPage() {
  const [mobileTab, setMobileTab] = useState<PreviewPipTab>(PreviewPipTab.Milestones);
  const [notes, setNotes] = useState<CheckInNote[]>(INITIAL_NOTES);
  const [logOpen, setLogOpen] = useState(false);
  const [newNote, setNewNote] = useState('');

  const handleOpenPreviewCheckInModal = () => {
    setLogOpen(true);
  };

  const handleClosePreviewCheckInModal = () => {
    setLogOpen(false);
  };

  const handleSelectPreviewPipTab = (nextTab: PreviewPipTab) => {
    setMobileTab(nextTab);
  };

  const handlePreviewCheckInNoteChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setNewNote(event.target.value);
  };

  const handleSavePreviewCheckInNote = () => {
    if (!newNote.trim()) return;
    setNotes((prev) => [
      { id: `n-${Date.now()}`, date: 'Today', author: 'Kavita Rao', note: newNote.trim() },
      ...prev,
    ]);
    setNewNote('');
    setLogOpen(false);
  };

  return (
    <Flex data-testid="growth-pip-page" className="space-y-6" direction="col">
      <PageHeader
        title="Growth & Coaching Plan (PIP)"
        subtitle="Active 60-Day Coaching Case · Confidential Workflow"
        actions={
          <>
            <Badge tone={BadgeTone.Amber}>Confidential</Badge>
            <Button onClick={handleOpenPreviewCheckInModal}>
              <Plus className="h-4 w-4" />
              <span>Log Check-In</span>
            </Button>
          </>
        }
      />

      {/* 5-Stage Horizontal Case Stepper */}
      <Card className="p-4">
        <Grid cols="1" gap="2" className="sm:grid-cols-5">
          {STAGES.map((stage, i) => {
            const done = i < 2;
            const active = i === 2;
            return (
              <Flex
                direction="row"
                key={stage}
                align="center"
                gap="2"
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  active
                    ? 'border-[#E9292D] bg-[#E9292D] text-white'
                    : done
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-[#E4E4E7] bg-[#F4F5F7] text-[#71717A]'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                    active
                      ? 'bg-white text-[#E9292D]'
                      : done
                        ? 'bg-emerald-600 text-white'
                        : 'bg-zinc-300 text-white'
                  }`}
                >
                  {i + 1}
                </span>
                <span className="truncate">{stage}</span>
              </Flex>
            );
          })}
        </Grid>
      </Card>

      {/* Mobile Tabs */}
      <Flex className="lg:hidden">
        <SegmentedTabs
          value={mobileTab}
          onChange={handleSelectPreviewPipTab}
          options={[
            { id: PreviewPipTab.Milestones, label: `Milestones (${MILESTONES.length})` },
            { id: PreviewPipTab.Checkins, label: `Check-Ins (${notes.length})` },
            { id: PreviewPipTab.Access, label: 'Access' },
          ]}
        />
      </Flex>

      <Grid cols="1" gap="6" className="lg:grid-cols-12">
        {/* Left: Milestone Action Plan */}
        <Card className={`lg:col-span-8 ${mobileTab !== PreviewPipTab.Milestones ? 'hidden lg:block' : ''}`}>
          <CardHeader>
            <CardTitle>Milestone Action Plan (60-Day Coaching Plan)</CardTitle>
            <CardDescription>Weekly progress tracked against SMART deliverables.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {MILESTONES.map((m) => (
              <Flex
                direction="col"
                key={m.id}
                className="rounded-xl border border-[#E4E4E7] bg-[#F4F5F7]/50 p-4"
              >
                <Flex direction="row" align="start" justify="between" wrap="wrap" gap="2">
                  <Flex className="text-sm font-bold text-[#09090B]">{m.title}</Flex>
                  <Badge
                    tone={
                      m.status === 'Met'
                        ? BadgeTone.Emerald
                        : m.status === 'On Track'
                          ? BadgeTone.Blue
                          : BadgeTone.Slate
                    }
                  >
                    {m.status}
                  </Badge>
                </Flex>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52525B]">{m.description}</p>
                <Flex
                  direction="row"
                  align="center"
                  justify="between"
                  wrap="wrap"
                  gap="2"
                  className="mt-3 border-t border-[#E4E4E7] pt-2.5 text-xs text-[#71717A]"
                >
                  <span>Owner: {m.owner}</span>
                  <span className="whitespace-nowrap font-mono font-medium text-[#09090B]">
                    {m.dateLabel}
                  </span>
                </Flex>
              </Flex>
            ))}
          </CardContent>
        </Card>

        {/* Right: Check-In Log + Access Control */}
        <Flex className="space-y-5 lg:col-span-4" direction="col">
          <Card className={mobileTab !== PreviewPipTab.Checkins ? 'hidden lg:block' : ''}>
            <CardHeader>
              <CardTitle>Weekly 1:1 Check-In Log</CardTitle>
              <CardDescription>Timestamped coaching observations</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {notes.map((n) => (
                <Flex
                  direction="col"
                  key={n.id}
                  className="rounded-xl border border-[#E4E4E7] bg-[#F4F5F7]/60 p-3"
                >
                  <Flex
                    direction="row"
                    align="center"
                    justify="between"
                    className="text-[11px] font-semibold text-[#52525B]"
                  >
                    <span>{n.author}</span>
                    <span className="font-mono">{n.date}</span>
                  </Flex>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#09090B]">{n.note}</p>
                </Flex>
              ))}
            </CardContent>
          </Card>

          <Card className={mobileTab !== PreviewPipTab.Access ? 'hidden lg:block' : ''}>
            <CardContent className="flex items-start gap-3">
              <Flex
                align="center"
                justify="center"
                className="h-9 w-9 shrink-0 rounded-xl bg-amber-50 text-amber-700"
              >
                <Lock className="h-4 w-4" />
              </Flex>
              <Flex direction="col">
                <Flex className="text-xs font-bold text-[#09090B]">Privacy &amp; Access Notice</Flex>
                <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                  Strictly restricted to the Employee, L1 Manager (Kavita Rao), L2 Director (Niraj Singh), and
                  Admin (Prangya Mishra). Peers and unrelated managers never see PIP flags.
                </p>
              </Flex>
            </CardContent>
          </Card>
        </Flex>
      </Grid>

      <Modal
        open={logOpen}
        onClose={handleClosePreviewCheckInModal}
        title="Log Coaching 1:1 Check-In"
        description="Check-ins append to the confidential coaching record."
      >
        <Flex className="space-y-3" direction="col">
          <textarea
            rows={4}
            value={newNote}
            onChange={handlePreviewCheckInNoteChange}
            placeholder="Summarize milestone progress, blockers removed, and next sprint expectations..."
            className="w-full rounded-xl border border-[#E4E4E7] p-3 text-sm focus:border-[#E9292D] focus:outline-none"
          />
          <Flex direction="row" justify="end" gap="2">
            <Button variant="secondary" onClick={handleClosePreviewCheckInModal}>
              Cancel
            </Button>
            <Button onClick={handleSavePreviewCheckInNote}>Save Check-In</Button>
          </Flex>
        </Flex>
      </Modal>
    </Flex>
  );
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
  const handleMilestoneStatusChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    handleChangeStatus(planId, milestone.id, event.target.value as PipMilestoneStatus);
  };

  return (
    <Grid className="grid gap-2 rounded-xl border border-zinc-200 p-3 md:grid-cols-[auto_1fr_auto] md:items-center">
      <Badge tone={BadgeTone.Slate}>Day {milestone.dayNumber}</Badge>
      <Flex direction="col">
        <Flex className="text-sm font-medium">{milestone.objective}</Flex>
        <Flex className="text-xs text-zinc-500">Due {formatShortDate(milestone.dueAtUtc)}</Flex>
      </Flex>
      <select
        aria-label={`Day ${milestone.dayNumber} status`}
        value={milestone.status}
        disabled={planStatus !== PipStatus.Active || isPending}
        onChange={handleMilestoneStatusChange}
        className="min-h-9 rounded-lg border border-zinc-200 bg-white px-2 text-xs"
      >
        <option value={PipMilestoneStatus.Pending}>Pending</option>
        <option value={PipMilestoneStatus.InProgress}>In Progress</option>
        <option value={PipMilestoneStatus.Completed}>Completed</option>
      </select>
    </Grid>
  );
}

function LivePipPlanCard({
  plan,
  employeeName,
  currentUserId,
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
            {plan.status}
          </Badge>
        </Flex>
      </CardHeader>
      <CardContent className="space-y-5">
        <Flex direction="row" className="rounded-xl bg-zinc-50 p-3 text-sm">
          <strong>Success criteria:</strong> {plan.successCriteria}
        </Flex>
        {plan.status === PipStatus.PendingApprovals && (
          <Grid cols="1-md-2" gap="3" className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <Flex direction="col" className="text-sm">
              <Flex className="font-semibold">Employee acknowledgement</Flex>
              <Flex className="text-xs">{plan.employeeAcknowledgedAtUtc ? 'Acknowledged' : 'Pending'}</Flex>
              {isEmployee && !plan.employeeAcknowledgedAtUtc && (
                <Flex direction="row" gap="2" className="mt-2">
                  <input
                    aria-label="PIP acknowledgement"
                    value={acknowledgement}
                    onChange={handleAcknowledgementInput}
                    placeholder="I acknowledge receipt"
                    className="min-h-9 min-w-0 flex-1 rounded-lg border border-zinc-200 px-2 text-xs"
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
          <h3 className="mb-2 text-sm font-semibold">Milestones</h3>
          <Flex className="space-y-2" direction="col">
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
              <h3 className="text-sm font-semibold">Coaching Check-Ins</h3>
              <Button size="sm" variant="secondary" onClick={handleOpenPlanCheckIn}>
                <Plus className="h-4 w-4" />
                Log Check-In
              </Button>
            </Flex>
            <Flex className="mt-2 space-y-2" direction="col">
              {plan.checkIns.map((entry) => (
                <Flex
                  direction="col"
                  key={entry.id}
                  className="rounded-xl border border-zinc-200 p-3 text-sm"
                >
                  <Flex direction="row" justify="between" className="mb-1 text-xs text-zinc-500">
                    <span>{entry.authorId === currentUserId ? 'You' : 'Authorized participant'}</span>
                    <span>{formatDateTime(entry.createdAtUtc)}</span>
                  </Flex>
                  <p>{entry.note}</p>
                </Flex>
              ))}
              {plan.checkIns.length === 0 && <p className="text-xs text-zinc-500">No check-ins recorded.</p>}
            </Flex>
          </Flex>
        )}
        {canClose && (
          <Flex direction="row" align="center" wrap="wrap" gap="2" className="border-t border-zinc-100 pt-3">
            <input
              aria-label="PIP close reason"
              value={closeReason}
              onChange={handleCloseReasonInput}
              placeholder="Reason to close PIP"
              className="min-h-9 min-w-56 flex-1 rounded-lg border border-zinc-200 px-2 text-xs"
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

  const handleSelectPipEmployee = (event: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedEmployeeId(event.target.value);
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
  const mutationError = [
    createMutation.error,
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
    <Flex data-testid="growth-pip-page" className="space-y-6" direction="col">
      <PageHeader
        title="Growth & Coaching Plan (PIP)"
        subtitle="Confidential, cycle-scoped plans and check-ins."
        actions={
          <>
            <Badge tone={BadgeTone.Amber}>Confidential</Badge>
            {canManagePips && (
              <Button onClick={handleOpenCreatePipModal}>
                <Plus className="h-4 w-4" />
                <span>Create PIP</span>
              </Button>
            )}
          </>
        }
      />

      {canManagePips && (
        <label className="block max-w-lg text-xs font-semibold text-zinc-600">
          Employee in your authorized scope
          <select
            aria-label="Select PIP employee"
            value={employeeId}
            onChange={handleSelectPipEmployee}
            className="mt-1 min-h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm"
          >
            {reports.map((person) => (
              <option key={person.employeeId} value={person.employeeId}>
                {person.fullName} · {person.designation}
              </option>
            ))}
          </select>
        </label>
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
        <CardContent className="flex items-start gap-3">
          <Lock className="mt-1 h-4 w-4 text-amber-700" />
          <Flex direction="col">
            <Flex className="text-xs font-bold">Privacy &amp; Access Notice</Flex>
            <p className="mt-1 text-xs text-zinc-600">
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
          <label className="block text-xs font-semibold">
            PIP Goal
            <input
              {...createForm.register('goal')}
              className="mt-1 min-h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm"
            />
            <FieldError message={createForm.formState.errors.goal?.message} />
          </label>
          <label className="block text-xs font-semibold">
            Success Criteria
            <textarea
              {...createForm.register('successCriteria')}
              className="mt-1 w-full rounded-lg border border-zinc-200 p-3 text-sm"
            />
            <FieldError message={createForm.formState.errors.successCriteria?.message} />
          </label>
          {([30, 60, 90] as const).map((day) => {
            const key = `day${day}Objective` as const;
            const fieldError = createForm.formState.errors[key];
            return (
              <label key={day} className="block text-xs font-semibold">
                Day {day} Objective
                <input
                  {...createForm.register(key)}
                  className="mt-1 min-h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm"
                />
                <FieldError message={fieldError?.message} />
              </label>
            );
          })}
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
            <textarea
              {...checkInForm.register('note')}
              rows={4}
              placeholder="Record progress, support provided, blockers, and next steps."
              className="w-full rounded-xl border border-zinc-200 p-3 text-sm"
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
    </Flex>
  );
}
