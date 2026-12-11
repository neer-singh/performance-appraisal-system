import { useMemo, useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { EChartsOption } from 'echarts';
import { History, Lock, Plus, Unlock } from 'lucide-react';
import { EChartBox } from '../components/charts/EChartBox';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { SegmentedTabs } from '../components/ui/Tabs';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

interface RosterRow {
  id: string;
  name: string;
  title: string;
  l1Score: number;
  band: number;
  bandLabel: string;
  nineBox: string;
  status: 'Lock Ready' | 'Calibrated' | 'Pending';
}

const INITIAL_ROSTER: RosterRow[] = [
  {
    id: 'emp-priya',
    name: 'Priya Nair',
    title: 'Senior SWE · Platform',
    l1Score: 4.6,
    band: 5,
    bandLabel: '5 · Role Model',
    nineBox: 'Star',
    status: 'Lock Ready',
  },
  {
    id: 'emp-kavita',
    name: 'Kavita Rao',
    title: 'Eng. Manager · Core Platform',
    l1Score: 4.3,
    band: 4,
    bandLabel: '4 · Strong',
    nineBox: 'High Impact',
    status: 'Calibrated',
  },
  {
    id: 'emp-aarav',
    name: 'Aarav Mehta',
    title: 'Sr. Backend Eng · Platform',
    l1Score: 4.2,
    band: 3,
    bandLabel: '3 · Proficient',
    nineBox: 'Core',
    status: 'Pending',
  },
];

const BAND_OPTIONS = [
  { band: 5, label: '5 · Role Model' },
  { band: 4, label: '4 · Strong' },
  { band: 3, label: '3 · Proficient' },
  { band: 2, label: '2 · Emerging' },
  { band: 1, label: '1 · Developing' },
];

const TARGET_DISTRIBUTION = [10, 15, 45, 20, 10];
const BAND_SHORT = ['1 · Dev', '2 · Emg', '3 · Prof', '4 · Strg', '5 · Role'];

export function CalibrationPage() {
  const { isPreviewMode } = useAuth();
  return isPreviewMode ? <PreviewCalibrationPage /> : <LiveCalibrationPage />;
}

function PreviewCalibrationPage() {
  const [roster, setRoster] = useState<RosterRow[]>(INITIAL_ROSTER);
  const [locked, setLocked] = useState(false);
  const [mobileView, setMobileView] = useState<'distribution' | 'roster' | 'ninebox'>('distribution');

  const actualDistribution = useMemo(() => {
    const counts = [0, 0, 0, 0, 0];
    roster.forEach((r) => {
      const idx = Math.max(0, Math.min(4, r.band - 1));
      counts[idx] += 1;
    });
    const total = Math.max(1, roster.length);
    return counts.map((c) => Math.round((c / total) * 100));
  }, [roster]);

  const bellOption = useMemo<EChartsOption>(
    () => ({
      tooltip: { trigger: 'axis' },
      legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#52525B' } },
      grid: { left: 36, right: 16, top: 32, bottom: 28 },
      xAxis: {
        type: 'category',
        data: BAND_SHORT,
        axisLabel: { fontSize: 11, color: '#52525B' },
      },
      yAxis: {
        type: 'value',
        max: 60,
        axisLabel: { formatter: '{value}%', fontSize: 11, color: '#71717A' },
      },
      series: [
        {
          name: 'Actual %',
          type: 'bar',
          barWidth: '34%',
          data: actualDistribution,
          itemStyle: { color: '#E9292D', borderRadius: [6, 6, 0, 0] },
        },
        {
          name: 'Target %',
          type: 'bar',
          barWidth: '34%',
          data: TARGET_DISTRIBUTION,
          itemStyle: { color: '#E4E4E7', borderRadius: [6, 6, 0, 0] },
        },
      ],
    }),
    [actualDistribution],
  );

  const handleBandChange = (id: string, nextBand: number) => {
    if (locked) return;
    const found = BAND_OPTIONS.find((b) => b.band === nextBand);
    setRoster((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              band: nextBand,
              bandLabel: found?.label ?? r.bandLabel,
              status: 'Calibrated',
            }
          : r,
      ),
    );
  };

  const nineBoxCells = [
    ['Enigma', 'Growth', 'Star'],
    ['Dilemma', 'Core', 'High Impact'],
    ['Underperformer', 'Effective', 'Trusted Pro'],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#09090B]">Calibration &amp; 9-Box</h1>
          <p className="text-sm text-[#52525B]">
            Review calibrated performance ratings against enterprise Bell-Curve targets before lock.
          </p>
        </div>
        <Button onClick={() => setLocked((v) => !v)} variant={locked ? 'cobalt' : 'primary'}>
          {locked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
          <span>{locked ? 'Unlock Calibration' : 'Lock Calibration'}</span>
        </Button>
      </div>

      {/* Mobile Tab Switcher */}
      <div className="lg:hidden">
        <SegmentedTabs
          value={mobileView}
          onChange={setMobileView}
          options={[
            { id: 'distribution', label: 'Distribution' },
            { id: 'roster', label: `Roster (${roster.length})` },
            { id: 'ninebox', label: '9-Box' },
          ]}
        />
      </div>

      {/* Top Row: Bell Curve + 9-Box */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className={`lg:col-span-7 ${mobileView !== 'distribution' ? 'hidden lg:block' : ''}`}>
          <CardHeader>
            <CardTitle>Rating Bell-Curve Distribution</CardTitle>
            <CardDescription>Actual team calibration vs. enterprise target guideline</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <EChartBox option={bellOption} height={240} />
            <div className="grid grid-cols-5 gap-2">
              {BAND_SHORT.map((lbl, idx) => (
                <div
                  key={lbl}
                  className="rounded-xl border border-[#E4E4E7] bg-[#F4F5F7] px-2 py-2 text-center"
                >
                  <div className="text-[11px] font-bold text-[#09090B]">{lbl}</div>
                  <div className="mt-1 font-mono text-[10px] leading-tight text-[#52525B]">
                    <div>T {TARGET_DISTRIBUTION[idx]}%</div>
                    <div className="font-semibold text-[#E9292D]">A {actualDistribution[idx]}%</div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className={`lg:col-span-5 ${mobileView !== 'ninebox' ? 'hidden lg:block' : ''}`}>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>3×3 9-Box Talent Matrix</CardTitle>
              <Badge tone="slate">{roster.length} Mapped</Badge>
            </div>
            <CardDescription>Performance (X) vs. Potential (Y)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-2">
              {nineBoxCells.flat().map((cell) => {
                const members = roster.filter((r) => r.nineBox === cell);
                return (
                  <div
                    key={cell}
                    className={`min-h-[82px] rounded-xl border p-2.5 ${
                      cell === 'Star'
                        ? 'border-red-200 bg-red-50/40'
                        : cell === 'High Impact'
                          ? 'border-sky-200 bg-sky-50/40'
                          : cell === 'Core'
                            ? 'border-indigo-200 bg-indigo-50/40'
                            : 'border-[#E4E4E7] bg-[#F4F5F7]/50'
                    }`}
                  >
                    <div className="text-[10px] font-semibold text-[#52525B]">{cell}</div>
                    <div className="mt-1.5 flex flex-col gap-1">
                      {members.map((m) => (
                        <span
                          key={m.id}
                          className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-white ${
                            cell === 'Star'
                              ? 'bg-[#E9292D]'
                              : cell === 'High Impact'
                                ? 'bg-sky-700'
                                : 'bg-[#4338CA]'
                          }`}
                        >
                          {m.name}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Roster Calibration & Moderation */}
      <Card className={mobileView !== 'roster' ? 'hidden lg:block' : ''}>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Roster Calibration &amp; Moderation</CardTitle>
              <CardDescription>
                Manual overrides record audit reason on final calibration lock.
              </CardDescription>
            </div>
            <Badge tone={locked ? 'emerald' : 'amber'}>{locked ? 'Locked' : 'Moderation Open'}</Badge>
          </div>
        </CardHeader>

        {/* Mobile Stacked Cards */}
        <div className="divide-y divide-[#F4F4F5] md:hidden">
          {roster.map((r) => (
            <div key={r.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#09090B]">{r.name}</div>
                  <div className="text-xs text-[#52525B]">{r.title}</div>
                </div>
                <Badge
                  tone={
                    r.status === 'Lock Ready' ? 'emerald' : r.status === 'Calibrated' ? 'cobalt' : 'amber'
                  }
                >
                  {r.status}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[#52525B]">L1 Score: {r.l1Score.toFixed(1)}</span>
                <select
                  aria-label={`Calibrated rating for ${r.name}`}
                  disabled={locked}
                  value={r.band}
                  onChange={(e) => handleBandChange(r.id, Number(e.target.value))}
                  className="min-w-[155px] rounded-xl border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#09090B]"
                >
                  {BAND_OPTIONS.map((b) => (
                    <option key={b.band} value={b.band}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F4F5F7] font-mono text-[11px] font-semibold text-[#52525B] uppercase">
              <tr>
                <th className="px-5 py-3">Employee</th>
                <th className="px-5 py-3">L1 Score</th>
                <th className="px-5 py-3">Calibrated Rating</th>
                <th className="px-5 py-3">9-Box</th>
                <th className="px-5 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4F4F5]">
              {roster.map((r) => (
                <tr key={r.id} className="hover:bg-[#F4F5F7]/50">
                  <td className="px-5 py-3.5">
                    <div className="font-semibold text-[#09090B]">{r.name}</div>
                    <div className="text-xs text-[#52525B]">{r.title}</div>
                  </td>
                  <td className="px-5 py-3.5 font-mono text-sm font-semibold tabular-nums">
                    {r.l1Score.toFixed(1)}
                  </td>
                  <td className="px-5 py-3.5">
                    <select
                      aria-label={`Calibrated rating for ${r.name}`}
                      disabled={locked}
                      value={r.band}
                      onChange={(e) => handleBandChange(r.id, Number(e.target.value))}
                      className="min-w-[172px] rounded-xl border border-[#E4E4E7] bg-white py-2 pl-3 pr-8 text-xs font-semibold text-[#09090B] focus:border-[#E9292D] focus:outline-none disabled:opacity-60"
                    >
                      {BAND_OPTIONS.map((b) => (
                        <option key={b.band} value={b.band}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-5 py-3.5 text-xs font-semibold text-[#52525B]">{r.nineBox}</td>
                  <td className="px-5 py-3.5 text-right">
                    <Badge
                      tone={
                        r.status === 'Lock Ready' ? 'emerald' : r.status === 'Calibrated' ? 'cobalt' : 'amber'
                      }
                    >
                      {r.status}
                    </Badge>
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

const sessionFormSchema = z.object({
  name: z.string().trim().min(2, 'Session name must be at least 2 characters').max(160),
});
type SessionFormValues = z.infer<typeof sessionFormSchema>;

function LiveCalibrationPage() {
  const { currentUser, activeCycle, selectedUserId } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const canAccessCalibration = currentUser?.role === 'Manager' || currentUser?.role === 'Admin';
  const storageKey = `pas_calibration_session_${cycleId}`;
  const [selectedSessionByCycle, setSelectedSessionByCycle] = useState<Record<string, string>>({});
  const [newSessionOpen, setNewSessionOpen] = useState(false);
  const {
    register: registerSession,
    handleSubmit: handleSessionSubmit,
    reset: resetSessionForm,
    formState: { errors: sessionErrors, isValid: isSessionValid },
  } = useForm<SessionFormValues>({
    resolver: zodResolver(sessionFormSchema),
    mode: 'onChange',
    defaultValues: { name: '' },
  });
  const [auditTarget, setAuditTarget] = useState<{ employeeId: string; name: string } | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [performances, setPerformances] = useState<Record<string, number>>({});
  const [potentials, setPotentials] = useState<Record<string, number>>({});
  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, selectedUserId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId && canAccessCalibration),
  });
  const sessionsQuery = useQuery({
    queryKey: ['calibration-sessions', cycleId, selectedUserId],
    queryFn: () => api.getCalibrationSessions(cycleId),
    enabled: Boolean(cycleId && canAccessCalibration),
  });
  const candidateSessionId = selectedSessionByCycle[cycleId] ?? localStorage.getItem(storageKey) ?? '';
  const sessionId = sessionsQuery.data
    ? sessionsQuery.data.some((session) => session.id === candidateSessionId)
      ? candidateSessionId
      : (sessionsQuery.data[0]?.id ?? '')
    : candidateSessionId;
  const reviewQueries = useQueries({
    queries: (teamQuery.data ?? []).map((person) => ({
      queryKey: ['appraisal-review', cycleId, person.employeeId, selectedUserId],
      queryFn: () => api.getEmployeeAppraisalReview(cycleId, person.employeeId),
      enabled: Boolean(cycleId),
    })),
  });
  const adjustmentsQuery = useQuery({
    queryKey: ['calibration-adjustments', cycleId, sessionId, selectedUserId],
    queryFn: () => api.getCalibrationAdjustments(cycleId, sessionId),
    enabled: Boolean(cycleId && sessionId && canAccessCalibration),
    retry: false,
  });
  const auditQuery = useQuery({
    queryKey: ['calibration-audit', cycleId, sessionId, auditTarget?.employeeId],
    queryFn: () => api.getCalibrationAudit(cycleId, sessionId, auditTarget!.employeeId),
    enabled: Boolean(cycleId && sessionId && auditTarget),
  });
  const createSessionMutation = useMutation({
    mutationFn: (sessionName?: string) =>
      api.createCalibrationSession(
        cycleId,
        sessionName?.trim() || `${activeCycle?.fiscalYear ?? 'Appraisal'} Calibration`,
      ),
    onSuccess: async (createdSessionId) => {
      localStorage.setItem(storageKey, createdSessionId);
      setSelectedSessionByCycle((prev) => ({ ...prev, [cycleId]: createdSessionId }));
      setNewSessionOpen(false);
      resetSessionForm({ name: '' });
      await queryClient.invalidateQueries({ queryKey: ['calibration-adjustments', cycleId] });
      await queryClient.invalidateQueries({ queryKey: ['calibration-sessions', cycleId] });
    },
  });
  const adjustmentMutation = useMutation({
    mutationFn: (input: { employeeId: string; performance: number; potential: number; reason: string }) =>
      api.saveCalibrationAdjustment(cycleId, sessionId, input.employeeId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['calibration-adjustments', cycleId, sessionId] });
    },
  });
  const finalizeMutation = useMutation({
    mutationFn: (employeeId: string) => api.calibrateReview(cycleId, employeeId),
    onSuccess: async (_review, employeeId) => {
      await queryClient.invalidateQueries({ queryKey: ['appraisal-review', cycleId, employeeId] });
    },
  });

  if (!canAccessCalibration)
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600">
        Calibration is available to managers and HR only.
      </div>
    );
  if (teamQuery.isLoading) return <div className="h-80 animate-pulse rounded-2xl bg-zinc-200/70" />;
  if (teamQuery.isError)
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Unable to load calibration roster.
      </div>
    );
  const people = teamQuery.data ?? [];
  const reviews = new Map(people.map((person, index) => [person.employeeId, reviewQueries[index]?.data]));
  const latest = new Map<string, NonNullable<typeof adjustmentsQuery.data>[number]>();
  for (const adjustment of adjustmentsQuery.data ?? []) latest.set(adjustment.employeeId, adjustment);
  const roster = people.map((person) => {
    const review = reviews.get(person.employeeId);
    const adjustment = latest.get(person.employeeId);
    const score = review?.compositeScore ?? 0;
    const band = adjustment
      ? Math.max(1, Math.min(5, 2 * adjustment.performance - 1))
      : Math.max(1, Math.min(5, Math.round(score) || 3));
    const bandLabel = BAND_OPTIONS.find((option) => option.band === band)?.label ?? '3 · Proficient';
    const nineBox = adjustment
      ? `${['Low', 'Moderate', 'High'][adjustment.potential - 1]} Potential · ${['Low', 'Medium', 'High'][adjustment.performance - 1]} Performance`
      : 'Pending Calibration';
    return {
      id: person.employeeId,
      name: person.fullName,
      title: person.designation,
      l1Score: score,
      band,
      bandLabel,
      nineBox,
      status: adjustment ? ('Calibrated' as const) : ('Pending' as const),
      performance: adjustment?.performance ?? Math.max(1, Math.min(3, Math.round(score) - 2 || 2)),
      potential: adjustment?.potential ?? 2,
    };
  });
  const distributions = Array.from({ length: 5 }, (_, i) => {
    const scored = roster.filter((row) => row.l1Score > 0);
    return scored.length
      ? Math.round((scored.filter((row) => row.band === i + 1).length / scored.length) * 100)
      : 0;
  });
  const nineBoxCells = [
    [
      'Low Potential · High Performance',
      'Moderate Potential · High Performance',
      'High Potential · High Performance',
    ],
    [
      'Low Potential · Medium Performance',
      'Moderate Potential · Medium Performance',
      'High Potential · Medium Performance',
    ],
    [
      'Low Potential · Low Performance',
      'Moderate Potential · Low Performance',
      'High Potential · Low Performance',
    ],
  ];
  const chartOption: EChartsOption = {
    tooltip: { trigger: 'axis' },
    legend: { top: 0, right: 0 },
    grid: { left: 36, right: 16, top: 32, bottom: 28 },
    xAxis: { type: 'category', data: BAND_SHORT },
    yAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
    series: [
      { name: 'Actual %', type: 'bar', data: distributions, itemStyle: { color: '#E9292D' } },
      { name: 'Target %', type: 'bar', data: TARGET_DISTRIBUTION, itemStyle: { color: '#D4D4D8' } },
    ],
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#09090B]">Calibration &amp; 9-Box</h1>
          <p className="text-sm text-[#52525B]">
            Cycle-scoped adjustments are audited with required reasons.
          </p>
        </div>
        {currentUser?.role === 'Admin' && (
          <Button disabled={createSessionMutation.isPending} onClick={() => setNewSessionOpen(true)}>
            <Plus className="h-4 w-4" />
            <span>New Calibration Session</span>
          </Button>
        )}
      </div>
      {sessionsQuery.isLoading && <div className="h-10 animate-pulse rounded-xl bg-zinc-100" />}
      {sessionsQuery.isError && (
        <div role="alert" className="text-sm text-red-700">
          Unable to load calibration sessions.
        </div>
      )}
      {!!sessionsQuery.data?.length && (
        <label className="block max-w-lg text-xs font-semibold text-zinc-600">
          Calibration session
          <select
            aria-label="Calibration session"
            value={sessionId}
            onChange={(event) => {
              setSelectedSessionByCycle((prev) => ({ ...prev, [cycleId]: event.target.value }));
              localStorage.setItem(storageKey, event.target.value);
            }}
            className="mt-1 min-h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm"
          >
            {sessionsQuery.data.map((session) => (
              <option key={session.id} value={session.id}>
                {session.name} · {new Date(session.createdAtUtc).toLocaleDateString()}
              </option>
            ))}
          </select>
        </label>
      )}
      {!sessionId && !sessionsQuery.isLoading && !sessionsQuery.isError && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          An Admin must create a calibration session before adjustments can be saved.
        </div>
      )}
      {adjustmentsQuery.isError && (
        <div role="alert" className="text-sm text-red-700">
          {adjustmentsQuery.error instanceof Error
            ? adjustmentsQuery.error.message
            : 'Unable to load calibration adjustments.'}
        </div>
      )}
      {createSessionMutation.isError && (
        <div role="alert" className="text-sm text-red-700">
          Unable to create calibration session.
        </div>
      )}
      {adjustmentMutation.isError && (
        <div role="alert" className="text-sm text-red-700">
          {adjustmentMutation.error instanceof Error
            ? adjustmentMutation.error.message
            : 'Unable to save adjustment.'}
        </div>
      )}
      {finalizeMutation.isError && (
        <div role="alert" className="text-sm text-red-700">
          {finalizeMutation.error instanceof Error
            ? finalizeMutation.error.message
            : 'Unable to finalize appraisal calibration.'}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Rating Distribution</CardTitle>
            <CardDescription>Actual calibrated review scores vs. guideline.</CardDescription>
          </CardHeader>
          <CardContent>
            <EChartBox option={chartOption} height={260} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>3×3 9-Box Talent Matrix</CardTitle>
            <CardDescription>Potential vs. performance from persisted adjustments.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-2">
            {nineBoxCells.flat().map((cell) => {
              const members = roster.filter((row) => row.nineBox === cell);
              return (
                <div key={cell} className="min-h-24 rounded-xl border border-zinc-200 bg-zinc-50 p-2 text-xs">
                  <div className="font-semibold">{cell}</div>
                  <div className="mt-2 space-y-1">
                    {members.map((member) => (
                      <div key={member.id}>{member.name}</div>
                    ))}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Review Calibration Roster</CardTitle>
          <CardDescription>
            Use a 1–3 scale for performance and potential. Every override requires a reason.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {roster.map((person) => (
            <div
              key={person.id}
              className="grid gap-3 rounded-xl border border-zinc-200 p-3 md:grid-cols-[1.4fr_1fr_1fr_1fr_2fr_auto] md:items-center"
            >
              <div>
                <div className="font-semibold">{person.name}</div>
                <div className="text-xs text-zinc-500">
                  {person.title} · {reviews.get(person.id)?.status ?? 'Review unavailable'}
                </div>
              </div>
              <Badge tone="slate">Composite {person.l1Score ? person.l1Score.toFixed(2) : '—'}</Badge>
              <select
                aria-label={`Performance for ${person.name}`}
                value={performances[person.id] ?? person.performance}
                disabled={!sessionId || adjustmentMutation.isPending}
                onChange={(event) =>
                  setPerformances((previous) => ({ ...previous, [person.id]: Number(event.target.value) }))
                }
                className="min-h-9 rounded-lg border border-zinc-200 bg-white px-2 text-xs"
              >
                <option value={1}>Performance 1 · Low</option>
                <option value={2}>Performance 2 · Medium</option>
                <option value={3}>Performance 3 · High</option>
              </select>
              <select
                aria-label={`Potential for ${person.name}`}
                value={potentials[person.id] ?? person.potential}
                disabled={!sessionId || adjustmentMutation.isPending}
                onChange={(event) =>
                  setPotentials((previous) => ({ ...previous, [person.id]: Number(event.target.value) }))
                }
                className="min-h-9 rounded-lg border border-zinc-200 bg-white px-2 text-xs"
              >
                <option value={1}>Potential 1 · Low</option>
                <option value={2}>Potential 2 · Medium</option>
                <option value={3}>Potential 3 · High</option>
              </select>
              <input
                aria-label={`Calibration reason for ${person.name}`}
                value={reasons[person.id] ?? ''}
                onChange={(event) =>
                  setReasons((previous) => ({ ...previous, [person.id]: event.target.value }))
                }
                placeholder="Reason for override *"
                className="min-h-9 rounded-lg border border-zinc-200 px-2 text-xs"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  disabled={!sessionId || !reasons[person.id]?.trim() || adjustmentMutation.isPending}
                  onClick={() => {
                    adjustmentMutation.mutate({
                      employeeId: person.id,
                      performance: performances[person.id] ?? person.performance,
                      potential: potentials[person.id] ?? person.potential,
                      reason: reasons[person.id],
                    });
                  }}
                >
                  Save
                </Button>
                {sessionId && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setAuditTarget({ employeeId: person.id, name: person.name })}
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>Audit</span>
                  </Button>
                )}
                {currentUser?.role === 'Admin' && reviews.get(person.id)?.status === 'L2Submitted' && (
                  <Button
                    size="sm"
                    disabled={finalizeMutation.isPending}
                    onClick={() => finalizeMutation.mutate(person.id)}
                  >
                    Finalize Review
                  </Button>
                )}
              </div>
            </div>
          ))}
          {!roster.length && (
            <div className="text-sm text-zinc-500">No employees in your calibration scope.</div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={newSessionOpen}
        onClose={() => setNewSessionOpen(false)}
        title="Create Calibration Session"
        description="Start a new committee calibration session for the active cycle."
      >
        <form
          className="space-y-3"
          onSubmit={handleSessionSubmit((data) => {
            createSessionMutation.mutate(data.name);
          })}
        >
          <label className="block text-xs font-semibold">
            Session Name *
            <input
              {...registerSession('name')}
              placeholder="e.g., Engineering Q4 Calibration"
              className="mt-1 min-h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm"
            />
            {sessionErrors.name && (
              <span className="mt-1 block text-xs text-red-600">{sessionErrors.name.message}</span>
            )}
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setNewSessionOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!isSessionValid || createSessionMutation.isPending}>
              Create Session
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(auditTarget)}
        onClose={() => setAuditTarget(null)}
        title={`Calibration Audit — ${auditTarget?.name ?? ''}`}
        description="Immutable append-only log of 9-box placement changes and justifications."
      >
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {auditQuery.isLoading && <div className="h-16 animate-pulse rounded-lg bg-zinc-100" />}
          {auditQuery.data?.map((entry, idx) => (
            <div key={idx} className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
              <div className="flex items-center justify-between font-semibold text-zinc-900">
                <span>{entry.action}</span>
                <span className="text-zinc-500">{new Date(entry.createdAtUtc).toLocaleString()}</span>
              </div>
              <div className="mt-1 text-zinc-700">{entry.reason}</div>
            </div>
          ))}
          {!auditQuery.isLoading && (auditQuery.data ?? []).length === 0 && (
            <div className="text-xs text-zinc-500">No overrides logged yet in this session.</div>
          )}
        </div>
      </Modal>
    </div>
  );
}
