import { formatStatus } from '@/lib/utils';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { useCycleClosed } from '@/context/useCycleClosed';
import { PageShell } from '@/components/ui/Shell';
import { Label, Textarea } from '@/components/ui/Form';
import { Select } from '@/components/ui/Select';
import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Flex,
  Grid,
  LoadingSkeleton,
  PageHeader,
} from '@/components/ui';
import type { AppraisalReviewDto, CompetencyItemDto, KraDto } from '@/types/api';

const RATING_CHOICES = [1, 2, 3, 4, 5] as const;

export function ManagerReviewsPage() {
  return <LiveManagerReviewsPage />;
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
          <Flex direction="col" className="pp-review-panel">
            <Flex direction="row" className="pp-heading-xs">
              Employee self · {selfRating?.score ?? '—'} / 5
            </Flex>
            <p className="pp-review-text">
              {selfRating?.achievementSummary || 'No self-appraisal submitted.'}
            </p>
          </Flex>
          {reviewLevel === ReviewLevel.L2 && (
            <Card direction="col" className="p-4">
              <Flex direction="row" className="pp-heading-xs">
                L1 Manager rating · {l1KraRating?.score ?? '—'} / 5
              </Flex>
              <p className="pp-top-meta">
                {l1KraRating ? 'Verified by direct L1 manager.' : 'Awaiting L1 rating.'}
              </p>
            </Card>
          )}
          <Label className="pp-stack">
            Your {reviewLevel} rating
            <Select
              value={score ? String(score) : ''}
              placeholder="Select rating"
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
          <Flex className="pp-muted-xs">{item.behavioralAnchors}</Flex>
          {reviewLevel === ReviewLevel.L2 && l1Comp && (
            <Flex direction="row" className="pp-review-success">
              L1 rating: {l1Comp.score} / 5
            </Flex>
          )}
        </Flex>
        <Select
          value={score ? String(score) : ''}
          placeholder="Select rating"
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
  const cycleClosed = useCycleClosed();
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
  // Admin has no reporting line to the employee, so the review's stage decides which level they act at.
  const isAwaitingOrPastL2 =
    reviewQuery.data?.status === AppraisalReviewStatus.L1Submitted ||
    reviewQuery.data?.status === AppraisalReviewStatus.L2Submitted;
  const reviewLevel =
    currentUser?.role === UserRole.Admin && isAwaitingOrPastL2
      ? ReviewLevel.L2
      : getManagerReviewLevel(selectedEmployee?.relationship);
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
          score: kraScores[kra.id ?? ''] ?? 0,
          comment: null,
        })),
        competencyRatings: frameworksQuery.data
          .flatMap((framework) => framework.items)
          .map((item) => ({
            competencyItemId: item.id,
            score: competencyScores[item.id] ?? 0,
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

  const awaitingThisReview =
    reviewLevel === ReviewLevel.L1
      ? reviewQuery.data?.status === AppraisalReviewStatus.SelfSubmitted
      : reviewQuery.data?.status === AppraisalReviewStatus.L1Submitted;
  const ready = !cycleClosed && awaitingThisReview;
  const canSubmit =
    (currentUser?.role === UserRole.Manager || currentUser?.role === UserRole.Admin) &&
    ready &&
    goalsQuery.data?.kras.length &&
    frameworksQuery.data;
  const reviewStatus = reviewQuery.data?.status;
  const alreadySubmitted =
    reviewStatus === AppraisalReviewStatus.Calibrated ||
    reviewStatus === AppraisalReviewStatus.L2Submitted ||
    (reviewStatus === AppraisalReviewStatus.L1Submitted && reviewLevel === ReviewLevel.L1);
  // Nothing to rate until the employee has submitted their own review.
  const notStartedByEmployee =
    reviewStatus === AppraisalReviewStatus.NotStarted || reviewStatus === AppraisalReviewStatus.SelfDraft;
  const statusBanner = (() => {
    if (ready || cycleClosed) return null;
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
  const allRated =
    (goalsQuery.data?.kras ?? []).every((kra) => kraScores[kra.id ?? '']) &&
    allCompItems.every((item) => competencyScores[item.id]);
  const livePreviewScore =
    ready && allRated && goalsQuery.data?.kras.length && allCompItems.length
      ? computeCompositeScore(liveKraAvg, liveCompAvg, kraPct, compPct)
      : null;

  return (
    <PageShell data-testid="manager-reviews-page">
      <PageHeader
        title="Manager Reviews (L1 & L2)"
        subtitle={`Direct manager first, then skip-level · ${activeCycle?.fiscalYear ?? ''}`}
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
                  <Flex className="pp-caption-strong">Employee</Flex>
                  <Flex className="font-semibold">{selectedEmployee.fullName}</Flex>
                  <Badge tone={BadgeTone.Slate} className="self-start">
                    {formatStatus(reviewQuery.data.status)}
                  </Badge>
                </Flex>
                <Flex direction="col">
                  <Flex className="pp-caption-strong">Review Stage</Flex>
                  <Flex className="font-semibold">
                    {reviewStatus === AppraisalReviewStatus.Calibrated
                      ? 'Completed'
                      : `${reviewLevel} Manager`}
                  </Flex>
                  <Flex className="pp-muted-xs">{selectedEmployee.relationship}</Flex>
                </Flex>
                <Flex direction="col">
                  <Flex className="pp-caption-strong">
                    {livePreviewScore !== null ? 'Live Composite Preview' : 'Composite Score'}
                  </Flex>
                  <Flex className="pp-review-score">
                    {formatScore(livePreviewScore ?? reviewQuery.data.compositeScore)} / 5
                  </Flex>
                </Flex>
              </Grid>
            </CardContent>
          </Card>

          {statusBanner && <AlertBanner tone={statusBanner.tone}>{statusBanner.text}</AlertBanner>}

          {!notStartedByEmployee &&
            goalsQuery.data.kras.map((kra) => (
              <ManagerKraRatingCard
                key={`${selectedEmployeeId}:${reviewLevel}:${kra.id}`}
                kra={kra}
                review={reviewQuery.data}
                reviewLevel={reviewLevel}
                score={kraScores[kra.id ?? ''] ?? 0}
                ready={Boolean(ready)}
                onSelectScore={handleSelectManagerKraScore}
              />
            ))}

          {!notStartedByEmployee &&
            allCompItems.map((item) => (
              <ManagerCompetencyRatingCard
                key={`${selectedEmployeeId}:${reviewLevel}:${item.id}`}
                item={item}
                review={reviewQuery.data}
                reviewLevel={reviewLevel}
                score={competencyScores[item.id] ?? 0}
                ready={Boolean(ready)}
                onSelectScore={handleSelectManagerCompScore}
              />
            ))}

          {reviewLevel === ReviewLevel.L2 &&
            (reviewQuery.data.l1Strengths || reviewQuery.data.l1GrowthAreas) && (
              <Card className="p-4">
                <CardContent>
                  <Grid cols="1-md-2" gap="3">
                    <Flex direction="col" className="pp-review-box">
                      <Flex className="pp-subheading">L1 Strengths Summary</Flex>
                      <p className="pp-review-answer">{reviewQuery.data.l1Strengths || '—'}</p>
                    </Flex>
                    <Flex direction="col" className="pp-review-box">
                      <Flex className="pp-subheading">L1 Growth Areas Summary</Flex>
                      <p className="pp-review-answer">{reviewQuery.data.l1GrowthAreas || '—'}</p>
                    </Flex>
                  </Grid>
                </CardContent>
              </Card>
            )}

          {!notStartedByEmployee && (
            <Card className="p-4">
              <CardContent className="gap-3">
                <Label className="pp-stack">
                  Strengths
                  <Textarea
                    disabled={!ready}
                    value={strengths}
                    onChange={handleStrengthsTextChange}
                    rows={3}
                  />
                </Label>
                <Label className="pp-stack">
                  Growth areas
                  <Textarea
                    disabled={!ready}
                    value={growthAreas}
                    onChange={handleGrowthAreasTextChange}
                    rows={3}
                  />
                </Label>
                {reviewLevel === ReviewLevel.L2 && (
                  <Label className="pp-stack">
                    Private L2 note *{' '}
                    <span className="pp-review-tag">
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
                    <Flex key={note.id} className="pp-review-callout">
                      {note.note}
                    </Flex>
                  ))}
                {actionError && (
                  <AlertBanner tone="error" className="text-sm">
                    {actionError}
                  </AlertBanner>
                )}
                {ready && !allRated && <p className="pp-hint-xs">Rate every KRA and competency to submit.</p>}
                {!cycleClosed && !alreadySubmitted && (
                  <Flex justify="end">
                    <ConfirmButton
                      disabled={
                        !canSubmit ||
                        !allRated ||
                        submitMutation.isPending ||
                        (reviewLevel === ReviewLevel.L2 && !privateNote.trim())
                      }
                      question="Submit this review?"
                      detail="You cannot change the ratings or comments after submitting."
                      onConfirm={handleSubmitManagerReview}
                    >
                      {submitMutation.isPending ? 'Submitting…' : `Submit ${reviewLevel} Review`}
                    </ConfirmButton>
                  </Flex>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </PageShell>
  );
}
