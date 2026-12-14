import { CycleStatus } from '@/types/enums';
import { Card } from '@/components/ui/Card';
import { PageShell } from '@/components/ui/Shell';
import { FormField, Input, Textarea } from '@/components/ui/Form';
import { useEffect, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock, History, Plus, Save, Send, Target, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { setUnsaved } from '@/lib/unsaved';
import { useAuth } from '@/context/AuthContext';
import { getGoalNextStep, isGoalEditable } from '@/lib/appraisalUtils';
import { formatDateTime, formatPercent, getErrorMessage, roundTo } from '@/lib/utils';
import { GoalStatus } from '@/types/enums';
import {
  AlertBanner,
  BentoStatCard,
  Drawer,
  FieldError,
  Flex,
  Grid,
  LoadingSkeleton,
  Modal,
  StatusPill,
} from '@/components/ui';
import type { GoalPlanDto } from '@/types/api';
import { Button } from '@/components/ui/Button';

const kpiSchema = z.object({
  metricName: z.string().trim().min(1, 'KPI metric name is required').max(200),
  targetValue: z
    .string()
    .trim()
    .min(1, 'Target is required')
    .max(120)
    .refine((v) => Number.isFinite(Number(v)), 'Target must be a number'),
  unit: z.string().trim().min(1, 'Unit is required').max(40),
  measurementMethod: z.string().max(500),
});

const kraSchema = z.object({
  title: z.string().trim().min(1, 'KRA title is required').max(200),
  description: z.string().max(2000),
  weightage: z
    .number({ message: 'Weightage must be a number' })
    .finite()
    .gt(0, 'Weightage must be > 0%')
    .lte(100, 'Weightage cannot exceed 100%'),
  kpis: z.array(kpiSchema).min(1, 'At least 1 KPI is required per KRA'),
});

const goalPlanFormSchema = z
  .object({
    kras: z.array(kraSchema),
  })
  .refine(
    (data) => {
      const total = data.kras.reduce((acc, k) => acc + (Number(k.weightage) || 0), 0);
      return Math.round(total * 100) / 100 <= 100;
    },
    { message: 'Total KRA weightage cannot exceed 100.00%', path: ['kras'] },
  );

type GoalPlanFormValues = z.infer<typeof goalPlanFormSchema>;

function RemoveKpiButton({ index, onRemove }: { index: number; onRemove: (idx: number) => void }) {
  const handleRemoveKpiRow = () => {
    onRemove(index);
  };

  return (
    <Button
      type="button"
      onClick={handleRemoveKpiRow}
      aria-label="Remove KPI"
      variant="danger-ghost"
      size="icon"
    >
      <Trash2 className="pp-icon-sm" />
    </Button>
  );
}

function RemoveKraButton({ index, onRemove }: { index: number; onRemove: (idx: number) => void }) {
  const handleRemoveKraCard = () => {
    onRemove(index);
  };

  return (
    <Button
      type="button"
      onClick={handleRemoveKraCard}
      aria-label={`Delete KRA ${index + 1}`}
      variant="danger-ghost"
      size="icon"
      className="mt-5"
    >
      <Trash2 className="pp-icon" />
    </Button>
  );
}

function KpiRows({
  kraIndex,
  control,
  register,
  errors,
  readOnly,
}: {
  kraIndex: number;
  control: ReturnType<typeof useForm<GoalPlanFormValues>>['control'];
  register: ReturnType<typeof useForm<GoalPlanFormValues>>['register'];
  errors: ReturnType<typeof useForm<GoalPlanFormValues>>['formState']['errors'];
  readOnly: boolean;
}) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: `kras.${kraIndex}.kpis`,
  });

  const kraErrors = errors.kras?.[kraIndex];
  const watchedUnits = useWatch({ control, name: `kras.${kraIndex}.kpis` });

  const handleAppendKpiRow = () => {
    append({ metricName: '', targetValue: '', unit: '', measurementMethod: '' });
  };

  const handleRemoveKpiAt = (kpiIndex: number) => {
    remove(kpiIndex);
  };

  return (
    <Flex direction="col" className="pp-goal-activity">
      <Flex align="center" justify="between" className="mb-2.5">
        <span className="text-eyebrow">Measurable KPIs ({fields.length})</span>
        {!readOnly && (
          <Button type="button" onClick={handleAppendKpiRow} variant="danger-ghost" size="sm">
            <Plus className="pp-icon-sm" /> Add KPI
          </Button>
        )}
      </Flex>

      <Grid cols="1" gap="2" className="pp-kpi-columns">
        <span className="sm:col-span-4">Metric</span>
        <span className="sm:col-span-2">Target</span>
        <span className="sm:col-span-2">Unit</span>
        <span className="sm:col-span-4">Measured by</span>
      </Grid>

      <Flex className="gap-2.5" direction="col">
        {fields.map((kpiField, kpiIdx) => {
          const kpiErr = kraErrors?.kpis?.[kpiIdx];
          return (
            <Grid key={kpiField.id} cols="1" gap="2" className="pp-kpi-row">
              <Flex direction="col" gap="1" className="sm:col-span-4">
                <Input
                  {...register(`kras.${kraIndex}.kpis.${kpiIdx}.metricName`)}
                  disabled={readOnly}
                  placeholder="KPI Metric (e.g., API Availability)"
                  aria-label={`KRA ${kraIndex + 1} KPI ${kpiIdx + 1} metric name`}
                  aria-invalid={Boolean(kpiErr?.metricName)}
                  size="sm"
                />
                <FieldError message={kpiErr?.metricName?.message} />
              </Flex>
              <Flex direction="col" gap="1" className="sm:col-span-2">
                <Input
                  {...register(`kras.${kraIndex}.kpis.${kpiIdx}.targetValue`)}
                  type="number"
                  step="any"
                  inputMode="decimal"
                  disabled={readOnly}
                  placeholder="e.g. 99.95"
                  suffix={watchedUnits?.[kpiIdx]?.unit || undefined}
                  aria-label={`KRA ${kraIndex + 1} KPI ${kpiIdx + 1} target`}
                  aria-invalid={Boolean(kpiErr?.targetValue)}
                  className="tabular-nums"
                  size="sm"
                />
                <FieldError message={kpiErr?.targetValue?.message} />
              </Flex>
              <Flex direction="col" gap="1" className="sm:col-span-2">
                <Input
                  {...register(`kras.${kraIndex}.kpis.${kpiIdx}.unit`)}
                  disabled={readOnly}
                  placeholder="Unit (e.g., %)"
                  aria-label={`KRA ${kraIndex + 1} KPI ${kpiIdx + 1} unit`}
                  aria-invalid={Boolean(kpiErr?.unit)}
                  size="sm"
                />
                <FieldError message={kpiErr?.unit?.message} />
              </Flex>
              <Flex align="start" gap="1.5" className="sm:col-span-4">
                <Input
                  {...register(`kras.${kraIndex}.kpis.${kpiIdx}.measurementMethod`)}
                  disabled={readOnly}
                  placeholder="Measurement source"
                  aria-label={`KRA ${kraIndex + 1} KPI ${kpiIdx + 1} measurement method`}
                  size="sm"
                />
                {!readOnly && fields.length > 1 && (
                  <RemoveKpiButton index={kpiIdx} onRemove={handleRemoveKpiAt} />
                )}
              </Flex>
            </Grid>
          );
        })}
      </Flex>
      <FieldError message={kraErrors?.kpis?.message} />
    </Flex>
  );
}

