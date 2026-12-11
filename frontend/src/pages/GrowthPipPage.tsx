import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Plus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { SegmentedTabs } from '../components/ui/Tabs';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import type { PipPlanDto } from '../types/api';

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
  const [mobileTab, setMobileTab] = useState<'milestones' | 'checkins' | 'access'>('milestones');
  const [notes, setNotes] = useState<CheckInNote[]>(INITIAL_NOTES);
  const [logOpen, setLogOpen] = useState(false);
  const [newNote, setNewNote] = useState('');

  const addNote = () => {
    if (!newNote.trim()) return;
    setNotes((prev) => [
      { id: `n-${Date.now()}`, date: 'Today', author: 'Kavita Rao', note: newNote.trim() },
      ...prev,
    ]);
    setNewNote('');
    setLogOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#09090B]">Growth &amp; Coaching Plan (PIP)</h1>
          <p className="text-sm text-[#52525B]">Active 60-Day Coaching Case · Confidential Workflow</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="amber">Confidential</Badge>
          <Button onClick={() => setLogOpen(true)}>
            <Plus className="h-4 w-4" />
            <span>Log Check-In</span>
          </Button>
        </div>
      </div>

      {/* 5-Stage Horizontal Case Stepper (single number badge per pill, zero redundant prefixes) */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
          {STAGES.map((stage, i) => {
            const done = i < 2;
            const active = i === 2;
            return (
              <div
                key={stage}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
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
              </div>
            );
          })}
        </div>
      </Card>

      {/* Mobile Tabs */}
      <div className="lg:hidden">
        <SegmentedTabs
          value={mobileTab}
          onChange={setMobileTab}
          options={[
            { id: 'milestones', label: `Milestones (${MILESTONES.length})` },
            { id: 'checkins', label: `Check-Ins (${notes.length})` },
            { id: 'access', label: 'Access' },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Milestone Action Plan */}
        <Card className={`lg:col-span-8 ${mobileTab !== 'milestones' ? 'hidden lg:block' : ''}`}>
          <CardHeader>
            <CardTitle>Milestone Action Plan (60-Day Coaching Plan)</CardTitle>
            <CardDescription>Weekly progress tracked against SMART deliverables.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {MILESTONES.map((m) => (
              <div key={m.id} className="rounded-xl border border-[#E4E4E7] bg-[#F4F5F7]/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="text-sm font-bold text-[#09090B]">{m.title}</div>
                  <Badge tone={m.status === 'Met' ? 'emerald' : m.status === 'On Track' ? 'blue' : 'slate'}>
                    {m.status}
                  </Badge>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52525B]">{m.description}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E7] pt-2.5 text-xs text-[#71717A]">
                  <span>Owner: {m.owner}</span>
                  <span className="whitespace-nowrap font-mono font-medium text-[#09090B]">
                    {m.dateLabel}
                  </span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Right: Check-In Log + Access Control */}
        <div className="space-y-5 lg:col-span-4">
          <Card className={mobileTab !== 'checkins' ? 'hidden lg:block' : ''}>
            <CardHeader>
              <CardTitle>Weekly 1:1 Check-In Log</CardTitle>
              <CardDescription>Timestamped coaching observations</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {notes.map((n) => (
                <div key={n.id} className="rounded-xl border border-[#E4E4E7] bg-[#F4F5F7]/60 p-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#52525B]">
                    <span>{n.author}</span>
                    <span className="font-mono">{n.date}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#09090B]">{n.note}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className={mobileTab !== 'access' ? 'hidden lg:block' : ''}>
            <CardContent className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#09090B]">Privacy &amp; Access Notice</div>
                <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                  Strictly restricted to the Employee, L1 Manager (Kavita Rao), L2 Director (Niraj Singh), and
                  Admin (Prangya Mishra). Peers and unrelated managers never see PIP flags.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal
        open={logOpen}
        onClose={() => setLogOpen(false)}
        title="Log Coaching 1:1 Check-In"
        description="Check-ins append to the confidential coaching record."
      >
        <div className="space-y-3">
          <textarea
            rows={4}
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            placeholder="Summarize milestone progress, blockers removed, and next sprint expectations..."
            className="w-full rounded-xl border border-[#E4E4E7] p-3 text-sm focus:border-[#E9292D] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setLogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={addNote}>Save Check-In</Button>
          </div>
        </div>
      </Modal>
    </div>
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
  const canManagePips = currentUser?.role === 'Manager' || currentUser?.role === 'Admin';
  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, selectedUserId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId && canManagePips),
  });
  const reports = teamQuery.data ?? [];
  const employeeId =
    selectedEmployeeId || (currentUser?.role === 'Employee' ? currentUser.id : reports[0]?.employeeId) || '';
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
    mutationFn: ({ planId, milestoneId, status }: { planId: string; milestoneId: string; status: string }) =>
      api.updatePipMilestone(cycleId, planId, milestoneId, { status }),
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

  if (!cycleId)
    return (
      <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
        No active appraisal cycle is available.
      </div>
    );
  if (canManagePips && teamQuery.isLoading)
    return <div className="h-72 animate-pulse rounded-2xl bg-zinc-200/70" />;
  if (canManagePips && teamQuery.isError)
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Unable to load PIP access scope.
      </div>
    );
  if (!employeeId)
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600">
        No employees are available in your authorized PIP scope.
      </div>
    );

  const plans = plansQuery.data ?? [];
  const mutationError = [
    createMutation.error,
    acknowledgeMutation.error,
    cosignMutation.error,
    milestoneMutation.error,
    checkInMutation.error,
    closeMutation.error,
  ].find((error) => error !== null);
  const activePlan = plans.some((plan) => plan.status === 'Active');
  const employeeName =
    currentUser?.role === 'Employee'
      ? currentUser.fullName
      : (reports.find((person) => person.employeeId === employeeId)?.fullName ?? 'Employee');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#09090B]">Growth &amp; Coaching Plan (PIP)</h1>
          <p className="text-sm text-[#52525B]">Confidential, cycle-scoped plans and check-ins.</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="amber">Confidential</Badge>
          {canManagePips && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>Create PIP</span>
            </Button>
          )}
        </div>
      </div>

      {canManagePips && (
        <label className="block max-w-lg text-xs font-semibold text-zinc-600">
          Employee in your authorized scope
          <select
            aria-label="Select PIP employee"
            value={employeeId}
            onChange={(event) => setSelectedEmployeeId(event.target.value)}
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
      {plansQuery.isLoading && <div className="h-48 animate-pulse rounded-2xl bg-zinc-200/70" />}
      {plansQuery.isError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Unable to load confidential PIP records.
        </div>
      )}
      {!plansQuery.isLoading && !plansQuery.isError && !activePlan && plans.length === 0 && (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 text-sm text-zinc-600">
          {currentUser?.role === 'Employee'
            ? 'No PIP is associated with your account.'
            : `No PIP plans for ${employeeName}.`}
        </div>
      )}
      {mutationError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {mutationError.message}
        </div>
      )}

      {plans.map((plan: PipPlanDto) => {
        const isEmployee = currentUser?.id === plan.employeeId;
        const canCosign =
          currentUser?.role === 'Admin' && currentUser.id !== plan.createdById && !plan.cosignedAtUtc;
        const canClose = canManagePips && plan.status === 'Active';
        return (
          <Card key={plan.id}>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle>{plan.goal}</CardTitle>
                  <CardDescription>
                    {employeeName} · Started {new Date(plan.startedAtUtc).toLocaleDateString()}
                  </CardDescription>
                </div>
                <Badge
                  tone={
                    plan.status === 'Active'
                      ? 'emerald'
                      : plan.status === 'PendingApprovals'
                        ? 'amber'
                        : 'slate'
                  }
                >
                  {plan.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-xl bg-zinc-50 p-3 text-sm">
                <strong>Success criteria:</strong> {plan.successCriteria}
              </div>
              {plan.status === 'PendingApprovals' && (
                <div className="grid gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 md:grid-cols-2">
                  <div className="text-sm">
                    <div className="font-semibold">Employee acknowledgement</div>
                    <div className="text-xs">
                      {plan.employeeAcknowledgedAtUtc ? 'Acknowledged' : 'Pending'}
                    </div>
                    {isEmployee && !plan.employeeAcknowledgedAtUtc && (
                      <div className="mt-2 flex gap-2">
                        <input
                          aria-label="PIP acknowledgement"
                          value={acknowledgements[plan.id] ?? ''}
                          onChange={(event) =>
                            setAcknowledgements((previous) => ({
                              ...previous,
                              [plan.id]: event.target.value,
                            }))
                          }
                          placeholder="I acknowledge receipt"
                          className="min-h-9 min-w-0 flex-1 rounded-lg border border-zinc-200 px-2 text-xs"
                        />
                        <Button
                          size="sm"
                          disabled={!acknowledgements[plan.id]?.trim() || acknowledgeMutation.isPending}
                          onClick={() =>
                            acknowledgeMutation.mutate({
                              planId: plan.id,
                              acknowledgement: acknowledgements[plan.id],
                            })
                          }
                        >
                          Acknowledge
                        </Button>
                      </div>
                    )}
                  </div>
                  <div className="text-sm">
                    <div className="font-semibold">HR/Admin co-sign</div>
                    <div className="text-xs">{plan.cosignedAtUtc ? 'Co-signed' : 'Pending'}</div>
                    {canCosign && (
                      <Button
                        size="sm"
                        className="mt-2"
                        disabled={cosignMutation.isPending}
                        onClick={() => cosignMutation.mutate(plan.id)}
                      >
                        HR Co-sign
                      </Button>
                    )}
                  </div>
                </div>
              )}
              <div>
                <h3 className="mb-2 text-sm font-semibold">Milestones</h3>
                <div className="space-y-2">
                  {plan.milestones.map((milestone) => (
                    <div
                      key={milestone.id}
                      className="grid gap-2 rounded-xl border border-zinc-200 p-3 md:grid-cols-[auto_1fr_auto] md:items-center"
                    >
                      <Badge tone="slate">Day {milestone.dayNumber}</Badge>
                      <div>
                        <div className="text-sm font-medium">{milestone.objective}</div>
                        <div className="text-xs text-zinc-500">
                          Due {new Date(milestone.dueAtUtc).toLocaleDateString()}
                        </div>
                      </div>
                      <select
                        aria-label={`Day ${milestone.dayNumber} status`}
                        value={milestone.status}
                        disabled={plan.status !== 'Active' || milestoneMutation.isPending}
                        onChange={(event) =>
                          milestoneMutation.mutate({
                            planId: plan.id,
                            milestoneId: milestone.id,
                            status: event.target.value,
                          })
                        }
                        className="min-h-9 rounded-lg border border-zinc-200 bg-white px-2 text-xs"
                      >
                        <option value="Pending">Pending</option>
                        <option value="InProgress">In Progress</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>
              {plan.status === 'Active' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Coaching Check-Ins</h3>
                    <Button size="sm" variant="secondary" onClick={() => setCheckInPlanId(plan.id)}>
                      <Plus className="h-4 w-4" />
                      Log Check-In
                    </Button>
                  </div>
                  <div className="mt-2 space-y-2">
                    {plan.checkIns.map((entry) => (
                      <div key={entry.id} className="rounded-xl border border-zinc-200 p-3 text-sm">
                        <div className="mb-1 flex justify-between text-xs text-zinc-500">
                          <span>{entry.authorId === currentUser?.id ? 'You' : 'Authorized participant'}</span>
                          <span>{new Date(entry.createdAtUtc).toLocaleString()}</span>
                        </div>
                        <p>{entry.note}</p>
                      </div>
                    ))}
                    {plan.checkIns.length === 0 && (
                      <p className="text-xs text-zinc-500">No check-ins recorded.</p>
                    )}
                  </div>
                </div>
              )}
              {canClose && (
                <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3">
                  <input
                    aria-label="PIP close reason"
                    value={closeReasons[plan.id] ?? ''}
                    onChange={(event) =>
                      setCloseReasons((previous) => ({ ...previous, [plan.id]: event.target.value }))
                    }
                    placeholder="Reason to close PIP"
                    className="min-h-9 min-w-56 flex-1 rounded-lg border border-zinc-200 px-2 text-xs"
                  />
                  <Button
                    size="sm"
                    disabled={
                      !closeReasons[plan.id]?.trim() ||
                      closeMutation.isPending ||
                      plan.milestones.some((milestone) => milestone.status !== 'Completed')
                    }
                    onClick={() =>
                      closeMutation.mutate({
                        planId: plan.id,
                        action: 'complete',
                        reason: closeReasons[plan.id],
                      })
                    }
                  >
                    Complete
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!closeReasons[plan.id]?.trim() || closeMutation.isPending}
                    onClick={() =>
                      closeMutation.mutate({
                        planId: plan.id,
                        action: 'cancel',
                        reason: closeReasons[plan.id],
                      })
                    }
                  >
                    Cancel PIP
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}

      <Card>
        <CardContent className="flex items-start gap-3">
          <Lock className="mt-1 h-4 w-4 text-amber-700" />
          <div>
            <div className="text-xs font-bold">Privacy &amp; Access Notice</div>
            <p className="mt-1 text-xs text-zinc-600">
              PIP records are available only to the employee, assigned L1/L2 managers, and HR/Admin. Access is
              enforced by the service.
            </p>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          createForm.reset();
        }}
        title={`Create PIP for ${employeeName}`}
        description="All three milestone objectives are required. The plan activates only after employee acknowledgement and HR co-sign."
      >
        <form
          className="space-y-3"
          onSubmit={createForm.handleSubmit((values) => createMutation.mutate(values))}
        >
          <label className="block text-xs font-semibold">
            PIP Goal
            <input
              {...createForm.register('goal')}
              className="mt-1 min-h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm"
            />
            {createForm.formState.errors.goal && (
              <span className="mt-1 block text-[11px] font-normal text-red-600">
                {createForm.formState.errors.goal.message}
              </span>
            )}
          </label>
          <label className="block text-xs font-semibold">
            Success Criteria
            <textarea
              {...createForm.register('successCriteria')}
              className="mt-1 w-full rounded-lg border border-zinc-200 p-3 text-sm"
            />
            {createForm.formState.errors.successCriteria && (
              <span className="mt-1 block text-[11px] font-normal text-red-600">
                {createForm.formState.errors.successCriteria.message}
              </span>
            )}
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
                {fieldError && (
                  <span className="mt-1 block text-[11px] font-normal text-red-600">
                    {fieldError.message}
                  </span>
                )}
              </label>
            );
          })}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setCreateOpen(false);
                createForm.reset();
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!createForm.formState.isValid || createMutation.isPending}>
              Create PIP
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        open={checkInPlanId !== null}
        onClose={() => {
          setCheckInPlanId(null);
          checkInForm.reset();
        }}
        title="Log Coaching Check-In"
        description="This confidential note is visible only to authorized PIP participants."
      >
        <form
          className="space-y-3"
          onSubmit={checkInForm.handleSubmit((values) => {
            if (checkInPlanId) checkInMutation.mutate({ planId: checkInPlanId, note: values.note });
          })}
        >
          <div>
            <textarea
              {...checkInForm.register('note')}
              rows={4}
              placeholder="Record progress, support provided, blockers, and next steps."
              className="w-full rounded-xl border border-zinc-200 p-3 text-sm"
            />
            {checkInForm.formState.errors.note && (
              <p className="mt-1 text-[11px] text-red-600">{checkInForm.formState.errors.note.message}</p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setCheckInPlanId(null);
                checkInForm.reset();
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!checkInForm.formState.isValid || checkInMutation.isPending}>
              Save Check-In
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
