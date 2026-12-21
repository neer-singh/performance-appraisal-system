import { SignOffSection } from '@/pages/review/SignOffSection';
import { StarRating, Stars } from '@/components/ui/StarRating';
import { OVERALL_RATINGS, suggestOverallRating } from '@/lib/reviewForm';
import { usePermissions } from '@/context/usePermissions';
import { Toast } from '@/components/ui/Toast';
import { formatStatus, formatReviewPeriod, formatShortDate } from '@/lib/utils';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { useCycleClosed } from '@/context/useCycleClosed';
import { Label, Textarea } from '@/components/ui/Form';
import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import {
  computeCompositeScore,
  computeWeightedKraAverage,
  getManagerReviewLevel,
} from '@/lib/appraisalUtils';
import { getErrorMessage } from '@/lib/utils';
import { AppraisalReviewStatus, BadgeTone, GoalStatus, ReviewLevel } from '@/types/enums';
import { PeerFeedbackSection } from '@/pages/review/PeerFeedbackSection';
import { ReasonAction } from '@/pages/review/ReasonAction';
import { goalCategoryLabel, goalProgressLabel } from '@/lib/goalOptions';
import {
  AlertBanner,
  Badge,
  Button,
  Flex,
  Grid,
  LoadingSkeleton,
  Section,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import type { AppraisalReviewDto, CompetencyItemDto, KraDto, TeamGoalRowDto } from '@/types/api';

/** Plain-language name for a review level, so screens never show "L1" or "L2". */
const levelLabel = (level: ReviewLevel.L1 | ReviewLevel.L2) =>
  level === ReviewLevel.L1 ? 'Manager' : 'Senior Manager';

function ManagerKraRatingRow({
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

  const handleManagerKraScoreChange = (value: number) => {
    onSelectScore(kra.id ?? '', value);
  };

  return (
    <TableRow>
      <TableCell>
        <Flex direction="col" gap="0">
          <span className="pp-strong">{kra.title}</span>
          {kra.performanceMeasure && (
            <span className="pp-muted-xs">Performance measure: {kra.performanceMeasure}</span>
          )}
        </Flex>
      </TableCell>
      <TableCell>{goalCategoryLabel(kra.category)}</TableCell>
      <TableCell className="pp-nowrap">{goalProgressLabel(kra.status)}</TableCell>
      <TableCell>
        <Flex direction="col" gap="0">
          <Stars value={selfRating?.score} label={`${kra.title} (self)`} />
          <span className="pp-muted-xs">
            {selfRating?.achievementSummary || 'No self-appraisal submitted.'}
          </span>
        </Flex>
      </TableCell>
      {reviewLevel === ReviewLevel.L2 && (
        <TableCell>
          <Stars value={l1KraRating?.score} label={`${kra.title} (manager)`} />
        </TableCell>
      )}
      <TableCell>
        <StarRating
          value={score}
          emptyText="Select rating (required)"
          label={kra.title}
          disabled={!ready}
          handlePickStar={handleManagerKraScoreChange}
        />
      </TableCell>
    </TableRow>
  );
}

function ManagerCompetencyRatingRow({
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
  const ratingAt = (level: ReviewLevel) =>
    review.competencyRatings.find((r) => r.competencyItemId === item.id && r.level === level)?.score;

  const handleManagerCompScoreChange = (value: number) => {
    onSelectScore(item.id, value);
  };

  return (
    <TableRow>
      <TableCell>
        <Flex direction="col" gap="0">
          <span className="pp-strong">{item.name}</span>
          <span className="pp-muted-xs">{item.behavioralAnchors}</span>
        </Flex>
      </TableCell>
      <TableCell>
        <Stars value={ratingAt(ReviewLevel.Self)} label={`${item.name} (self)`} />
      </TableCell>
      {reviewLevel === ReviewLevel.L2 && (
        <TableCell>
          <Stars value={ratingAt(ReviewLevel.L1)} label={`${item.name} (manager)`} />
        </TableCell>
      )}
      <TableCell>
        <StarRating
          value={score}
          emptyText="Select rating (required)"
          label={item.name}
          disabled={!ready}
          handlePickStar={handleManagerCompScoreChange}
        />
      </TableCell>
    </TableRow>
  );
}

/** A goal the employee asked to change; the manager decides here or on Team Alignment. */
function EditRequestNotice({
  cycleId,
  kra,
  onDecided,
}: {
  cycleId: string;
  kra: KraDto;
  onDecided: () => void;
}) {
  const decision = useMutation({
    mutationFn: (approve: boolean) => api.decideGoalChange(cycleId, kra.id ?? '', approve),
    onSuccess: onDecided,
  });
  const handleRejectEdit = () => decision.mutate(false);
  const handleApproveEdit = () => decision.mutate(true);

  return (
    <AlertBanner tone="warning" className="flex-wrap items-center justify-between gap-2">
      <span>
        <strong>Goal edit request</strong> · {kra.title}: “{kra.editRequestReason}”
      </span>
      <Flex direction="row" gap="2">
        <Button size="sm" variant="secondary" disabled={decision.isPending} onClick={handleRejectEdit}>
          Reject
        </Button>
        <Button size="sm" disabled={decision.isPending} onClick={handleApproveEdit}>
          Approve edit
        </Button>
      </Flex>
      {decision.isError && (
        <Toast tone="error">{getErrorMessage(decision.error, 'Decision not saved.')}</Toast>
      )}
    </AlertBanner>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Flex direction="col" gap="1">
      <span className="pp-label-muted">{label}</span>
      <span className="pp-strong">{value || '—'}</span>
    </Flex>
  );
}

/** The manager's side of one person's review: ratings, comments, submit and sign-off. */
export function ManagerReviewEditor({ selectedEmployee }: { selectedEmployee: TeamGoalRowDto }) {
  const { activeCycle, selectedUserId } = useAuth();
  const { can } = usePermissions();
  const cycleClosed = useCycleClosed();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const selectedEmployeeId = selectedEmployee.employeeId;
  const goalsQuery = useQuery({
    queryKey: ['employee-goals', cycleId, selectedEmployeeId, selectedUserId],
    queryFn: () => api.getEmployeeGoals(cycleId, selectedEmployeeId),
    enabled: Boolean(cycleId),
  });
  const reviewQuery = useQuery({
    queryKey: ['appraisal-review', cycleId, selectedEmployeeId, selectedUserId],
    queryFn: () => api.getEmployeeAppraisalReview(cycleId, selectedEmployeeId),
    enabled: Boolean(cycleId),
  });
  // Admin has no reporting line to the employee, so the review's stage decides which level they act at.
  const isAwaitingOrPastL2 =
    reviewQuery.data?.status === AppraisalReviewStatus.L1Submitted ||
    reviewQuery.data?.status === AppraisalReviewStatus.L2Submitted;
  const reviewLevel =
    can('reviews.private') && isAwaitingOrPastL2
      ? ReviewLevel.L2
      : getManagerReviewLevel(selectedEmployee?.relationship);
  const personQuery = useQuery({
    queryKey: ['person', selectedEmployeeId],
    queryFn: () => api.getPerson(selectedEmployeeId),
    enabled: Boolean(selectedEmployeeId),
  });
  const responsibilities = (personQuery.data?.keyResponsibilities ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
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
  const [overallRatingDrafts, setOverallRatingDrafts] = useState<Record<string, string>>({});
  const [overallCommentDrafts, setOverallCommentDrafts] = useState<Record<string, string>>({});
  const [developmentPlanDrafts, setDevelopmentPlanDrafts] = useState<Record<string, string>>({});
  const [goalCommentDrafts, setGoalCommentDrafts] = useState<Record<string, string>>({});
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
    onMutate: () => setActionError(null),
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
        overallRating: overallRating || null,
        overallComments,
        developmentPlan,
        goalComments,
      };
      return reviewLevel === ReviewLevel.L1
        ? api.submitL1Review(cycleId, selectedEmployeeId, request)
        : api.submitL2Review(cycleId, selectedEmployeeId, request);
    },
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['appraisal-review', cycleId, selectedEmployeeId] });
      await queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      await queryClient.invalidateQueries({ queryKey: ['form-review', cycleId, selectedEmployeeId] });
    },
    onError: (error) => setActionError(getErrorMessage(error, 'Unable to submit review.')),
  });

  const handleGoalEditDecided = () => {
    void queryClient.invalidateQueries({ queryKey: ['employee-goals', cycleId, selectedEmployeeId] });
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

  const handleGoalCommentsTextChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setGoalCommentDrafts((prev) => ({ ...prev, [draftKey]: event.target.value }));
  };

  const handleStrengthsTextChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setStrengthsDrafts((prev) => ({ ...prev, [draftKey]: event.target.value }));
  };

  const handleOverallRatingChange = (value: string) => {
    setOverallRatingDrafts((prev) => ({ ...prev, [draftKey]: value }));
  };

  const handleOverallBandPick = (band: number) => {
    handleOverallRatingChange(OVERALL_RATINGS[OVERALL_RATINGS.length - band]);
  };

  const handleOverallCommentsTextChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setOverallCommentDrafts((prev) => ({ ...prev, [draftKey]: event.target.value }));
  };

  const handleDevelopmentPlanTextChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDevelopmentPlanDrafts((prev) => ({ ...prev, [draftKey]: event.target.value }));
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

  const awaitingThisReview =
    reviewLevel === ReviewLevel.L1
      ? reviewQuery.data?.status === AppraisalReviewStatus.SelfSubmitted
      : reviewQuery.data?.status === AppraisalReviewStatus.L1Submitted;
  const ready = !cycleClosed && awaitingThisReview;
  const canSubmit = can('reviews.manage') && ready && goalsQuery.data?.kras.length && frameworksQuery.data;
  const reviewStatus = reviewQuery.data?.status;
  const alreadySubmitted =
    reviewStatus === AppraisalReviewStatus.Calibrated ||
    reviewStatus === AppraisalReviewStatus.L2Submitted ||
    (reviewStatus === AppraisalReviewStatus.L1Submitted && reviewLevel === ReviewLevel.L1);
  // Nothing to rate until the employee has submitted their own review.
  const notStartedByEmployee =
    reviewStatus === AppraisalReviewStatus.NotStarted || reviewStatus === AppraisalReviewStatus.SelfDraft;
  const goalsApproved =
    goalsQuery.data?.status === GoalStatus.Approved || goalsQuery.data?.status === GoalStatus.Locked;
  const canReview = !cycleClosed && can('reviews.manage');
  const canSkipSelf = canReview && reviewLevel === ReviewLevel.L1 && notStartedByEmployee && goalsApproved;
  const canReturnToEmployee =
    canReview &&
    reviewLevel === ReviewLevel.L1 &&
    reviewStatus === AppraisalReviewStatus.SelfSubmitted &&
    !reviewQuery.data?.selfSkippedReason;
  const canReturnToManager =
    canReview && reviewLevel === ReviewLevel.L2 && reviewStatus === AppraisalReviewStatus.L1Submitted;
  const handleSkipSelf = (reason: string) => api.skipSelfAppraisal(cycleId, selectedEmployeeId, reason);
  const handleSendBack = (reason: string) => api.sendBackReview(cycleId, selectedEmployeeId, reason);

  const statusBanner = (() => {
    if (ready || cycleClosed) return null;
    if (reviewStatus === AppraisalReviewStatus.L1Submitted && reviewLevel === ReviewLevel.L1) {
      return {
        tone: 'success' as const,
        text: 'Manager review submitted. Waiting for the senior manager to sign off.',
      };
    }
    if (reviewStatus === AppraisalReviewStatus.L2Submitted) {
      return {
        tone: 'success' as const,
        text: 'Manager & Senior Manager reviews submitted. Ready for calibration.',
      };
    }
    if (reviewStatus === AppraisalReviewStatus.Calibrated) {
      return { tone: 'success' as const, text: 'Appraisal review calibrated and finalized.' };
    }
    return {
      tone: 'warning' as const,
      text:
        reviewLevel === ReviewLevel.L1
          ? 'The employee must submit their self-appraisal before the manager can review.'
          : 'The manager must submit their review before the senior manager can review.',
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

  const suggestedRating = suggestOverallRating(livePreviewScore ?? reviewQuery.data?.compositeScore);
  const overallRating =
    overallRatingDrafts[draftKey] ?? reviewQuery.data?.overallRating ?? suggestedRating ?? '';
  const overallIndex = OVERALL_RATINGS.findIndex((label) => label === overallRating);
  const overallBand = overallIndex < 0 ? 0 : OVERALL_RATINGS.length - overallIndex;
  const overallComments = overallCommentDrafts[draftKey] ?? reviewQuery.data?.overallComments ?? '';
  const developmentPlan = developmentPlanDrafts[draftKey] ?? reviewQuery.data?.developmentPlan ?? '';

  const goalComments = goalCommentDrafts[draftKey] ?? reviewQuery.data?.goalComments ?? '';

  const loaded = reviewQuery.data && goalsQuery.data && frameworksQuery.data;
  const reviewedAt = reviewQuery.data?.l2SubmittedAtUtc ?? reviewQuery.data?.l1SubmittedAtUtc;

  return (
    <>
      {(goalsQuery.isLoading || reviewQuery.isLoading || frameworksQuery.isLoading) && (
        <LoadingSkeleton className="h-40" />
      )}
      {(goalsQuery.isError || reviewQuery.isError || frameworksQuery.isError) && (
        <AlertBanner tone="error">Could not load the employee&apos;s goal and review data.</AlertBanner>
      )}

      {loaded && (
        <>
          {reviewQuery.data.returnReason && (
            <AlertBanner tone="warning">
              <strong>Sent back by {reviewQuery.data.returnedByName}:</strong> {reviewQuery.data.returnReason}
            </AlertBanner>
          )}
          {reviewQuery.data.selfSkippedReason && (
            <AlertBanner tone="info">
              Started without a self-appraisal: {reviewQuery.data.selfSkippedReason}
            </AlertBanner>
          )}
          {canSkipSelf && (
            <ReasonAction
              key={`skip-${selectedEmployeeId}`}
              title={`Review without self-appraisal — ${selectedEmployee.fullName}`}
              placeholder="Why is there no self-appraisal?"
              buttonText="Start review"
              handleSend={handleSkipSelf}
            />
          )}
          {canReturnToEmployee && (
            <ReasonAction
              key={`return-${selectedEmployeeId}`}
              title={`Send back to ${selectedEmployee.fullName}`}
              placeholder="What should the employee change in the self-appraisal?"
              buttonText="Send back to employee"
              handleSend={handleSendBack}
            />
          )}
          {canReturnToManager && (
            <ReasonAction
              key={`return-manager-${selectedEmployeeId}`}
              title="Send back to the manager"
              fieldLabel="Reason to send back"
              placeholder="What should the manager change?"
              buttonText="Send back to manager"
              handleSend={handleSendBack}
            />
          )}
          {!cycleClosed &&
            goalsQuery.data.kras
              .filter((kra) => kra.editRequestStatus === 'Requested')
              .map((kra) => (
                <EditRequestNotice
                  key={kra.id}
                  cycleId={cycleId}
                  kra={kra}
                  onDecided={handleGoalEditDecided}
                />
              ))}

          <Section
            title="Employee Information"
            actions={<Badge tone={BadgeTone.Slate}>{formatStatus(reviewQuery.data.status)}</Badge>}
          >
            <Grid cols="1-sm-3" gap="4">
              <Info
                label="Employee name and ID"
                value={`${selectedEmployee.fullName} · ${selectedEmployee.employeeCode}`}
              />
              <Info label="Job title" value={selectedEmployee.designation} />
              <Info label="Project or team" value={selectedEmployee.departmentName} />
              <Info label="Manager" value={selectedEmployee.l1ManagerName ?? ''} />
              <Info label="Review period" value={activeCycle ? formatReviewPeriod(activeCycle) : ''} />
              <Info
                label="Date of review"
                value={reviewedAt ? formatShortDate(reviewedAt) : 'Not reviewed yet'}
              />
              <Info
                label="Review stage"
                value={
                  reviewStatus === AppraisalReviewStatus.Calibrated ? 'Completed' : levelLabel(reviewLevel)
                }
              />
              <Info
                label={livePreviewScore !== null ? 'Live overall score' : 'Overall score'}
                value={
                  <Stars
                    value={livePreviewScore ?? reviewQuery.data.compositeScore}
                    label="overall score"
                    showValue
                  />
                }
              />
            </Grid>
          </Section>

          {statusBanner && <AlertBanner tone={statusBanner.tone}>{statusBanner.text}</AlertBanner>}

          <PeerFeedbackSection
            cycleId={cycleId}
            employeeId={selectedEmployeeId}
            name={selectedEmployee.fullName}
          />

          {!notStartedByEmployee && (
            <>
              <Section title="1. Key Responsibilities & Goals">
                {responsibilities.length > 0 && (
                  <ul className="pp-people-list" aria-label="Key responsibilities">
                    {responsibilities.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
                <TableContainer>
                  <Table aria-label="Goal ratings">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Goal</TableHead>
                        <TableHead>Focus Area</TableHead>
                        <TableHead>Progress</TableHead>
                        <TableHead>Self rating</TableHead>
                        {reviewLevel === ReviewLevel.L2 && <TableHead>Manager rating</TableHead>}
                        <TableHead>Your rating</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {goalsQuery.data.kras.map((kra) => (
                        <ManagerKraRatingRow
                          key={`${selectedEmployeeId}:${reviewLevel}:${kra.id}`}
                          kra={kra}
                          review={reviewQuery.data}
                          reviewLevel={reviewLevel}
                          score={kraScores[kra.id ?? ''] ?? 0}
                          ready={Boolean(ready)}
                          onSelectScore={handleSelectManagerKraScore}
                        />
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
                <span className="pp-field-label">Goal comments</span>
                <Textarea
                  aria-label="Goal comments"
                  maxLength={2000}
                  value={goalComments}
                  disabled={!ready}
                  onChange={handleGoalCommentsTextChange}
                  placeholder="Your comments on these goals"
                />
              </Section>

              <Section title="2. Performance Competencies">
                <TableContainer>
                  <Table aria-label="Competency ratings">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Competency</TableHead>
                        <TableHead>Self rating</TableHead>
                        {reviewLevel === ReviewLevel.L2 && <TableHead>Manager rating</TableHead>}
                        <TableHead>Your rating</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allCompItems.map((item) => (
                        <ManagerCompetencyRatingRow
                          key={`${selectedEmployeeId}:${reviewLevel}:${item.id}`}
                          item={item}
                          review={reviewQuery.data}
                          reviewLevel={reviewLevel}
                          score={competencyScores[item.id] ?? 0}
                          ready={Boolean(ready)}
                          onSelectScore={handleSelectManagerCompScore}
                        />
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Section>

              <Section title="3. Strengths">
                {reviewLevel === ReviewLevel.L2 && reviewQuery.data.l1Strengths && (
                  <Flex direction="col" className="pp-review-box">
                    <Flex className="pp-subheading">Manager Strengths Summary</Flex>
                    <p className="pp-review-answer">{reviewQuery.data.l1Strengths}</p>
                  </Flex>
                )}
                <Textarea
                  disabled={!ready}
                  aria-label="Strengths"
                  placeholder="What was done especially well?"
                  value={strengths}
                  onChange={handleStrengthsTextChange}
                  rows={3}
                />
              </Section>

              <Section title="4. Areas for Improvement">
                {reviewLevel === ReviewLevel.L2 && reviewQuery.data.l1GrowthAreas && (
                  <Flex direction="col" className="pp-review-box">
                    <Flex className="pp-subheading">Manager Growth Areas Summary</Flex>
                    <p className="pp-review-answer">{reviewQuery.data.l1GrowthAreas}</p>
                  </Flex>
                )}
                <Textarea
                  disabled={!ready}
                  aria-label="Areas for improvement"
                  placeholder="Where is there room to grow?"
                  value={growthAreas}
                  onChange={handleGrowthAreasTextChange}
                  rows={3}
                />
              </Section>

              <Section title="5. Professional Development Plan">
                <Textarea
                  disabled={!ready}
                  aria-label="Professional development plan"
                  placeholder="Next steps for growth"
                  value={developmentPlan}
                  onChange={handleDevelopmentPlanTextChange}
                  rows={3}
                />
              </Section>

              <Section title="6. Overall Performance Rating">
                {suggestedRating && (
                  <p className="pp-hint-sm">
                    Suggested from the score:{' '}
                    <Stars
                      value={OVERALL_RATINGS.length - OVERALL_RATINGS.findIndex((x) => x === suggestedRating)}
                      label="suggested rating"
                    />
                    . The manager can change it.
                  </p>
                )}
                <StarRating
                  value={overallBand}
                  label="overall performance"
                  disabled={!ready}
                  handlePickStar={handleOverallBandPick}
                />
                <Label className="pp-stack">
                  Overall comments
                  <Textarea
                    disabled={!ready}
                    aria-label="Overall comments"
                    value={overallComments}
                    onChange={handleOverallCommentsTextChange}
                    rows={3}
                  />
                </Label>
              </Section>

              {reviewLevel === ReviewLevel.L2 && (
                <Section title="7. Second-level review (Senior Manager)">
                  <Label className="pp-stack">
                    Private senior manager note *{' '}
                    <span className="pp-review-tag">
                      (Required to submit the senior manager review; hidden from the employee and the manager)
                    </span>
                    <Textarea
                      disabled={!ready}
                      aria-label="Senior manager private note"
                      value={privateNote}
                      onChange={handlePrivateL2NoteChange}
                      rows={3}
                    />
                  </Label>
                  {privateNotesQuery.data?.map((note) => (
                    <Flex key={note.id} className="pp-review-callout">
                      {note.note}
                    </Flex>
                  ))}
                </Section>
              )}

              {actionError && <Toast tone="error">{actionError}</Toast>}
              {ready && !allRated && <p className="pp-hint-xs">Rate every Goal and competency to submit.</p>}
              {!cycleClosed && !alreadySubmitted && (
                <Flex direction="row" justify="end">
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
                    {submitMutation.isPending ? 'Submitting…' : `Submit ${levelLabel(reviewLevel)} Review`}
                  </ConfirmButton>
                </Flex>
              )}

              <SignOffSection
                cycleId={cycleId}
                employeeId={selectedEmployee.employeeId}
                review={reviewQuery.data}
                employeeName={selectedEmployee.fullName}
                managerName={selectedEmployee.l1ManagerName}
                isSelf={false}
                queryKey={['appraisal-review', cycleId, selectedEmployeeId, selectedUserId]}
              />
            </>
          )}
        </>
      )}
    </>
  );
}
