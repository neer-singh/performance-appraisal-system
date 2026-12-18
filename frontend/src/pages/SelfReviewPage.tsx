import { StarRating } from '@/components/ui/StarRating';
import { usePermissions } from '@/context/usePermissions';
import { Toast } from '@/components/ui/Toast';
import { useCycleClosed } from '@/context/useCycleClosed';
import { PageShell } from '@/components/ui/Shell';
import { Label, Textarea } from '@/components/ui/Form';
import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Link2, Save, Send } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import {
  computeCompositeScore,
  computeWeightedKraAverage,
  isGoalApprovedOrLocked,
} from '@/lib/appraisalUtils';
import { formatScore, getErrorMessage, formatPercent } from '@/lib/utils';
import { AppraisalReviewStatus, BadgeTone, ReviewLevel } from '@/types/enums';
import { NavTab } from '@/types/enums';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Flex,
  Grid,
  LoadingSkeleton,
  Modal,
  PageHeader,
} from '@/components/ui';

interface KraDraft {
  id: string;
  code: string;
  title: string;
  weightage: number;
  rating: number;
  summary: string;
  evidence: string[];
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

  const handleEvidenceLinksChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    onUpdateKra(kra.id, {
      evidence: event.target.value
        .split('\n')
        .map((value) => value.trim())
        .filter(Boolean),
    });
  };

  return (
    <Card>
      <CardHeader className="pp-self-head">
        <Flex direction="col">
          <span className="pp-self-code">{kra.code}</span>
          <CardTitle className="mt-0.5">{kra.title}</CardTitle>
        </Flex>
        <Badge tone={BadgeTone.Crimson}>{kra.rating || '—'}/5</Badge>
      </CardHeader>
      <CardContent className="gap-4">
        <Flex direction="col">
          <Flex className="pp-self-scale-label">Self-rating (1 = Unsatisfactory, 5 = Outstanding)</Flex>
          <StarRating
            value={kra.rating}
            label={kra.title}
            disabled={isSubmitted}
            handlePickStar={handleSelectKraScore}
          />
        </Flex>

        <Flex direction="col">
          <Label className="mb-1.5" htmlFor={`summary-${kra.id}`}>
            Achievement Summary &amp; Measurable Impact
          </Label>
          <Textarea
            id={`summary-${kra.id}`}
            rows={4}
            readOnly={isSubmitted}
            value={kra.summary}
            onChange={handleAchievementSummaryChange}
            className="pp-self-guide"
          />
        </Flex>

        <Flex align="center" wrap="wrap" gap="2">
          {kra.evidence.map((ev) => (
            <Badge key={ev} tone={BadgeTone.Cobalt}>
              <Link2 className="pp-icon-xs" />
              <span>{ev}</span>
            </Badge>
          ))}
          {!isSubmitted && (
            <Label className="pp-full-stack">
              Evidence links (one per line)
              <Textarea
                rows={2}
                value={kra.evidence.join('\n')}
                onChange={handleEvidenceLinksChange}
                className="font-normal"
              />
            </Label>
          )}
        </Flex>
      </CardContent>
    </Card>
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
    <Flex direction="col" className="pp-self-anchor">
      <Flex direction="row" align="center" justify="between" gap="2">
        <span className="pp-label-strong">{comp.name}</span>
        <Badge tone={comp.rating >= 5 ? BadgeTone.Crimson : BadgeTone.Slate}>{comp.rating || '—'}/5</Badge>
      </Flex>
      <StarRating
        value={comp.rating}
        label={comp.name}
        disabled={isSubmitted}
        handlePickStar={handleSelectCompScore}
      />
    </Flex>
  );
}

