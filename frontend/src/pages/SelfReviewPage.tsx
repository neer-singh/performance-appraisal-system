import { StarRating, Stars } from '@/components/ui/StarRating';
import { usePermissions } from '@/context/usePermissions';
import { Toast } from '@/components/ui/Toast';
import { useCycleClosed } from '@/context/useCycleClosed';
import { PageShell } from '@/components/ui/Shell';
import { Label, Textarea } from '@/components/ui/Form';
import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Save, Send } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import {
  computeCompositeScore,
  computeWeightedKraAverage,
  isGoalApprovedOrLocked,
} from '@/lib/appraisalUtils';
import { formatScore, getErrorMessage, formatPercent } from '@/lib/utils';
import { goalCategoryLabel } from '@/lib/goalOptions';
import { AppraisalReviewStatus, BadgeTone, ReviewLevel } from '@/types/enums';
import { NavTab } from '@/types/enums';
import {
  AlertBanner,
  Badge,
  Button,
  Flex,
  Grid,
  LoadingSkeleton,
  Modal,
  PageHeader,
  Section,
  StatRow,
} from '@/components/ui';
import type { AppraisalReviewDto } from '@/types/api';

interface KraDraft {
  id: string;
  code: string;
  title: string;
  weightage: number;
  performanceMeasure?: string;
  category?: string;
  rating: number;
  summary: string;
}

interface CompDraft {
  id: string;
  name: string;
  rating: number;
}

function KraSelfRatingCard({
  kra,
  isSubmitted,
  onUpdateKra,
}: {
  kra: KraDraft;
  isSubmitted: boolean;
  onUpdateKra: (id: string, patch: Partial<KraDraft>) => void;
}) {
  const handleSelectKraScore = (score: number) => {
    onUpdateKra(kra.id, { rating: score });
  };

  const handleAchievementSummaryChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    onUpdateKra(kra.id, { summary: event.target.value });
  };

  return (
    <Section
      title={kra.title}
      actions={<Badge tone={BadgeTone.Slate}>{goalCategoryLabel(kra.category)}</Badge>}
    >
      {kra.performanceMeasure && (
        <span className="pp-muted-xs">Performance measure: {kra.performanceMeasure}</span>
      )}
      <Flex direction="col" gap="2">
        <span className="pp-label-strong">Self rating</span>
        <StarRating
          value={kra.rating}
          label={kra.title}
          disabled={isSubmitted}
          handlePickStar={handleSelectKraScore}
        />
      </Flex>

      <Flex direction="col" gap="2">
        <Label htmlFor={`summary-${kra.id}`}>What did you achieve?</Label>
        <Textarea
          id={`summary-${kra.id}`}
          rows={3}
          readOnly={isSubmitted}
          value={kra.summary}
          onChange={handleAchievementSummaryChange}
        />
      </Flex>
    </Section>
  );
}

function CompetencySelfCard({
  comp,
  isSubmitted,
  onUpdateComp,
}: {
  comp: CompDraft;
  isSubmitted: boolean;
  onUpdateComp: (id: string, rating: number) => void;
}) {
  const handleSelectCompScore = (rating: number) => {
    onUpdateComp(comp.id, rating);
  };

  return (
    <Flex direction="col" gap="2" className="pp-self-comp">
      <span className="pp-label-strong">{comp.name}</span>
      <StarRating
        value={comp.rating}
        label={comp.name}
        disabled={isSubmitted}
        handlePickStar={handleSelectCompScore}
      />
    </Flex>
  );
}

/** What the person gets to see after the final approval: rating, comments, increment and promotion. */
function MyOutcome({
  cycleId,
  employeeId,
  review,
}: {
  cycleId: string;
  employeeId?: string;
  review?: AppraisalReviewDto;
}) {
  const final = review?.status === AppraisalReviewStatus.Calibrated;
  const reward = useQuery({
    queryKey: ['my-reward', cycleId, employeeId],
    queryFn: () => api.getCompensationRecommendation(cycleId, employeeId!),
    enabled: Boolean(final && employeeId),
    retry: false,
  });
  const approved = reward.data?.status === 'Approved' ? reward.data : null;

  return (
    <Grid cols="1-md-2" gap="4">
      <Section title="Your final rating">
        {final ? (
          <Flex direction="col" gap="1">
            <Stars value={review.compositeScore} label="your final rating" showValue />
            <span className="pp-strong">{review.overallRating}</span>
            <p className="pp-hint-sm">{review.overallComments}</p>
          </Flex>
        ) : (
          <p className="pp-hint-sm">
            Not shared yet. Your overall rating and your manager’s comments appear here after calibration.
          </p>
        )}
      </Section>
      <Section title="Your increment and promotion (after final approval)">
        {approved ? (
          <Flex direction="col" gap="1">
            <span className="pp-caption">Approved increment</span>
            <span className="pp-metric">{formatPercent(approved.incrementPercent)}</span>
            <span className="pp-caption">Promotion</span>
            <span className="pp-metric">
              {approved.newJobTitle || (approved.promotionRecommended ? 'Yes' : 'No')}
            </span>
          </Flex>
        ) : (
          <p className="pp-hint-sm">Nothing to show yet. It appears here after the final approval.</p>
        )}
      </Section>
    </Grid>
  );
}

