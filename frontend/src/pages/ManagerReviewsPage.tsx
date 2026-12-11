import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { SegmentedTabs } from '../components/ui/Tabs';
import { api } from '../lib/api';

type ReviewTab = 'all' | 'kras' | 'competencies';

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

export function ManagerReviewsPage() {
  const { isPreviewMode } = useAuth();
  if (!isPreviewMode) return <LiveManagerReviewsPage />;

  return <PreviewManagerReviewsPage />;
}

function PreviewManagerReviewsPage() {
  const { activeCycle } = useAuth();
  const [tab, setTab] = useState<ReviewTab>('all');
  const [selectedReviewee, setSelectedReviewee] = useState('Aarav Mehta');
  const [l2Score, setL2Score] = useState(4);
  const [l2Rationale, setL2Rationale] = useState(
    'Consistent technical ownership and measurable latency reductions validate L1 recommendation of Exceeds Expectations (4.20).',
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const showKras = tab === 'all' || tab === 'kras';
  const showComps = tab === 'all' || tab === 'competencies';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#09090B]">Manager Reviews (L1 &amp; L2)</h1>
          <p className="text-sm text-[#52525B]">
            Reviewing: <strong className="text-[#09090B]">{selectedReviewee}</strong> ·{' '}
            {activeCycle?.fiscalYear ?? 'FY 2026-27'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select employee review"
            value={selectedReviewee}
            onChange={(e) => setSelectedReviewee(e.target.value)}
            className="min-h-[38px] rounded-xl border border-[#E4E4E7] bg-white px-3 text-xs font-semibold text-[#09090B] focus:outline-none"
          >
            <option value="Aarav Mehta">Aarav Mehta · Sr. Backend Eng</option>
            <option value="Priya Nair">Priya Nair · Senior SWE</option>
            <option value="Kavita Rao">Kavita Rao · Eng. Manager</option>
          </select>
        </div>
      </div>

      {/* Dual-Stage Review Status Banner Card */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="flex flex-col items-start gap-1.5 rounded-xl border border-[#E4E4E7] bg-[#F4F5F7]/60 p-4">
            <span className="text-[11px] font-semibold tracking-wider text-[#71717A] uppercase">
              Employee
            </span>
            <span className="text-sm font-bold text-[#09090B]">{selectedReviewee}</span>
            <span className="text-xs text-[#52525B]">Platform Engineering</span>
            <Badge tone="slate">Self Score: 4.15 / 5.00</Badge>
          </div>

          <div className="flex flex-col items-start gap-1.5 rounded-xl border border-[#E4E4E7] bg-[#F4F5F7]/60 p-4">
            <span className="text-[11px] font-semibold tracking-wider text-[#71717A] uppercase">
              L1 Direct Manager
            </span>
            <span className="text-sm font-bold text-[#09090B]">Kavita Rao</span>
            <span className="text-xs text-[#52525B]">Eng. Manager · Core Platform</span>
            <Badge tone="emerald">Approved 12 May 2026 · 4.20</Badge>
          </div>

          <div className="flex flex-col items-start gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
            <span className="text-[11px] font-semibold tracking-wider text-[#4338CA] uppercase">
              L2 Skip-Level
            </span>
            <span className="text-sm font-bold text-[#09090B]">Niraj Singh</span>
            <span className="text-xs text-[#52525B]">Engineering Director · Platform</span>
            <Badge tone="cobalt">{statusMessage ? 'L2 Review Confirmed' : 'Pending L2 Sign-Off'}</Badge>
          </div>
        </CardContent>
      </Card>

      <SegmentedTabs
        value={tab}
        onChange={setTab}
        options={[
          { id: 'all', label: 'All Sections' },
          { id: 'kras', label: 'KRA Ratings' },
          { id: 'competencies', label: 'Competencies (4)' },
        ]}
      />

      {showKras && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[11px] font-semibold text-[#E9292D]">
                  KRA 01 · WEIGHT 40%
                </span>
                <CardTitle>Platform Reliability &amp; API Latency</CardTitle>
              </div>
              <Badge tone="cobalt">Side-by-Side Comparison</Badge>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-[#E4E4E7] bg-[#F4F5F7] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#09090B]">Employee Self</span>
                <Badge tone="slate">4 / 5</Badge>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[#52525B]">
                Reduced p99 gateway latency from 420ms to 185ms via Redis caching and maintained 99.98%
                uptime.
              </p>
            </div>

            <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#09090B]">L1 Review (Kavita Rao)</span>
                <Badge tone="emerald">4 / 5</Badge>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[#52525B]">
                Verified telemetry metrics; eliminated peak-load PagerDuty alerts across core auth endpoints.
              </p>
            </div>

            <div className="rounded-xl border-2 border-[#4338CA] bg-indigo-50/20 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#4338CA]">L2 Skip-Level (Niraj Singh)</span>
                <select
                  aria-label="L2 rating"
                  value={l2Score}
                  onChange={(e) => setL2Score(Number(e.target.value))}
                  className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 font-mono text-xs font-bold text-[#4338CA] focus:outline-none"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                aria-label="L2 skip-level commentary"
                rows={3}
                value={l2Rationale}
                onChange={(e) => setL2Rationale(e.target.value)}
                className="mt-2.5 w-full rounded-lg border border-indigo-200 bg-white p-2.5 text-xs leading-relaxed text-[#09090B] focus:outline-none"
              />
              <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#4338CA]">
                <Lock className="h-3 w-3" /> Private L2 note hidden from employee
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {showComps && (
        <div className="space-y-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#09090B]">
              Core Competency Behavioral Rubric
            </h2>
            <p className="text-xs text-[#52525B]">
              4 competencies weighted at 30% of final composite rating.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {COMPETENCIES.map((c) => (
              <Card key={c.id} className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#09090B]">{c.title}</span>
                  <Badge tone={c.rating >= 5 ? 'crimson' : 'cobalt'}>{c.rating} / 5</Badge>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#52525B]">{c.rationale}</p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800"
        >
          {statusMessage}
        </div>
      )}

      {/* Action Footer */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary" onClick={() => setStatusMessage('L2 review draft saved locally.')}>
            Save Draft
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="amber"
              onClick={() => setStatusMessage('Review returned to L1 Manager Kavita Rao for recalibration.')}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Return to L1</span>
            </Button>
            <Button
              onClick={() =>
                setStatusMessage(`L2 Skip-Level review confirmed at ${l2Score}/5 for ${selectedReviewee}.`)
              }
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Confirm L2 Review</span>
            </Button>
          </div>
        </div>
      </Card>
    </div>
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
  const reviewLevel = selectedEmployee?.relationship.startsWith('Skip-Level') ? 'L2' : 'L1';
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
    enabled: Boolean(cycleId && selectedEmployeeId && reviewLevel === 'L2'),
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
    (reviewLevel === 'L1' ? (reviewQuery.data?.l1Strengths ?? '') : (reviewQuery.data?.l2Strengths ?? ''));
  const growthAreas =
    growthAreasDrafts[draftKey] ??
    (reviewLevel === 'L1'
      ? (reviewQuery.data?.l1GrowthAreas ?? '')
      : (reviewQuery.data?.l2GrowthAreas ?? ''));

  const setKraScore = (kraId: string, score: number) => {
    setKraScoreDrafts((prev) => ({
      ...prev,
      [draftKey]: { ...(prev[draftKey] ?? serverKraScores), [kraId]: score },
    }));
  };
  const setCompetencyScore = (itemId: string, score: number) => {
    setCompetencyScoreDrafts((prev) => ({
      ...prev,
      [draftKey]: { ...(prev[draftKey] ?? serverCompetencyScores), [itemId]: score },
    }));
  };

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
        privateNote: reviewLevel === 'L2' ? privateNote : null,
      };
      return reviewLevel === 'L1'
        ? api.submitL1Review(cycleId, selectedEmployeeId, request)
        : api.submitL2Review(cycleId, selectedEmployeeId, request);
    },
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['appraisal-review', cycleId, selectedEmployeeId] });
      await queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
    },
    onError: (error) => setActionError(error instanceof Error ? error.message : 'Unable to submit review.'),
  });

  if (teamQuery.isLoading) return <div className="h-80 animate-pulse rounded-2xl bg-zinc-200/70" />;
  if (teamQuery.isError) {
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Unable to load reporting-tree reviews.
      </div>
    );
  }
  if (!teamQuery.data?.length) {
    return (
      <div role="status" className="rounded-2xl border border-[#E4E4E7] bg-white p-5 text-sm text-[#52525B]">
        No employees are assigned to your review scope.
      </div>
    );
  }

  const ready =
    reviewLevel === 'L1'
      ? reviewQuery.data?.status === 'SelfSubmitted'
      : reviewQuery.data?.status === 'L1Submitted';
  const canSubmit =
    currentUser?.role === 'Manager' && ready && goalsQuery.data?.kras.length && frameworksQuery.data;
  const reviewStatus = reviewQuery.data?.status;
  const statusBanner = (() => {
    if (ready) return null;
    if (reviewStatus === 'L1Submitted' && reviewLevel === 'L1') {
      return {
        tone: 'emerald' as const,
        text: 'L1 review submitted. Waiting for L2 skip-level manager sign-off.',
      };
    }
    if (reviewStatus === 'L2Submitted') {
      return {
        tone: 'emerald' as const,
        text: 'L1 & L2 reviews submitted. Ready for HR/Manager calibration.',
      };
    }
    if (reviewStatus === 'Calibrated') {
      return { tone: 'emerald' as const, text: 'Appraisal review calibrated and finalized.' };
    }
    return {
      tone: 'amber' as const,
      text:
        reviewLevel === 'L1'
          ? 'The employee must submit their self-review before L1 can review.'
          : 'L1 must submit their review before L2 can review.',
    };
  })();

  const allCompItems = frameworksQuery.data?.flatMap((framework) => framework.items) ?? [];
  const totalKraWeight = goalsQuery.data?.kras.reduce((sum, kra) => sum + kra.weightage, 0) ?? 0;
  const liveKraAvg =
    totalKraWeight > 0
      ? (goalsQuery.data?.kras.reduce(
          (sum, kra) => sum + ((kraScores[kra.id ?? ''] ?? 3) * kra.weightage) / 100,
          0,
        ) ?? 0)
      : 0;
  const liveCompAvg =
    allCompItems.length > 0
      ? allCompItems.reduce((sum, item) => sum + (competencyScores[item.id] ?? 3), 0) / allCompItems.length
      : 0;
  const livePreviewScore =
    ready && allCompItems.length > 0 && totalKraWeight > 0 ? 0.7 * liveKraAvg + 0.3 * liveCompAvg : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#09090B]">Manager Reviews (L1 &amp; L2)</h1>
          <p className="text-sm text-[#52525B]">Persisted sequential reviews · {activeCycle?.fiscalYear}</p>
        </div>
        <select
          aria-label="Select employee review"
          value={selectedEmployeeId}
          onChange={(event) => setSelectedEmployeeIdInput(event.target.value)}
          className="min-h-[38px] rounded-xl border border-[#E4E4E7] bg-white px-3 text-xs font-semibold text-[#09090B]"
        >
          {teamQuery.data.map((person) => (
            <option key={person.employeeId} value={person.employeeId}>
              {person.fullName} · {person.relationship}
            </option>
          ))}
        </select>
      </div>

      {(goalsQuery.isLoading || reviewQuery.isLoading || frameworksQuery.isLoading) && (
        <div className="h-40 animate-pulse rounded-2xl bg-zinc-200/70" />
      )}
      {(goalsQuery.isError || reviewQuery.isError || frameworksQuery.isError) && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          Could not load the employee's goal and review data.
        </div>
      )}

      {selectedEmployee && reviewQuery.data && goalsQuery.data && frameworksQuery.data && (
        <>
          <Card>
            <CardContent className="grid gap-4 md:grid-cols-3">
              <div>
                <div className="text-xs font-semibold text-zinc-500">Employee</div>
                <div className="font-semibold">{selectedEmployee.fullName}</div>
                <Badge tone="slate">{reviewQuery.data.status}</Badge>
              </div>
              <div>
                <div className="text-xs font-semibold text-zinc-500">Review Stage</div>
                <div className="font-semibold">{reviewLevel} Manager</div>
                <div className="text-xs text-zinc-500">{selectedEmployee.relationship}</div>
              </div>
              <div>
                <div className="text-xs font-semibold text-zinc-500">
                  {livePreviewScore !== null ? 'Live Composite Preview' : 'Composite Score'}
                </div>
                <div className="font-mono text-xl font-bold">
                  {(livePreviewScore ?? reviewQuery.data.compositeScore)?.toFixed(2) ?? '—'} / 5
                </div>
              </div>
            </CardContent>
          </Card>

          {statusBanner && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-3 text-sm ${statusBanner.tone === 'emerald' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}
            >
              {statusBanner.text}
            </div>
          )}

          {goalsQuery.data.kras.map((kra) => {
            const selfRating = reviewQuery.data.selfRatings.find((rating) => rating.kraId === kra.id);
            const l1KraRating = reviewQuery.data.managerKraRatings.find(
              (rating) => rating.kraId === kra.id && rating.level === 'L1',
            );
            return (
              <Card key={kra.id}>
                <CardHeader>
                  <CardTitle>
                    {kra.title} · {kra.weightage}%
                  </CardTitle>
                </CardHeader>
                <CardContent
                  className={`grid gap-4 ${reviewLevel === 'L2' ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}
                >
                  <div className="rounded-xl bg-zinc-50 p-4">
                    <div className="text-xs font-semibold">
                      Employee self · {selfRating?.score ?? '—'} / 5
                    </div>
                    <p className="mt-2 text-sm text-zinc-600">
                      {selfRating?.achievementSummary || 'No self-appraisal submitted.'}
                    </p>
                  </div>
                  {reviewLevel === 'L2' && (
                    <div className="rounded-xl border border-zinc-200 bg-white p-4">
                      <div className="text-xs font-semibold">
                        L1 Manager rating · {l1KraRating?.score ?? '—'} / 5
                      </div>
                      <p className="mt-2 text-xs text-zinc-500">
                        {l1KraRating ? 'Verified by direct L1 manager.' : 'Awaiting L1 rating.'}
                      </p>
                    </div>
                  )}
                  <label className="text-xs font-semibold">
                    Your {reviewLevel} rating
                    <select
                      aria-label={`${reviewLevel} rating for ${kra.title}`}
                      value={kraScores[kra.id ?? ''] ?? 3}
                      disabled={!ready}
                      onChange={(event) => setKraScore(kra.id ?? '', Number(event.target.value))}
                      className="mt-2 block min-h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm"
                    >
                      {[1, 2, 3, 4, 5].map((score) => (
                        <option key={score} value={score}>
                          {score} / 5
                        </option>
                      ))}
                    </select>
                  </label>
                </CardContent>
              </Card>
            );
          })}

          {allCompItems.map((item) => {
            const l1Comp = reviewQuery.data.competencyRatings.find(
              (r) => r.competencyItemId === item.id && r.level === 'L1',
            );
            return (
              <Card key={item.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold">{item.name}</div>
                    <div className="text-xs text-zinc-500">{item.behavioralAnchors}</div>
                    {reviewLevel === 'L2' && l1Comp && (
                      <div className="mt-1 text-xs font-medium text-emerald-700">
                        L1 rating: {l1Comp.score} / 5
                      </div>
                    )}
                  </div>
                  <select
                    aria-label={`${reviewLevel} competency rating for ${item.name}`}
                    value={competencyScores[item.id] ?? 3}
                    disabled={!ready}
                    onChange={(event) => setCompetencyScore(item.id, Number(event.target.value))}
                    className="min-h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm"
                  >
                    {[1, 2, 3, 4, 5].map((score) => (
                      <option key={score} value={score}>
                        {score} / 5
                      </option>
                    ))}
                  </select>
                </div>
              </Card>
            );
          })}

          {reviewLevel === 'L2' && (reviewQuery.data.l1Strengths || reviewQuery.data.l1GrowthAreas) && (
            <Card className="p-4">
              <CardContent className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl bg-zinc-50 p-3">
                  <div className="text-xs font-semibold text-zinc-600">L1 Strengths Summary</div>
                  <p className="mt-1 text-sm text-zinc-800">{reviewQuery.data.l1Strengths || '—'}</p>
                </div>
                <div className="rounded-xl bg-zinc-50 p-3">
                  <div className="text-xs font-semibold text-zinc-600">L1 Growth Areas Summary</div>
                  <p className="mt-1 text-sm text-zinc-800">{reviewQuery.data.l1GrowthAreas || '—'}</p>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="p-4">
            <CardContent className="space-y-3">
              <label className="block text-xs font-semibold">
                Strengths
                <textarea
                  disabled={!ready}
                  value={strengths}
                  onChange={(event) =>
                    setStrengthsDrafts((prev) => ({ ...prev, [draftKey]: event.target.value }))
                  }
                  rows={3}
                  className="mt-1 w-full rounded-xl border border-zinc-200 p-3 text-sm disabled:bg-zinc-50"
                />
              </label>
              <label className="block text-xs font-semibold">
                Growth areas
                <textarea
                  disabled={!ready}
                  value={growthAreas}
                  onChange={(event) =>
                    setGrowthAreasDrafts((prev) => ({ ...prev, [draftKey]: event.target.value }))
                  }
                  rows={3}
                  className="mt-1 w-full rounded-xl border border-zinc-200 p-3 text-sm disabled:bg-zinc-50"
                />
              </label>
              {reviewLevel === 'L2' && (
                <label className="block text-xs font-semibold">
                  Private L2 note *{' '}
                  <span className="font-normal text-indigo-700">
                    (Required to submit L2 review; hidden from employee &amp; L1)
                  </span>
                  <textarea
                    disabled={!ready}
                    aria-label="L2 private note"
                    value={privateNote}
                    onChange={(event) =>
                      setPrivateNotesByEmp((prev) => ({ ...prev, [selectedEmployeeId]: event.target.value }))
                    }
                    rows={3}
                    className="mt-1 w-full rounded-xl border border-indigo-200 p-3 text-sm disabled:bg-zinc-50"
                  />
                </label>
              )}
              {reviewLevel === 'L2' &&
                privateNotesQuery.data?.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-xs text-indigo-900"
                  >
                    {note.note}
                  </div>
                ))}
              {actionError && (
                <div role="alert" className="text-sm text-red-700">
                  {actionError}
                </div>
              )}
              <div className="flex justify-end">
                <Button
                  disabled={
                    !canSubmit || submitMutation.isPending || (reviewLevel === 'L2' && !privateNote.trim())
                  }
                  onClick={() => submitMutation.mutate()}
                >
                  {submitMutation.isPending ? 'Submitting…' : `Submit ${reviewLevel} Review`}
                </Button>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
