import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileText, Link2, Save, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { api } from '../lib/api';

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
        .filter((rating) => rating.level === 'Self')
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
    onError: (error) => setSaveError(error instanceof Error ? error.message : 'Unable to save self-review.'),
  });
  const submitMutation = useMutation({
    mutationFn: () => api.submitMySelfAppraisal(cycleId),
    onSuccess: async () => {
      setSaveError(null);
      setConfirmOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['my-appraisal-review', cycleId] });
    },
    onError: (error) =>
      setSaveError(error instanceof Error ? error.message : 'Unable to submit self-review.'),
  });
  const isSubmitted = isPreviewMode
    ? submitted
    : reviewQuery.data?.status !== 'NotStarted' &&
      reviewQuery.data?.status !== 'SelfDraft' &&
      Boolean(reviewQuery.data);

  const weightedScore = useMemo(() => {
    const kraAvg = kras.reduce((acc, k) => acc + k.rating * (k.weightage / 100), 0);
    const compAvg = comps.length ? comps.reduce((acc, c) => acc + c.rating, 0) / comps.length : 0;
    const kraWeight = reviewQuery.data?.kraWeightPercent ?? 70;
    const competencyWeight = reviewQuery.data?.competencyWeightPercent ?? 30;
    const score = kraAvg * (kraWeight / 100) + compAvg * (competencyWeight / 100);
    return (Math.round((score + 1e-9) * 100) / 100).toFixed(2);
  }, [comps, kras, reviewQuery.data?.competencyWeightPercent, reviewQuery.data?.kraWeightPercent]);

  const compAvg = useMemo(
    () => (comps.length ? comps.reduce((acc, c) => acc + c.rating, 0) / comps.length : 0).toFixed(2),
    [comps],
  );

  const updateKra = (id: string, patch: Partial<KraDraft>) => {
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

  const updateComp = (id: string, rating: number) => {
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

  if (!isPreviewMode && (goalsQuery.isLoading || reviewQuery.isLoading || frameworksQuery.isLoading)) {
    return <div className="h-80 animate-pulse rounded-2xl bg-zinc-200/70" />;
  }

  if (!isPreviewMode && (goalsQuery.isError || reviewQuery.isError || frameworksQuery.isError)) {
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Unable to load your self-review. Verify the appraisal service and approved goal plan are available.
      </div>
    );
  }

  if (!isPreviewMode && (!goalsQuery.data?.id || !['Approved', 'Locked'].includes(goalsQuery.data.status))) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
      >
        Self-review opens after your goal plan is approved. Contact your manager if you believe this is
        incorrect.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#09090B]">Self-Review</h1>
          <p className="text-sm text-[#52525B]">
            {currentUser?.fullName ?? 'Aarav Mehta'} · {activeCycle?.fiscalYear ?? 'FY 2026-27'} · Approved
            KRAs locked as baseline targets
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={isSubmitted ? 'emerald' : 'blue'}>
            {reviewQuery.data?.status === 'Calibrated'
              ? 'Calibrated & Released'
              : reviewQuery.data?.status === 'L1Submitted' || reviewQuery.data?.status === 'L2Submitted'
                ? 'In Manager Calibration'
                : isSubmitted
                  ? 'Submitted to L1'
                  : 'Draft'}
          </Badge>
        </div>
      </div>

      {!isPreviewMode && reviewQuery.data?.status === 'Calibrated' && (
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Final Calibrated Appraisal Summary</CardTitle>
              <Badge tone="emerald">
                Final Composite: {reviewQuery.data.compositeScore?.toFixed(2) ?? '—'} / 5.00
              </Badge>
            </div>
            <CardDescription>
              Released after HR calibration. Confidential L2 private notes remain excluded.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2 text-xs">
            <div className="rounded-xl border border-emerald-200 bg-white p-3">
              <div className="font-semibold text-zinc-900">Strengths Highlighted</div>
              <p className="mt-1 text-zinc-700">
                {reviewQuery.data.l2Strengths ||
                  reviewQuery.data.l1Strengths ||
                  'Confirmed during cycle calibration.'}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-white p-3">
              <div className="font-semibold text-zinc-900">Growth Focus Areas</div>
              <p className="mt-1 text-zinc-700">
                {reviewQuery.data.l2GrowthAreas ||
                  reviewQuery.data.l1GrowthAreas ||
                  'Discussed in manager review.'}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {!isPreviewMode &&
        (reviewQuery.data?.status === 'L1Submitted' || reviewQuery.data?.status === 'L2Submitted') && (
          <div
            role="status"
            className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-medium text-indigo-900"
          >
            Manager evaluations are underway. Uncalibrated L1/L2 scores and feedback stay sealed until HR
            finalizes cycle calibration.
          </div>
        )}

      {/* Top Weighted Score Summary Card */}
      <Card>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold tracking-wider text-[#71717A] uppercase">
              Calculated Self-Score Preview (70% KRA · 30% Comp)
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="whitespace-nowrap font-mono text-3xl font-bold text-[#09090B] tabular-nums">
                {weightedScore} / 5.00
              </span>
              <Badge tone="slate">
                {kras.length}/{kras.length} KRAs · {comps.length}/{comps.length} Competencies
              </Badge>
            </div>
          </div>

          {!isSubmitted && !isPreviewMode && (
            <Button
              variant="secondary"
              disabled={saveMutation.isPending || kras.some((kra) => !kra.summary.trim())}
              onClick={() => saveMutation.mutate()}
              className="w-full sm:w-auto"
            >
              <Save className="h-4 w-4" />
              <span>{saveMutation.isPending ? 'Saving…' : 'Save Draft'}</span>
            </Button>
          )}
          <Button
            disabled={isSubmitted || submitMutation.isPending}
            onClick={() => setConfirmOpen(true)}
            className="w-full sm:w-auto"
          >
            {isSubmitted ? <CheckCircle2 className="h-4 w-4" /> : <Send className="h-4 w-4" />}
            <span>{isSubmitted ? 'Self-Review Submitted' : 'Submit Self-Review'}</span>
          </Button>
        </CardContent>
      </Card>

      {saveError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800"
        >
          {saveError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* KRA Self-Rating Cards */}
        <div className="space-y-4 lg:col-span-8">
          {kras.map((kra) => (
            <Card key={kra.id}>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-semibold text-[#E9292D]">{kra.code}</span>
                  <CardTitle className="mt-0.5">
                    {kra.title} — {kra.weightage}%
                  </CardTitle>
                </div>
                <Badge tone="crimson">{kra.rating}/5</Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="mb-2 text-xs font-semibold text-[#52525B]">
                    Self-Rating (1 = Developing, 5 = Role Model)
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <button
                        key={score}
                        type="button"
                        disabled={isSubmitted}
                        onClick={() => updateKra(kra.id, { rating: score })}
                        className={`min-h-[38px] rounded-xl border font-mono text-xs font-semibold transition-colors ${
                          kra.rating === score
                            ? 'border-[#E9292D] bg-[#E9292D] text-white'
                            : 'border-[#E4E4E7] bg-[#F4F5F7] text-[#52525B] hover:border-zinc-400'
                        }`}
                      >
                        {score}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    className="mb-1.5 block text-xs font-semibold text-[#52525B]"
                    htmlFor={`summary-${kra.id}`}
                  >
                    Achievement Summary &amp; Measurable Impact
                  </label>
                  <textarea
                    id={`summary-${kra.id}`}
                    rows={4}
                    readOnly={isSubmitted}
                    value={kra.summary}
                    onChange={(e) => updateKra(kra.id, { summary: e.target.value })}
                    className="w-full rounded-xl border border-[#E4E4E7] bg-[#F4F5F7]/60 p-3 text-sm leading-relaxed text-[#09090B] focus:border-[#E9292D] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {kra.evidence.map((ev) => (
                    <Badge key={ev} tone="cobalt">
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
                        onChange={(event) =>
                          updateKra(kra.id, {
                            evidence: event.target.value
                              .split('\n')
                              .map((value) => value.trim())
                              .filter(Boolean),
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-white p-2.5 text-xs font-normal text-[#09090B]"
                      />
                    </label>
                  )}
                  {!isSubmitted && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#71717A]">
                      <FileText className="h-3 w-3" /> Linked to cycle audit snapshot
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Competency Summary Card */}
        <div className="lg:col-span-4">
          <Card className="lg:sticky lg:top-20">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Competency Summary</CardTitle>
                <Badge tone="cobalt">{compAvg} / 5.00 avg</Badge>
              </div>
              <CardDescription>
                {comps.length} of {comps.length} Core Competencies Assessed
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {comps.map((comp) => (
                <div key={comp.id} className="rounded-xl border border-[#E4E4E7] bg-[#F4F5F7]/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#09090B]">{comp.name}</span>
                    <Badge tone={comp.rating >= 5 ? 'crimson' : 'slate'}>{comp.rating}/5</Badge>
                  </div>
                  <div className="mt-2 grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        key={val}
                        type="button"
                        disabled={isSubmitted}
                        onClick={() => updateComp(comp.id, val)}
                        className={`min-h-[30px] rounded-lg border font-mono text-[11px] font-semibold ${
                          comp.rating === val
                            ? 'border-[#4338CA] bg-[#4338CA] text-white'
                            : 'border-[#E4E4E7] bg-white text-[#52525B]'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit Self-Review for L1 Manager Evaluation?"
        description="Once submitted, your L1 manager will review your ratings and comments before routing to L2 skip-level sign-off."
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
            Cancel
          </Button>
          <Button
            disabled={submitMutation.isPending}
            onClick={() => {
              if (isPreviewMode) {
                setSubmitted(true);
                setConfirmOpen(false);
              } else {
                if (kras.some((kra) => !kra.summary.trim())) {
                  setSaveError('Add an achievement summary for every KRA before submitting.');
                  setConfirmOpen(false);
                  return;
                }
                saveMutation.mutate(undefined, {
                  onSuccess: () => submitMutation.mutate(),
                });
              }
            }}
          >
            {submitMutation.isPending ? 'Submitting…' : 'Confirm Submission'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
