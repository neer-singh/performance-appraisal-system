import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { formatMonthYear, formatShortDate, getErrorMessage } from '@/lib/utils';
import { CycleStatus } from '@/types/enums';
import type { AppraisalCycle } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Toast } from '@/components/ui/Toast';
import {
  AlertBanner,
  Flex,
  FormField,
  Grid,
  Input,
  LoadingSkeleton,
  Modal,
  Select,
  Textarea,
} from '@/components/ui';

import { FormShell } from '@/pages/people/FormShell';

type CycleValues = {
  name: string;
  cycleType: 'MidYear' | 'FinalYear';
  reviewPeriodStart: string;
  reviewPeriodEnd: string;
  goalSettingStart: string;
  goalSettingEnd: string;
  incrementBudgetPercent: string;
};

const CYCLE_TYPES = [
  { value: 'MidYear', label: 'Mid-year' },
  { value: 'FinalYear', label: 'Final-year' },
];

const isoDay = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const blankCycle = (): CycleValues => ({
  name: '',
  cycleType: 'MidYear',
  reviewPeriodStart: isoDay(-180),
  reviewPeriodEnd: isoDay(0),
  goalSettingStart: isoDay(0),
  goalSettingEnd: isoDay(30),
  incrementBudgetPercent: '8',
});

const fiscalYearOf = (start: string, end: string) => {
  const a = start.slice(0, 4);
  const b = end.slice(0, 4);
  return a === b ? `FY ${a}` : `FY ${a}-${b.slice(2)}`;
};

function validateCycle(v: CycleValues): string | null {
  if (v.name.trim().length < 3) return 'Give the cycle a name.';
  if (!v.reviewPeriodStart || !v.reviewPeriodEnd) return 'Choose the review period.';
  if (v.reviewPeriodEnd < v.reviewPeriodStart) return 'The review period must end after it starts.';
  if (!v.goalSettingStart || !v.goalSettingEnd) return 'Choose the goal setting dates.';
  if (v.goalSettingEnd < v.goalSettingStart) return 'Goal setting must end after it starts.';
  const budget = Number(v.incrementBudgetPercent);
  if (v.incrementBudgetPercent.trim() === '' || !(budget >= 0 && budget <= 100))
    return 'Increment budget must be from 0 to 100 percent.';
  return null;
}

