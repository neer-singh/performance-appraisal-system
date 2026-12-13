import { PageShell } from '@/components/ui/Shell';
import { Label, Textarea } from '@/components/ui/Form';
import { Select } from '@/components/ui/Select';
import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, RotateCcw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import {
  computeCompositeScore,
  computeWeightedKraAverage,
  getManagerReviewLevel,
} from '@/lib/appraisalUtils';
import { formatScore, getErrorMessage } from '@/lib/utils';
import { AppraisalReviewStatus, BadgeTone, ReviewLevel, UserRole } from '@/types/enums';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Flex,
  Grid,
  LoadingSkeleton,
  PageHeader,
  SegmentedTabs,
} from '@/components/ui';
import type { AppraisalReviewDto, CompetencyItemDto, KraDto } from '@/types/api';

enum ManagerReviewTab {
  All = 'all',
  Kras = 'kras',
  Competencies = 'competencies',
}

interface CompetencyCard {
  id: string;
  title: string;
  rating: number;
  rationale: string;
}

const COMPETENCIES: CompetencyCard[] = [
  {
    id: 'comp-1',
    title: 'System Architecture',
    rating: 5,
    rationale:
      'Designed resilient multi-service eventing boundaries with clean fallback contracts across teams.',
  },
  {
    id: 'comp-2',
    title: 'Reliability & On-Call',
    rating: 4,
    rationale: 'Cut p99 gateway tail latency by >55% and eliminated recurring peak-hour alert storms.',
  },
  {
    id: 'comp-3',
    title: 'Code Quality & Reviews',
    rating: 4,
    rationale: 'Maintained <24h PR review turnaround with thorough security and failure-mode checks.',
  },
  {
    id: 'comp-4',
    title: 'Mentorship & RFCs',
    rating: 4,
    rationale: 'Published two actionable observability RFCs adopted across Core Platform squads.',
  },
];

const RATING_CHOICES = [1, 2, 3, 4, 5] as const;

export function ManagerReviewsPage() {
  const { isPreviewMode } = useAuth();
  if (!isPreviewMode) return <LiveManagerReviewsPage />;

  return <PreviewManagerReviewsPage />;
}

