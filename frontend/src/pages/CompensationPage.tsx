import React, { useMemo, useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Shield } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { isManagerOrAdmin } from '@/lib/appraisalUtils';
import { clampNumber, getErrorMessage } from '@/lib/utils';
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

interface CompRow {
  id: string;
  name: string;
  title: string;
  rating: number;
  guide: string;
  incrementPct: number;
  promotion: string | null;
  rationale: string;
  status: 'Admin Approved' | 'L2 Reviewed';
}

const INITIAL_COMP: CompRow[] = [
  {
    id: 'emp-priya',
    name: 'Priya Nair',
    title: 'Senior SWE · Platform',
    rating: 4.6,
    guide: '10–12%',
    incrementPct: 11.0,
    promotion: 'Staff SWE',
    rationale: 'Led zero-downtime migration.',
    status: 'Admin Approved',
  },
  {
    id: 'emp-kavita',
    name: 'Kavita Rao',
    title: 'Eng. Manager · Core Platform',
    rating: 4.3,
    guide: '8–10%',
    incrementPct: 9.5,
    promotion: null,
    rationale: 'Scaled Core Platform reliability.',
    status: 'L2 Reviewed',
  },
  {
    id: 'emp-aarav',
    name: 'Aarav Mehta',
    title: 'Sr. Backend Eng · Platform',
    rating: 4.2,
    guide: '7–9%',
    incrementPct: 8.0,
    promotion: null,
    rationale: 'Delivered Q3 API latency SLA.',
    status: 'L2 Reviewed',
  },
];

const STEPS = ['L1 Recommended', 'L2 Reviewed', 'Admin Approved', 'Final Sign-Off'];

export function CompensationPage() {
  const { isPreviewMode } = useAuth();
  return isPreviewMode ? <PreviewCompensationPage /> : <LiveCompensationPage />;
}

function PreviewMobileCompCard({
  row,
  selected,
  onToggleSelect,
}: {
  row: CompRow;
  selected: boolean;
  onToggleSelect: (id: string) => void;
}) {
  const handleToggleCompRowCheckbox = () => {
    onToggleSelect(row.id);
  };

  return (
    <Flex className="space-y-3 p-4" direction="col">
      <Flex direction="row" align="start" justify="between" gap="2">
        <Flex direction="row" align="start" gap="2.5">
          <input
            type="checkbox"
            aria-label={`Select ${row.name}`}
            disabled={row.status === 'Admin Approved'}
            checked={selected}
            onChange={handleToggleCompRowCheckbox}
            className="mt-1 h-4 w-4 accent-[#E9292D]"
          />
          <Flex direction="col">
            <Flex className="text-sm font-bold text-[#09090B]">{row.name}</Flex>
            <Flex className="text-xs text-[#52525B]">{row.title}</Flex>
          </Flex>
        </Flex>
        <Badge tone={row.status === 'Admin Approved' ? BadgeTone.Emerald : BadgeTone.Cobalt}>
          {row.status}
        </Badge>
      </Flex>
      <Flex align="center" justify="between" wrap="wrap" gap="2" className="text-xs">
        <span className="font-mono text-[#52525B]">
          Rating: {row.rating.toFixed(1)} · Guide: {row.guide}
        </span>
        {row.promotion && <Badge tone={BadgeTone.Emerald}>Promo → {row.promotion}</Badge>}
      </Flex>
      <Flex direction="row" align="center" justify="between" gap="2">
        <span className="text-xs text-[#52525B]">{row.rationale}</span>
        <span className="font-mono text-sm font-bold text-[#09090B]">{row.incrementPct.toFixed(1)}%</span>
      </Flex>
    </Flex>
  );
}

