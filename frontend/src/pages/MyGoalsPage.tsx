import { useEffect, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock, History, Plus, Save, Send, Target, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StatusPill } from '../components/ui/StatusPill';
import { Modal } from '../components/ui/Modal';
import { Drawer } from '../components/ui/Drawer';
import type { GoalPlanDto } from '../types/api';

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

  return (
    <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
          Measurable KPIs ({fields.length})
        </span>
        {!readOnly && (
          <button
            type="button"
            onClick={() => append({ metricName: '', targetValue: '', unit: '%', measurementMethod: '' })}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add KPI
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {fields.map((kpiField, kpiIdx) => {
          const kpiErr = kraErrors?.kpis?.[kpiIdx];
          return (
            <div
              key={kpiField.id}
              className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-12"
            >
              <div className="sm:col-span-4">
                <input
                  {...register(`kras.${kraIndex}.kpis.${kpiIdx}.metricName`)}
                  disabled={readOnly}
                  placeholder="KPI Metric (e.g., API Availability)"
                  aria-label={`KRA ${kraIndex + 1} KPI ${kpiIdx + 1} metric name`}
                  className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                />
                {kpiErr?.metricName && (
                  <p className="mt-0.5 text-[11px] text-red-600">{kpiErr.metricName.message}</p>
                )}
              </div>
              <div className="sm:col-span-2">
                <input
                  {...register(`kras.${kraIndex}.kpis.${kpiIdx}.targetValue`)}
                  disabled={readOnly}
                  placeholder="Target (99.95)"
                  aria-label={`KRA ${kraIndex + 1} KPI ${kpiIdx + 1} target`}
                  className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                />
                {kpiErr?.targetValue && (
                  <p className="mt-0.5 text-[11px] text-red-600">{kpiErr.targetValue.message}</p>
                )}
              </div>
              <div className="sm:col-span-2">
                <input
                  {...register(`kras.${kraIndex}.kpis.${kpiIdx}.unit`)}
                  disabled={readOnly}
                  placeholder="Unit (%)"
                  aria-label={`KRA ${kraIndex + 1} KPI ${kpiIdx + 1} unit`}
                  className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                />
              </div>
              <div className="flex items-start gap-1.5 sm:col-span-4">
                <input
                  {...register(`kras.${kraIndex}.kpis.${kpiIdx}.measurementMethod`)}
                  disabled={readOnly}
                  placeholder="Measurement source"
                  aria-label={`KRA ${kraIndex + 1} KPI ${kpiIdx + 1} measurement method`}
                  className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                />
                {!readOnly && fields.length > 1 && (
                  <button
                    type="button"
                    onClick={() => remove(kpiIdx)}
                    aria-label="Remove KPI"
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {kraErrors?.kpis?.message && <p className="mt-1.5 text-xs text-red-600">{kraErrors.kpis.message}</p>}
    </div>
  );
}

export function MyGoalsEditor({
  cycleId,
  cycleName,
  employeeId,
  initialPlan,
  onSaveDraft,
  onSubmitPlan,
  isSaving,
  isSubmitting,
  actionError,
}: {
  cycleId: string;
  cycleName: string;
  employeeId: string;
  initialPlan: GoalPlanDto;
  onSaveDraft: (kras: GoalPlanFormValues['kras']) => Promise<void>;
  onSubmitPlan: (kras: GoalPlanFormValues['kras']) => Promise<void>;
  isSaving: boolean;
  isSubmitting: boolean;
  actionError: string | null;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const canEdit = initialPlan.status === 'Draft' || initialPlan.status === 'ChangesRequested';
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
  const totalWeightage =
    Math.round(watchedKras.reduce((sum, k) => sum + (Number(k?.weightage) || 0), 0) * 100) / 100;
  const isWeightage100 = totalWeightage === 100 && watchedKras.length > 0;
  const remaining = Math.round((100 - totalWeightage) * 100) / 100;

  const timelineQuery = useQuery({
    queryKey: ['timeline', cycleId, employeeId],
    queryFn: () => api.getEmployeeTimeline(cycleId, employeeId),
    enabled: timelineOpen && Boolean(employeeId),
  });

  const handleSaveOnly = handleSubmit(async (data) => {
    setSavedNotice(null);
    await onSaveDraft(data.kras);
    setSavedNotice('Draft saved successfully.');
  });

  const handleConfirmSubmit = handleSubmit(async (data) => {
    setConfirmOpen(false);
    await onSubmitPlan(data.kras);
  });

  const latestChangeRequest = initialPlan.reviews.find(
    (r) => r.decision === 'ChangesRequested' || r.decision === 'Unlocked',
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">My Goals (KRA / KPI)</h1>
            <StatusPill status={initialPlan.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {cycleName} &bull; Define measurable outcomes totaling exactly 100.00% weightage.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setTimelineOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <History className="h-4 w-4 text-slate-500" />
          Activity &amp; Feedback ({initialPlan.reviews.length})
        </button>
      </div>

      {/* Feedback Banner if Changes Requested / Unlocked */}
      {initialPlan.status === 'ChangesRequested' && latestChangeRequest && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <div className="font-semibold">
              {latestChangeRequest.decision === 'Unlocked'
                ? 'Unlocked by HR'
                : 'Changes Requested by Manager'}{' '}
              ({latestChangeRequest.reviewerName})
            </div>
            <p className="mt-0.5 text-amber-800">{latestChangeRequest.comment}</p>
          </div>
        </div>
      )}

      {actionError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          {actionError}
        </div>
      )}

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {savedNotice}
        </div>
      )}

      {/* Sticky 100% Weightage Progress Bar */}
      <div className="sticky top-16 z-20 rounded-xl border border-slate-200 bg-white/95 p-4 shadow-sm backdrop-blur">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-xs font-medium">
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
                {totalWeightage.toFixed(2)}% / 100.00%
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full transition-all duration-300 ${
                  isWeightage100 ? 'bg-emerald-500' : totalWeightage > 100 ? 'bg-red-500' : 'bg-amber-500'
                }`}
                style={{ width: `${Math.min(Math.max(totalWeightage, 0), 100)}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              {isWeightage100
                ? 'Weightage is balanced at 100.00% and ready for manager approval.'
                : remaining > 0
                  ? `Add ${remaining.toFixed(2)}% more weightage to enable goal submission.`
                  : `Reduce weightage by ${Math.abs(remaining).toFixed(2)}% to match 100.00%.`}
            </p>
          </div>

          {canEdit && (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() =>
                  appendKra({
                    title: '',
                    description: '',
                    weightage: remaining > 0 ? remaining : 10,
                    kpis: [{ metricName: '', targetValue: '', unit: '%', measurementMethod: '' }],
                  })
                }
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" /> Add KRA
              </button>

              <button
                type="button"
                onClick={handleSaveOnly}
                disabled={isSaving || isSubmitting}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" /> {isSaving ? 'Saving...' : 'Save Draft'}
              </button>

              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={!isWeightage100 || isSaving || isSubmitting}
                className="col-span-2 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:col-span-1"
              >
                <Send className="h-3.5 w-3.5" />
                {isSubmitting ? 'Submitting...' : 'Submit for Approval'}
              </button>
            </div>
          )}
        </div>
        {errors.kras?.root?.message && (
          <p className="mt-2 text-xs font-medium text-red-600">{errors.kras.root.message}</p>
        )}
      </div>

      {/* Empty State or KRA Cards */}
      {kraFields.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <Target className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-900">Start setting your cycle goals</h3>
          <p className="mt-1.5 max-w-md text-sm text-slate-500">
            Break your role responsibilities into 3–5 Key Result Areas (KRAs) with measurable KPIs totaling
            100%.
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={() =>
                appendKra({
                  title: '',
                  description: '',
                  weightage: 50,
                  kpis: [{ metricName: '', targetValue: '', unit: '%', measurementMethod: '' }],
                })
              }
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
            >
              <Plus className="h-4 w-4" /> Add First KRA
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {kraFields.map((kraField, idx) => {
            const kraErr = errors.kras?.[idx];
            return (
              <div key={kraField.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-[240px] flex-1 space-y-3">
                    <div className="flex items-center gap-2">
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
                    </div>
                    {kraErr?.title && <p className="text-xs text-red-600">{kraErr.title.message}</p>}

                    <textarea
                      {...register(`kras.${idx}.description`)}
                      disabled={readOnly}
                      rows={2}
                      placeholder="Outcome description & business impact..."
                      aria-label={`KRA ${idx + 1} description`}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="w-28">
                      <label className="block text-[11px] font-medium text-slate-500">Weightage (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        {...register(`kras.${idx}.weightage`, { valueAsNumber: true })}
                        disabled={readOnly}
                        aria-label={`KRA ${idx + 1} weightage`}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-right text-sm font-semibold tabular-nums focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                      />
                      {kraErr?.weightage && (
                        <p className="mt-0.5 text-[11px] text-red-600">{kraErr.weightage.message}</p>
                      )}
                    </div>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => removeKra(idx)}
                        aria-label={`Delete KRA ${idx + 1}`}
                        className="mt-5 rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <KpiRows
                  kraIndex={idx}
                  control={control}
                  register={register}
                  errors={errors}
                  readOnly={readOnly}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Submit Confirmation Modal */}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit Goals for L1 Approval?"
        description="Once submitted, your KRAs become read-only until your manager approves them or requests changes."
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">KRAs Defined</span>
              <span className="font-semibold text-slate-900">{watchedKras.length}</span>
            </div>
            <div className="mt-1.5 flex justify-between">
              <span className="text-slate-600">Total Weightage</span>
              <span className="font-semibold text-emerald-700 tabular-nums">
                {totalWeightage.toFixed(2)}%
              </span>
            </div>
            {isDirty && (
              <p className="mt-2 text-xs text-blue-700">
                Unsaved edits will be saved automatically before submission.
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmSubmit}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              Confirm &amp; Submit
            </button>
          </div>
        </div>
      </Modal>

      {/* Activity & Feedback Drawer */}
      <Drawer
        open={timelineOpen}
        onClose={() => setTimelineOpen(false)}
        title="Activity & Feedback Timeline"
        subtitle="Immutable review comments and audit history"
      >
        <div className="space-y-6">
          <div>
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Manager &amp; HR Reviews
            </h3>
            {initialPlan.reviews.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No review comments recorded yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {initialPlan.reviews.map((rev) => (
                  <div key={rev.id} className="rounded-lg border border-slate-200 p-3.5 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-900">
                        {rev.reviewerName} ({rev.reviewerRole})
                      </span>
                      <span className="text-xs font-semibold text-blue-700">{rev.decision}</span>
                    </div>
                    {rev.comment && <p className="mt-1.5 text-slate-600">{rev.comment}</p>}
                    <div className="mt-1.5 text-[11px] text-slate-400">
                      {new Date(rev.createdAtUtc).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Audit Trail</h3>
            {timelineQuery.isLoading ? (
              <p className="mt-2 text-xs text-slate-500">Loading audit events...</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {(timelineQuery.data ?? []).map((ev) => (
                  <div key={ev.id} className="flex items-start gap-2.5 text-xs">
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <div>
                      <span className="font-semibold text-slate-800">{ev.action}</span>{' '}
                      <span className="text-slate-500">by {ev.actorRole}</span>
                      {ev.reason && <p className="mt-0.5 text-slate-600">&ldquo;{ev.reason}&rdquo;</p>}
                      <div className="text-[11px] text-slate-400">
                        {new Date(ev.createdAtUtc).toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Drawer>
    </div>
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
      setActionError(err instanceof ApiError ? err.message : 'Failed to save draft.');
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
      setActionError(err instanceof ApiError ? err.message : 'Failed to submit goals.');
    },
  });

  if (!activeCycle || !currentUser || (!isPreviewMode && goalsQuery.isLoading)) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-zinc-200/70" />
        <div className="h-48 animate-pulse rounded-2xl bg-zinc-200/70" />
      </div>
    );
  }

  const resolvedPlan: GoalPlanDto | undefined = isPreviewMode
    ? (previewOverrides[currentUser.id] ?? {
        id: `preview-${currentUser.id}`,
        cycleId,
        employeeId: currentUser.id,
        status: currentUser.employeeCode === 'EMP-005' ? 'Approved' : 'Draft',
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
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Unable to load your goal plan right now. Please verify the API Gateway is running.
      </div>
    );
  }

  return (
    <MyGoalsEditor
      cycleId={activeCycle.id}
      cycleName={activeCycle.name}
      employeeId={currentUser.id}
      initialPlan={resolvedPlan!}
      onSaveDraft={async (kras) => {
        if (isPreviewMode) {
          const total = kras.reduce((a, b) => a + Number(b.weightage || 0), 0);
          setPreviewOverrides((prev) => ({
            ...prev,
            [currentUser.id]: { ...resolvedPlan!, status: 'Draft', totalWeightage: total, kras },
          }));
          return;
        }
        await saveMutation.mutateAsync(kras);
      }}
      onSubmitPlan={async (kras) => {
        if (isPreviewMode) {
          const total = kras.reduce((a, b) => a + Number(b.weightage || 0), 0);
          setPreviewOverrides((prev) => ({
            ...prev,
            [currentUser.id]: { ...resolvedPlan!, status: 'Submitted', totalWeightage: total, kras },
          }));
          return;
        }
        await submitMutation.mutateAsync(kras);
      }}
      isSaving={saveMutation.isPending}
      isSubmitting={submitMutation.isPending}
      actionError={actionError}
    />
  );
}
