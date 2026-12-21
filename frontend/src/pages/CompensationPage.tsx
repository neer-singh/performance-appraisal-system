import { NavTab } from '@/types/enums';
import { useOpenPerson } from '@/lib/openPerson';
import { RecommendCard, type Candidate, type RecommendInput } from '@/pages/compensation/RecommendCard';
import { Stars } from '@/components/ui/StarRating';
import { usePermissions } from '@/context/usePermissions';
import { Toast } from '@/components/ui/Toast';
import { formatStatus, formatPercent } from '@/lib/utils';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Steps } from '@/components/ui/Steps';
import { useCycleClosed } from '@/context/useCycleClosed';
import { PageShell } from '@/components/ui/Shell';
import { Input } from '@/components/ui/Form';
import React, { useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { AppraisalReviewStatus, BadgeTone } from '@/types/enums';
import {
  AlertBanner,
  Badge,
  Button,
  Flex,
  LoadingSkeleton,
  PageHeader,
  StatRow,
  Section,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import type { AppraisalReviewDto, CompensationRecommendationDto, TeamGoalRowDto } from '@/types/api';

const STAGE_LABELS: Record<string, string> = {
  PendingManager: 'Waiting for senior manager',
  PendingAdmin: 'Waiting for final approval',
};

export function CompensationPage() {
  return <LiveCompensationPage />;
}

function LiveCompensationEmployeeRow({
  person,
  review,
  recommendation,
  isCompensationLoading,
  canRecommendAgain,
  canManagerApprove,
  canAdminApprove,
  decisionReason,
  isDecisionPending,
  onRecommendAgain,
  onUpdateDecisionReason,
  onDecide,
}: {
  person: TeamGoalRowDto;
  review?: AppraisalReviewDto;
  recommendation?: CompensationRecommendationDto;
  isCompensationLoading: boolean;
  canRecommendAgain: boolean;
  canManagerApprove: boolean;
  canAdminApprove: boolean;
  decisionReason: string;
  isDecisionPending: boolean;
  onRecommendAgain: (person: TeamGoalRowDto) => void;
  onUpdateDecisionReason: (recommendationId: string, reason: string) => void;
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

  const handleRecommendAgainClick = () => onRecommendAgain(person);

  const canDecide = Boolean(recommendation) && !cycleClosed && (canManagerApprove || canAdminApprove);

  return (
    <TableRow>
      <TableCell>
        <Flex direction="col" gap="0">
          <span className="pp-strong">{person.fullName}</span>
          <span className="pp-muted-xs">
            {person.designation} · {person.departmentName}
          </span>
        </Flex>
      </TableCell>
      <TableCell>
        <Stars value={review?.compositeScore} label={person.fullName} showValue />
      </TableCell>
      <TableCell>{recommendation ? formatPercent(recommendation.incrementPercent) : '—'}</TableCell>
      <TableCell>
        {recommendation
          ? recommendation.newJobTitle || (recommendation.promotionRecommended ? 'Recommended' : 'No')
          : '—'}
      </TableCell>
      <TableCell>{recommendation ? <span className="pp-note">{recommendation.reason}</span> : '—'}</TableCell>
      <TableCell>
        <Flex direction="col" gap="1" align="start">
          <Badge
            tone={
              recommendation?.status === 'Approved'
                ? BadgeTone.Emerald
                : recommendation
                  ? BadgeTone.Cobalt
                  : BadgeTone.Slate
            }
          >
            {recommendation
              ? (STAGE_LABELS[recommendation.status] ?? formatStatus(recommendation.status))
              : isCompensationLoading
                ? 'Loading'
                : 'No recommendation'}
          </Badge>
          <span className="pp-muted-xs">Review: {review ? formatStatus(review.status) : 'Unavailable'}</span>
        </Flex>
      </TableCell>
      <TableCell>
        {canDecide && (
          <Flex direction="col" gap="2" align="start">
            <Input
              aria-label={`Approval reason for ${person.fullName}`}
              value={decisionReason}
              onChange={handleDecisionReasonInput}
              placeholder="Reason (required to approve or reject)"
              className="min-w-36"
              size="sm"
            />
            <Flex direction="row" gap="2">
              <ConfirmButton
                size="sm"
                disabled={!decisionReason.trim() || isDecisionPending}
                question="Approve this recommendation?"
                detail="Your decision is recorded and cannot be undone."
                onConfirm={handleApproveCompDecision}
              >
                Approve
              </ConfirmButton>
              <ConfirmButton
                size="sm"
                variant="secondary"
                disabled={!decisionReason.trim() || isDecisionPending}
                question="Reject this recommendation?"
                detail="Your decision is recorded and cannot be undone."
                onConfirm={handleRejectCompDecision}
              >
                Reject
              </ConfirmButton>
            </Flex>
          </Flex>
        )}
        {canRecommendAgain && (
          <Button size="sm" variant="secondary" onClick={handleRecommendAgainClick}>
            Recommend again
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

function LiveCompensationPage() {
  const { currentUser, activeCycle, selectedUserId } = useAuth();
  const asked = useOpenPerson(NavTab.Compensation);
  const [nameFilter, setNameFilter] = useState(asked?.name ?? '');
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const { can } = usePermissions();
  const canAccessCompensation = can('compensation.read');
  const cycleClosed = useCycleClosed();
  const [picked, setPicked] = useState<Candidate | null>(null);
  const [formVersion, setFormVersion] = useState(0);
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
    mutationFn: (input: RecommendInput) => api.recommendCompensation(cycleId, input.employeeId, input),
    onSuccess: async () => {
      setPicked(null);
      setFormVersion((version) => version + 1);
      await invalidate();
    },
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

  const handleUpdateCompDecisionReason = (recommendationId: string, reason: string) => {
    setDecisionReasons((previous) => ({ ...previous, [recommendationId]: reason }));
  };

  const handleRecommendCompensation = (input: RecommendInput) => {
    recommendMutation.mutate(input);
  };

  const handleRecommendAgain = (person: TeamGoalRowDto) =>
    setPicked({ employeeId: person.employeeId, fullName: person.fullName });

  const handleDecideCompensation = (input: {
    recommendationId: string;
    stage: 'manager' | 'admin';
    decision: 'Approve' | 'Reject';
    reason: string;
  }) => {
    decisionMutation.mutate(input);
  };

  const handleNameFilterChange = (event: React.ChangeEvent<HTMLInputElement>) =>
    setNameFilter(event.target.value);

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
  const matching = rows.filter((row) =>
    row.person.fullName.toLowerCase().includes(nameFilter.trim().toLowerCase()),
  );
  const mayRecommend = (person: TeamGoalRowDto) =>
    !cycleClosed &&
    can('compensation.recommend') &&
    person.employeeId !== currentUser?.id &&
    (person.l1ManagerId === currentUser?.id || can('compensation.finalize'));
  // A person can be picked once the rating is final and there is no open recommendation.
  const candidates = rows
    .filter(
      (row) =>
        row.review?.status === AppraisalReviewStatus.Calibrated &&
        (!row.recommendation || row.recommendation.status === 'Rejected') &&
        mayRecommend(row.person),
    )
    .map((row) => ({ employeeId: row.person.employeeId, fullName: row.person.fullName }));
  const recommended = matching.filter((row) => row.recommendation);
  const waiting = matching.filter((row) => row.review?.status !== AppraisalReviewStatus.Calibrated);

  if (!cycleId) {
    return <AlertBanner tone="warning">No active appraisal cycle is available.</AlertBanner>;
  }
  if (teamQuery.isLoading) return <LoadingSkeleton />;
  if (teamQuery.isError) {
    return <AlertBanner tone="error">Unable to load compensation review scope.</AlertBanner>;
  }

  return (
    <PageShell data-testid="compensation-page">
      <PageHeader title="Increment & Promotion" subtitle="Recommend and approve increments and promotions." />
      <StatRow
        stats={[
          { label: 'Average increment recommended', value: `${avgIncrement}%` },
          { label: 'Promotions', value: promoCount },
        ]}
      />

      {recommendMutation.isError && (
        <Toast tone="error">
          {getErrorMessage(recommendMutation.error, 'Unable to save recommendation.')}
        </Toast>
      )}
      {decisionMutation.isError && (
        <Toast tone="error">{getErrorMessage(decisionMutation.error, 'Unable to save approval.')}</Toast>
      )}

      <Steps
        label="Approval stages"
        steps={['1. Manager recommends', '2. Senior manager approves', '3. Final approval']}
        current={
          allRecommendations.some((item) => item.status === 'PendingAdmin')
            ? 2
            : allRecommendations.some((item) => item.status === 'PendingManager')
              ? 1
              : 0
        }
      />

      {!cycleClosed && can('compensation.recommend') && (
        <RecommendCard
          key={formVersion}
          candidates={candidates}
          picked={picked}
          disabled={recommendMutation.isPending}
          handlePick={setPicked}
          handleSave={handleRecommendCompensation}
        />
      )}

      <Section
        title="Recommendations"
        description="Recommendations require a calibrated appraisal; approval stages are handled by the assigned senior manager and Admin reviewers."
      >
        <span className="pp-field-label">Search people</span>
        <Input
          aria-label="Search people"
          placeholder="Search by name"
          value={nameFilter}
          onChange={handleNameFilterChange}
        />
        {recommended.length > 0 && (
          <TableContainer>
            <Table aria-label="Recommendations">
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Rating</TableHead>
                  <TableHead>Increment</TableHead>
                  <TableHead>Promotion</TableHead>
                  <TableHead>Rationale</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {recommended.map(({ person, review, recommendation }) => (
                  <LiveCompensationEmployeeRow
                    key={person.employeeId}
                    person={person}
                    review={review}
                    recommendation={recommendation}
                    isCompensationLoading={compensationQuery.isLoading}
                    canRecommendAgain={recommendation?.status === 'Rejected' && mayRecommend(person)}
                    canManagerApprove={
                      recommendation?.status === 'PendingManager' &&
                      can('compensation.approve') &&
                      (recommendation.recommendedById !== currentUser?.id || can('compensation.finalize'))
                    }
                    canAdminApprove={
                      can('compensation.finalize') &&
                      person.employeeId !== currentUser?.id &&
                      recommendation?.status === 'PendingAdmin'
                    }
                    decisionReason={recommendation ? (decisionReasons[recommendation.id] ?? '') : ''}
                    isDecisionPending={decisionMutation.isPending}
                    onUpdateDecisionReason={handleUpdateCompDecisionReason}
                    onRecommendAgain={handleRecommendAgain}
                    onDecide={handleDecideCompensation}
                  />
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {waiting.length > 0 && (
          <p className="pp-empty-row">
            Waiting for a calibrated review ({waiting.length}):{' '}
            {waiting.map((row) => row.person.fullName).join(', ')}
          </p>
        )}
        {!rows.length && <p className="pp-empty-row">No employees in your review scope.</p>}
      </Section>
    </PageShell>
  );
}