function CycleModal({
  cycle,
  inline = false,
  handleCloseCycleForm,
}: {
  cycle: AppraisalCycle | null;
  inline?: boolean;
  handleCloseCycleForm: () => void;
}) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<CycleValues>(() =>
    cycle
      ? {
          name: cycle.name,
          cycleType: cycle.cycleType ?? 'FinalYear',
          reviewPeriodStart: cycle.reviewPeriodStart ?? '',
          reviewPeriodEnd: cycle.reviewPeriodEnd ?? '',
          goalSettingStart: cycle.goalSettingStart,
          goalSettingEnd: cycle.goalSettingEnd,
          incrementBudgetPercent: String(cycle.incrementBudgetPercent ?? 8),
        }
      : blankCycle(),
  );
  const [problem, setProblem] = useState<string | null>(null);
  const prefix = inline ? 'new-' : '';

  const saveMutation = useMutation<unknown, Error>({
    mutationFn: () => {
      const payload = {
        name: values.name.trim(),
        fiscalYear: fiscalYearOf(values.reviewPeriodStart, values.reviewPeriodEnd),
        goalSettingStart: values.goalSettingStart,
        goalSettingEnd: values.goalSettingEnd,
        reviewPeriodStart: values.reviewPeriodStart,
        reviewPeriodEnd: values.reviewPeriodEnd,
        cycleType: values.cycleType,
        incrementBudgetPercent: Number(values.incrementBudgetPercent),
      };
      return cycle
        ? api.updateCycle(cycle.id, payload)
        : api.createCycle({ ...payload, minKras: 1, maxKras: 50 });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      handleCloseCycleForm();
    },
    onError: (err) => setProblem(getErrorMessage(err, 'Could not save the cycle.')),
  });

  const set = <K extends keyof CycleValues>(key: K, value: CycleValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));
  const handleNameInput = (e: React.ChangeEvent<HTMLInputElement>) => set('name', e.target.value);
  const handleTypeChange = (v: string) => set('cycleType', v as CycleValues['cycleType']);
  const handleReviewStartInput = (e: React.ChangeEvent<HTMLInputElement>) =>
    set('reviewPeriodStart', e.target.value);
  const handleReviewEndInput = (e: React.ChangeEvent<HTMLInputElement>) =>
    set('reviewPeriodEnd', e.target.value);
  const handleGoalStartInput = (e: React.ChangeEvent<HTMLInputElement>) =>
    set('goalSettingStart', e.target.value);
  const handleGoalEndInput = (e: React.ChangeEvent<HTMLInputElement>) =>
    set('goalSettingEnd', e.target.value);
  const handleBudgetInput = (e: React.ChangeEvent<HTMLInputElement>) =>
    set('incrementBudgetPercent', e.target.value);
  const handleSaveCycle = () => {
    const message = validateCycle(values);
    setProblem(message);
    if (!message) saveMutation.mutate();
  };

  return (
    <FormShell
      inline={inline}
      id="add-cycle"
      handleCloseShell={handleCloseCycleForm}
      title={cycle ? 'Edit review cycle' : 'New review cycle'}
      description="A review cycle is one round of reviews, such as Sep 2025 to Mar 2026."
    >
      <Flex direction="col" gap="4">
        <FormField label="Cycle name" htmlFor={`${prefix}cycle-name`}>
          <Input
            id={`${prefix}cycle-name`}
            value={values.name}
            onChange={handleNameInput}
            placeholder="e.g., Mid-year review Sep 2025 to Mar 2026"
          />
        </FormField>
        <FormField label="Cycle type" htmlFor={`${prefix}cycle-type`}>
          <Select
            id={`${prefix}cycle-type`}
            options={CYCLE_TYPES}
            value={values.cycleType}
            onValueChange={handleTypeChange}
            aria-label="Cycle type"
          />
        </FormField>
        <Grid cols="1-sm-2" gap="4">
          <FormField label="Review period starts" htmlFor={`${prefix}cycle-review-start`}>
            <Input
              id={`${prefix}cycle-review-start`}
              type="date"
              value={values.reviewPeriodStart}
              onChange={handleReviewStartInput}
            />
          </FormField>
          <FormField label="Review period ends" htmlFor={`${prefix}cycle-review-end`}>
            <Input
              id={`${prefix}cycle-review-end`}
              type="date"
              value={values.reviewPeriodEnd}
              onChange={handleReviewEndInput}
            />
          </FormField>
          <FormField label="Goal setting starts" htmlFor={`${prefix}cycle-goal-start`}>
            <Input
              id={`${prefix}cycle-goal-start`}
              type="date"
              value={values.goalSettingStart}
              onChange={handleGoalStartInput}
            />
          </FormField>
          <FormField label="Goal setting ends" htmlFor={`${prefix}cycle-goal-end`}>
            <Input
              id={`${prefix}cycle-goal-end`}
              type="date"
              value={values.goalSettingEnd}
              onChange={handleGoalEndInput}
            />
          </FormField>
          <FormField label="Increment budget (average % per person)" htmlFor={`${prefix}cycle-budget`}>
            <Input
              id={`${prefix}cycle-budget`}
              type="number"
              min={0}
              max={100}
              step="0.5"
              inputMode="decimal"
              aria-label="Increment budget percent"
              value={values.incrementBudgetPercent}
              onChange={handleBudgetInput}
            />
          </FormField>
        </Grid>
        {problem && <Toast tone="error">{problem}</Toast>}
        <Flex direction="row" justify="end" gap="2">
          <Button type="button" variant="secondary" onClick={handleCloseCycleForm}>
            {inline ? 'Clear' : 'Cancel'}
          </Button>
          <Button type="button" onClick={handleSaveCycle} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Saving...' : cycle ? 'Save cycle' : 'Create cycle'}
          </Button>
        </Flex>
      </Flex>
    </FormShell>
  );
}

