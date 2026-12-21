import { usePermissions } from '@/context/usePermissions';
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { Toast } from '@/components/ui/Toast';
import { CycleStatus } from '@/types/enums';
import { Card, StatRow } from '@/components/ui/Card';
import { PageShell, Section } from '@/components/ui/Shell';
import { Input, Textarea } from '@/components/ui/Form';
import { useEffect, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Plus, Save, Send, Target, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { setUnsaved } from '@/lib/unsaved';
import { useAuth } from '@/context/AuthContext';
import { isGoalEditable } from '@/lib/appraisalUtils';
import { formatDateTime, formatShortDate, getErrorMessage } from '@/lib/utils';
import { BadgeTone, GoalStatus } from '@/types/enums';
import {
  AlertBanner,
  FieldError,
  Flex,
  LoadingSkeleton,
  Modal,
  StatusPill,
  FormSelect,
  Badge,
  Grid,
} from '@/components/ui';
import { PageHeader } from '@/components/ui/Feedback';
import type { GoalPlanDto } from '@/types/api';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Button } from '@/components/ui/Button';
import { StarRating } from '@/components/ui/StarRating';
import { AddGoalCard, GoalChangeCell, type GoalFields } from '@/pages/ApprovedGoalTools';
import {
  GOAL_CATEGORIES,
  goalCategoryLabel,
  goalProgressLabel,
  isGoalDone,
  DATE_ORDER_MESSAGE,
  nextGoalProgress,
  type GoalProgress,
} from '@/lib/goalOptions';

const kraSchema = z.object({
  title: z.string().trim().min(1, 'Goal title is required').max(200),
  category: z.enum(['Objective', 'Behaviour', 'Innovative', 'PersonalDevelopment'], {
    message: 'Choose a focus area',
  }),
  performanceMeasure: z.string().trim().max(500),
  description: z.string().trim().min(1, 'Description is required').max(2000),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
});

const datedKraSchema = kraSchema.refine((kra) => !kra.endDate || kra.endDate >= kra.startDate, {
  message: DATE_ORDER_MESSAGE,
  path: ['endDate'],
});

const goalPlanFormSchema = z.object({
  kras: z.array(datedKraSchema),
});

type GoalPlanFormValues = z.infer<typeof goalPlanFormSchema>;

function RemoveKraButton({ index, onRemove }: { index: number; onRemove: (idx: number) => void }) {
  const handleRemoveKraCard = () => {
    onRemove(index);
  };

  return (
    <ConfirmButton
      question={`Delete Goal ${index + 1}?`}
      detail="The Goal will be removed."
      onConfirm={handleRemoveKraCard}
      aria-label={`Delete Goal ${index + 1}`}
      variant="danger-ghost"
      size="icon"
      className="mt-5"
    >
      <Trash2 className="pp-icon" />
    </ConfirmButton>
  );
}

