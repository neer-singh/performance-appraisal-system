import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileText, Link2, Save, Send } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import {
  computeCompositeScore,
  computeWeightedKraAverage,
  isGoalApprovedOrLocked,
} from '@/lib/appraisalUtils';
import { formatScore, getErrorMessage } from '@/lib/utils';
import { AppraisalReviewStatus, BadgeTone, ReviewLevel } from '@/types/enums';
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

const INITIAL_KRAS: KraDraft[] = [
  {
    id: 'k1',
    code: 'KRA 01',
    title: 'Platform Reliability & API Latency',
    weightage: 40,
    rating: 4,
    summary:
      'Reduced p99 API gateway latency from 420ms to 185ms across core authentication and directory endpoints via Redis read-through caching. Maintained 99.98% uptime during peak cycles.',
    evidence: ['#PR-412 Perf Fix', 'Datadog SLO Report'],
  },
  {
    id: 'k2',
    code: 'KRA 02',
    title: 'Microservices Architecture & Eventing',
    weightage: 35,
    rating: 4,
    summary:
      'Decoupled notification dispatch into an idempotent RabbitMQ consumer worker, eliminating synchronous API timeouts and cutting retry failures by 64%.',
    evidence: ['RabbitMQ RFC-08'],
  },
  {
    id: 'k3',
    code: 'KRA 03',
    title: 'Engineering Mentorship & Code Reviews',
    weightage: 25,
    rating: 4,
    summary:
      'Completed 98% of PR reviews under 24h SLA, authored two platform observability standards, and paired weekly with two backend engineers.',
    evidence: ['GitHub Review Metrics'],
  },
];

const INITIAL_COMPS: CompDraft[] = [
  { id: 'c1', name: 'Technical Depth', rating: 4 },
  { id: 'c2', name: 'System Ownership', rating: 5 },
  { id: 'c3', name: 'Cross-Team Collaboration', rating: 4 },
  { id: 'c4', name: 'Code Quality', rating: 4 },
];

const SCORE_SCALE = [1, 2, 3, 4, 5] as const;

function ScorePickerButton({
  score,
  selected,
  disabled,
  tone,
  onSelectScore,
}: {
  score: number;
  selected: boolean;
  disabled: boolean;
  tone: 'crimson' | 'cobalt';
  onSelectScore: (value: number) => void;
}) {
  const handleSelectRatingScore = () => {
    onSelectScore(score);
  };

  const activeClass =
    tone === 'crimson'
      ? 'border-[#E9292D] bg-[#E9292D] text-white'
      : 'border-[#4338CA] bg-[#4338CA] text-white';

  const baseClass =
    tone === 'crimson'
      ? 'min-h-[38px] rounded-xl border font-mono text-xs font-semibold transition-colors'
      : 'min-h-[30px] rounded-lg border font-mono text-[11px] font-semibold';

  const inactiveClass =
    tone === 'crimson'
      ? 'border-[#E4E4E7] bg-[#F4F5F7] text-[#52525B] hover:border-zinc-400'
      : 'border-[#E4E4E7] bg-white text-[#52525B]';

  return (
    <Button
      type="button"
      disabled={disabled}
      onClick={handleSelectRatingScore}
      className={`${baseClass} ${selected ? activeClass : inactiveClass}`}
      variant="ghost"
    >
      {score}
    </Button>
  );
}