export function MyGoalsEditor({
  cycleId,
  cycleName,
  employeeId,
  initialPlan,
  handleSaveDraft,
  handleSubmitPlan,
  isSaving,
  isSubmitting,
  actionError,
  cycleClosed = false,
}: {
  cycleClosed?: boolean;
  cycleId: string;
  cycleName: string;
  employeeId: string;
  initialPlan: GoalPlanDto;
  handleSaveDraft: (kras: GoalPlanFormValues['kras']) => Promise<void>;
  handleSubmitPlan: (kras: GoalPlanFormValues['kras']) => Promise<void>;
  isSaving: boolean;
  isSubmitting: boolean;
  actionError: string | null;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const canEdit = !cycleClosed && isGoalEditable(initialPlan.status);
  const readOnly = !canEdit;

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<GoalPlanFormValues>({
    resolver: zodResolver(goalPlanFormSchema),
    defaultValues: {
      kras: initialPlan.kras.map((k) => ({
        title: k.title,
        description: k.description ?? '',
        weightage: k.weightage,
        kpis: k.kpis.map((kpi) => ({
          metricName: kpi.metricName,
          targetValue: kpi.targetValue,
          unit: kpi.unit,
          measurementMethod: kpi.measurementMethod ?? '',
        })),
      })),
    },
  });

  useEffect(() => {
    const dirty = canEdit && isDirty;
    setUnsaved(dirty);
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      setUnsaved(false);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [canEdit, isDirty]);

  useEffect(() => {
    reset({
      kras: initialPlan.kras.map((k) => ({
        title: k.title,
        description: k.description ?? '',
        weightage: k.weightage,
        kpis: k.kpis.map((kpi) => ({
          metricName: kpi.metricName,
          targetValue: kpi.targetValue,
          unit: kpi.unit,
          measurementMethod: kpi.measurementMethod ?? '',
        })),
      })),
    });
  }, [initialPlan, reset]);

  const {
    fields: kraFields,
    append: appendKra,
    remove: removeKra,
  } = useFieldArray({
    control,
    name: 'kras',
  });

  const watchedKras = useWatch({ control, name: 'kras' }) ?? [];
  const totalWeightage = roundTo(
    watchedKras.reduce((sum, k) => sum + (Number(k?.weightage) || 0), 0),
    2,
  );
  const isWeightage100 = totalWeightage === 100 && watchedKras.length > 0;
  const remaining = roundTo(100 - totalWeightage, 2);

  const timelineQuery = useQuery({
    queryKey: ['timeline', cycleId, employeeId],
    queryFn: () => api.getEmployeeTimeline(cycleId, employeeId),
    enabled: timelineOpen && Boolean(employeeId),
  });

  const handleSaveGoalDraft = async (data: GoalPlanFormValues) => {
    setSavedNotice(null);
    await handleSaveDraft(data.kras);
    setSavedNotice('Draft saved successfully.');
  };

  const handleConfirmGoalSubmit = async (data: GoalPlanFormValues) => {
    setConfirmOpen(false);
    await handleSubmitPlan(data.kras);
  };

  const handleOpenTimelineDrawer = () => {
    setTimelineOpen(true);
  };

  const handleCloseTimelineDrawer = () => {
    setTimelineOpen(false);
  };

  const handleOpenSubmitConfirmModal = () => {
    setConfirmOpen(true);
  };

  const handleCloseSubmitConfirmModal = () => {
    setConfirmOpen(false);
  };

  const handleAppendKraCard = () => {
    appendKra({
      title: '',
      description: '',
      weightage: remaining > 0 ? remaining : 10,
      kpis: [{ metricName: '', targetValue: '', unit: '', measurementMethod: '' }],
    });
  };

  const handleAppendFirstKraCard = () => {
    appendKra({
      title: '',
      description: '',
      weightage: 50,
      kpis: [{ metricName: '', targetValue: '', unit: '', measurementMethod: '' }],
    });
  };

  const handleRemoveKraAt = (kraIndex: number) => {
    removeKra(kraIndex);
  };

  const latestChangeRequest = initialPlan.reviews.find(
    (r) => r.decision === GoalStatus.ChangesRequested || r.decision === 'Unlocked',
  );

  return (
    <PageShell data-testid="my-goals-page">
      {/* Header */}
      <Flex direction="row" align="center" justify="between" wrap="wrap" gap="3">
        <Flex direction="col">
          <h1 className="pp-goals-title">My Goals (KRA / KPI)</h1>
          <p className="pp-goals-subtitle">
            {cycleName} &bull; Define measurable outcomes totaling exactly 100.00% weightage.
          </p>
        </Flex>

        <Button type="button" onClick={handleOpenTimelineDrawer} variant="secondary">
          <History className="pp-goals-icon" />
          Activity &amp; Feedback ({initialPlan.reviews.length})
        </Button>
      </Flex>

      {/* Feedback Banner if Changes Requested / Unlocked */}
      {initialPlan.status === GoalStatus.ChangesRequested && latestChangeRequest && (
        <AlertBanner tone="warning" className="pp-goals-alert">
          <AlertCircle className="pp-goals-alert-icon" />
          <Flex direction="col">
            <Flex direction="row" className="font-semibold">
              {latestChangeRequest.decision === 'Unlocked'
                ? 'Unlocked by HR'
                : 'Changes Requested by Manager'}{' '}
              ({latestChangeRequest.reviewerName})
            </Flex>
            <p className="pp-goals-alert-text">{latestChangeRequest.comment}</p>
          </Flex>
        </AlertBanner>
      )}

      {savedNotice && (
        <AlertBanner tone="success" className="pp-goals-success">
          <CheckCircle2 className="pp-success-icon" />
          {savedNotice}
        </AlertBanner>
      )}

      {/* Plan summary (Stitch 01: KRAs · KPIs · weightage · status) */}
      <Grid cols="1-sm-2" gap="4" className="pp-stat-grid">
        <BentoStatCard label="Total KRAs" value={watchedKras.length} subtext="Key result areas" />
        <BentoStatCard
          label="KPI Count"
          value={watchedKras.reduce((sum, k) => sum + (k?.kpis?.length ?? 0), 0)}
          subtext="Measurable metrics"
        />
        <BentoStatCard
          label="Target Weight"
          value={formatPercent(totalWeightage)}
          subtext={isWeightage100 ? 'Balanced allocation' : `${formatPercent(remaining)} remaining`}
          accent={isWeightage100 ? 'emerald' : 'crimson'}
        />
        <BentoStatCard
          label="Next Step"
          value={cycleClosed ? 'Closed' : getGoalNextStep(initialPlan.status)}
          subtext={canEdit ? 'Editable' : 'Read-only'}
          accent="cobalt"
        />
      </Grid>

      {/* Sticky 100% Weightage Progress Bar */}
      <Flex className="pp-weight-bar">
        <Flex direction="col-lg-row" gap="4" className="pp-weight-bar-layout">
          <Flex direction="col" className="pp-grow">
            <Flex direction="row" align="center" justify="between" className="pp-medium-xs">
              <Flex direction="row" align="center" gap="2">
                <span className="text-zinc-600">Total KRA Weightage Allocation</span>
                <StatusPill status={initialPlan.status} />
              </Flex>
              <span
                className={`tabular-nums font-semibold ${
                  isWeightage100
                    ? 'text-emerald-700'
                    : totalWeightage > 100
                      ? 'text-primary'
                      : 'text-amber-700'
                }`}
              >
                {formatPercent(totalWeightage)} / 100.00%
              </span>
            </Flex>
            <Flex className="pp-weight-track">
              <Flex
                className={`h-full transition-all duration-300 ${
                  isWeightage100 ? 'bg-emerald-500' : totalWeightage > 100 ? 'bg-red-500' : 'bg-amber-500'
                }`}
                style={{ width: `${Math.min(Math.max(totalWeightage, 0), 100)}%` }}
              />
            </Flex>
            <p className="pp-weight-note">
              {cycleClosed
                ? 'The cycle is closed, so this plan can no longer change.'
                : isWeightage100
                  ? canEdit
                    ? 'Weightage is balanced at 100.00%. You can submit it.'
                    : 'Weightage is balanced at 100.00%.'
                  : remaining > 0
                    ? `Add ${formatPercent(remaining)} more weightage to enable goal submission.`
                    : `Reduce weightage by ${formatPercent(Math.abs(remaining))} to match 100.00%.`}
            </p>
          </Flex>

          {canEdit && (
            <Grid className="pp-goals-actions">
              <Button type="button" onClick={handleAppendKraCard} variant="secondary">
                <Plus className="pp-icon-sm" /> Add KRA
              </Button>

              <Button
                type="button"
                onClick={handleSubmit(handleSaveGoalDraft)}
                disabled={isSaving || isSubmitting}
                variant="secondary"
              >
                <Save className="pp-icon-sm" /> {isSaving ? 'Saving...' : 'Save Draft'}
              </Button>

              <Button
                type="button"
                onClick={handleSubmit(handleOpenSubmitConfirmModal)}
                disabled={!isWeightage100 || isSaving || isSubmitting}
                className="pp-goals-submit"
              >
                <Send className="pp-icon-sm" />
                {isSubmitting ? 'Submitting...' : 'Submit for Approval'}
              </Button>
            </Grid>
          )}
        </Flex>
        {errors.kras?.root?.message && <FieldError message={errors.kras.root.message} />}
        {actionError && <AlertBanner tone="error">{actionError}</AlertBanner>}
      </Flex>

      {/* Empty State or KRA Cards */}
      {kraFields.length === 0 ? (
        <Flex direction="col" align="center" justify="center" className="pp-goals-empty">
          <Flex align="center" justify="center" className="pp-goals-empty-icon">
            <Target className="pp-icon-xl" />
          </Flex>
          <h3 className="pp-goals-empty-title">Start setting your cycle goals</h3>
          <p className="pp-goals-empty-text">
            Break your role responsibilities into a few Key Result Areas (KRAs) with measurable KPIs totaling
            100%.
          </p>
          {canEdit && (
            <Button type="button" onClick={handleAppendFirstKraCard} size="lg" className="mt-5">
              <Plus className="pp-icon" /> Add First KRA
            </Button>
          )}
        </Flex>
      ) : (
        <Flex className="gap-4" direction="col">
          {kraFields.map((kraField, idx) => {
            const kraErr = errors.kras?.[idx];
            return (
              <Card direction="col" key={kraField.id} className="p-5">
                <Flex direction="row" align="start" justify="between" wrap="wrap" gap="4">
                  <Flex className="pp-kra-head" direction="col">
                    <Flex direction="row" align="center" gap="2">
                      <span className="pp-kra-index">{idx + 1}</span>
                      <Input
                        {...register(`kras.${idx}.title`)}
                        disabled={readOnly}
                        placeholder="KRA Title (e.g., Platform Reliability & Uptime)"
                        aria-label={`KRA ${idx + 1} title`}
                        className="font-medium"
                        aria-invalid={Boolean(kraErr?.title)}
                      />
                    </Flex>
                    {kraErr?.title?.message && (
                      <Flex className="pp-kra-sub">
                        <FieldError message={kraErr.title.message} />
                      </Flex>
                    )}

                    <Textarea
                      {...register(`kras.${idx}.description`)}
                      disabled={readOnly}
                      rows={2}
                      placeholder="Outcome description & business impact..."
                      aria-label={`KRA ${idx + 1} description`}
                    />
                  </Flex>

                  <Flex align="start" gap="2">
                    <FormField
                      label="Weightage"
                      htmlFor={`kras-${idx}-weightage`}
                      error={kraErr?.weightage?.message}
                      className="w-32"
                    >
                      <Input
                        id={`kras-${idx}-weightage`}
                        type="number"
                        step="0.01"
                        min={0}
                        max={100}
                        inputMode="decimal"
                        placeholder="0.00"
                        suffix="%"
                        {...register(`kras.${idx}.weightage`, { valueAsNumber: true })}
                        disabled={readOnly}
                        aria-label={`KRA ${idx + 1} weightage`}
                        aria-invalid={Boolean(kraErr?.weightage)}
                        className="pp-kra-weight"
                      />
                    </FormField>
                    {!readOnly && <RemoveKraButton index={idx} onRemove={handleRemoveKraAt} />}
                  </Flex>
                </Flex>

                <KpiRows
                  kraIndex={idx}
                  control={control}
                  register={register}
                  errors={errors}
                  readOnly={readOnly}
                />
              </Card>
            );
          })}
        </Flex>
      )}

      {/* Submit Confirmation Modal */}
      <Modal
        open={confirmOpen}
        onClose={handleCloseSubmitConfirmModal}
        title="Submit Goals for L1 Approval?"
        description="Once submitted, your KRAs become read-only until your manager approves them or requests changes."
      >
        <Flex className="gap-4" direction="col">
          <Flex direction="col" className="pp-goals-feedback">
            <Flex direction="row" justify="between">
              <span className="text-zinc-600">KRAs Defined</span>
              <span className="pp-strong">{watchedKras.length}</span>
            </Flex>
            <Flex direction="row" justify="between" className="mt-1.5">
              <span className="text-zinc-600">Total Weightage</span>
              <span className="pp-goals-approved">{formatPercent(totalWeightage)}</span>
            </Flex>
            {isDirty && (
              <p className="pp-goals-info">Unsaved edits will be saved automatically before submission.</p>
            )}
          </Flex>

          <Flex direction="row" justify="end" gap="2">
            <Button type="button" onClick={handleCloseSubmitConfirmModal} variant="secondary">
              Cancel
            </Button>
            <Button type="button" onClick={handleSubmit(handleConfirmGoalSubmit)}>
              Confirm &amp; Submit
            </Button>
          </Flex>
        </Flex>
      </Modal>

      {/* Activity & Feedback Drawer */}
      <Drawer
        open={timelineOpen}
        onClose={handleCloseTimelineDrawer}
        title="Activity & Feedback Timeline"
        subtitle="Immutable review comments and audit history"
      >
        <Flex className="gap-6" direction="col">
          <Flex>
            <h3 className="text-eyebrow">Manager &amp; HR Reviews</h3>
            {initialPlan.reviews.length === 0 ? (
              <p className="pp-goals-muted">No review comments recorded yet.</p>
            ) : (
              <Flex className="pp-goals-thread" direction="col">
                {initialPlan.reviews.map((rev) => (
                  <Flex direction="col" key={rev.id} className="pp-goals-comment">
                    <Flex direction="row" align="center" justify="between">
                      <span className="pp-name">
                        {rev.reviewerName} ({rev.reviewerRole})
                      </span>
                      <span className="pp-goals-comment-author">{rev.decision}</span>
                    </Flex>
                    {rev.comment && <p className="pp-goals-comment-body">{rev.comment}</p>}
                    <Flex className="pp-goals-comment-time">{formatDateTime(rev.createdAtUtc)}</Flex>
                  </Flex>
                ))}
              </Flex>
            )}
          </Flex>

          <Flex direction="col">
            <h3 className="text-eyebrow">Audit Trail</h3>
            {timelineQuery.isLoading ? (
              <p className="pp-top-meta">Loading audit events...</p>
            ) : (
              <Flex className="pp-actions-row" direction="col">
                {(timelineQuery.data ?? []).map((ev) => (
                  <Flex direction="row" key={ev.id} align="start" gap="2.5" className="text-xs">
                    <Clock className="pp-goals-audit-icon" />
                    <Flex direction="col">
                      <span className="pp-emphasis">{ev.action}</span>{' '}
                      <span className="text-zinc-500">by {ev.actorRole}</span>
                      {ev.reason && <p className="pp-goals-audit-text">&ldquo;{ev.reason}&rdquo;</p>}
                      <Flex className="pp-meta">{formatDateTime(ev.createdAtUtc)}</Flex>
                    </Flex>
                  </Flex>
                ))}
              </Flex>
            )}
          </Flex>
        </Flex>
      </Drawer>
    </PageShell>
  );
}

export function MyGoalsPage() {
  const { currentUser, activeCycle } = useAuth();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);

  const cycleId = activeCycle?.id ?? '';
  const goalsQuery = useQuery({
    queryKey: ['my-goals', cycleId, currentUser?.id],
    queryFn: () => api.getMyGoals(cycleId),
    enabled: Boolean(cycleId && currentUser?.id),
  });

  const saveMutation = useMutation({
    mutationFn: (kras: GoalPlanFormValues['kras']) => api.saveMyGoals(cycleId, kras),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['my-goals', cycleId] });
    },
    onError: (err) => {
      setActionError(`Draft not saved. ${getErrorMessage(err, 'Failed to save draft.')}`);
    },
  });

  const submitMutation = useMutation({
    mutationFn: async (kras: GoalPlanFormValues['kras']) => {
      await api.saveMyGoals(cycleId, kras);
      return api.submitMyGoals(cycleId);
    },
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['my-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
    },
    onError: (err) => {
      setActionError(`Not submitted. ${getErrorMessage(err, 'Failed to submit goals.')}`);
    },
  });

  if (!activeCycle || !currentUser || goalsQuery.isLoading) {
    return (
      <Flex className="gap-4" direction="col">
        <LoadingSkeleton className="h-24" />
        <LoadingSkeleton className="h-48" />
      </Flex>
    );
  }

  const resolvedPlan: GoalPlanDto | undefined = goalsQuery.data;

  if (goalsQuery.isError || !resolvedPlan) {
    return (
      <AlertBanner tone="error">
        Unable to load your goal plan right now. Please verify the API Gateway is running.
      </AlertBanner>
    );
  }

  const handleSaveGoalPlanDraft = async (kras: GoalPlanFormValues['kras']) => {
    await saveMutation.mutateAsync(kras);
  };

  const handleSubmitGoalPlan = async (kras: GoalPlanFormValues['kras']) => {
    await submitMutation.mutateAsync(kras);
  };

  return (
    <MyGoalsEditor
      cycleId={activeCycle.id}
      cycleName={activeCycle.name}
      employeeId={currentUser.id}
      initialPlan={resolvedPlan!}
      handleSaveDraft={handleSaveGoalPlanDraft}
      handleSubmitPlan={handleSubmitGoalPlan}
      isSaving={saveMutation.isPending}
      isSubmitting={submitMutation.isPending}
      actionError={actionError}
      cycleClosed={activeCycle.status === CycleStatus.Closed}
    />
  );
}