type Action = { kind: 'activate' | 'close' | 'reopen' | 'delete'; cycle: AppraisalCycle };

function CycleActionModal({
  action,
  handleCloseCycleAction,
}: {
  action: Action;
  handleCloseCycleAction: () => void;
}) {
  const queryClient = useQueryClient();
  const { kind, cycle } = action;
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const pending = useQuery({
    queryKey: ['cycle-pending', cycle.id],
    queryFn: () => api.getCyclePending(cycle.id),
    enabled: kind === 'close',
  });
  const needsReason = kind === 'reopen' || kind === 'delete';

  const runMutation = useMutation<unknown, Error>({
    mutationFn: () =>
      kind === 'activate'
        ? api.activateCycle(cycle.id)
        : kind === 'close'
          ? api.closeCycle(cycle.id)
          : kind === 'reopen'
            ? api.reopenCycle(cycle.id, reason.trim())
            : api.deleteCycle(cycle.id, reason.trim()),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      handleCloseCycleAction();
    },
    onError: (err) => setProblem(getErrorMessage(err, 'This did not work. Try again.')),
  });

  const titles = { activate: 'Activate', close: 'Close', reopen: 'Reopen', delete: 'Delete' } as const;
  const notes = {
    activate: 'This records who reports to whom for the cycle and cannot be undone.',
    close: 'Goals, reviews, feedback, calibration and pay become read-only. An admin can reopen it.',
    reopen: 'Changes become possible again. Give a reason; it is recorded.',
    delete: 'Give a reason. The record is kept for audit but no longer shown.',
  } as const;

  const handleReasonInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => setReason(e.target.value);
  const handleRun = () => runMutation.mutate();

  return (
    <Modal
      open
      onClose={handleCloseCycleAction}
      title={`${titles[kind]} ${cycle.name}?`}
      description={notes[kind]}
    >
      <Flex direction="col" gap="4">
        {kind === 'close' && (
          <p className="pp-muted-xs">
            {pending.data
              ? `Still unfinished: goal plans ${pending.data.goalPlans}, reviews ${pending.data.reviews}, feedback ${pending.data.feedback}, pay approvals ${pending.data.compensation}.`
              : pending.isError
                ? 'Could not check for unfinished work.'
                : 'Checking for unfinished work...'}
          </p>
        )}
        {needsReason && <Textarea aria-label="Reason" rows={3} value={reason} onChange={handleReasonInput} />}
        {problem && <Toast tone="error">{problem}</Toast>}
        <Flex direction="row" justify="end" gap="2">
          <Button type="button" variant="secondary" onClick={handleCloseCycleAction}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleRun}
            disabled={(needsReason && reason.trim().length < 5) || runMutation.isPending}
          >
            {titles[kind]}
          </Button>
        </Flex>
      </Flex>
    </Modal>
  );
}

