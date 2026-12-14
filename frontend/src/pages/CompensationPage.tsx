import { useCycleClosed } from '@/context/useCycleClosed';
import { PageShell } from '@/components/ui/Shell';
import { Checkbox, Input, Label } from '@/components/ui/Form';
import React, { useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Shield } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { isManagerOrAdmin } from '@/lib/appraisalUtils';
import { getErrorMessage } from '@/lib/utils';
import { AppraisalReviewStatus, BadgeTone, UserRole } from '@/types/enums';
import {
  AlertBanner,
  Badge,
  BentoStatCard,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Flex,
  Grid,
  LoadingSkeleton,
  PageHeader,
} from '@/components/ui';
import type { AppraisalReviewDto, CompensationRecommendationDto, TeamGoalRowDto } from '@/types/api';

export function CompensationPage() {
  return <LiveCompensationPage />;
}

function LiveCompensationEmployeeRow({
  person,
  review,
  recommendation,
  isCompensationLoading,
  isL1,
  canManagerApprove,
  canAdminApprove,
  form,
  decisionReason,
  isRecommendPending,
  isDecisionPending,
  onUpdateForm,
  onUpdateDecisionReason,
  onRecommend,
  onDecide,
}: {
  person: TeamGoalRowDto;
  review?: AppraisalReviewDto;
  recommendation?: CompensationRecommendationDto;
  isCompensationLoading: boolean;
  isL1: boolean;
  canManagerApprove: boolean;
  canAdminApprove: boolean;
  form: { increment: string; promotion: boolean; reason: string };
  decisionReason: string;
  isRecommendPending: boolean;
  isDecisionPending: boolean;
  onUpdateForm: (
    employeeId: string,
    patch: Partial<{ increment: string; promotion: boolean; reason: string }>,
  ) => void;
  onUpdateDecisionReason: (recommendationId: string, reason: string) => void;
  onRecommend: (input: {
    employeeId: string;
    incrementPercent: number;
    promotionRecommended: boolean;
    reason: string;
  }) => void;
  onDecide: (input: {
    recommendationId: string;
    stage: 'manager' | 'admin';
    decision: 'Approve' | 'Reject';
    reason: string;
  }) => void;
}) {
  const cycleClosed = useCycleClosed();
  const handleDecisionReasonInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (recommendation) {
      onUpdateDecisionReason(recommendation.id, event.target.value);
    }
  };

  const handleApproveCompDecision = () => {
    if (!recommendation) return;
    onDecide({
      recommendationId: recommendation.id,
      stage: canAdminApprove ? 'admin' : 'manager',
      decision: 'Approve',
      reason: decisionReason,
    });
  };

  const handleRejectCompDecision = () => {
    if (!recommendation) return;
    onDecide({
      recommendationId: recommendation.id,
      stage: canAdminApprove ? 'admin' : 'manager',
      decision: 'Reject',
      reason: decisionReason,
    });
  };

  const handleIncrementInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onUpdateForm(person.employeeId, { increment: event.target.value });
  };

  const handlePromotionCheckboxChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onUpdateForm(person.employeeId, { promotion: event.target.checked });
  };

  const handleRecommendationReasonChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onUpdateForm(person.employeeId, { reason: event.target.value });
  };

  const handleSubmitCompRecommendation = () => {
    onRecommend({
      employeeId: person.employeeId,
      incrementPercent: Number(form.increment),
      promotionRecommended: form.promotion,
      reason: form.reason,
    });
  };

  return (
    <Flex className="gap-3 p-4" direction="col">
      <Flex direction="row" align="start" justify="between" wrap="wrap" gap="3">
        <Flex direction="col">
          <Flex className="font-semibold text-zinc-900">{person.fullName}</Flex>
          <Flex className="text-xs text-zinc-500">
            {person.designation} · {person.departmentName}
          </Flex>
        </Flex>
        <Flex direction="row" wrap="wrap" gap="2">
          <Badge
            tone={
              recommendation?.status === 'Approved'
                ? BadgeTone.Emerald
                : recommendation
                  ? BadgeTone.Cobalt
                  : BadgeTone.Slate
            }
          >
            {recommendation?.status ?? (isCompensationLoading ? 'Loading' : 'No Recommendation')}
          </Badge>
          <Badge tone={BadgeTone.Slate}>Review: {review?.status ?? 'Unavailable'}</Badge>
        </Flex>
      </Flex>

      {recommendation ? (
        <Grid className="grid gap-3 rounded-lg bg-zinc-50 p-3 text-sm md:grid-cols-[1fr_1fr_2fr_auto] md:items-center">
          <span>
            Increment: <strong>{recommendation.incrementPercent.toFixed(2)}%</strong>
          </span>
          <span>
            Promotion: <strong>{recommendation.promotionRecommended ? 'Recommended' : 'No'}</strong>
          </span>
          <span className="text-xs text-zinc-600">{recommendation.reason}</span>
          {!cycleClosed && (canManagerApprove || canAdminApprove) && (
            <Flex direction="row" align="center" wrap="wrap" gap="2">
              <Input
                aria-label={`Approval reason for ${person.fullName}`}
                value={decisionReason}
                onChange={handleDecisionReasonInput}
                placeholder="Reason (required to approve or reject)"
                className="min-w-36"
                size="sm"
              />
              <Button
                size="sm"
                disabled={!decisionReason.trim() || isDecisionPending}
                onClick={handleApproveCompDecision}
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!decisionReason.trim() || isDecisionPending}
                onClick={handleRejectCompDecision}
              >
                Reject
              </Button>
            </Flex>
          )}
        </Grid>
      ) : !cycleClosed && isL1 && !isCompensationLoading ? (
        <Grid className="grid gap-2 rounded-lg border border-zinc-200 p-3 md:grid-cols-[0.7fr_auto_2fr_auto] md:items-center">
          <Label className="flex flex-col gap-1.5">
            Increment % (max 11)
            <Input
              type="number"
              min="0"
              max="11"
              step="0.01"
              value={form.increment}
              onChange={handleIncrementInputChange}
            />
          </Label>
          <Label className="flex items-center gap-2">
            <Checkbox checked={form.promotion} onChange={handlePromotionCheckboxChange} />
            Promotion
          </Label>
          <Input
            aria-label={`Recommendation reason for ${person.fullName}`}
            value={form.reason}
            onChange={handleRecommendationReasonChange}
            placeholder="Recommendation rationale *"
            size="sm"
          />
          <Button
            size="sm"
            disabled={
              review?.status !== AppraisalReviewStatus.Calibrated || !form.reason.trim() || isRecommendPending
            }
            onClick={handleSubmitCompRecommendation}
          >
            Recommend
          </Button>
          {review?.status !== AppraisalReviewStatus.Calibrated && (
            <span className="text-xs text-amber-700">Requires a calibrated review.</span>
          )}
          {review?.status === AppraisalReviewStatus.Calibrated && !form.reason.trim() && (
            <span className="text-xs text-muted-foreground">Add a rationale to recommend.</span>
          )}
        </Grid>
      ) : null}
    </Flex>
  );
}

