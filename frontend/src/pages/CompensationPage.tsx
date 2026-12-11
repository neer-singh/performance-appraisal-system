import { useMemo, useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Shield } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { BentoStatCard, Card, CardDescription, CardHeader, CardTitle } from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import type { CompensationRecommendationDto } from '../types/api';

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

function PreviewCompensationPage() {
  const [rows, setRows] = useState<CompRow[]>(INITIAL_COMP);
  const [selectedIds, setSelectedIds] = useState<string[]>(['emp-kavita', 'emp-aarav']);

  const avgIncrement = useMemo(() => {
    const sum = rows.reduce((a, r) => a + r.incrementPct, 0);
    return (sum / Math.max(1, rows.length)).toFixed(1);
  }, [rows]);

  const promoCount = rows.filter((r) => Boolean(r.promotion)).length;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const approveSelected = () => {
    setRows((prev) => prev.map((r) => (selectedIds.includes(r.id) ? { ...r, status: 'Admin Approved' } : r)));
    setSelectedIds([]);
  };

  const updatePct = (id: string, val: number) => {
    const clamped = Math.min(11.0, Math.max(0, Number.isNaN(val) ? 0 : val));
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, incrementPct: clamped } : r)));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#09090B]">Compensation &amp; Promos</h1>
          <p className="text-sm text-[#52525B]">
            Merit increment % &amp; promotion recommendations against the 11.0% pool cap.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="emerald">
            <Shield className="h-3 w-3" />
            <span>% Only · Zero Raw CTC</span>
          </Badge>
          <Badge tone="crimson">Budget Avg: {avgIncrement}%</Badge>
        </div>
      </div>

      {/* 4-Step Approval Stepper */}
      <Card className="p-4">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {STEPS.map((step, i) => {
            const done = i < 2;
            const active = i === 2;
            return (
              <div
                key={step}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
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
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
      </div>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Merit &amp; Promotion Nominations</CardTitle>
            <CardDescription>Review pending L2 recommendations before final HR sign-off.</CardDescription>
          </div>
          <Button disabled={selectedIds.length === 0} onClick={approveSelected}>
            <CheckCircle2 className="h-4 w-4" />
            <span>Approve Selected ({selectedIds.length})</span>
          </Button>
        </CardHeader>

        {/* Mobile Stacked Cards */}
        <div className="divide-y divide-[#F4F4F5] md:hidden">
          {rows.map((r) => (
            <div key={r.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    aria-label={`Select ${r.name}`}
                    disabled={r.status === 'Admin Approved'}
                    checked={selectedIds.includes(r.id)}
                    onChange={() => toggleSelect(r.id)}
                    className="mt-1 h-4 w-4 accent-[#E9292D]"
                  />
                  <div>
                    <div className="text-sm font-bold text-[#09090B]">{r.name}</div>
                    <div className="text-xs text-[#52525B]">{r.title}</div>
                  </div>
                </div>
                <Badge tone={r.status === 'Admin Approved' ? 'emerald' : 'cobalt'}>{r.status}</Badge>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[#52525B]">
                  Rating: {r.rating.toFixed(1)} · Guide: {r.guide}
                </span>
                {r.promotion && <Badge tone="emerald">Promo → {r.promotion}</Badge>}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#52525B]">{r.rationale}</span>
                <span className="font-mono text-sm font-bold text-[#09090B]">
                  {r.incrementPct.toFixed(1)}%
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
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
                <tr key={r.id} className="hover:bg-[#F4F5F7]/50">
                  <td className="px-4 py-3.5">
                    <input
                      type="checkbox"
                      aria-label={`Select ${r.name}`}
                      disabled={r.status === 'Admin Approved'}
                      checked={selectedIds.includes(r.id)}
                      onChange={() => toggleSelect(r.id)}
                      className="h-4 w-4 accent-[#E9292D]"
                    />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-[#09090B]">{r.name}</div>
                    <div className="text-xs text-[#52525B]">{r.title}</div>
                  </td>
                  <td className="px-4 py-3.5 font-mono font-semibold tabular-nums">{r.rating.toFixed(1)}</td>
                  <td className="px-4 py-3.5 font-mono text-xs text-[#52525B]">{r.guide}</td>
                  <td className="px-4 py-3.5">
                    <input
                      type="number"
                      step="0.5"
                      max="11"
                      min="0"
                      aria-label={`Increment percentage for ${r.name}`}
                      disabled={r.status === 'Admin Approved'}
                      value={r.incrementPct}
                      onChange={(e) => updatePct(r.id, parseFloat(e.target.value))}
                      className="w-20 rounded-lg border border-[#E4E4E7] px-2.5 py-1 font-mono text-xs font-bold tabular-nums focus:border-[#E9292D] focus:outline-none disabled:bg-[#F4F5F7]"
                    />
                  </td>
                  <td className="px-4 py-3.5">
                    {r.promotion ? (
                      <Badge tone="emerald">{r.promotion}</Badge>
                    ) : (
                      <span className="text-xs text-[#71717A]">None</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#52525B]">{r.rationale}</td>
                  <td className="px-4 py-3.5 text-right">
                    <Badge tone={r.status === 'Admin Approved' ? 'emerald' : 'cobalt'}>{r.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function LiveCompensationPage() {
  const { currentUser, activeCycle, selectedUserId } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const canAccessCompensation = currentUser?.role === 'Manager' || currentUser?.role === 'Admin';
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

  if (!cycleId)
    return (
      <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
        No active appraisal cycle is available.
      </div>
    );
  if (teamQuery.isLoading) return <div className="h-80 animate-pulse rounded-2xl bg-zinc-200/70" />;
  if (teamQuery.isError)
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Unable to load compensation review scope.
      </div>
    );
  if (!canAccessCompensation) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600">
        Compensation recommendations are available to managers and HR.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#09090B]">Compensation &amp; Promos</h1>
          <p className="text-sm text-[#52525B]">
            Persisted, role-gated approvals; compensation is stored as percentages only.
          </p>
        </div>
        <Badge tone="emerald">
          <Shield className="h-3 w-3" />
          <span>% Only · Zero Raw CTC</span>
        </Badge>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
      </div>

      {recommendMutation.isError && (
        <div role="alert" className="text-sm text-red-700">
          {recommendMutation.error instanceof Error
            ? recommendMutation.error.message
            : 'Unable to save recommendation.'}
        </div>
      )}
      {decisionMutation.isError && (
        <div role="alert" className="text-sm text-red-700">
          {decisionMutation.error instanceof Error
            ? decisionMutation.error.message
            : 'Unable to save approval.'}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Merit &amp; Promotion Recommendations</CardTitle>
          <CardDescription>
            Recommendations require a calibrated appraisal; approval stages are handled by assigned L2 and
            Admin reviewers.
          </CardDescription>
        </CardHeader>
        <div className="divide-y divide-zinc-100">
          {rows.map(({ person, review, recommendation }) => {
            const form = values[person.employeeId] ?? { increment: '0', promotion: false, reason: '' };
            const isL1 = currentUser.role === 'Manager' && person.l1ManagerId === currentUser.id;
            const canManagerApprove =
              currentUser.role === 'Manager' &&
              recommendation?.status === 'PendingManager' &&
              recommendation.recommendedById !== currentUser.id;
            const canAdminApprove = currentUser.role === 'Admin' && recommendation?.status === 'PendingAdmin';
            return (
              <div key={person.employeeId} className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-zinc-900">{person.fullName}</div>
                    <div className="text-xs text-zinc-500">
                      {person.designation} · {person.departmentName}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge
                      tone={
                        recommendation?.status === 'Approved'
                          ? 'emerald'
                          : recommendation
                            ? 'cobalt'
                            : 'slate'
                      }
                    >
                      {recommendation?.status ??
                        (compensationQuery.isLoading ? 'Loading' : 'No Recommendation')}
                    </Badge>
                    <Badge tone="slate">Review: {review?.status ?? 'Unavailable'}</Badge>
                  </div>
                </div>

                {recommendation ? (
                  <div className="grid gap-3 rounded-lg bg-zinc-50 p-3 text-sm md:grid-cols-[1fr_1fr_2fr_auto] md:items-center">
                    <span>
                      Increment: <strong>{recommendation.incrementPercent.toFixed(2)}%</strong>
                    </span>
                    <span>
                      Promotion: <strong>{recommendation.promotionRecommended ? 'Recommended' : 'No'}</strong>
                    </span>
                    <span className="text-xs text-zinc-600">{recommendation.reason}</span>
                    {(canManagerApprove || canAdminApprove) && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          aria-label={`Approval reason for ${person.fullName}`}
                          value={decisionReasons[recommendation.id] ?? ''}
                          onChange={(event) =>
                            setDecisionReasons((previous) => ({
                              ...previous,
                              [recommendation.id]: event.target.value,
                            }))
                          }
                          placeholder="Approval reason *"
                          className="min-h-9 min-w-36 rounded-lg border border-zinc-200 px-2 text-xs"
                        />
                        <Button
                          size="sm"
                          disabled={!decisionReasons[recommendation.id]?.trim() || decisionMutation.isPending}
                          onClick={() =>
                            decisionMutation.mutate({
                              recommendationId: recommendation.id,
                              stage: canAdminApprove ? 'admin' : 'manager',
                              decision: 'Approve',
                              reason: decisionReasons[recommendation.id],
                            })
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!decisionReasons[recommendation.id]?.trim() || decisionMutation.isPending}
                          onClick={() =>
                            decisionMutation.mutate({
                              recommendationId: recommendation.id,
                              stage: canAdminApprove ? 'admin' : 'manager',
                              decision: 'Reject',
                              reason: decisionReasons[recommendation.id],
                            })
                          }
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                ) : isL1 && !compensationQuery.isLoading ? (
                  <div className="grid gap-2 rounded-lg border border-zinc-200 p-3 md:grid-cols-[0.7fr_auto_2fr_auto] md:items-center">
                    <label className="text-xs">
                      Increment % (max 11)
                      <input
                        type="number"
                        min="0"
                        max="11"
                        step="0.01"
                        value={form.increment}
                        onChange={(event) =>
                          setValues((previous) => ({
                            ...previous,
                            [person.employeeId]: { ...form, increment: event.target.value },
                          }))
                        }
                        className="mt-1 min-h-9 w-full rounded-lg border border-zinc-200 px-2"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={form.promotion}
                        onChange={(event) =>
                          setValues((previous) => ({
                            ...previous,
                            [person.employeeId]: { ...form, promotion: event.target.checked },
                          }))
                        }
                      />
                      Promotion
                    </label>
                    <input
                      aria-label={`Recommendation reason for ${person.fullName}`}
                      value={form.reason}
                      onChange={(event) =>
                        setValues((previous) => ({
                          ...previous,
                          [person.employeeId]: { ...form, reason: event.target.value },
                        }))
                      }
                      placeholder="Recommendation rationale *"
                      className="min-h-9 rounded-lg border border-zinc-200 px-2 text-xs"
                    />
                    <Button
                      size="sm"
                      disabled={
                        review?.status !== 'Calibrated' || !form.reason.trim() || recommendMutation.isPending
                      }
                      onClick={() =>
                        recommendMutation.mutate({
                          employeeId: person.employeeId,
                          incrementPercent: Number(form.increment),
                          promotionRecommended: form.promotion,
                          reason: form.reason,
                        })
                      }
                    >
                      Recommend
                    </Button>
                    {review?.status !== 'Calibrated' && (
                      <span className="text-xs text-amber-700">Requires a calibrated review.</span>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
          {!rows.length && (
            <div className="p-5 text-sm text-zinc-500">No employees in your review scope.</div>
          )}
        </div>
      </Card>
    </div>
  );
}