/** The approved increment and promotion, shown to the person it belongs to. */
function MyReward({ cycleId, employeeId }: { cycleId: string; employeeId: string }) {
  const reward = useQuery({
    queryKey: ['my-reward', cycleId, employeeId],
    queryFn: () => api.getCompensationRecommendation(cycleId, employeeId),
    retry: false,
  });
  if (reward.data?.status !== 'Approved') return null;

  return (
    <Grid cols="1-md-2" gap="3">
      <Card className="p-4">
        <span className="pp-caption">Approved increment</span>
        <span className="pp-metric">{formatPercent(reward.data.incrementPercent)}</span>
      </Card>
      <Card className="p-4">
        <span className="pp-caption">Promotion</span>
        <span className="pp-metric">{reward.data.promotionRecommended ? 'Yes' : 'No'}</span>
      </Card>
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
        rating: saved?.score ?? 0,
        summary: saved?.achievementSummary ?? '',
        evidence: saved?.evidenceLinks ? saved.evidenceLinks.split('\n').filter(Boolean) : [],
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
          evidenceLinks: kra.evidence.join('\n'),
          score: kra.rating,
        })),
        competencyRatings: comps.map((comp) => ({ competencyItemId: comp.id, score: comp.rating })),
      }),
    onSuccess: async () => {
      setSaveError(null);
      await queryClient.invalidateQueries({ queryKey: ['my-appraisal-review', cycleId] });
    },
    onError: (error) =>
      setSaveError(`Draft not saved. ${getErrorMessage(error, 'Unable to save self-review.')}`),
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
      setSaveError(`Not submitted. ${getErrorMessage(error, 'Unable to submit self-review.')}`),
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

  const compAvg = useMemo(
    () => formatScore(comps.length ? comps.reduce((acc, c) => acc + c.rating, 0) / comps.length : 0),
    [comps],
  );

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

  if (goalsQuery.isError || reviewQuery.isError || frameworksQuery.isError) {
    return (
      <AlertBanner tone="error">Unable to load your self-review. Please try again in a moment.</AlertBanner>
    );
  }

  if (!goalsQuery.data?.id || !isGoalApprovedOrLocked(goalsQuery.data.status)) {
    return (
      <PageShell>
        <PageHeader title="Self-Review" subtitle={activeCycle?.fiscalYear ?? ''} />
        <AlertBanner tone="warning">
          Self-review opens after your goal plan is approved. Contact your manager if you believe this is
          incorrect.
        </AlertBanner>
        <Button variant="secondary" className="self-start" onClick={handleOpenMyGoals}>
          Go to my goals
        </Button>
      </PageShell>
    );
  }

  return (
    <PageShell data-testid="self-review-page">
      <PageHeader
        title="Self-Review"
        subtitle={`${currentUser?.fullName ?? 'Aarav Mehta'} · ${activeCycle?.fiscalYear ?? 'FY 2026-27'} · Approved Goals locked as baseline targets`}
        actions={
          <Badge tone={isSubmitted ? BadgeTone.Emerald : BadgeTone.Blue}>
            {reviewQuery.data?.status === AppraisalReviewStatus.Calibrated
              ? 'Calibrated & Released'
              : reviewQuery.data?.status === AppraisalReviewStatus.L1Submitted ||
                  reviewQuery.data?.status === AppraisalReviewStatus.L2Submitted
                ? 'In Manager Calibration'
                : isSubmitted
                  ? 'Submitted to manager'
                  : 'Draft'}
          </Badge>
        }
      />

      {reviewQuery.data?.status === AppraisalReviewStatus.Calibrated && currentUser && (
        <MyReward cycleId={cycleId} employeeId={currentUser.id} />
      )}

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

      {/* Top Weighted Score Summary Card */}
      <Card>
        <CardContent>
          <Flex direction="col-sm-row" gap="4" className="pp-self-summary">
            <Flex className="gap-1.5" direction="col">
              <Flex className="text-eyebrow">Calculated Self-Score Preview (70% Goal · 30% Comp)</Flex>
              <Flex direction="row" align="center" wrap="wrap" gap="3">
                <span className="pp-self-score">{weightedScore} / 5.00</span>
                <Badge tone={BadgeTone.Slate}>
                  {kras.length}/{kras.length} Goals · {comps.length}/{comps.length} Competencies
                </Badge>
              </Flex>
            </Flex>

            {!readOnly && (
              <Button
                variant="secondary"
                disabled={saveMutation.isPending || !allRated || kras.some((kra) => !kra.summary.trim())}
                onClick={handleSaveSelfReviewDraft}
                className="pp-full-on-mobile"
              >
                <Save className="pp-icon" />
                <span>{saveMutation.isPending ? 'Saving…' : 'Save Draft'}</span>
              </Button>
            )}
            {(isSubmitted || !cycleClosed) && (
              <Button
                disabled={isSubmitted || !allRated || submitMutation.isPending}
                onClick={handleOpenSubmitSelfModal}
                className="pp-full-on-mobile"
              >
                {isSubmitted ? <CheckCircle2 className="pp-icon" /> : <Send className="pp-icon" />}
                <span>{isSubmitted ? 'Self-Review Submitted' : 'Submit Self-Review'}</span>
              </Button>
            )}
          </Flex>
        </CardContent>
      </Card>

      {!readOnly && (!allRated || kras.some((kra) => !kra.summary.trim())) && (
        <p className="pp-hint-xs">
          Rate every Goal and competency, and add an achievement summary for every Goal, to save or submit.
        </p>
      )}

      {saveError && <Toast tone="error">{saveError}</Toast>}

      <Grid cols="1" gap="6" className="lg:grid-cols-12">
        {/* KRA Self-Rating Cards */}
        <Flex className="pp-self-main" direction="col">
          {kras.map((kra) => (
            <KraSelfRatingCard
              key={kra.id}
              kra={kra}
              isSubmitted={readOnly}
              onUpdateKra={handleUpdateKraDraft}
            />
          ))}
        </Flex>

        {/* Competency Summary Card */}
        <Flex className="lg:col-span-4">
          <Card className="pp-self-side">
            <CardHeader>
              <Flex direction="row" align="center" justify="between" wrap="wrap" gap="2">
                <CardTitle>Competency Summary</CardTitle>
                <Badge tone={BadgeTone.Cobalt}>{compAvg} / 5.00 avg</Badge>
              </Flex>
              <CardDescription>
                {comps.length} of {comps.length} Core Competencies Assessed
              </CardDescription>
            </CardHeader>
            <CardContent className="gap-4">
              {comps.map((comp) => (
                <CompetencySelfCard
                  key={comp.id}
                  comp={comp}
                  isSubmitted={readOnly}
                  onUpdateComp={handleUpdateCompDraft}
                />
              ))}
            </CardContent>
          </Card>
        </Flex>
      </Grid>

      <Modal
        open={confirmOpen}
        onClose={handleCloseSubmitSelfModal}
        title="Submit Self-Review for Manager Evaluation?"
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
