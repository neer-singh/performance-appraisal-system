import { useEffect, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock, History, Plus, Save, Send, Target, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { isGoalEditable } from '@/lib/appraisalUtils';
import { formatDateTime, formatPercent, getErrorMessage, roundTo } from '@/lib/utils';
import { GoalStatus } from '@/types/enums';
import {
  AlertBanner,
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
  targetValue: z.string().trim().min(1, 'Target is required').max(120),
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
      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
      variant="ghost"
    >
      <Trash2 className="h-3.5 w-3.5" />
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
      className="mt-5 rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
      variant="ghost"
    >
      <Trash2 className="h-4 w-4" />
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

  const handleAppendKpiRow = () => {
    append({ metricName: '', targetValue: '', unit: '%', measurementMethod: '' });
  };

  const handleRemoveKpiAt = (kpiIndex: number) => {
    remove(kpiIndex);
  };

  return (
    <Flex direction="col" className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
      <Flex align="center" justify="between" className="mb-2.5">
        <span className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
          Measurable KPIs ({fields.length})
        </span>
        {!readOnly && (
          <Button
            type="button"
            onClick={handleAppendKpiRow}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
            variant="ghost"
          >
            <Plus className="h-3.5 w-3.5" /> Add KPI
          </Button>
        )}
      </Flex>

      <Flex className="space-y-2.5" direction="col">
        {fields.map((kpiField, kpiIdx) => {
          const kpiErr = kraErrors?.kpis?.[kpiIdx];
          return (
            <Grid
              key={kpiField.id}
              cols="1"
              gap="2"
              className="rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-12"
            >
              <Flex direction="col" className="sm:col-span-4">
                <input
                  {...register(`kras.${kraIndex}.kpis.${kpiIdx}.metricName`)}
                  disabled={readOnly}
                  placeholder="KPI Metric (e.g., API Availability)"
                  aria-label={`KRA ${kraIndex + 1} KPI ${kpiIdx + 1} metric name`}
                  className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                />
                <FieldError message={kpiErr?.metricName?.message} />
              </Flex>
              <Flex direction="col" className="sm:col-span-2">
                <input
                  {...register(`kras.${kraIndex}.kpis.${kpiIdx}.targetValue`)}
                  disabled={readOnly}
                  placeholder="Target (99.95)"
                  aria-label={`KRA ${kraIndex + 1} KPI ${kpiIdx + 1} target`}
                  className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                />
                <FieldError message={kpiErr?.targetValue?.message} />
              </Flex>
              <Flex className="sm:col-span-2">
                <input
                  {...register(`kras.${kraIndex}.kpis.${kpiIdx}.unit`)}
                  disabled={readOnly}
                  placeholder="Unit (%)"
                  aria-label={`KRA ${kraIndex + 1} KPI ${kpiIdx + 1} unit`}
                  className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                />
              </Flex>
              <Flex align="start" gap="1.5" className="sm:col-span-4">
                <input
                  {...register(`kras.${kraIndex}.kpis.${kpiIdx}.measurementMethod`)}
                  disabled={readOnly}
                  placeholder="Measurement source"
                  aria-label={`KRA ${kraIndex + 1} KPI ${kpiIdx + 1} measurement method`}
                  className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                />
                {!readOnly && fields.length > 1 && (
                  <RemoveKpiButton index={kpiIdx} onRemove={handleRemoveKpiAt} />
                )}
              </Flex>
            </Grid>
          );
        })}
      </Flex>
      {kraErrors?.kpis?.message && <p className="mt-1.5 text-xs text-red-600">{kraErrors.kpis.message}</p>}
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
}: {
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

  const canEdit = isGoalEditable(initialPlan.status);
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
      kpis: [{ metricName: '', targetValue: '', unit: '%', measurementMethod: '' }],
    });
  };

  const handleAppendFirstKraCard = () => {
    appendKra({
      title: '',
      description: '',
      weightage: 50,
      kpis: [{ metricName: '', targetValue: '', unit: '%', measurementMethod: '' }],
    });
  };

  const handleRemoveKraAt = (kraIndex: number) => {
    removeKra(kraIndex);
  };

  const latestChangeRequest = initialPlan.reviews.find(
    (r) => r.decision === GoalStatus.ChangesRequested || r.decision === 'Unlocked',
  );

  return (
    <Flex data-testid="my-goals-page" className="space-y-5" direction="col">
      {/* Header */}
      <Flex direction="row" align="center" justify="between" wrap="wrap" gap="3">
        <Flex direction="col">
          <Flex direction="row" align="center" gap="2.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">My Goals (KRA / KPI)</h1>
            <StatusPill status={initialPlan.status} />
          </Flex>
          <p className="mt-1 text-sm text-slate-500">
            {cycleName} &bull; Define measurable outcomes totaling exactly 100.00% weightage.
          </p>
        </Flex>

        <Button
          type="button"
          onClick={handleOpenTimelineDrawer}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          variant="ghost"
        >
          <History className="h-4 w-4 text-slate-500" />
          Activity &amp; Feedback ({initialPlan.reviews.length})
        </Button>
      </Flex>

      {/* Feedback Banner if Changes Requested / Unlocked */}
      {initialPlan.status === GoalStatus.ChangesRequested && latestChangeRequest && (
        <AlertBanner tone="warning" className="flex items-start gap-3 p-4">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <Flex direction="col">
            <Flex direction="row" className="font-semibold">
              {latestChangeRequest.decision === 'Unlocked'
                ? 'Unlocked by HR'
                : 'Changes Requested by Manager'}{' '}
              ({latestChangeRequest.reviewerName})
            </Flex>
            <p className="mt-0.5 text-amber-800">{latestChangeRequest.comment}</p>
          </Flex>
        </AlertBanner>
      )}

      {actionError && <AlertBanner tone="error">{actionError}</AlertBanner>}

      {savedNotice && (
        <AlertBanner tone="success" className="flex items-center gap-2 p-3">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {savedNotice}
        </AlertBanner>
      )}

      {/* Sticky 100% Weightage Progress Bar */}
      <Flex className="sticky top-16 z-20 rounded-xl border border-slate-200 bg-white/95 p-4 shadow-sm backdrop-blur">
        <Flex direction="col-lg-row" gap="4" className="lg:items-center lg:justify-between">
          <Flex direction="col" className="min-w-0 flex-1">
            <Flex direction="row" align="center" justify="between" className="text-xs font-medium">
              <span className="text-slate-600">Total KRA Weightage Allocation</span>
              <span
                className={`tabular-nums font-semibold ${
                  isWeightage100
                    ? 'text-emerald-700'
                    : totalWeightage > 100
                      ? 'text-red-600'
                      : 'text-amber-700'
                }`}
              >
                {formatPercent(totalWeightage)} / 100.00%
              </span>
            </Flex>
            <Flex className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <Flex
                className={`h-full transition-all duration-300 ${
                  isWeightage100 ? 'bg-emerald-500' : totalWeightage > 100 ? 'bg-red-500' : 'bg-amber-500'
                }`}
                style={{ width: `${Math.min(Math.max(totalWeightage, 0), 100)}%` }}
              />
            </Flex>
            <p className="mt-1.5 text-xs text-slate-500">
              {isWeightage100
                ? 'Weightage is balanced at 100.00% and ready for manager approval.'
                : remaining > 0
                  ? `Add ${formatPercent(remaining)} more weightage to enable goal submission.`
                  : `Reduce weightage by ${formatPercent(Math.abs(remaining))} to match 100.00%.`}
            </p>
          </Flex>

          {canEdit && (
            <Grid className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Button
                type="button"
                onClick={handleAppendKraCard}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                variant="ghost"
              >
                <Plus className="h-3.5 w-3.5" /> Add KRA
              </Button>

              <Button
                type="button"
                onClick={handleSubmit(handleSaveGoalDraft)}
                disabled={isSaving || isSubmitting}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                variant="ghost"
              >
                <Save className="h-3.5 w-3.5" /> {isSaving ? 'Saving...' : 'Save Draft'}
              </Button>

              <Button
                type="button"
                onClick={handleOpenSubmitConfirmModal}
                disabled={!isWeightage100 || isSaving || isSubmitting}
                className="col-span-2 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:col-span-1"
                variant="ghost"
              >
                <Send className="h-3.5 w-3.5" />
                {isSubmitting ? 'Submitting...' : 'Submit for Approval'}
              </Button>
            </Grid>
          )}
        </Flex>
        {errors.kras?.root?.message && (
          <p className="mt-2 text-xs font-medium text-red-600">{errors.kras.root.message}</p>
        )}
      </Flex>

      {/* Empty State or KRA Cards */}
      {kraFields.length === 0 ? (
        <Flex
          direction="col"
          align="center"
          justify="center"
          className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center"
        >
          <Flex align="center" justify="center" className="h-12 w-12 rounded-full bg-red-50 text-red-600">
            <Target className="h-6 w-6" />
          </Flex>
          <h3 className="mt-4 text-base font-semibold text-slate-900">Start setting your cycle goals</h3>
          <p className="mt-1.5 max-w-md text-sm text-slate-500">
            Break your role responsibilities into 3–5 Key Result Areas (KRAs) with measurable KPIs totaling
            100%.
          </p>
          {canEdit && (
            <Button
              type="button"
              onClick={handleAppendFirstKraCard}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
              variant="ghost"
            >
              <Plus className="h-4 w-4" /> Add First KRA
            </Button>
          )}
        </Flex>
      ) : (
        <Flex className="space-y-4" direction="col">
          {kraFields.map((kraField, idx) => {
            const kraErr = errors.kras?.[idx];
            return (
              <Flex
                direction="col"
                key={kraField.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <Flex direction="row" align="start" justify="between" wrap="wrap" gap="4">
                  <Flex className="min-w-[240px] flex-1 space-y-3" direction="col">
                    <Flex direction="row" align="center" gap="2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-semibold text-slate-600">
                        {idx + 1}
                      </span>
                      <input
                        {...register(`kras.${idx}.title`)}
                        disabled={readOnly}
                        placeholder="KRA Title (e.g., Platform Reliability & Uptime)"
                        aria-label={`KRA ${idx + 1} title`}
                        className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                      />
                    </Flex>
                    {kraErr?.title && <p className="text-xs text-red-600">{kraErr.title.message}</p>}

                    <textarea
                      {...register(`kras.${idx}.description`)}
                      disabled={readOnly}
                      rows={2}
                      placeholder="Outcome description & business impact..."
                      aria-label={`KRA ${idx + 1} description`}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                    />
                  </Flex>

                  <Flex align="center" gap="2">
                    <Flex direction="col" className="w-28">
                      <label className="block text-[11px] font-medium text-slate-500">Weightage (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        {...register(`kras.${idx}.weightage`, { valueAsNumber: true })}
                        disabled={readOnly}
                        aria-label={`KRA ${idx + 1} weightage`}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-right text-sm font-semibold tabular-nums focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                      />
                      <FieldError message={kraErr?.weightage?.message} />
                    </Flex>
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
              </Flex>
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
        <Flex className="space-y-4" direction="col">
          <Flex direction="col" className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
            <Flex direction="row" justify="between">
              <span className="text-slate-600">KRAs Defined</span>
              <span className="font-semibold text-slate-900">{watchedKras.length}</span>
            </Flex>
            <Flex direction="row" justify="between" className="mt-1.5">
              <span className="text-slate-600">Total Weightage</span>
              <span className="font-semibold text-emerald-700 tabular-nums">
                {formatPercent(totalWeightage)}
              </span>
            </Flex>
            {isDirty && (
              <p className="mt-2 text-xs text-blue-700">
                Unsaved edits will be saved automatically before submission.
              </p>
            )}
          </Flex>

          <Flex direction="row" justify="end" gap="2">
            <Button
              type="button"
              onClick={handleCloseSubmitConfirmModal}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              variant="ghost"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSubmit(handleConfirmGoalSubmit)}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              variant="ghost"
            >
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
        <Flex className="space-y-6" direction="col">
          <Flex>
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Manager &amp; HR Reviews
            </h3>
            {initialPlan.reviews.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No review comments recorded yet.</p>
            ) : (
              <Flex className="mt-3 space-y-3" direction="col">
                {initialPlan.reviews.map((rev) => (
                  <Flex
                    direction="col"
                    key={rev.id}
                    className="rounded-lg border border-slate-200 p-3.5 text-sm"
                  >
                    <Flex direction="row" align="center" justify="between">
                      <span className="font-medium text-slate-900">
                        {rev.reviewerName} ({rev.reviewerRole})
                      </span>
                      <span className="text-xs font-semibold text-blue-700">{rev.decision}</span>
                    </Flex>
                    {rev.comment && <p className="mt-1.5 text-slate-600">{rev.comment}</p>}
                    <Flex className="mt-1.5 text-[11px] text-slate-400">
                      {formatDateTime(rev.createdAtUtc)}
                    </Flex>
                  </Flex>
                ))}
              </Flex>
            )}
          </Flex>

          <Flex direction="col">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Audit Trail</h3>
            {timelineQuery.isLoading ? (
              <p className="mt-2 text-xs text-slate-500">Loading audit events...</p>
            ) : (
              <Flex className="mt-3 space-y-2.5" direction="col">
                {(timelineQuery.data ?? []).map((ev) => (
                  <Flex direction="row" key={ev.id} align="start" gap="2.5" className="text-xs">
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <Flex direction="col">
                      <span className="font-semibold text-slate-800">{ev.action}</span>{' '}
                      <span className="text-slate-500">by {ev.actorRole}</span>
                      {ev.reason && <p className="mt-0.5 text-slate-600">&ldquo;{ev.reason}&rdquo;</p>}
                      <Flex className="text-[11px] text-slate-400">{formatDateTime(ev.createdAtUtc)}</Flex>
                    </Flex>
                  </Flex>
                ))}
              </Flex>
            )}
          </Flex>
        </Flex>
      </Drawer>
    </Flex>
  );
}

export function MyGoalsPage() {
  const { currentUser, activeCycle, isPreviewMode } = useAuth();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewOverrides, setPreviewOverrides] = useState<Record<string, GoalPlanDto>>({});

  const cycleId = activeCycle?.id ?? '';
  const goalsQuery = useQuery({
    queryKey: ['my-goals', cycleId, currentUser?.id],
    queryFn: () => api.getMyGoals(cycleId),
    enabled: Boolean(cycleId && currentUser?.id) && !isPreviewMode,
  });

  const saveMutation = useMutation({
    mutationFn: (kras: GoalPlanFormValues['kras']) => api.saveMyGoals(cycleId, kras),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['my-goals', cycleId] });
    },
    onError: (err) => {
      setActionError(getErrorMessage(err, 'Failed to save draft.'));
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
      setActionError(getErrorMessage(err, 'Failed to submit goals.'));
    },
  });

  if (!activeCycle || !currentUser || (!isPreviewMode && goalsQuery.isLoading)) {
    return (
      <Flex className="space-y-4" direction="col">
        <LoadingSkeleton className="h-24" />
        <LoadingSkeleton className="h-48" />
      </Flex>
    );
  }

  const resolvedPlan: GoalPlanDto | undefined = isPreviewMode
    ? (previewOverrides[currentUser.id] ?? {
        id: `preview-${currentUser.id}`,
        cycleId,
        employeeId: currentUser.id,
        status: currentUser.employeeCode === 'EMP-005' ? GoalStatus.Approved : GoalStatus.Draft,
        totalWeightage: 100,
        kras: [
          {
            id: 'kra-1',
            title: 'Platform Reliability & API Latency',
            description: 'Improve core gateway availability and reduce p99 tail latency under load.',
            weightage: 40,
            sortOrder: 1,
            kpis: [
              {
                id: 'kpi-1',
                metricName: 'p99 Gateway Latency',
                targetValue: '< 185',
                unit: 'ms',
                measurementMethod: 'Datadog APM',
                sortOrder: 1,
              },
              {
                id: 'kpi-2',
                metricName: 'Service Availability SLO',
                targetValue: '99.98',
                unit: '%',
                measurementMethod: 'Prometheus probe',
                sortOrder: 2,
              },
            ],
          },
          {
            id: 'kra-2',
            title: 'Microservices Architecture & Eventing',
            description: 'Decouple notification retries via idempotent RabbitMQ workers.',
            weightage: 35,
            sortOrder: 2,
            kpis: [
              {
                id: 'kpi-3',
                metricName: 'Webhook Retry Failures',
                targetValue: '-60',
                unit: '%',
                measurementMethod: 'RabbitMQ DLQ',
                sortOrder: 1,
              },
            ],
          },
          {
            id: 'kra-3',
            title: 'Engineering Mentorship & Code Reviews',
            description: 'Maintain < 24h PR review SLA and author core platform RFCs.',
            weightage: 25,
            sortOrder: 3,
            kpis: [
              {
                id: 'kpi-4',
                metricName: 'PR Review Turnaround SLA',
                targetValue: '< 24',
                unit: 'hours',
                measurementMethod: 'GitHub Insights',
                sortOrder: 1,
              },
            ],
          },
        ],
        reviews: [],
      })
    : goalsQuery.data;

  if (!isPreviewMode && (goalsQuery.isError || !resolvedPlan)) {
    return (
      <AlertBanner tone="error">
        Unable to load your goal plan right now. Please verify the API Gateway is running.
      </AlertBanner>
    );
  }

  const handleSaveGoalPlanDraft = async (kras: GoalPlanFormValues['kras']) => {
    if (isPreviewMode) {
      const total = roundTo(
        kras.reduce((a, b) => a + Number(b.weightage || 0), 0),
        2,
      );
      setPreviewOverrides((prev) => ({
        ...prev,
        [currentUser.id]: { ...resolvedPlan!, status: GoalStatus.Draft, totalWeightage: total, kras },
      }));
      return;
    }
    await saveMutation.mutateAsync(kras);
  };

  const handleSubmitGoalPlan = async (kras: GoalPlanFormValues['kras']) => {
    if (isPreviewMode) {
      const total = roundTo(
        kras.reduce((a, b) => a + Number(b.weightage || 0), 0),
        2,
      );
      setPreviewOverrides((prev) => ({
        ...prev,
        [currentUser.id]: { ...resolvedPlan!, status: GoalStatus.Submitted, totalWeightage: total, kras },
      }));
      return;
    }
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
    />
  );
}