function PreviewManagerReviewsPage() {
  const { activeCycle } = useAuth();
  const [tab, setTab] = useState<ManagerReviewTab>(ManagerReviewTab.All);
  const [selectedReviewee, setSelectedReviewee] = useState('Aarav Mehta');
  const [l2Score, setL2Score] = useState(4);
  const [l2Rationale, setL2Rationale] = useState(
    'Consistent technical ownership and measurable latency reductions validate L1 recommendation of Exceeds Expectations (4.20).',
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const showKras = tab === ManagerReviewTab.All || tab === ManagerReviewTab.Kras;
  const showComps = tab === ManagerReviewTab.All || tab === ManagerReviewTab.Competencies;

  const handleSelectPreviewReviewee = (value: string) => {
    setSelectedReviewee(value);
  };

  const handleSelectPreviewReviewTab = (nextTab: ManagerReviewTab) => {
    setTab(nextTab);
  };

  const handleSelectPreviewL2Score = (value: string) => {
    setL2Score(Number(value));
  };

  const handlePreviewL2CommentaryChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setL2Rationale(event.target.value);
  };

  const handleSavePreviewReviewDraft = () => {
    setStatusMessage('L2 review draft saved locally.');
  };

  const handleReturnPreviewReviewToL1 = () => {
    setStatusMessage('Review returned to L1 Manager Kavita Rao for recalibration.');
  };

  const handleConfirmPreviewL2Review = () => {
    setStatusMessage(`L2 Skip-Level review confirmed at ${l2Score}/5 for ${selectedReviewee}.`);
  };

  return (
    <PageShell data-testid="manager-reviews-page">
      <PageHeader
        title="Manager Reviews (L1 & L2)"
        subtitle={`Reviewing: ${selectedReviewee} · ${activeCycle?.fiscalYear ?? 'FY 2026-27'}`}
        actions={
          <Select
            value={selectedReviewee}
            onValueChange={handleSelectPreviewReviewee}
            aria-label="Select employee review"
            data-testid="preview-reviewee-select"
            size="sm"
            className="w-auto"
            options={[
              { value: 'Aarav Mehta', label: 'Aarav Mehta · Sr. Backend Eng' },
              { value: 'Priya Nair', label: 'Priya Nair · Senior SWE' },
              { value: 'Kavita Rao', label: 'Kavita Rao · Eng. Manager' },
            ]}
          />
        }
      />

      {/* Dual-Stage Review Status Banner Card */}
      <Card>
        <CardContent>
          <Grid cols="1-md-3" gap="4">
            <Flex
              direction="col"
              align="start"
              gap="1.5"
              className="rounded-xl border border-border bg-muted/60 p-4"
            >
              <span className="text-[11px] font-semibold tracking-wider text-subtle-foreground uppercase">
                Employee
              </span>
              <span className="text-sm font-bold text-foreground">{selectedReviewee}</span>
              <span className="text-xs text-muted-foreground">Platform Engineering</span>
              <Badge tone={BadgeTone.Slate}>Self Score: 4.15 / 5.00</Badge>
            </Flex>

            <Flex
              direction="col"
              align="start"
              gap="1.5"
              className="rounded-xl border border-border bg-muted/60 p-4"
            >
              <span className="text-[11px] font-semibold tracking-wider text-subtle-foreground uppercase">
                L1 Direct Manager
              </span>
              <span className="text-sm font-bold text-foreground">Kavita Rao</span>
              <span className="text-xs text-muted-foreground">Eng. Manager · Core Platform</span>
              <Badge tone={BadgeTone.Emerald}>Approved 12 May 2026 · 4.20</Badge>
            </Flex>

            <Flex
              direction="col"
              align="start"
              gap="1.5"
              className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4"
            >
              <span className="text-[11px] font-semibold tracking-wider text-secondary uppercase">
                L2 Skip-Level
              </span>
              <span className="text-sm font-bold text-foreground">Niraj Singh</span>
              <span className="text-xs text-muted-foreground">Engineering Director · Platform</span>
              <Badge tone={BadgeTone.Cobalt}>
                {statusMessage ? 'L2 Review Confirmed' : 'Pending L2 Sign-Off'}
              </Badge>
            </Flex>
          </Grid>
        </CardContent>
      </Card>

      <SegmentedTabs
        value={tab}
        onChange={handleSelectPreviewReviewTab}
        options={[
          { id: ManagerReviewTab.All, label: 'All Sections' },
          { id: ManagerReviewTab.Kras, label: 'KRA Ratings' },
          { id: ManagerReviewTab.Competencies, label: 'Competencies (4)' },
        ]}
      />

      {showKras && (
        <Card>
          <CardHeader>
            <Flex direction="row" align="center" justify="between" wrap="wrap" gap="2">
              <Flex direction="col">
                <span className="font-mono text-[11px] font-semibold text-primary">KRA 01 · WEIGHT 40%</span>
                <CardTitle>Platform Reliability &amp; API Latency</CardTitle>
              </Flex>
              <Badge tone={BadgeTone.Cobalt}>Side-by-Side Comparison</Badge>
            </Flex>
          </CardHeader>
          <CardContent>
            <Grid cols="1" gap="4" className="lg:grid-cols-3">
              <Flex direction="col" className="rounded-xl border border-border bg-muted p-4">
                <Flex direction="row" align="center" justify="between">
                  <span className="text-xs font-bold text-foreground">Employee Self</span>
                  <Badge tone={BadgeTone.Slate}>4 / 5</Badge>
                </Flex>
                <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                  Reduced p99 gateway latency from 420ms to 185ms via Redis caching and maintained 99.98%
                  uptime.
                </p>
              </Flex>

              <Flex direction="col" className="rounded-xl border border-border bg-white p-4">
                <Flex direction="row" align="center" justify="between">
                  <span className="text-xs font-bold text-foreground">L1 Review (Kavita Rao)</span>
                  <Badge tone={BadgeTone.Emerald}>4 / 5</Badge>
                </Flex>
                <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                  Verified telemetry metrics; eliminated peak-load PagerDuty alerts across core auth
                  endpoints.
                </p>
              </Flex>

              <Flex direction="col" className="rounded-xl border-2 border-secondary bg-indigo-50/20 p-4">
                <Flex direction="row" align="center" justify="between" gap="2">
                  <span className="text-xs font-bold text-secondary">L2 Skip-Level (Niraj Singh)</span>
                  <Select
                    value={String(l2Score)}
                    onValueChange={handleSelectPreviewL2Score}
                    aria-label="L2 rating"
                    data-testid="preview-l2-score-select"
                    size="sm"
                    className="w-auto"
                    options={[...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} / 5` }))]}
                  />
                </Flex>
                <Textarea
                  aria-label="L2 skip-level commentary"
                  rows={3}
                  value={l2Rationale}
                  onChange={handlePreviewL2CommentaryChange}
                  className="leading-relaxed"
                />
                <Flex className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-secondary">
                  <Lock className="h-3 w-3" /> Private L2 note hidden from employee
                </Flex>
              </Flex>
            </Grid>
          </CardContent>
        </Card>
      )}

      {showComps && (
        <Flex className="gap-3" direction="col">
          <Flex direction="col">
            <h2 className="font-display text-lg font-bold text-foreground">
              Core Competency Behavioral Rubric
            </h2>
            <p className="text-xs text-muted-foreground">
              4 competencies weighted at 30% of final composite rating.
            </p>
          </Flex>
          <Grid cols="1-md-2" gap="4">
            {COMPETENCIES.map((c) => (
              <Card key={c.id} className="p-4">
                <Flex direction="row" align="center" justify="between" gap="2">
                  <span className="text-sm font-bold text-foreground">{c.title}</span>
                  <Badge tone={c.rating >= 5 ? BadgeTone.Crimson : BadgeTone.Cobalt}>{c.rating} / 5</Badge>
                </Flex>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{c.rationale}</p>
              </Card>
            ))}
          </Grid>
        </Flex>
      )}

      {statusMessage && (
        <AlertBanner tone="success" className="text-xs font-semibold">
          {statusMessage}
        </AlertBanner>
      )}

      {/* Action Footer */}
      <Card className="p-4">
        <Flex direction="row" align="center" justify="between" wrap="wrap" gap="3">
          <Button variant="secondary" onClick={handleSavePreviewReviewDraft}>
            Save Draft
          </Button>
          <Flex direction="row" align="center" wrap="wrap" gap="2">
            <Button variant="amber" onClick={handleReturnPreviewReviewToL1}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Return to L1</span>
            </Button>
            <Button onClick={handleConfirmPreviewL2Review}>
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Confirm L2 Review</span>
            </Button>
          </Flex>
        </Flex>
      </Card>
    </PageShell>
  );
}

function ManagerKraRatingCard({
  kra,
  review,
  reviewLevel,
  score,
  ready,
  onSelectScore,
}: {
  kra: KraDto;
  review: AppraisalReviewDto;
  reviewLevel: ReviewLevel.L1 | ReviewLevel.L2;
  score: number;
  ready: boolean;
  onSelectScore: (kraId: string, nextScore: number) => void;
}) {
  const selfRating = review.selfRatings.find((rating) => rating.kraId === kra.id);
  const l1KraRating = review.managerKraRatings.find(
    (rating) => rating.kraId === kra.id && rating.level === ReviewLevel.L1,
  );

  const handleManagerKraScoreChange = (value: string) => {
    onSelectScore(kra.id ?? '', Number(value));
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {kra.title} · {kra.weightage}%
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Grid cols="1-md-2" gap="4" className={reviewLevel === ReviewLevel.L2 ? 'md:grid-cols-3' : undefined}>
          <Flex direction="col" className="rounded-xl bg-zinc-50 p-4">
            <Flex direction="row" className="text-xs font-semibold">
              Employee self · {selfRating?.score ?? '—'} / 5
            </Flex>
            <p className="mt-2 text-sm text-zinc-600">
              {selfRating?.achievementSummary || 'No self-appraisal submitted.'}
            </p>
          </Flex>
          {reviewLevel === ReviewLevel.L2 && (
            <Flex direction="col" className="rounded-xl border border-zinc-200 bg-white p-4">
              <Flex direction="row" className="text-xs font-semibold">
                L1 Manager rating · {l1KraRating?.score ?? '—'} / 5
              </Flex>
              <p className="mt-2 text-xs text-zinc-500">
                {l1KraRating ? 'Verified by direct L1 manager.' : 'Awaiting L1 rating.'}
              </p>
            </Flex>
          )}
          <Label className="flex flex-col gap-1.5">
            Your {reviewLevel} rating
            <Select
              value={String(score)}
              onValueChange={handleManagerKraScoreChange}
              aria-label={`${reviewLevel} rating for ${kra.title}`}
              disabled={!ready}
              data-testid="manager-kra-score-change-select"
              options={[
                ...RATING_CHOICES.map((choice) => ({ value: String(choice), label: `${choice} / 5` })),
              ]}
            />
          </Label>
        </Grid>
      </CardContent>
    </Card>
  );
}

function ManagerCompetencyRatingCard({
  item,
  review,
  reviewLevel,
  score,
  ready,
  onSelectScore,
}: {
  item: CompetencyItemDto;
  review: AppraisalReviewDto;
  reviewLevel: ReviewLevel.L1 | ReviewLevel.L2;
  score: number;
  ready: boolean;
  onSelectScore: (itemId: string, nextScore: number) => void;
}) {
  const l1Comp = review.competencyRatings.find(
    (r) => r.competencyItemId === item.id && r.level === ReviewLevel.L1,
  );

  const handleManagerCompScoreChange = (value: string) => {
    onSelectScore(item.id, Number(value));
  };

  return (
    <Card className="p-4">
      <Flex direction="row" align="center" justify="between" wrap="wrap" gap="3">
        <Flex direction="col">
          <Flex className="font-semibold">{item.name}</Flex>
          <Flex className="text-xs text-zinc-500">{item.behavioralAnchors}</Flex>
          {reviewLevel === ReviewLevel.L2 && l1Comp && (
            <Flex direction="row" className="mt-1 text-xs font-medium text-emerald-700">
              L1 rating: {l1Comp.score} / 5
            </Flex>
          )}
        </Flex>
        <Select
          value={String(score)}
          onValueChange={handleManagerCompScoreChange}
          aria-label={`${reviewLevel} competency rating for ${item.name}`}
          disabled={!ready}
          data-testid="manager-comp-score-change-select"
          className="w-auto"
          options={[...RATING_CHOICES.map((choice) => ({ value: String(choice), label: `${choice} / 5` }))]}
        />
      </Flex>
    </Card>
  );
}

function LiveManagerReviewsPage() {
  const { activeCycle, currentUser, selectedUserId } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, selectedUserId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId),
  });
  const [selectedEmployeeIdInput, setSelectedEmployeeIdInput] = useState('');
  const selectedEmployeeId =
    selectedEmployeeIdInput ||
    (teamQuery.data?.find((person) => person.status !== 'NotStarted')?.employeeId ??
      teamQuery.data?.[0]?.employeeId ??
      '');
  const selectedEmployee = teamQuery.data?.find((person) => person.employeeId === selectedEmployeeId);
  const reviewLevel = getManagerReviewLevel(selectedEmployee?.relationship);
  const goalsQuery = useQuery({
    queryKey: ['employee-goals', cycleId, selectedEmployeeId, selectedUserId],
    queryFn: () => api.getEmployeeGoals(cycleId, selectedEmployeeId),
    enabled: Boolean(cycleId && selectedEmployeeId),
  });
  const reviewQuery = useQuery({
    queryKey: ['appraisal-review', cycleId, selectedEmployeeId, selectedUserId],
    queryFn: () => api.getEmployeeAppraisalReview(cycleId, selectedEmployeeId),
    enabled: Boolean(cycleId && selectedEmployeeId),
  });
  const frameworksQuery = useQuery({
    queryKey: ['competency-frameworks', selectedEmployee?.role, selectedUserId],
    queryFn: () => api.getCompetencyFrameworks(undefined, selectedEmployee?.role),
    enabled: Boolean(selectedEmployee),
  });
  const privateNotesQuery = useQuery({
    queryKey: ['l2-private-notes', cycleId, selectedEmployeeId, selectedUserId],
    queryFn: () => api.getL2PrivateNotes(cycleId, selectedEmployeeId),
    enabled: Boolean(cycleId && selectedEmployeeId && reviewLevel === ReviewLevel.L2),
    retry: false,
  });

  const draftKey = `${selectedEmployeeId}:${reviewLevel}:${reviewQuery.dataUpdatedAt}`;
  const [kraScoreDrafts, setKraScoreDrafts] = useState<Record<string, Record<string, number>>>({});
  const [competencyScoreDrafts, setCompetencyScoreDrafts] = useState<Record<string, Record<string, number>>>(
    {},
  );
  const [privateNotesByEmp, setPrivateNotesByEmp] = useState<Record<string, string>>({});
  const [strengthsDrafts, setStrengthsDrafts] = useState<Record<string, string>>({});
  const [growthAreasDrafts, setGrowthAreasDrafts] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const serverKraScores = useMemo(
    () =>
      Object.fromEntries(
        (reviewQuery.data?.managerKraRatings ?? [])
          .filter((rating) => rating.level === reviewLevel)
          .map((rating) => [rating.kraId, rating.score]),
      ),
    [reviewLevel, reviewQuery.data?.managerKraRatings],
  );
  const serverCompetencyScores = useMemo(
    () =>
      Object.fromEntries(
        (reviewQuery.data?.competencyRatings ?? [])
          .filter((rating) => rating.level === reviewLevel)
          .map((rating) => [rating.competencyItemId, rating.score]),
      ),
    [reviewLevel, reviewQuery.data?.competencyRatings],
  );
  const kraScores = kraScoreDrafts[draftKey] ?? serverKraScores;
  const competencyScores = competencyScoreDrafts[draftKey] ?? serverCompetencyScores;
  const privateNote = privateNotesByEmp[selectedEmployeeId] ?? '';
  const strengths =
    strengthsDrafts[draftKey] ??
    (reviewLevel === ReviewLevel.L1
      ? (reviewQuery.data?.l1Strengths ?? '')
      : (reviewQuery.data?.l2Strengths ?? ''));
  const growthAreas =
    growthAreasDrafts[draftKey] ??
    (reviewLevel === ReviewLevel.L1
      ? (reviewQuery.data?.l1GrowthAreas ?? '')
      : (reviewQuery.data?.l2GrowthAreas ?? ''));

  const submitMutation = useMutation({
    mutationFn: () => {
      if (!goalsQuery.data || !frameworksQuery.data) throw new Error('Review data is not ready.');
      const request = {
        kraRatings: goalsQuery.data.kras.map((kra) => ({
          kraId: kra.id ?? '',
          score: kraScores[kra.id ?? ''] ?? 3,
          comment: null,
        })),
        competencyRatings: frameworksQuery.data
          .flatMap((framework) => framework.items)
          .map((item) => ({
            competencyItemId: item.id,
            score: competencyScores[item.id] ?? 3,
            comment: null,
          })),
        strengths,
        growthAreas,
        privateNote: reviewLevel === ReviewLevel.L2 ? privateNote : null,
      };
      return reviewLevel === ReviewLevel.L1
        ? api.submitL1Review(cycleId, selectedEmployeeId, request)
        : api.submitL2Review(cycleId, selectedEmployeeId, request);
    },
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['appraisal-review', cycleId, selectedEmployeeId] });
      await queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
    },
    onError: (error) => setActionError(getErrorMessage(error, 'Unable to submit review.')),
  });

  const handleSelectEmployeeForReview = (value: string) => {
    setSelectedEmployeeIdInput(value);
  };

  const handleSelectManagerKraScore = (kraId: string, score: number) => {
    setKraScoreDrafts((prev) => ({
      ...prev,
      [draftKey]: { ...(prev[draftKey] ?? serverKraScores), [kraId]: score },
    }));
  };

  const handleSelectManagerCompScore = (itemId: string, score: number) => {
    setCompetencyScoreDrafts((prev) => ({
      ...prev,
      [draftKey]: { ...(prev[draftKey] ?? serverCompetencyScores), [itemId]: score },
    }));
  };

  const handleStrengthsTextChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setStrengthsDrafts((prev) => ({ ...prev, [draftKey]: event.target.value }));
  };

  const handleGrowthAreasTextChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setGrowthAreasDrafts((prev) => ({ ...prev, [draftKey]: event.target.value }));
  };

  const handlePrivateL2NoteChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setPrivateNotesByEmp((prev) => ({ ...prev, [selectedEmployeeId]: event.target.value }));
  };

  const handleSubmitManagerReview = () => {
    submitMutation.mutate();
  };

  if (teamQuery.isLoading) return <LoadingSkeleton />;
  if (teamQuery.isError) {
    return <AlertBanner tone="error">Unable to load reporting-tree reviews.</AlertBanner>;
  }
  if (!teamQuery.data?.length) {
    return <AlertBanner>No employees are assigned to your review scope.</AlertBanner>;
  }

  const ready =
    reviewLevel === ReviewLevel.L1
      ? reviewQuery.data?.status === AppraisalReviewStatus.SelfSubmitted
      : reviewQuery.data?.status === AppraisalReviewStatus.L1Submitted;
  const canSubmit =
    currentUser?.role === UserRole.Manager && ready && goalsQuery.data?.kras.length && frameworksQuery.data;
  const reviewStatus = reviewQuery.data?.status;
  const statusBanner = (() => {
    if (ready) return null;
    if (reviewStatus === AppraisalReviewStatus.L1Submitted && reviewLevel === ReviewLevel.L1) {
      return {
        tone: 'success' as const,
        text: 'L1 review submitted. Waiting for L2 skip-level manager sign-off.',
      };
    }
    if (reviewStatus === AppraisalReviewStatus.L2Submitted) {
      return {
        tone: 'success' as const,
        text: 'L1 & L2 reviews submitted. Ready for HR/Manager calibration.',
      };
    }
    if (reviewStatus === AppraisalReviewStatus.Calibrated) {
      return { tone: 'success' as const, text: 'Appraisal review calibrated and finalized.' };
    }
    return {
      tone: 'warning' as const,
      text:
        reviewLevel === ReviewLevel.L1
          ? 'The employee must submit their self-review before L1 can review.'
          : 'L1 must submit their review before L2 can review.',
    };
  })();

  const allCompItems = frameworksQuery.data?.flatMap((framework) => framework.items) ?? [];
  const liveKraAvg = computeWeightedKraAverage(
    (goalsQuery.data?.kras ?? []).map((kra) => ({
      score: kraScores[kra.id ?? ''] ?? 3,
      weightage: kra.weightage,
    })),
  );
  const liveCompAvg =
    allCompItems.length > 0
      ? allCompItems.reduce((sum, item) => sum + (competencyScores[item.id] ?? 3), 0) / allCompItems.length
      : 0;
  const kraPct = reviewQuery.data?.kraWeightPercent ?? 70;
  const compPct = reviewQuery.data?.competencyWeightPercent ?? 30;
  const livePreviewScore =
    ready && goalsQuery.data?.kras.length && allCompItems.length
      ? computeCompositeScore(liveKraAvg, liveCompAvg, kraPct, compPct)
      : null;

  return (
    <PageShell data-testid="manager-reviews-page">
      <PageHeader
        title="Manager Reviews (L1 & L2)"
        subtitle={`Persisted sequential reviews · ${activeCycle?.fiscalYear ?? ''}`}
        actions={
          <Select
            value={selectedEmployeeId}
            onValueChange={handleSelectEmployeeForReview}
            aria-label="Select employee review"
            data-testid="employee-for-review-select"
            size="sm"
            className="w-auto"
            options={[
              ...teamQuery.data.map((person) => ({
                value: person.employeeId,
                label: `${person.fullName} · ${person.relationship}`,
              })),
            ]}
          />
        }
      />

      {(goalsQuery.isLoading || reviewQuery.isLoading || frameworksQuery.isLoading) && (
        <LoadingSkeleton className="h-40" />
      )}
      {(goalsQuery.isError || reviewQuery.isError || frameworksQuery.isError) && (
        <AlertBanner tone="error">Could not load the employee&apos;s goal and review data.</AlertBanner>
      )}

      {selectedEmployee && reviewQuery.data && goalsQuery.data && frameworksQuery.data && (
        <>
          <Card>
            <CardContent>
              <Grid cols="1-md-3" gap="4">
                <Flex direction="col">
                  <Flex className="text-xs font-semibold text-zinc-500">Employee</Flex>
                  <Flex className="font-semibold">{selectedEmployee.fullName}</Flex>
                  <Badge tone={BadgeTone.Slate}>{reviewQuery.data.status}</Badge>
                </Flex>
                <Flex direction="col">
                  <Flex className="text-xs font-semibold text-zinc-500">Review Stage</Flex>
                  <Flex className="font-semibold">{reviewLevel} Manager</Flex>
                  <Flex className="text-xs text-zinc-500">{selectedEmployee.relationship}</Flex>
                </Flex>
                <Flex direction="col">
                  <Flex className="text-xs font-semibold text-zinc-500">
                    {livePreviewScore !== null ? 'Live Composite Preview' : 'Composite Score'}
                  </Flex>
                  <Flex className="font-mono text-xl font-bold">
                    {formatScore(livePreviewScore ?? reviewQuery.data.compositeScore)} / 5
                  </Flex>
                </Flex>
              </Grid>
            </CardContent>
          </Card>

          {statusBanner && <AlertBanner tone={statusBanner.tone}>{statusBanner.text}</AlertBanner>}

          {goalsQuery.data.kras.map((kra) => (
            <ManagerKraRatingCard
              key={kra.id}
              kra={kra}
              review={reviewQuery.data}
              reviewLevel={reviewLevel}
              score={kraScores[kra.id ?? ''] ?? 3}
              ready={Boolean(ready)}
              onSelectScore={handleSelectManagerKraScore}
            />
          ))}

          {allCompItems.map((item) => (
            <ManagerCompetencyRatingCard
              key={item.id}
              item={item}
              review={reviewQuery.data}
              reviewLevel={reviewLevel}
              score={competencyScores[item.id] ?? 3}
              ready={Boolean(ready)}
              onSelectScore={handleSelectManagerCompScore}
            />
          ))}

          {reviewLevel === ReviewLevel.L2 &&
            (reviewQuery.data.l1Strengths || reviewQuery.data.l1GrowthAreas) && (
              <Card className="p-4">
                <CardContent>
                  <Grid cols="1-md-2" gap="3">
                    <Flex direction="col" className="rounded-xl bg-zinc-50 p-3">
                      <Flex className="text-xs font-semibold text-zinc-600">L1 Strengths Summary</Flex>
                      <p className="mt-1 text-sm text-zinc-800">{reviewQuery.data.l1Strengths || '—'}</p>
                    </Flex>
                    <Flex direction="col" className="rounded-xl bg-zinc-50 p-3">
                      <Flex className="text-xs font-semibold text-zinc-600">L1 Growth Areas Summary</Flex>
                      <p className="mt-1 text-sm text-zinc-800">{reviewQuery.data.l1GrowthAreas || '—'}</p>
                    </Flex>
                  </Grid>
                </CardContent>
              </Card>
            )}

          <Card className="p-4">
            <CardContent className="gap-3">
              <Label className="flex flex-col gap-1.5">
                Strengths
                <Textarea disabled={!ready} value={strengths} onChange={handleStrengthsTextChange} rows={3} />
              </Label>
              <Label className="flex flex-col gap-1.5">
                Growth areas
                <Textarea
                  disabled={!ready}
                  value={growthAreas}
                  onChange={handleGrowthAreasTextChange}
                  rows={3}
                />
              </Label>
              {reviewLevel === ReviewLevel.L2 && (
                <Label className="flex flex-col gap-1.5">
                  Private L2 note *{' '}
                  <span className="font-normal text-indigo-700">
                    (Required to submit L2 review; hidden from employee &amp; L1)
                  </span>
                  <Textarea
                    disabled={!ready}
                    aria-label="L2 private note"
                    value={privateNote}
                    onChange={handlePrivateL2NoteChange}
                    rows={3}
                  />
                </Label>
              )}
              {reviewLevel === ReviewLevel.L2 &&
                privateNotesQuery.data?.map((note) => (
                  <Flex
                    key={note.id}
                    className="rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-xs text-indigo-900"
                  >
                    {note.note}
                  </Flex>
                ))}
              {actionError && (
                <AlertBanner tone="error" className="text-sm">
                  {actionError}
                </AlertBanner>
              )}
              <Flex justify="end">
                <Button
                  disabled={
                    !canSubmit ||
                    submitMutation.isPending ||
                    (reviewLevel === ReviewLevel.L2 && !privateNote.trim())
                  }
                  onClick={handleSubmitManagerReview}
                >
                  {submitMutation.isPending ? 'Submitting…' : `Submit ${reviewLevel} Review`}
                </Button>
              </Flex>
            </CardContent>
          </Card>
        </>
      )}
    </PageShell>
  );
}