function LiveCompensationPage() {
  const { currentUser, activeCycle, selectedUserId } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const canAccessCompensation = isManagerOrAdmin(currentUser?.role);
  const [values, setValues] = useState<
    Record<string, { increment: string; promotion: boolean; reason: string }>
  >({});
  const [decisionReasons, setDecisionReasons] = useState<Record<string, string>>({});
  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, selectedUserId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId && canAccessCompensation),
  });
  const people = teamQuery.data ?? [];
  const reviewQueries = useQueries({
    queries: people.map((person) => ({
      queryKey: ['appraisal-review', cycleId, person.employeeId, selectedUserId],
      queryFn: () => api.getEmployeeAppraisalReview(cycleId, person.employeeId),
      enabled: Boolean(cycleId),
    })),
  });
  const compensationQuery = useQuery({
    queryKey: ['cycle-compensation', cycleId, selectedUserId],
    queryFn: () => api.getCycleCompensation(cycleId),
    enabled: Boolean(cycleId && canAccessCompensation),
  });
  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['cycle-compensation', cycleId] });
  };
  const recommendMutation = useMutation({
    mutationFn: (input: {
      employeeId: string;
      incrementPercent: number;
      promotionRecommended: boolean;
      reason: string;
    }) => api.recommendCompensation(cycleId, input.employeeId, input),
    onSuccess: invalidate,
  });
  const decisionMutation = useMutation({
    mutationFn: (input: {
      recommendationId: string;
      stage: 'manager' | 'admin';
      decision: 'Approve' | 'Reject';
      reason: string;
    }) =>
      api.decideCompensation(cycleId, input.recommendationId, input.stage, {
        decision: input.decision,
        reason: input.reason,
      }),
    onSuccess: invalidate,
  });

  const handleUpdateRecommendationForm = (
    employeeId: string,
    patch: Partial<{ increment: string; promotion: boolean; reason: string }>,
  ) => {
    setValues((previous) => {
      const current = previous[employeeId] ?? { increment: '0', promotion: false, reason: '' };
      return {
        ...previous,
        [employeeId]: { ...current, ...patch },
      };
    });
  };

  const handleUpdateCompDecisionReason = (recommendationId: string, reason: string) => {
    setDecisionReasons((previous) => ({ ...previous, [recommendationId]: reason }));
  };

  const handleRecommendCompensation = (input: {
    employeeId: string;
    incrementPercent: number;
    promotionRecommended: boolean;
    reason: string;
  }) => {
    recommendMutation.mutate(input);
  };

  const handleDecideCompensation = (input: {
    recommendationId: string;
    stage: 'manager' | 'admin';
    decision: 'Approve' | 'Reject';
    reason: string;
  }) => {
    decisionMutation.mutate(input);
  };

  const reviewById = new Map(people.map((person, index) => [person.employeeId, reviewQueries[index]?.data]));
  const recommendationById = new Map<string, CompensationRecommendationDto>();
  for (const item of compensationQuery.data ?? []) {
    recommendationById.set(item.employeeId, item);
  }
  const rows = people.map((person) => ({
    person,
    review: reviewById.get(person.employeeId),
    recommendation: recommendationById.get(person.employeeId),
  }));
  const allRecommendations = rows.flatMap((row) => (row.recommendation ? [row.recommendation] : []));
  const avgIncrement = allRecommendations.length
    ? (
        allRecommendations.reduce((sum, item) => sum + item.incrementPercent, 0) / allRecommendations.length
      ).toFixed(1)
    : '0.0';
  const promoCount = allRecommendations.filter((item) => item.promotionRecommended).length;

  if (!cycleId) {
    return <AlertBanner tone="warning">No active appraisal cycle is available.</AlertBanner>;
  }
  if (teamQuery.isLoading) return <LoadingSkeleton />;
  if (teamQuery.isError) {
    return <AlertBanner tone="error">Unable to load compensation review scope.</AlertBanner>;
  }
  if (!canAccessCompensation) {
    return <AlertBanner>Compensation recommendations are available to managers and HR.</AlertBanner>;
  }

  return (
    <PageShell data-testid="compensation-page">
      <PageHeader
        title="Compensation & Promos"
        subtitle="Persisted, role-gated approvals; compensation is stored as percentages only."
        actions={
          <Badge tone={BadgeTone.Emerald}>
            <Shield className="h-3 w-3" />
            <span>% Only · Zero Raw CTC</span>
          </Badge>
        }
      />
      <Grid cols="1-sm-2" gap="4" className="lg:grid-cols-4">
        <BentoStatCard label="Increment Cap" value="11.0%" subtext="Maximum allowed recommendation" />
        <BentoStatCard
          label="Recommended Avg"
          value={`${avgIncrement}%`}
          subtext={`${allRecommendations.length} persisted recommendations`}
          accent="emerald"
        />
        <BentoStatCard
          label="Promotions"
          value={String(promoCount)}
          subtext="Persisted promotion recommendations"
          accent="cobalt"
        />
        <BentoStatCard
          label="Remaining Headroom"
          value={`+${Math.max(0, 11 - Number(avgIncrement)).toFixed(1)}%`}
          subtext="Based on current average"
        />
      </Grid>

      {recommendMutation.isError && (
        <AlertBanner tone="error">
          {getErrorMessage(recommendMutation.error, 'Unable to save recommendation.')}
        </AlertBanner>
      )}
      {decisionMutation.isError && (
        <AlertBanner tone="error">
          {getErrorMessage(decisionMutation.error, 'Unable to save approval.')}
        </AlertBanner>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Merit &amp; Promotion Recommendations</CardTitle>
          <CardDescription>
            Recommendations require a calibrated appraisal; approval stages are handled by assigned L2 and
            Admin reviewers.
          </CardDescription>
        </CardHeader>
        <Flex direction="col" className="divide-y divide-zinc-100">
          {rows.map(({ person, review, recommendation }) => (
            <LiveCompensationEmployeeRow
              key={person.employeeId}
              person={person}
              review={review}
              recommendation={recommendation}
              isCompensationLoading={compensationQuery.isLoading}
              isL1={
                (currentUser?.role === UserRole.Manager && person.l1ManagerId === currentUser.id) ||
                (currentUser?.role === UserRole.Admin && person.employeeId !== currentUser.id)
              }
              canManagerApprove={
                recommendation?.status === 'PendingManager' &&
                ((currentUser?.role === UserRole.Manager &&
                  recommendation.recommendedById !== currentUser.id) ||
                  currentUser?.role === UserRole.Admin)
              }
              canAdminApprove={
                currentUser?.role === UserRole.Admin &&
                person.employeeId !== currentUser.id &&
                recommendation?.status === 'PendingAdmin'
              }
              form={values[person.employeeId] ?? { increment: '0', promotion: false, reason: '' }}
              decisionReason={recommendation ? (decisionReasons[recommendation.id] ?? '') : ''}
              isRecommendPending={recommendMutation.isPending}
              isDecisionPending={decisionMutation.isPending}
              onUpdateForm={handleUpdateRecommendationForm}
              onUpdateDecisionReason={handleUpdateCompDecisionReason}
              onRecommend={handleRecommendCompensation}
              onDecide={handleDecideCompensation}
            />
          ))}
          {!rows.length && (
            <Flex className="p-5 text-sm text-zinc-500">No employees in your review scope.</Flex>
          )}
        </Flex>
      </Card>
    </PageShell>
  );
}