function KraSelfRatingCard({
  kra,
  isSubmitted,
  isPreviewMode,
  onUpdateKra,
}: {
  kra: KraDraft;
  isSubmitted: boolean;
  isPreviewMode: boolean;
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
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <Flex direction="col">
          <span className="font-mono text-[11px] font-semibold text-[#E9292D]">{kra.code}</span>
          <CardTitle className="mt-0.5">
            {kra.title} — {kra.weightage}%
          </CardTitle>
        </Flex>
        <Badge tone={BadgeTone.Crimson}>{kra.rating}/5</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <Flex direction="col">
          <Flex className="mb-2 text-xs font-semibold text-[#52525B]">
            Self-Rating (1 = Developing, 5 = Role Model)
          </Flex>
          <Grid className="grid grid-cols-5 gap-2">
            {SCORE_SCALE.map((score) => (
              <ScorePickerButton
                key={score}
                score={score}
                selected={kra.rating === score}
                disabled={isSubmitted}
                tone="crimson"
                onSelectScore={handleSelectKraScore}
              />
            ))}
          </Grid>
        </Flex>

        <Flex direction="col">
          <label className="mb-1.5 block text-xs font-semibold text-[#52525B]" htmlFor={`summary-${kra.id}`}>
            Achievement Summary &amp; Measurable Impact
          </label>
          <textarea
            id={`summary-${kra.id}`}
            rows={4}
            readOnly={isSubmitted}
            value={kra.summary}
            onChange={handleAchievementSummaryChange}
            className="w-full rounded-xl border border-[#E4E4E7] bg-[#F4F5F7]/60 p-3 text-sm leading-relaxed text-[#09090B] focus:border-[#E9292D] focus:bg-white focus:outline-none"
          />
        </Flex>

        <Flex align="center" wrap="wrap" gap="2">
          {kra.evidence.map((ev) => (
            <Badge key={ev} tone={BadgeTone.Cobalt}>
              <Link2 className="h-3 w-3" />
              <span>{ev}</span>
            </Badge>
          ))}
          {!isSubmitted && !isPreviewMode && (
            <label className="w-full text-xs font-semibold text-[#52525B]">
              Evidence links (one per line)
              <textarea
                rows={2}
                value={kra.evidence.join('\n')}
                onChange={handleEvidenceLinksChange}
                className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-white p-2.5 text-xs font-normal text-[#09090B]"
              />
            </label>
          )}
          {!isSubmitted && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#71717A]">
              <FileText className="h-3 w-3" /> Linked to cycle audit snapshot
            </span>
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
    <Flex direction="col" className="rounded-xl border border-[#E4E4E7] bg-[#F4F5F7]/50 p-3">
      <Flex direction="row" align="center" justify="between" gap="2">
        <span className="text-xs font-semibold text-[#09090B]">{comp.name}</span>
        <Badge tone={comp.rating >= 5 ? BadgeTone.Crimson : BadgeTone.Slate}>{comp.rating}/5</Badge>
      </Flex>
      <Grid className="mt-2 grid grid-cols-5 gap-1.5">
        {SCORE_SCALE.map((val) => (
          <ScorePickerButton
            key={val}
            score={val}
            selected={comp.rating === val}
            disabled={isSubmitted}
            tone="cobalt"
            onSelectScore={handleSelectCompScore}
          />
        ))}
      </Grid>
    </Flex>
  );
}

export function SelfReviewPage() {
  const { currentUser, activeCycle, isPreviewMode } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const goalsQuery = useQuery({
    queryKey: ['my-goals', cycleId],
    queryFn: () => api.getMyGoals(cycleId),
    enabled: Boolean(cycleId && !isPreviewMode),
  });
  const reviewQuery = useQuery({
    queryKey: ['my-appraisal-review', cycleId],
    queryFn: () => api.getMyAppraisalReview(cycleId),
    enabled: Boolean(cycleId && !isPreviewMode),
  });
  const frameworksQuery = useQuery({
    queryKey: ['competency-frameworks', currentUser?.departmentId, currentUser?.role],
    queryFn: () => api.getCompetencyFrameworks(currentUser?.departmentId, currentUser?.role),
    enabled: Boolean(currentUser && !isPreviewMode),
  });
  const [previewKras, setPreviewKras] = useState<KraDraft[]>(INITIAL_KRAS);
  const [previewComps, setPreviewComps] = useState<CompDraft[]>(INITIAL_COMPS);
  const [kraEdits, setKraEdits] = useState<Record<string, KraDraft[]>>({});
  const [compEdits, setCompEdits] = useState<Record<string, CompDraft[]>>({});
  const [submitted, setSubmitted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const serverKras = useMemo<KraDraft[]>(() => {
    if (isPreviewMode || !goalsQuery.data || !reviewQuery.data) return [];
    const selfRatings = new Map(reviewQuery.data.selfRatings.map((rating) => [rating.kraId, rating]));
    return goalsQuery.data.kras.map((kra, index) => {
      const saved = selfRatings.get(kra.id ?? '');
      return {
        id: kra.id ?? `kra-${index}`,
        code: `KRA ${String(index + 1).padStart(2, '0')}`,
        title: kra.title,
        weightage: kra.weightage,
        rating: saved?.score ?? 3,
        summary: saved?.achievementSummary ?? '',
        evidence: saved?.evidenceLinks ? saved.evidenceLinks.split('\n').filter(Boolean) : [],
      };
    });
  }, [goalsQuery.data, isPreviewMode, reviewQuery.data]);

  const serverComps = useMemo<CompDraft[]>(() => {
    if (isPreviewMode || !reviewQuery.data || !frameworksQuery.data) return [];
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
        rating: selfCompetencies.get(item.id) ?? 3,
      }));
  }, [frameworksQuery.data, isPreviewMode, reviewQuery.data]);

  const draftContextKey = `${cycleId}:${currentUser?.id ?? 'preview'}:${reviewQuery.dataUpdatedAt}`;
  const kras = isPreviewMode ? previewKras : (kraEdits[draftContextKey] ?? serverKras);
  const comps = isPreviewMode ? previewComps : (compEdits[draftContextKey] ?? serverComps);

  const saveMutation = useMutation({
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
    onError: (error) => setSaveError(getErrorMessage(error, 'Unable to save self-review.')),
  });
  const submitMutation = useMutation({
    mutationFn: () => api.submitMySelfAppraisal(cycleId),
    onSuccess: async () => {
      setSaveError(null);
      setConfirmOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['my-appraisal-review', cycleId] });
    },
    onError: (error) => setSaveError(getErrorMessage(error, 'Unable to submit self-review.')),
  });
  const isSubmitted = isPreviewMode
    ? submitted
    : reviewQuery.data?.status !== AppraisalReviewStatus.NotStarted &&
      reviewQuery.data?.status !== AppraisalReviewStatus.SelfDraft &&
      Boolean(reviewQuery.data);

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
    if (isSubmitted) return;
    if (isPreviewMode) {
      setPreviewKras((prev) => prev.map((k) => (k.id === id ? { ...k, ...patch } : k)));
      return;
    }
    setKraEdits((prev) => ({
      ...prev,
      [draftContextKey]: (prev[draftContextKey] ?? serverKras).map((k) =>
        k.id === id ? { ...k, ...patch } : k,
      ),
    }));
  };

  const handleUpdateCompDraft = (id: string, rating: number) => {
    if (isSubmitted) return;
    if (isPreviewMode) {
      setPreviewComps((prev) => prev.map((c) => (c.id === id ? { ...c, rating } : c)));
      return;
    }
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
    if (isPreviewMode) {
      setSubmitted(true);
      setConfirmOpen(false);
      return;
    }
    if (kras.some((kra) => !kra.summary.trim())) {
      setSaveError('Add an achievement summary for every KRA before submitting.');
      setConfirmOpen(false);
      return;
    }
    saveMutation.mutate(undefined, {
      onSuccess: handleSubmitSelfReviewAfterSave,
    });
  };

  if (!isPreviewMode && (goalsQuery.isLoading || reviewQuery.isLoading || frameworksQuery.isLoading)) {
    return <LoadingSkeleton />;
  }

  if (!isPreviewMode && (goalsQuery.isError || reviewQuery.isError || frameworksQuery.isError)) {
    return (
      <AlertBanner tone="error">
        Unable to load your self-review. Verify the appraisal service and approved goal plan are available.
      </AlertBanner>
    );
  }

  if (!isPreviewMode && (!goalsQuery.data?.id || !isGoalApprovedOrLocked(goalsQuery.data.status))) {
    return (
      <AlertBanner tone="warning">
        Self-review opens after your goal plan is approved. Contact your manager if you believe this is
        incorrect.
      </AlertBanner>
    );
  }

  return (
    <Flex data-testid="self-review-page" className="space-y-6" direction="col">
      <PageHeader
        title="Self-Review"
        subtitle={`${currentUser?.fullName ?? 'Aarav Mehta'} · ${activeCycle?.fiscalYear ?? 'FY 2026-27'} · Approved KRAs locked as baseline targets`}
        actions={
          <Badge tone={isSubmitted ? BadgeTone.Emerald : BadgeTone.Blue}>
            {reviewQuery.data?.status === AppraisalReviewStatus.Calibrated
              ? 'Calibrated & Released'
              : reviewQuery.data?.status === AppraisalReviewStatus.L1Submitted ||
                  reviewQuery.data?.status === AppraisalReviewStatus.L2Submitted
                ? 'In Manager Calibration'
                : isSubmitted
                  ? 'Submitted to L1'
                  : 'Draft'}
          </Badge>
        }
      />

      {!isPreviewMode && reviewQuery.data?.status === AppraisalReviewStatus.Calibrated && (
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardHeader>
            <Flex direction="row" align="center" justify="between" wrap="wrap" gap="2">
              <CardTitle>Final Calibrated Appraisal Summary</CardTitle>
              <Badge tone={BadgeTone.Emerald}>
                Final Composite: {formatScore(reviewQuery.data.compositeScore)} / 5.00
              </Badge>
            </Flex>
            <CardDescription>
              Released after HR calibration. Confidential L2 private notes remain excluded.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Grid cols="1-md-2" gap="3" className="text-xs">
              <Flex direction="col" className="rounded-xl border border-emerald-200 bg-white p-3">
                <Flex className="font-semibold text-zinc-900">Strengths Highlighted</Flex>
                <p className="mt-1 text-zinc-700">
                  {reviewQuery.data.l2Strengths ||
                    reviewQuery.data.l1Strengths ||
                    'Confirmed during cycle calibration.'}
                </p>
              </Flex>
              <Flex direction="col" className="rounded-xl border border-emerald-200 bg-white p-3">
                <Flex className="font-semibold text-zinc-900">Growth Focus Areas</Flex>
                <p className="mt-1 text-zinc-700">
                  {reviewQuery.data.l2GrowthAreas ||
                    reviewQuery.data.l1GrowthAreas ||
                    'Discussed in manager review.'}
                </p>
              </Flex>
            </Grid>
          </CardContent>
        </Card>
      )}

      {!isPreviewMode &&
        (reviewQuery.data?.status === AppraisalReviewStatus.L1Submitted ||
          reviewQuery.data?.status === AppraisalReviewStatus.L2Submitted) && (
          <AlertBanner
            tone="info"
            className="border-indigo-200 bg-indigo-50 text-xs font-medium text-indigo-900"
          >
            Manager evaluations are underway. Uncalibrated L1/L2 scores and feedback stay sealed until HR
            finalizes cycle calibration.
          </AlertBanner>
        )}

      {/* Top Weighted Score Summary Card */}
      <Card>
        <CardContent>
          <Flex direction="col-sm-row" gap="4" className="sm:items-center sm:justify-between">
            <Flex className="space-y-1.5" direction="col">
              <Flex className="text-[11px] font-semibold tracking-wider text-[#71717A] uppercase">
                Calculated Self-Score Preview (70% KRA · 30% Comp)
              </Flex>
              <Flex direction="row" align="center" wrap="wrap" gap="3">
                <span className="whitespace-nowrap font-mono text-3xl font-bold text-[#09090B] tabular-nums">
                  {weightedScore} / 5.00
                </span>
                <Badge tone={BadgeTone.Slate}>
                  {kras.length}/{kras.length} KRAs · {comps.length}/{comps.length} Competencies
                </Badge>
              </Flex>
            </Flex>

            {!isSubmitted && !isPreviewMode && (
              <Button
                variant="secondary"
                disabled={saveMutation.isPending || kras.some((kra) => !kra.summary.trim())}
                onClick={handleSaveSelfReviewDraft}
                className="w-full sm:w-auto"
              >
                <Save className="h-4 w-4" />
                <span>{saveMutation.isPending ? 'Saving…' : 'Save Draft'}</span>
              </Button>
            )}
            <Button
              disabled={isSubmitted || submitMutation.isPending}
              onClick={handleOpenSubmitSelfModal}
              className="w-full sm:w-auto"
            >
              {isSubmitted ? <CheckCircle2 className="h-4 w-4" /> : <Send className="h-4 w-4" />}
              <span>{isSubmitted ? 'Self-Review Submitted' : 'Submit Self-Review'}</span>
            </Button>
          </Flex>
        </CardContent>
      </Card>

      {saveError && (
        <AlertBanner tone="error" className="text-xs font-semibold">
          {saveError}
        </AlertBanner>
      )}

      <Grid cols="1" gap="6" className="lg:grid-cols-12">
        {/* KRA Self-Rating Cards */}
        <Flex className="space-y-4 lg:col-span-8" direction="col">
          {kras.map((kra) => (
            <KraSelfRatingCard
              key={kra.id}
              kra={kra}
              isSubmitted={isSubmitted}
              isPreviewMode={isPreviewMode}
              onUpdateKra={handleUpdateKraDraft}
            />
          ))}
        </Flex>

        {/* Competency Summary Card */}
        <Flex className="lg:col-span-4">
          <Card className="lg:sticky lg:top-20">
            <CardHeader>
              <Flex direction="row" align="center" justify="between" wrap="wrap" gap="2">
                <CardTitle>Competency Summary</CardTitle>
                <Badge tone={BadgeTone.Cobalt}>{compAvg} / 5.00 avg</Badge>
              </Flex>
              <CardDescription>
                {comps.length} of {comps.length} Core Competencies Assessed
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {comps.map((comp) => (
                <CompetencySelfCard
                  key={comp.id}
                  comp={comp}
                  isSubmitted={isSubmitted}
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
        title="Submit Self-Review for L1 Manager Evaluation?"
        description="Once submitted, your L1 manager will review your ratings and comments before routing to L2 skip-level sign-off."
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
    </Flex>
  );
}