function KraFeedback({
  comments,
}: {
  comments: { review: GoalPlanDto['reviews'][number]; comment: { comment: string } }[];
}) {
  if (comments.length === 0) return null;
  return (
    <TableContainer>
      <Table aria-label="Manager feedback on this Goal">
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Reviewer</TableHead>
            <TableHead>Feedback</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {comments.map(({ review, comment }) => (
            <TableRow key={`${review.id}-${comment.comment}`}>
              <TableCell className="pp-goals-when">{formatDateTime(review.createdAtUtc)}</TableCell>
              <TableCell>
                {review.reviewerName} ({review.reviewerRole})
              </TableCell>
              <TableCell className="pp-goals-note">{comment.comment}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

export type GoalChangeTools = {
  isBusy: boolean;
  handleRequestChange: (kraId: string, reason: string) => Promise<boolean>;
  handleEditGoal: (kraId: string, values: GoalFields) => Promise<boolean>;
};

function GoalProgressButton({
  kraId,
  next,
  disabled,
  onMove,
}: {
  kraId: string;
  next: GoalProgress;
  disabled: boolean;
  onMove: (kraId: string, status: GoalProgress) => void;
}) {
  const handleMoveForward = () => {
    onMove(kraId, next);
  };

  return (
    <Button size="sm" variant="secondary" disabled={disabled} onClick={handleMoveForward}>
      Move to {next === 'Completed' ? 'Completed' : 'In progress'}
    </Button>
  );
}

function ResultsSection({
  plan,
  handleChangeStatus,
  isChanging,
  changeTools,
}: {
  plan: GoalPlanDto;
  handleChangeStatus?: (kraId: string, status: GoalProgress) => Promise<void>;
  isChanging: boolean;
  changeTools?: GoalChangeTools;
}) {
  const handleMove = (kraId: string, status: GoalProgress) => {
    void handleChangeStatus?.(kraId, status);
  };

  return (
    <Section title="Results" data-testid="goal-results">
      <TableContainer>
        <Table aria-label="Approved goals and their progress">
          <TableHeader>
            <TableRow>
              <TableHead>Goal</TableHead>
              <TableHead>Focus Area</TableHead>
              <TableHead>Performance Measure</TableHead>
              <TableHead>Start</TableHead>
              <TableHead>End</TableHead>
              <TableHead>Progress</TableHead>
              <TableHead>Done on</TableHead>
              <TableHead>Closed on</TableHead>
              <TableHead>Manager rating</TableHead>
              <TableHead>Change</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {plan.kras.map((kra) => {
              const next = nextGoalProgress(kra.status);
              return (
                <TableRow key={kra.id}>
                  <TableCell>
                    <Flex direction="col" gap="0">
                      <span className="pp-strong">{kra.title}</span>
                      <span className="pp-muted-xs">{kra.description}</span>
                    </Flex>
                  </TableCell>
                  <TableCell>{goalCategoryLabel(kra.category)}</TableCell>
                  <TableCell>{kra.performanceMeasure || '—'}</TableCell>
                  <TableCell>{formatShortDate(kra.startDate)}</TableCell>
                  <TableCell>{formatShortDate(kra.endDate)}</TableCell>
                  <TableCell>
                    <Badge
                      tone={
                        isGoalDone(kra.status)
                          ? BadgeTone.Emerald
                          : kra.status === 'InProgress'
                            ? BadgeTone.Blue
                            : BadgeTone.Slate
                      }
                    >
                      {goalProgressLabel(kra.status)}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatShortDate(kra.doneAtUtc)}</TableCell>
                  <TableCell>{formatShortDate(kra.closedAtUtc)}</TableCell>
                  <TableCell>
                    {kra.managerRating ? (
                      <StarRating value={kra.managerRating} label={kra.title} />
                    ) : (
                      <span className="pp-muted-xs">
                        {isGoalDone(kra.status) ? 'Waiting for your manager' : 'After completion'}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Flex direction="row" wrap="wrap" gap="2">
                      {!next && <span className="pp-muted-xs">Done</span>}
                      {next && kra.id && (
                        <GoalProgressButton
                          kraId={kra.id}
                          next={next}
                          disabled={isChanging || !handleChangeStatus}
                          onMove={handleMove}
                        />
                      )}
                      {changeTools && (
                        <GoalChangeCell
                          kra={kra}
                          isBusy={changeTools.isBusy}
                          handleRequestChange={changeTools.handleRequestChange}
                          handleEditGoal={changeTools.handleEditGoal}
                        />
                      )}
                    </Flex>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      <p className="pp-muted-xs">
        Progress only moves forward: Not started → In progress → Completed (you) → Closed (your manager).
      </p>
    </Section>
  );
}

export function MyGoalsEditor({
  cycleName,
  approverName,
  initialPlan,
  handleSaveDraft,
  handleSubmitPlan,
  isSaving,
  isSubmitting,
  actionError,
  cycleClosed = false,
  mayEdit = true,
  handleChangeStatus,
  isChangingStatus = false,
  handleAddGoal,
  isAddingGoal = false,
  changeTools,
}: {
  handleAddGoal?: (values: GoalFields) => Promise<boolean>;
  isAddingGoal?: boolean;
  changeTools?: GoalChangeTools;
  cycleClosed?: boolean;
  mayEdit?: boolean;
  cycleName: string;
  approverName?: string | null;
  initialPlan: GoalPlanDto;
  handleSaveDraft: (kras: GoalPlanFormValues['kras']) => Promise<void>;
  handleSubmitPlan: (kras: GoalPlanFormValues['kras']) => Promise<void>;
  isSaving: boolean;
  isSubmitting: boolean;
  actionError: string | null;
  handleChangeStatus?: (kraId: string, status: GoalProgress) => Promise<void>;
  isChangingStatus?: boolean;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [removalPending, setRemovalPending] = useState(false);

  const canEdit = mayEdit && !cycleClosed && isGoalEditable(initialPlan.status);
  const readOnly = !canEdit;
  const isSubmitted = initialPlan.status === GoalStatus.Submitted;
  const isApproved = initialPlan.status === GoalStatus.Approved || initialPlan.status === GoalStatus.Locked;

  const toFormValues = (plan: GoalPlanDto): GoalPlanFormValues => ({
    kras: plan.kras.map((k) => ({
      title: k.title,
      description: k.description ?? '',
      performanceMeasure: k.performanceMeasure ?? '',
      startDate: k.startDate ?? '',
      endDate: k.endDate ?? '',
      category: (GOAL_CATEGORIES.find((c) => c.value === k.category)?.value ??
        'Objective') as GoalPlanFormValues['kras'][number]['category'],
    })),
  });

  const {
    control,
    register,
    handleSubmit,
    getValues,
    reset,
    formState: { errors, isDirty },
  } = useForm<GoalPlanFormValues>({
    resolver: zodResolver(goalPlanFormSchema),
    defaultValues: toFormValues(initialPlan),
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
    reset(toFormValues(initialPlan));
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

  const handleSaveGoalDraft = async (data: GoalPlanFormValues) => {
    setSavedNotice(null);
    setRemovalPending(false);
    await handleSaveDraft(data.kras).then(
      () => setSavedNotice('Draft saved successfully.'),
      () => undefined, // saveMutation shows the error
    );
  };

  // A confirmed delete is saved at once, so it does not come back on refresh. It skips the form
  // rules so that an unrelated field cannot block it; the server still validates what is saved.
  const handleRemovalPersist = () => {
    const data = getValues();
    // Nothing was ever saved, so there is nothing to delete on the server.
    if (data.kras.length === 0 && initialPlan.kras.length === 0) return;
    // The server rejects unfinished rows, so leave saving to the Save draft button.
    const unfinished = data.kras.some(
      (kra) => !kra.title.trim() || !kra.description.trim() || !kra.startDate || !kra.endDate,
    );
    setRemovalPending(unfinished);
    if (unfinished) return;
    void handleSaveGoalDraft(data);
  };

  const handleConfirmGoalSubmit = async (data: GoalPlanFormValues) => {
    setConfirmOpen(false);
    await handleSubmitPlan(data.kras).catch(() => undefined); // submitMutation shows the error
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
      category: 'Objective',
      performanceMeasure: '',
      startDate: '',
      endDate: '',
    });
  };

  const handleRemoveKraAt = (kraIndex: number) => {
    removeKra(kraIndex);
    handleRemovalPersist();
  };

  const countByStatus = (status: string) => initialPlan.kras.filter((kra) => kra.status === status).length;

  // Feedback belongs to a Goal: matched by title, or by position while the saved plan is unchanged.
  const feedbackForKra = (index: number, title: string) =>
    initialPlan.reviews.flatMap((review) =>
      (review.kraComments ?? [])
        .filter(
          (comment) =>
            comment.kraTitle.trim().toLowerCase() === title.trim().toLowerCase() ||
            comment.kraId === initialPlan.kras[index]?.id,
        )
        .map((comment) => ({ review, comment })),
    );

  const latestChangeRequest = initialPlan.reviews.find((r) => r.decision === GoalStatus.ChangesRequested);

  return (
    <PageShell data-testid="my-goals-page">
      <PageHeader
        title="Goal Setting"
        subtitle={`${cycleName} • ${
          isApproved
            ? approverName
              ? `Approved by ${approverName}`
              : 'Approved goals and progress.'
            : 'Write what you want to achieve this cycle.'
        }`}
        actions={<StatusPill status={initialPlan.status} />}
      />

      {initialPlan.status === GoalStatus.ChangesRequested && latestChangeRequest && (
        <AlertBanner tone="warning" className="pp-goals-alert">
          <AlertCircle className="pp-goals-alert-icon" />
          <Flex direction="col">
            <Flex direction="row" className="font-semibold">
              Changes Requested by Manager ({latestChangeRequest.reviewerName})
            </Flex>
            <p className="pp-goals-alert-text">
              {latestChangeRequest.decision === 'Unlocked'
                ? latestChangeRequest.comment
                : 'Your manager left feedback on the Goals below. Update them and submit again.'}
            </p>
          </Flex>
        </AlertBanner>
      )}
      {removalPending && (
        <Toast tone="warning">Delete not saved yet. Finish the new rows, then press Save draft.</Toast>
      )}

      {savedNotice && <Toast tone="success">{savedNotice}</Toast>}
      {actionError && <Toast tone="error">{actionError}</Toast>}

      <StatRow
        stats={[
          { label: 'Goals', value: kraFields.length },
          {
            label: 'Approved',
            // A goal added after approval does not count until the manager approves it.
            value: isApproved ? initialPlan.kras.filter((kra) => kra.editRequestStatus !== 'New').length : 0,
          },
          { label: 'In progress', value: countByStatus('InProgress') },
          {
            label: 'Completed',
            value: `${countByStatus('Completed') + countByStatus('Closed')} of ${initialPlan.kras.length}`,
          },
        ]}
      />

      {isApproved && (
        <AlertBanner tone="warning">
          Goals are locked after your manager approves them. To change an approved goal, send an edit request
          with a reason.
        </AlertBanner>
      )}

      {canEdit && (
        <Flex direction="row" wrap="wrap" gap="2" className="pp-goals-actions">
          <Button type="button" onClick={handleAppendKraCard} variant="secondary">
            <Plus className="pp-icon-sm" /> Add Goal
          </Button>
          <Button
            type="button"
            onClick={handleSubmit(handleSaveGoalDraft)}
            disabled={isSaving || isSubmitting}
            variant="secondary"
          >
            <Save className="pp-icon-sm" />{' '}
            {isSaving ? 'Saving...' : isSubmitted ? 'Save changes' : 'Save Draft'}
          </Button>
          {!isSubmitted && (
            <Button
              type="button"
              onClick={handleSubmit(handleOpenSubmitConfirmModal)}
              disabled={watchedKras.length === 0 || isSaving || isSubmitting}
              className="pp-goals-submit"
            >
              <Send className="pp-icon-sm" />
              {isSubmitting ? 'Submitting...' : 'Submit for Approval'}
            </Button>
          )}
        </Flex>
      )}

      {isApproved ? null : kraFields.length === 0 ? (
        <Flex direction="col" align="center" justify="center" className="pp-goals-empty">
          <Flex align="center" justify="center" className="pp-goals-empty-icon">
            <Target className="pp-icon-xl" />
          </Flex>
          <h3 className="pp-goals-empty-title">Start setting your goals</h3>
          <p className="pp-goals-empty-text">
            Add a goal with a title, a focus area and a short description. Your manager will approve it.
          </p>
          {canEdit && (
            <Button type="button" onClick={handleAppendKraCard} size="lg" className="mt-5">
              <Plus className="pp-icon" /> Add First Goal
            </Button>
          )}
        </Flex>
      ) : (
        <Flex className="gap-4" direction="col">
          {kraFields.map((kraField, idx) => {
            const kraErr = errors.kras?.[idx];
            return (
              <Card direction="col" key={kraField.id} className="p-4">
                <Flex direction="row" align="start" justify="between" wrap="wrap" gap="4">
                  <Flex className="pp-kra-head" direction="col">
                    <Flex direction="row" align="center" gap="2">
                      <span className="pp-kra-index">{idx + 1}</span>
                      <Input
                        {...register(`kras.${idx}.title`)}
                        disabled={readOnly}
                        placeholder="Goal title (e.g., Improve platform reliability)"
                        aria-label={`Goal ${idx + 1} title`}
                        className="font-medium"
                        aria-invalid={Boolean(kraErr?.title)}
                      />
                    </Flex>
                    {kraErr?.title?.message && (
                      <Flex className="pp-kra-sub">
                        <FieldError message={kraErr.title.message} />
                      </Flex>
                    )}
                    <FormSelect
                      control={control}
                      name={`kras.${idx}.category`}
                      options={[...GOAL_CATEGORIES]}
                      disabled={readOnly}
                      placeholder="Choose focus area"
                      aria-label={`Goal ${idx + 1} focus area`}
                      aria-invalid={Boolean(kraErr?.category)}
                    />
                    <FieldError message={kraErr?.category?.message} />
                    <Textarea
                      {...register(`kras.${idx}.description`)}
                      disabled={readOnly}
                      rows={2}
                      placeholder="Describe the goal and why it matters..."
                      aria-label={`Goal ${idx + 1} description`}
                      aria-invalid={Boolean(kraErr?.description)}
                    />
                    <FieldError message={kraErr?.description?.message} />
                    <Input
                      {...register(`kras.${idx}.performanceMeasure`)}
                      disabled={readOnly}
                      maxLength={500}
                      placeholder="Performance measure (e.g., 99.9% uptime)"
                      aria-label={`Goal ${idx + 1} performance measure`}
                    />
                    <Grid cols="1-sm-2" gap="4">
                      <Flex direction="col" gap="1">
                        <span className="pp-field-label">Start date</span>
                        <Input
                          type="date"
                          {...register(`kras.${idx}.startDate`)}
                          disabled={readOnly}
                          aria-label={`Goal ${idx + 1} start date`}
                          aria-invalid={Boolean(kraErr?.startDate)}
                        />
                        <FieldError message={kraErr?.startDate?.message} />
                      </Flex>
                      <Flex direction="col" gap="1">
                        <span className="pp-field-label">End date</span>
                        <Input
                          type="date"
                          {...register(`kras.${idx}.endDate`)}
                          disabled={readOnly}
                          aria-label={`Goal ${idx + 1} end date`}
                          aria-invalid={Boolean(kraErr?.endDate)}
                        />
                        <FieldError message={kraErr?.endDate?.message} />
                      </Flex>
                    </Grid>
                  </Flex>

                  {!readOnly && <RemoveKraButton index={idx} onRemove={handleRemoveKraAt} />}
                </Flex>

                <KraFeedback comments={feedbackForKra(idx, watchedKras[idx]?.title ?? '')} />
              </Card>
            );
          })}
        </Flex>
      )}

      {isApproved && (
        <ResultsSection
          plan={initialPlan}
          handleChangeStatus={handleChangeStatus}
          isChanging={isChangingStatus}
          changeTools={mayEdit && !cycleClosed ? changeTools : undefined}
        />
      )}

      {isApproved &&
        kraFields.map((kraField, idx) => {
          const comments = feedbackForKra(idx, watchedKras[idx]?.title ?? '');
          return comments.length ? <KraFeedback key={kraField.id} comments={comments} /> : null;
        })}

      {isApproved && mayEdit && !cycleClosed && handleAddGoal && (
        <AddGoalCard handleAddGoal={handleAddGoal} isAdding={isAddingGoal} />
      )}

      <Modal
        open={confirmOpen}
        onClose={handleCloseSubmitConfirmModal}
        title="Submit Goals for Manager Approval?"
        description="Once submitted, your Goals become read-only until your manager approves them or requests changes."
      >
        <Flex className="gap-4" direction="col">
          <Flex direction="col" className="pp-goals-feedback">
            <Flex direction="row" justify="between">
              <span className="text-zinc-600">Goals Defined</span>
              <span className="pp-strong">{watchedKras.length}</span>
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
    </PageShell>
  );
}

export function MyGoalsPage() {
  const { currentUser, activeCycle } = useAuth();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);
  const { can } = usePermissions();

  const cycleId = activeCycle?.id ?? '';
  const goalsQuery = useQuery({
    queryKey: ['my-goals', cycleId, currentUser?.id],
    queryFn: () => api.getMyGoals(cycleId),
    enabled: Boolean(cycleId && currentUser?.id),
  });

  const saveMutation = useMutation({
    mutationFn: (kras: GoalPlanFormValues['kras']) => api.saveMyGoals(cycleId, kras),
    onMutate: () => setActionError(null), // so a repeated failure notifies again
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

  const statusMutation = useMutation({
    mutationFn: ({ kraId, status }: { kraId: string; status: GoalProgress }) =>
      api.updateGoalStatus(cycleId, kraId, status),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['my-goals', cycleId] });
    },
    onError: (err) => {
      setActionError(`Progress not updated. ${getErrorMessage(err, 'Failed to update progress.')}`);
    },
  });

  const refreshGoals = () => {
    setActionError(null);
    queryClient.invalidateQueries({ queryKey: ['my-goals', cycleId] });
    queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
  };

  const addMutation = useMutation({
    mutationFn: (values: GoalFields) => api.addMyGoal(cycleId, values),
    onSuccess: refreshGoals,
    onError: (err) => {
      setActionError(`Goal not added. ${getErrorMessage(err, 'Failed to add the goal.')}`);
    },
  });

  const requestMutation = useMutation({
    mutationFn: ({ kraId, reason }: { kraId: string; reason: string }) =>
      api.requestGoalChange(cycleId, kraId, reason),
    onSuccess: refreshGoals,
    onError: (err) => {
      setActionError(`Request not sent. ${getErrorMessage(err, 'Failed to send the request.')}`);
    },
  });

  const editMutation = useMutation({
    mutationFn: ({ kraId, values }: { kraId: string; values: GoalFields }) =>
      api.editGoal(cycleId, kraId, values),
    onSuccess: refreshGoals,
    onError: (err) => {
      setActionError(`Goal not changed. ${getErrorMessage(err, 'Failed to change the goal.')}`);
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
        Unable to load your goal plan right now. Please try again in a moment.
      </AlertBanner>
    );
  }

  const handleSaveGoalPlanDraft = async (kras: GoalPlanFormValues['kras']) => {
    await saveMutation.mutateAsync(kras);
  };

  const handleSubmitGoalPlan = async (kras: GoalPlanFormValues['kras']) => {
    await submitMutation.mutateAsync(kras);
  };

  const handleAddNewGoal = async (values: GoalFields) => {
    const ok = await addMutation.mutateAsync(values).then(
      () => true,
      () => false,
    );
    return ok;
  };

  const handleRequestGoalChange = async (kraId: string, reason: string) =>
    requestMutation.mutateAsync({ kraId, reason }).then(
      () => true,
      () => false,
    );

  const handleEditApprovedGoal = async (kraId: string, values: GoalFields) =>
    editMutation.mutateAsync({ kraId, values }).then(
      () => true,
      () => false,
    );

  const handleChangeGoalStatus = async (kraId: string, status: GoalProgress) => {
    await statusMutation.mutateAsync({ kraId, status }).catch(() => undefined);
  };

  return (
    <MyGoalsEditor
      handleChangeStatus={handleChangeGoalStatus}
      isChangingStatus={statusMutation.isPending}
      handleAddGoal={handleAddNewGoal}
      isAddingGoal={addMutation.isPending}
      changeTools={{
        isBusy: requestMutation.isPending || editMutation.isPending,
        handleRequestChange: handleRequestGoalChange,
        handleEditGoal: handleEditApprovedGoal,
      }}
      cycleName={activeCycle.name}
      approverName={currentUser?.l1ManagerName}
      initialPlan={resolvedPlan!}
      handleSaveDraft={handleSaveGoalPlanDraft}
      handleSubmitPlan={handleSubmitGoalPlan}
      isSaving={saveMutation.isPending}
      isSubmitting={submitMutation.isPending}
      actionError={actionError}
      mayEdit={can('kpi.edit')}
      cycleClosed={activeCycle.status === CycleStatus.Closed}
    />
  );
}