function PreviewDesktopCompRow({
  row,
  selected,
  onToggleSelect,
  onUpdatePct,
}: {
  row: CompRow;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onUpdatePct: (id: string, nextValue: number) => void;
}) {
  const handleToggleCompSelection = () => {
    onToggleSelect(row.id);
  };

  const handleCompIncrementChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onUpdatePct(row.id, parseFloat(event.target.value));
  };

  return (
    <tr className="hover:bg-[#F4F5F7]/50">
      <td className="px-4 py-3.5">
        <input
          type="checkbox"
          aria-label={`Select ${row.name}`}
          disabled={row.status === 'Admin Approved'}
          checked={selected}
          onChange={handleToggleCompSelection}
          className="h-4 w-4 accent-[#E9292D]"
        />
      </td>
      <td className="px-4 py-3.5">
        <Flex className="font-semibold text-[#09090B]">{row.name}</Flex>
        <Flex className="text-xs text-[#52525B]">{row.title}</Flex>
      </td>
      <td className="px-4 py-3.5 font-mono font-semibold tabular-nums">{row.rating.toFixed(1)}</td>
      <td className="px-4 py-3.5 font-mono text-xs text-[#52525B]">{row.guide}</td>
      <td className="px-4 py-3.5">
        <input
          type="number"
          step="0.5"
          max="11"
          min="0"
          aria-label={`Increment percentage for ${row.name}`}
          disabled={row.status === 'Admin Approved'}
          value={row.incrementPct}
          onChange={handleCompIncrementChange}
          className="w-20 rounded-lg border border-[#E4E4E7] px-2.5 py-1 font-mono text-xs font-bold tabular-nums focus:border-[#E9292D] focus:outline-none disabled:bg-[#F4F5F7]"
        />
      </td>
      <td className="px-4 py-3.5">
        {row.promotion ? (
          <Badge tone={BadgeTone.Emerald}>{row.promotion}</Badge>
        ) : (
          <span className="text-xs text-[#71717A]">None</span>
        )}
      </td>
      <td className="px-4 py-3.5 text-xs text-[#52525B]">{row.rationale}</td>
      <td className="px-4 py-3.5 text-right">
        <Badge tone={row.status === 'Admin Approved' ? BadgeTone.Emerald : BadgeTone.Cobalt}>
          {row.status}
        </Badge>
      </td>
    </tr>
  );
}