export function SelfReviewPage() {
  const { currentUser, activeCycle } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const goalsQuery = useQuery({
    queryKey: ['my-goals', cycleId],
    queryFn: () => api.getMyGoals(cycleId),
    enabled: Boolean(cycleId),
  });
  const reviewQuery = useQuery({
    queryKey: ['my-appraisal-review', cycleId],
    queryFn: () => api.getMyAppraisalReview(cycleId),
    enabled: Boolean(cycleId),
  });
  const frameworksQuery = useQuery({
    queryKey: ['competency-frameworks', currentUser?.departmentId, currentUser?.role],
    queryFn: () => api.getCompetencyFrameworks(currentUser?.departmentId, currentUser?.role),
    enabled: Boolean(currentUser),
  });
  const [kraEdits, setKraEdits] = useState<Record<string, KraDraft[]>>({});
  const [compEdits, setCompEdits] = useState<Record<string, CompDraft[]>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const serverKras = useMemo<KraDraft[]>(() => {
    if (!goalsQuery.data || !reviewQuery.data) return [];
    const selfRatings = new Map(reviewQuery.data.selfRatings.map((rating) => [rating.kraId, rating]));
    return goalsQuery.data.kras.map((kra, index) => {
      const saved = selfRatings.get(kra.id ?? '');
      return {
        id: kra.id ?? `kra-${index}`,
        code: `Goal ${String(index + 1).padStart(2, '0')}`,
        title: kra.title,
        weightage: kra.weightage,
        performanceMeasure: kra.performanceMeasure,
        category: kra.category,
        rating: saved?.score ?? 0,
        summary: saved?.achievementSummary ?? '',
      };
    });
  }, [goalsQuery.data, reviewQuery.data]);

  const serverComps = useMemo<CompDraft[]>(() => {
    if (!reviewQuery.data || !frameworksQuery.data) return [];
    const selfCompetencies = new Map(
      reviewQuery.data.competencyRatings
        .filter((rating) => rating.level === ReviewLevel.Self)
        .map((rating) => [rating.competencyItemId, rating.score]),
    );
    return frameworksQuery.data
      .flatMap((framework) => framework.items)
      .map((item) => ({
        id: item.id,
        name: item.name,
        rating: selfCompetencies.get(item.id) ?? 0,
      }));
  }, [frameworksQuery.data, reviewQuery.data]);

  const draftContextKey = `${cycleId}:${currentUser?.id ?? ''}:${reviewQuery.dataUpdatedAt}`;
  const kras = kraEdits[draftContextKey] ?? serverKras;
  const comps = compEdits[draftContextKey] ?? serverComps;

  const allRated = [...kras, ...comps].every((item) => item.rating > 0);

  const saveMutation = useMutation({
    onMutate: () => setSaveError(null),
    mutationFn: () =>
      api.saveMySelfAppraisal(cycleId, {
        ratings: kras.map((kra) => ({
          kraId: kra.id,
          achievementSummary: kra.summary,
          score: kra.rating,
        })),
        competencyRatings: comps.map((comp) => ({ competencyItemId: comp.id, score: comp.rating })),
      }),
    onSuccess: async () => {
      setSaveError(null);
      await queryClient.invalidateQueries({ queryKey: ['my-appraisal-review', cycleId] });
    },
    onError: (error) =>
      setSaveError(`Draft not saved. ${getErrorMessage(error, 'Unable to save self-appraisal.')}`),
  });
  const submitMutation = useMutation({
    onMutate: () => setSaveError(null),
    mutationFn: () => api.submitMySelfAppraisal(cycleId),
    onSuccess: async () => {
      setSaveError(null);
      setConfirmOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['my-appraisal-review', cycleId] });
    },
    onError: (error) =>
      setSaveError(`Not submitted. ${getErrorMessage(error, 'Unable to submit self-appraisal.')}`),
  });
  const cycleClosed = useCycleClosed();
  const isSubmitted =
    reviewQuery.data?.status !== AppraisalReviewStatus.NotStarted &&
    reviewQuery.data?.status !== AppraisalReviewStatus.SelfDraft &&
    Boolean(reviewQuery.data);
  const { can } = usePermissions();
  const readOnly = cycleClosed || isSubmitted || !can('selfreview.edit');

  const weightedScore = useMemo(() => {
    const kraAvg = computeWeightedKraAverage(
      kras.map((item) => ({ score: item.rating, weightage: item.weightage })),
    );
    const compAvgValue = comps.length ? comps.reduce((acc, c) => acc + c.rating, 0) / comps.length : 0;
    const kraWeight = reviewQuery.data?.kraWeightPercent ?? 70;
    const competencyWeight = reviewQuery.data?.competencyWeightPercent ?? 30;
    return formatScore(computeCompositeScore(kraAvg, compAvgValue, kraWeight, competencyWeight));
  }, [comps, kras, reviewQuery.data?.competencyWeightPercent, reviewQuery.data?.kraWeightPercent]);

  const handleUpdateKraDraft = (id: string, patch: Partial<KraDraft>) => {
    if (readOnly) return;
    setKraEdits((prev) => ({
      ...prev,
      [draftContextKey]: (prev[draftContextKey] ?? serverKras).map((k) =>
        k.id === id ? { ...k, ...patch } : k,
      ),
    }));
  };

  const handleUpdateCompDraft = (id: string, rating: number) => {
    if (readOnly) return;
    setCompEdits((prev) => ({
      ...prev,
      [draftContextKey]: (prev[draftContextKey] ?? serverComps).map((c) =>
        c.id === id ? { ...c, rating } : c,
      ),
    }));
  };

  const handleSaveSelfReviewDraft = () => {
    saveMutation.mutate();
  };

  const handleOpenSubmitSelfModal = () => {
    setConfirmOpen(true);
  };

  const handleCloseSubmitSelfModal = () => {
    setConfirmOpen(false);
  };

  const handleSubmitSelfReviewAfterSave = () => {
    submitMutation.mutate();
  };

  const handleConfirmSelfReviewSubmit = () => {
    if (kras.some((kra) => !kra.summary.trim())) {
      setSaveError('Add an achievement summary for every Goal before submitting.');
      setConfirmOpen(false);
      return;
    }
    saveMutation.mutate(undefined, {
      onSuccess: handleSubmitSelfReviewAfterSave,
    });
  };

  const handleOpenMyGoals = () => {
    window.location.hash = NavTab.OkrsGoals;
  };

  if (goalsQuery.isLoading || reviewQuery.isLoading || frameworksQuery.isLoading) {
    return <LoadingSkeleton />;
  }

  let submitLabel = isSubmitted ? 'Self-appraisal Submitted' : 'Submit self-appraisal';
  if (reviewQuery.data?.selfSkippedReason) submitLabel = 'Self-appraisal skipped';

  if (goalsQuery.isError || reviewQuery.isError || frameworksQuery.isError) {
    return (
      <AlertBanner tone="error">
        Unable to load your self-appraisal. Please try again in a moment.
      </AlertBanner>
    );
  }

  if (!goalsQuery.data?.id || !isGoalApprovedOrLocked(goalsQuery.data.status)) {
    return (
      <PageShell>
        <PageHeader title="Self-Appraisal" subtitle={activeCycle?.fiscalYear ?? ''} />
        <AlertBanner tone="warning">
          Self-appraisal opens after your goal plan is approved. Contact your manager if you believe this is
          incorrect.
        </AlertBanner>
        <Button variant="secondary" className="self-start" onClick={handleOpenMyGoals}>
          Go to my goals
        </Button>
      </PageShell>
    );
  }

  const incomplete = !allRated || kras.some((kra) => !kra.summary.trim());
  const statusText =
    reviewQuery.data?.status === AppraisalReviewStatus.Calibrated
      ? 'Calibrated & Released'
      : reviewQuery.data?.status === AppraisalReviewStatus.L1Submitted ||
          reviewQuery.data?.status === AppraisalReviewStatus.L2Submitted
        ? 'In Manager Calibration'
        : isSubmitted
          ? 'Submitted to manager'
          : 'In progress';
  const ratedCount = (items: { rating: number }[]) =>
    `${items.filter((item) => item.rating > 0).length} of ${items.length}`;

  return (
    <PageShell data-testid="self-review-page">
      <PageHeader
        title="Self-Appraisal"
        subtitle={`${activeCycle?.fiscalYear ?? ''} · rate yourself from 1 to 5.`}
        actions={
          <>
            {!readOnly && (
              <Button
                variant="secondary"
                disabled={saveMutation.isPending || incomplete}
                onClick={handleSaveSelfReviewDraft}
              >
                <Save className="pp-icon" />
                <span>{saveMutation.isPending ? 'Saving…' : 'Save Draft'}</span>
              </Button>
            )}
            {(isSubmitted || !cycleClosed) && (
              <Button
                disabled={isSubmitted || !allRated || submitMutation.isPending}
                onClick={handleOpenSubmitSelfModal}
              >
                {isSubmitted ? <CheckCircle2 className="pp-icon" /> : <Send className="pp-icon" />}
                <span>{submitLabel}</span>
              </Button>
            )}
          </>
        }
      />

      {reviewQuery.data?.returnReason && reviewQuery.data.status === AppraisalReviewStatus.SelfDraft && (
        <AlertBanner tone="warning" className="pp-self-note">
          <strong>Sent back by {reviewQuery.data.returnedByName}:</strong> {reviewQuery.data.returnReason}
        </AlertBanner>
      )}

      {reviewQuery.data?.selfSkippedReason && (
        <AlertBanner tone="info" className="pp-self-note">
          Your manager started the review without your self-appraisal: {reviewQuery.data.selfSkippedReason}
        </AlertBanner>
      )}

      <MyOutcome cycleId={cycleId} employeeId={currentUser?.id} review={reviewQuery.data} />

      {reviewQuery.data?.status === AppraisalReviewStatus.Calibrated && (
        <AlertBanner tone="info" className="pp-self-note">
          Your appraisal is complete. Your manager will discuss the outcome with you.
        </AlertBanner>
      )}

      {(reviewQuery.data?.status === AppraisalReviewStatus.L1Submitted ||
        reviewQuery.data?.status === AppraisalReviewStatus.L2Submitted) && (
        <AlertBanner tone="info" className="pp-self-note">
          Manager evaluations are underway. Manager scores and feedback stay with your reporting line and HR.
        </AlertBanner>
      )}

      <StatRow
        stats={[
          { label: 'Goals rated', value: ratedCount(kras) },
          { label: 'Competencies rated', value: ratedCount(comps) },
          {
            label: 'Status',
            value: statusText,
            subtext: (
              <>
                Score preview <Stars value={Number(weightedScore)} label="score preview" showValue />
              </>
            ),
          },
        ]}
      />

      {!readOnly && incomplete && (
        <p className="pp-hint-xs">
          Rate every Goal and competency, and add an achievement summary for every Goal, to save or submit.
        </p>
      )}

      {saveError && <Toast tone="error">{saveError}</Toast>}

      {kras.map((kra) => (
        <KraSelfRatingCard key={kra.id} kra={kra} isSubmitted={readOnly} onUpdateKra={handleUpdateKraDraft} />
      ))}

      <Section title="Competencies">
        {comps.map((comp) => (
          <CompetencySelfCard
            key={comp.id}
            comp={comp}
            isSubmitted={readOnly}
            onUpdateComp={handleUpdateCompDraft}
          />
        ))}
      </Section>

      <Modal
        open={confirmOpen}
        onClose={handleCloseSubmitSelfModal}
        title="Submit self-appraisal for Manager Evaluation?"
        description="Once submitted, your manager will review your ratings and comments before routing to a senior manager for sign-off."
      >
        <Flex direction="row" justify="end" gap="2" className="pt-2">
          <Button variant="secondary" onClick={handleCloseSubmitSelfModal}>
            Cancel
          </Button>
          <Button disabled={submitMutation.isPending} onClick={handleConfirmSelfReviewSubmit}>
            {submitMutation.isPending ? 'Submitting…' : 'Confirm Submission'}
          </Button>
        </Flex>
      </Modal>
    </PageShell>
  );
}