function CycleCard({
  cycle,
  handleEdit,
  handleAction,
}: {
  cycle: AppraisalCycle;
  handleEdit: (cycle: AppraisalCycle) => void;
  handleAction: (action: Action) => void;
}) {
  const handleEditCycle = () => handleEdit(cycle);
  const handleActivate = () => handleAction({ kind: 'activate', cycle });
  const handleCloseCycle = () => handleAction({ kind: 'close', cycle });
  const handleReopen = () => handleAction({ kind: 'reopen', cycle });
  const handleDelete = () => handleAction({ kind: 'delete', cycle });
  const period = cycle.reviewPeriodStart
    ? `${formatMonthYear(cycle.reviewPeriodStart)} to ${formatMonthYear(cycle.reviewPeriodEnd)}`
    : 'Not set';

  return (
    <Card direction="col" className="p-4">
      <Flex direction="row" align="start" justify="between" wrap="wrap" gap="4">
        <Flex direction="col" gap="1">
          <Flex direction="row" align="center" gap="2">
            <span className="pp-name">{cycle.name}</span>
            <span
              className={`pp-state-pill ${cycle.status === CycleStatus.Active ? 'pp-tone-emerald' : 'pp-tone-neutral'}`}
            >
              {cycle.status}
            </span>
          </Flex>
          <span className="pp-muted-xs">
            {cycle.cycleType === 'MidYear' ? 'Mid-year' : 'Final-year'} · Review period: {period}
          </span>
          <span className="pp-muted-xs">
            Goal setting: {formatShortDate(cycle.goalSettingStart)} to {formatShortDate(cycle.goalSettingEnd)}{' '}
            · People: {cycle.snapshotCount}
          </span>
        </Flex>
        <Flex direction="row" gap="2" wrap="wrap">
          {cycle.status !== CycleStatus.Closed && (
            <Button type="button" variant="secondary" size="sm" onClick={handleEditCycle}>
              <Pencil className="pp-icon-sm" /> Edit
            </Button>
          )}
          {cycle.status === CycleStatus.Draft && (
            <>
              <Button type="button" variant="success" size="sm" onClick={handleActivate}>
                Activate
              </Button>
              <Button type="button" variant="danger" size="sm" onClick={handleDelete}>
                Delete
              </Button>
            </>
          )}
          {cycle.status === CycleStatus.Active && (
            <Button type="button" variant="secondary" size="sm" onClick={handleCloseCycle}>
              Close cycle
            </Button>
          )}
          {cycle.status === CycleStatus.Closed && (
            <Button type="button" variant="secondary" size="sm" onClick={handleReopen}>
              Reopen
            </Button>
          )}
        </Flex>
      </Flex>
    </Card>
  );
}

export function CyclesTab() {
  const cyclesQuery = useQuery({ queryKey: ['cycles'], queryFn: api.getCycles });
  const [editing, setEditing] = useState<AppraisalCycle | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [action, setAction] = useState<Action | null>(null);

  const [newFormKey, setNewFormKey] = useState(0);
  const handleNewCycle = () => {
    const field = document.getElementById('new-cycle-name');
    field?.scrollIntoView?.({ block: 'center' });
    field?.focus();
  };
  const handleResetNewCycle = () => setNewFormKey((key) => key + 1);
  const handleEditCycle = (cycle: AppraisalCycle) => {
    setEditing(cycle);
    setFormOpen(true);
  };
  const handleCloseForm = () => setFormOpen(false);
  const handleCloseAction = () => setAction(null);
  const handleStartCycleAction = (next: Action) => setAction(next);

  if (cyclesQuery.isLoading) return <LoadingSkeleton className="h-32" />;
  if (cyclesQuery.isError) return <AlertBanner tone="error">Unable to load review cycles.</AlertBanner>;
  const cycles = cyclesQuery.data ?? [];

  return (
    <Flex direction="col" gap="4">
      <Flex direction="row" justify="between" align="center" wrap="wrap" gap="2">
        <p className="pp-muted-xs">Each cycle covers one review period, such as Sep 2025 to Mar 2026.</p>
        <Button type="button" onClick={handleNewCycle}>
          <Plus className="pp-icon-sm" /> New review cycle
        </Button>
      </Flex>
      {cycles.length === 0 && <p className="pp-hint-sm">No review cycle yet. Create the first one.</p>}
      {cycles.map((cycle) => (
        <CycleCard
          key={cycle.id}
          cycle={cycle}
          handleEdit={handleEditCycle}
          handleAction={handleStartCycleAction}
        />
      ))}
      <CycleModal key={`new-${newFormKey}`} cycle={null} inline handleCloseCycleForm={handleResetNewCycle} />
      {formOpen && (
        <CycleModal key={editing?.id ?? 'new'} cycle={editing} handleCloseCycleForm={handleCloseForm} />
      )}
      {action && (
        <CycleActionModal
          key={`${action.kind}-${action.cycle.id}`}
          action={action}
          handleCloseCycleAction={handleCloseAction}
        />
      )}
    </Flex>
  );
}