function PreviewCompensationPage() {
  const [rows, setRows] = useState<CompRow[]>(INITIAL_COMP);
  const [selectedIds, setSelectedIds] = useState<string[]>(['emp-kavita', 'emp-aarav']);

  const avgIncrement = useMemo(() => {
    const sum = rows.reduce((a, r) => a + r.incrementPct, 0);
    return (sum / Math.max(1, rows.length)).toFixed(1);
  }, [rows]);

  const promoCount = rows.filter((r) => Boolean(r.promotion)).length;

  const handleTogglePreviewSelection = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleApproveSelectedRecommendations = () => {
    setRows((prev) => prev.map((r) => (selectedIds.includes(r.id) ? { ...r, status: 'Admin Approved' } : r)));
    setSelectedIds([]);
  };

  const handleUpdatePreviewIncrement = (id: string, val: number) => {
    const clamped = clampNumber(Number.isNaN(val) ? 0 : val, 0, 11.0);
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, incrementPct: clamped } : r)));
  };

  return (
    <Flex data-testid="compensation-page" className="space-y-6" direction="col">
      <PageHeader
        title="Compensation & Promos"
        subtitle="Merit increment % & promotion recommendations against the 11.0% pool cap."
        actions={
          <>
            <Badge tone={BadgeTone.Emerald}>
              <Shield className="h-3 w-3" />
              <span>% Only · Zero Raw CTC</span>
            </Badge>
            <Badge tone={BadgeTone.Crimson}>Budget Avg: {avgIncrement}%</Badge>
          </>
        }
      />

      {/* 4-Step Approval Stepper */}
      <Card className="p-4">
        <Grid cols="2" gap="2.5" className="sm:grid-cols-4">
          {STEPS.map((step, i) => {
            const done = i < 2;
            const active = i === 2;
            return (
              <Flex
                direction="row"
                key={step}
                align="center"
                gap="2"
                className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                  active
                    ? 'border-[#E9292D] bg-red-50 text-[#B91C1C]'
                    : done
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-[#E4E4E7] bg-[#F4F5F7] text-[#71717A]'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                    active
                      ? 'bg-[#E9292D] text-white'
                      : done
                        ? 'bg-emerald-600 text-white'
                        : 'bg-zinc-300 text-white'
                  }`}
                >
                  {i + 1}
                </span>
                <span>{step}</span>
              </Flex>
            );
          })}
        </Grid>
      </Card>

      <Grid cols="1-sm-2" gap="4" className="lg:grid-cols-4">
        <BentoStatCard label="Engineering Pool" value="11.0%" subtext="Max cycle guideline cap" />
        <BentoStatCard
          label="Recommended Avg"
          value={`${avgIncrement}%`}
          subtext="Within 11.0% cap"
          accent="emerald"
        />
        <BentoStatCard
          label="Promotion Quota"
          value={`${promoCount} / 2`}
          subtext="Slots utilized"
          accent="cobalt"
        />
        <BentoStatCard
          label="Remaining Headroom"
          value={`+${(11.0 - Number(avgIncrement)).toFixed(1)}%`}
          subtext="Available buffer"
        />
      </Grid>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <Flex direction="col">
            <CardTitle>Merit &amp; Promotion Nominations</CardTitle>
            <CardDescription>Review pending L2 recommendations before final HR sign-off.</CardDescription>
          </Flex>
          <Button disabled={selectedIds.length === 0} onClick={handleApproveSelectedRecommendations}>
            <CheckCircle2 className="h-4 w-4" />
            <span>Approve Selected ({selectedIds.length})</span>
          </Button>
        </CardHeader>

        {/* Mobile Stacked Cards */}
        <Flex direction="col" className="divide-y divide-[#F4F4F5] md:hidden">
          {rows.map((r) => (
            <PreviewMobileCompCard
              key={r.id}
              row={r}
              selected={selectedIds.includes(r.id)}
              onToggleSelect={handleTogglePreviewSelection}
            />
          ))}
        </Flex>

        {/* Desktop Table */}
        <Flex className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F4F5F7] font-mono text-[11px] font-semibold text-[#52525B] uppercase">
              <tr>
                <th className="w-10 px-4 py-3" />
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Rating</th>
                <th className="px-4 py-3">Guide</th>
                <th className="px-4 py-3">Inc %</th>
                <th className="px-4 py-3">Promotion</th>
                <th className="px-4 py-3">Rationale</th>
                <th className="px-4 py-3 text-right">Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4F4F5]">
              {rows.map((r) => (
                <PreviewDesktopCompRow
                  key={r.id}
                  row={r}
                  selected={selectedIds.includes(r.id)}
                  onToggleSelect={handleTogglePreviewSelection}
                  onUpdatePct={handleUpdatePreviewIncrement}
                />
              ))}
            </tbody>
          </table>
        </Flex>
      </Card>
    </Flex>
  );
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
    <Flex className="space-y-3 p-4" direction="col">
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
          {(canManagerApprove || canAdminApprove) && (
            <Flex direction="row" align="center" wrap="wrap" gap="2">
              <input
                aria-label={`Approval reason for ${person.fullName}`}
                value={decisionReason}
                onChange={handleDecisionReasonInput}
                placeholder="Approval reason *"
                className="min-h-9 min-w-36 rounded-lg border border-zinc-200 px-2 text-xs"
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
      ) : isL1 && !isCompensationLoading ? (
        <Grid className="grid gap-2 rounded-lg border border-zinc-200 p-3 md:grid-cols-[0.7fr_auto_2fr_auto] md:items-center">
          <label className="text-xs">
            Increment % (max 11)
            <input
              type="number"
              min="0"
              max="11"
              step="0.01"
              value={form.increment}
              onChange={handleIncrementInputChange}
              className="mt-1 min-h-9 w-full rounded-lg border border-zinc-200 px-2"
            />
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={form.promotion} onChange={handlePromotionCheckboxChange} />
            Promotion
          </label>
          <input
            aria-label={`Recommendation reason for ${person.fullName}`}
            value={form.reason}
            onChange={handleRecommendationReasonChange}
            placeholder="Recommendation rationale *"
            className="min-h-9 rounded-lg border border-zinc-200 px-2 text-xs"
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
    <Flex data-testid="compensation-page" className="space-y-6" direction="col">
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
              isL1={currentUser?.role === UserRole.Manager && person.l1ManagerId === currentUser.id}
              canManagerApprove={
                currentUser?.role === UserRole.Manager &&
                recommendation?.status === 'PendingManager' &&
                recommendation.recommendedById !== currentUser.id
              }
              canAdminApprove={
                currentUser?.role === UserRole.Admin && recommendation?.status === 'PendingAdmin'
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
    </Flex>
  );
}
