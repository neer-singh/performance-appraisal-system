import React, { useMemo, useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { EChartsOption } from 'echarts';
import { History, Lock, Plus, Unlock } from 'lucide-react';
import { EChartBox } from '@/components/charts/EChartBox';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FieldError,
  Flex,
  Grid,
  LoadingSkeleton,
  Modal,
  PageHeader,
  SegmentedTabs,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { getNineBoxPlacement, getPerformanceBand, isManagerOrAdmin } from '@/lib/appraisalUtils';
import { formatDateTime, getErrorMessage } from '@/lib/utils';
import { AppraisalReviewStatus, BadgeTone, UserRole } from '@/types/enums';
import type { AppraisalReviewDto } from '@/types/api';

enum CalibrationMobileTab {
  Distribution = 'distribution',
  Roster = 'roster',
  NineBox = 'ninebox',
}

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

interface LiveCalibrationRow {
  id: string;
  name: string;
  title: string;
  l1Score: number;
  band: number;
  bandLabel: string;
  nineBox: string;
  status: 'Calibrated' | 'Pending';
  performance: number;
  potential: number;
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

function PreviewMobileRosterCard({
  row,
  locked,
  onBandChange,
}: {
  row: RosterRow;
  locked: boolean;
  onBandChange: (id: string, nextBand: number) => void;
}) {
  const handleSelectBandOverride = (event: React.ChangeEvent<HTMLSelectElement>) => {
    onBandChange(row.id, Number(event.target.value));
  };

  return (
    <Flex className="space-y-3 p-4" direction="col">
      <Flex direction="row" align="start" justify="between" gap="2">
        <Flex direction="col">
          <Flex className="text-sm font-bold text-[#09090B]">{row.name}</Flex>
          <Flex className="text-xs text-[#52525B]">{row.title}</Flex>
        </Flex>
        <Badge
          tone={
            row.status === 'Lock Ready'
              ? BadgeTone.Emerald
              : row.status === 'Calibrated'
                ? BadgeTone.Cobalt
                : BadgeTone.Amber
          }
        >
          {row.status}
        </Badge>
      </Flex>
      <Flex direction="row" align="center" justify="between" gap="2">
        <span className="font-mono text-xs text-[#52525B]">L1 Score: {row.l1Score.toFixed(1)}</span>
        <select
          aria-label={`Calibrated rating for ${row.name}`}
          disabled={locked}
          value={row.band}
          onChange={handleSelectBandOverride}
          className="min-w-[155px] rounded-xl border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#09090B]"
        >
          {BAND_OPTIONS.map((b) => (
            <option key={b.band} value={b.band}>
              {b.label}
            </option>
          ))}
        </select>
      </Flex>
    </Flex>
  );
}

function PreviewDesktopRosterRow({
  row,
  locked,
  onBandChange,
}: {
  row: RosterRow;
  locked: boolean;
  onBandChange: (id: string, nextBand: number) => void;
}) {
  const handleSelectDesktopBand = (event: React.ChangeEvent<HTMLSelectElement>) => {
    onBandChange(row.id, Number(event.target.value));
  };

  return (
    <tr className="hover:bg-[#F4F5F7]/50">
      <td className="px-5 py-3.5">
        <Flex className="font-semibold text-[#09090B]">{row.name}</Flex>
        <Flex className="text-xs text-[#52525B]">{row.title}</Flex>
      </td>
      <td className="px-5 py-3.5 font-mono text-sm font-semibold tabular-nums">{row.l1Score.toFixed(1)}</td>
      <td className="px-5 py-3.5">
        <select
          aria-label={`Calibrated rating for ${row.name}`}
          disabled={locked}
          value={row.band}
          onChange={handleSelectDesktopBand}
          className="min-w-[172px] rounded-xl border border-[#E4E4E7] bg-white py-2 pl-3 pr-8 text-xs font-semibold text-[#09090B] focus:border-[#E9292D] focus:outline-none disabled:opacity-60"
        >
          {BAND_OPTIONS.map((b) => (
            <option key={b.band} value={b.band}>
              {b.label}
            </option>
          ))}
        </select>
      </td>
      <td className="px-5 py-3.5 text-xs font-semibold text-[#52525B]">{row.nineBox}</td>
      <td className="px-5 py-3.5 text-right">
        <Badge
          tone={
            row.status === 'Lock Ready'
              ? BadgeTone.Emerald
              : row.status === 'Calibrated'
                ? BadgeTone.Cobalt
                : BadgeTone.Amber
          }
        >
          {row.status}
        </Badge>
      </td>
    </tr>
  );
}

function PreviewCalibrationPage() {
  const [roster, setRoster] = useState<RosterRow[]>(INITIAL_ROSTER);
  const [locked, setLocked] = useState(false);
  const [mobileView, setMobileView] = useState<CalibrationMobileTab>(CalibrationMobileTab.Distribution);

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

  const handleTogglePreviewLock = () => {
    setLocked((v) => !v);
  };

  const handleSelectMobileCalibrationView = (nextTab: CalibrationMobileTab) => {
    setMobileView(nextTab);
  };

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
    <Flex data-testid="calibration-page" className="space-y-6" direction="col">
      <PageHeader
        title="Calibration & 9-Box"
        subtitle="Review calibrated performance ratings against enterprise Bell-Curve targets before lock."
        actions={
          <Button onClick={handleTogglePreviewLock} variant={locked ? 'cobalt' : 'primary'}>
            {locked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            <span>{locked ? 'Unlock Calibration' : 'Lock Calibration'}</span>
          </Button>
        }
      />

      {/* Mobile Tab Switcher */}
      <Flex className="lg:hidden">
        <SegmentedTabs
          value={mobileView}
          onChange={handleSelectMobileCalibrationView}
          options={[
            { id: CalibrationMobileTab.Distribution, label: 'Distribution' },
            { id: CalibrationMobileTab.Roster, label: `Roster (${roster.length})` },
            { id: CalibrationMobileTab.NineBox, label: '9-Box' },
          ]}
        />
      </Flex>

      {/* Top Row: Bell Curve + 9-Box */}
      <Grid cols="1" gap="6" className="lg:grid-cols-12">
        <Card
          className={`lg:col-span-7 ${mobileView !== CalibrationMobileTab.Distribution ? 'hidden lg:block' : ''}`}
        >
          <CardHeader>
            <CardTitle>Rating Bell-Curve Distribution</CardTitle>
            <CardDescription>Actual team calibration vs. enterprise target guideline</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <EChartBox option={bellOption} height={240} />
            <Grid className="grid grid-cols-5 gap-2">
              {BAND_SHORT.map((lbl, idx) => (
                <Flex
                  direction="col"
                  key={lbl}
                  className="rounded-xl border border-[#E4E4E7] bg-[#F4F5F7] px-2 py-2 text-center"
                >
                  <Flex className="text-[11px] font-bold text-[#09090B]">{lbl}</Flex>
                  <Flex direction="row" className="mt-1 font-mono text-[10px] leading-tight text-[#52525B]">
                    <Flex direction="row">T {TARGET_DISTRIBUTION[idx]}%</Flex>
                    <Flex direction="row" className="font-semibold text-[#E9292D]">
                      A {actualDistribution[idx]}%
                    </Flex>
                  </Flex>
                </Flex>
              ))}
            </Grid>
          </CardContent>
        </Card>

        <Card
          className={`lg:col-span-5 ${mobileView !== CalibrationMobileTab.NineBox ? 'hidden lg:block' : ''}`}
        >
          <CardHeader>
            <Flex direction="row" align="center" justify="between" gap="2">
              <CardTitle>3×3 9-Box Talent Matrix</CardTitle>
              <Badge tone={BadgeTone.Slate}>{roster.length} Mapped</Badge>
            </Flex>
            <CardDescription>Performance (X) vs. Potential (Y)</CardDescription>
          </CardHeader>
          <CardContent>
            <Grid cols="3" gap="2">
              {nineBoxCells.flat().map((cell) => {
                const members = roster.filter((r) => r.nineBox === cell);
                return (
                  <Flex
                    direction="col"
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
                    <Flex className="text-[10px] font-semibold text-[#52525B]">{cell}</Flex>
                    <Flex direction="col" gap="1" className="mt-1.5">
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
                    </Flex>
                  </Flex>
                );
              })}
            </Grid>
          </CardContent>
        </Card>
      </Grid>

      {/* Bottom Roster Calibration & Moderation */}
      <Card className={mobileView !== CalibrationMobileTab.Roster ? 'hidden lg:block' : ''}>
        <CardHeader>
          <Flex direction="row" align="center" justify="between" wrap="wrap" gap="2">
            <Flex direction="col">
              <CardTitle>Roster Calibration &amp; Moderation</CardTitle>
              <CardDescription>
                Manual overrides record audit reason on final calibration lock.
              </CardDescription>
            </Flex>
            <Badge tone={locked ? BadgeTone.Emerald : BadgeTone.Amber}>
              {locked ? 'Locked' : 'Moderation Open'}
            </Badge>
          </Flex>
        </CardHeader>

        {/* Mobile Stacked Cards */}
        <Flex direction="col" className="divide-y divide-[#F4F4F5] md:hidden">
          {roster.map((r) => (
            <PreviewMobileRosterCard key={r.id} row={r} locked={locked} onBandChange={handleBandChange} />
          ))}
        </Flex>

        {/* Desktop Table */}
        <Flex className="hidden overflow-x-auto md:block">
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
                <PreviewDesktopRosterRow key={r.id} row={r} locked={locked} onBandChange={handleBandChange} />
              ))}
            </tbody>
          </table>
        </Flex>
      </Card>
    </Flex>
  );
}

const sessionFormSchema = z.object({
  name: z.string().trim().min(2, 'Session name must be at least 2 characters').max(160),
});
type SessionFormValues = z.infer<typeof sessionFormSchema>;

function LiveCalibrationRosterRow({
  person,
  review,
  sessionId,
  performance,
  potential,
  reason,
  isAdmin,
  isAdjustmentPending,
  isFinalizePending,
  onPerformanceChange,
  onPotentialChange,
  onReasonChange,
  onSaveAdjustment,
  onOpenAudit,
  onFinalizeReview,
}: {
  person: LiveCalibrationRow;
  review?: AppraisalReviewDto;
  sessionId: string;
  performance: number;
  potential: number;
  reason: string;
  isAdmin: boolean;
  isAdjustmentPending: boolean;
  isFinalizePending: boolean;
  onPerformanceChange: (employeeId: string, nextValue: number) => void;
  onPotentialChange: (employeeId: string, nextValue: number) => void;
  onReasonChange: (employeeId: string, nextValue: string) => void;
  onSaveAdjustment: (input: {
    employeeId: string;
    performance: number;
    potential: number;
    reason: string;
  }) => void;
  onOpenAudit: (target: { employeeId: string; name: string }) => void;
  onFinalizeReview: (employeeId: string) => void;
}) {
  const handleSelectPerformanceLevel = (event: React.ChangeEvent<HTMLSelectElement>) => {
    onPerformanceChange(person.id, Number(event.target.value));
  };

  const handleSelectPotentialLevel = (event: React.ChangeEvent<HTMLSelectElement>) => {
    onPotentialChange(person.id, Number(event.target.value));
  };

  const handleOverrideReasonChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onReasonChange(person.id, event.target.value);
  };

  const handleSaveCalibrationRow = () => {
    onSaveAdjustment({
      employeeId: person.id,
      performance,
      potential,
      reason,
    });
  };

  const handleOpenCalibrationAudit = () => {
    onOpenAudit({ employeeId: person.id, name: person.name });
  };

  const handleFinalizeEmployeeReview = () => {
    onFinalizeReview(person.id);
  };

  return (
    <Grid className="grid gap-3 rounded-xl border border-zinc-200 p-3 md:grid-cols-[1.4fr_1fr_1fr_1fr_2fr_auto] md:items-center">
      <Flex direction="col">
        <Flex className="font-semibold">{person.name}</Flex>
        <Flex className="text-xs text-zinc-500">
          {person.title} · {review?.status ?? 'Review unavailable'}
        </Flex>
      </Flex>
      <Badge tone={BadgeTone.Slate}>Composite {person.l1Score ? person.l1Score.toFixed(2) : '—'}</Badge>
      <select
        aria-label={`Performance for ${person.name}`}
        value={performance}
        disabled={!sessionId || isAdjustmentPending}
        onChange={handleSelectPerformanceLevel}
        className="min-h-9 rounded-lg border border-zinc-200 bg-white px-2 text-xs"
      >
        <option value={1}>Performance 1 · Low</option>
        <option value={2}>Performance 2 · Medium</option>
        <option value={3}>Performance 3 · High</option>
      </select>
      <select
        aria-label={`Potential for ${person.name}`}
        value={potential}
        disabled={!sessionId || isAdjustmentPending}
        onChange={handleSelectPotentialLevel}
        className="min-h-9 rounded-lg border border-zinc-200 bg-white px-2 text-xs"
      >
        <option value={1}>Potential 1 · Low</option>
        <option value={2}>Potential 2 · Medium</option>
        <option value={3}>Potential 3 · High</option>
      </select>
      <input
        aria-label={`Calibration reason for ${person.name}`}
        value={reason}
        onChange={handleOverrideReasonChange}
        placeholder="Reason for override *"
        className="min-h-9 rounded-lg border border-zinc-200 px-2 text-xs"
      />
      <Flex align="center" wrap="wrap" gap="2">
        <Button
          size="sm"
          disabled={!sessionId || !reason.trim() || isAdjustmentPending}
          onClick={handleSaveCalibrationRow}
        >
          Save
        </Button>
        {sessionId && (
          <Button size="sm" variant="secondary" onClick={handleOpenCalibrationAudit}>
            <History className="h-3.5 w-3.5" />
            <span>Audit</span>
          </Button>
        )}
        {isAdmin && review?.status === AppraisalReviewStatus.L2Submitted && (
          <Button size="sm" disabled={isFinalizePending} onClick={handleFinalizeEmployeeReview}>
            Finalize Review
          </Button>
        )}
      </Flex>
    </Grid>
  );
}

function LiveCalibrationPage() {
  const { currentUser, activeCycle, selectedUserId } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const canAccessCalibration = isManagerOrAdmin(currentUser?.role);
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

  const handleOpenCreateSessionModal = () => {
    setNewSessionOpen(true);
  };

  const handleCloseCreateSessionModal = () => {
    setNewSessionOpen(false);
  };

  const handleSelectCalibrationSession = (event: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedSessionByCycle((prev) => ({ ...prev, [cycleId]: event.target.value }));
    localStorage.setItem(storageKey, event.target.value);
  };

  const handleUpdatePerformanceLevel = (employeeId: string, value: number) => {
    setPerformances((previous) => ({ ...previous, [employeeId]: value }));
  };

  const handleUpdatePotentialLevel = (employeeId: string, value: number) => {
    setPotentials((previous) => ({ ...previous, [employeeId]: value }));
  };

  const handleUpdateOverrideReason = (employeeId: string, reason: string) => {
    setReasons((previous) => ({ ...previous, [employeeId]: reason }));
  };

  const handleSaveCalibrationAdjustment = (input: {
    employeeId: string;
    performance: number;
    potential: number;
    reason: string;
  }) => {
    adjustmentMutation.mutate(input);
  };

  const handleOpenAuditModal = (target: { employeeId: string; name: string }) => {
    setAuditTarget(target);
  };

  const handleCloseAuditModal = () => {
    setAuditTarget(null);
  };

  const handleFinalizeReviewCalibration = (employeeId: string) => {
    finalizeMutation.mutate(employeeId);
  };

  const handleCreateCalibrationSession = (data: SessionFormValues) => {
    createSessionMutation.mutate(data.name);
  };

  const handleCreateSessionSubmit = handleSessionSubmit(handleCreateCalibrationSession);

  if (!canAccessCalibration) {
    return <AlertBanner>Calibration is available to managers and HR only.</AlertBanner>;
  }
  if (teamQuery.isLoading) return <LoadingSkeleton />;
  if (teamQuery.isError) {
    return <AlertBanner tone="error">Unable to load calibration roster.</AlertBanner>;
  }

  const people = teamQuery.data ?? [];
  const reviews = new Map(people.map((person, index) => [person.employeeId, reviewQueries[index]?.data]));
  const latest = new Map<string, NonNullable<typeof adjustmentsQuery.data>[number]>();
  for (const adjustment of adjustmentsQuery.data ?? []) latest.set(adjustment.employeeId, adjustment);
  const roster: LiveCalibrationRow[] = people.map((person) => {
    const review = reviews.get(person.employeeId);
    const adjustment = latest.get(person.employeeId);
    const score = review?.compositeScore ?? 0;
    const { band, label: bandLabel } = getPerformanceBand(score);
    const performance = adjustment?.performance ?? Math.max(1, Math.min(3, Math.round(score) - 2 || 2));
    const potential = adjustment?.potential ?? 2;
    return {
      id: person.employeeId,
      name: person.fullName,
      title: `${person.designation} · ${person.departmentName}`,
      l1Score: score,
      band,
      bandLabel,
      nineBox: getNineBoxPlacement(performance, potential),
      status: adjustment ? ('Calibrated' as const) : ('Pending' as const),
      performance,
      potential,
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
    <Flex data-testid="calibration-page" className="space-y-6" direction="col">
      <PageHeader
        title="Calibration & 9-Box"
        subtitle="Cycle-scoped adjustments are audited with required reasons."
        actions={
          currentUser?.role === UserRole.Admin ? (
            <Button disabled={createSessionMutation.isPending} onClick={handleOpenCreateSessionModal}>
              <Plus className="h-4 w-4" />
              <span>New Calibration Session</span>
            </Button>
          ) : undefined
        }
      />
      {sessionsQuery.isLoading && <LoadingSkeleton className="h-10 rounded-xl bg-zinc-100" />}
      {sessionsQuery.isError && (
        <AlertBanner tone="error" className="text-sm">
          Unable to load calibration sessions.
        </AlertBanner>
      )}
      {!!sessionsQuery.data?.length && (
        <label className="block max-w-lg text-xs font-semibold text-zinc-600">
          Calibration session
          <select
            aria-label="Calibration session"
            value={sessionId}
            onChange={handleSelectCalibrationSession}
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
        <AlertBanner tone="warning">
          An Admin must create a calibration session before adjustments can be saved.
        </AlertBanner>
      )}
      {adjustmentsQuery.isError && (
        <AlertBanner tone="error">
          {getErrorMessage(adjustmentsQuery.error, 'Unable to load calibration adjustments.')}
        </AlertBanner>
      )}
      {createSessionMutation.isError && (
        <AlertBanner tone="error">Unable to create calibration session.</AlertBanner>
      )}
      {adjustmentMutation.isError && (
        <AlertBanner tone="error">
          {getErrorMessage(adjustmentMutation.error, 'Unable to save adjustment.')}
        </AlertBanner>
      )}
      {finalizeMutation.isError && (
        <AlertBanner tone="error">
          {getErrorMessage(finalizeMutation.error, 'Unable to finalize appraisal calibration.')}
        </AlertBanner>
      )}

      <Grid cols="1" gap="6" className="lg:grid-cols-2">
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
          <CardContent>
            <Grid cols="3" gap="2">
              {nineBoxCells.flat().map((cell) => {
                const members = roster.filter((row) => row.nineBox === cell);
                return (
                  <Flex
                    direction="col"
                    key={cell}
                    className="min-h-24 rounded-xl border border-zinc-200 bg-zinc-50 p-2 text-xs"
                  >
                    <Flex className="font-semibold">{cell}</Flex>
                    <Flex className="mt-2 space-y-1" direction="col">
                      {members.map((member) => (
                        <Flex key={member.id}>{member.name}</Flex>
                      ))}
                    </Flex>
                  </Flex>
                );
              })}
            </Grid>
          </CardContent>
        </Card>
      </Grid>

      <Card>
        <CardHeader>
          <CardTitle>Review Calibration Roster</CardTitle>
          <CardDescription>
            Use a 1–3 scale for performance and potential. Every override requires a reason.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {roster.map((person) => (
            <LiveCalibrationRosterRow
              key={person.id}
              person={person}
              review={reviews.get(person.id)}
              sessionId={sessionId}
              performance={performances[person.id] ?? person.performance}
              potential={potentials[person.id] ?? person.potential}
              reason={reasons[person.id] ?? ''}
              isAdmin={currentUser?.role === UserRole.Admin}
              isAdjustmentPending={adjustmentMutation.isPending}
              isFinalizePending={finalizeMutation.isPending}
              onPerformanceChange={handleUpdatePerformanceLevel}
              onPotentialChange={handleUpdatePotentialLevel}
              onReasonChange={handleUpdateOverrideReason}
              onSaveAdjustment={handleSaveCalibrationAdjustment}
              onOpenAudit={handleOpenAuditModal}
              onFinalizeReview={handleFinalizeReviewCalibration}
            />
          ))}
          {!roster.length && (
            <Flex className="text-sm text-zinc-500">No employees in your calibration scope.</Flex>
          )}
        </CardContent>
      </Card>

      <Modal
        open={newSessionOpen}
        onClose={handleCloseCreateSessionModal}
        title="Create Calibration Session"
        description="Start a new committee calibration session for the active cycle."
      >
        <form className="space-y-3" onSubmit={handleCreateSessionSubmit}>
          <label className="block text-xs font-semibold">
            Session Name *
            <input
              {...registerSession('name')}
              placeholder="e.g., Engineering Q4 Calibration"
              className="mt-1 min-h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm"
            />
            <FieldError message={sessionErrors.name?.message} />
          </label>
          <Flex direction="row" justify="end" gap="2">
            <Button type="button" variant="secondary" onClick={handleCloseCreateSessionModal}>
              Cancel
            </Button>
            <Button type="submit" disabled={!isSessionValid || createSessionMutation.isPending}>
              Create Session
            </Button>
          </Flex>
        </form>
      </Modal>

      <Modal
        open={Boolean(auditTarget)}
        onClose={handleCloseAuditModal}
        title={`Calibration Audit — ${auditTarget?.name ?? ''}`}
        description="Immutable append-only log of 9-box placement changes and justifications."
      >
        <Flex className="max-h-80 space-y-2 overflow-y-auto" direction="col">
          {auditQuery.isLoading && <LoadingSkeleton className="h-16 rounded-lg bg-zinc-100" />}
          {auditQuery.data?.map((entry, idx) => (
            <Flex
              direction="col"
              key={idx}
              className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs"
            >
              <Flex direction="row" align="center" justify="between" className="font-semibold text-zinc-900">
                <span>{entry.action}</span>
                <span className="text-zinc-500">{formatDateTime(entry.createdAtUtc)}</span>
              </Flex>
              <Flex className="mt-1 text-zinc-700">{entry.reason}</Flex>
            </Flex>
          ))}
          {!auditQuery.isLoading && (auditQuery.data ?? []).length === 0 && (
            <Flex className="text-xs text-zinc-500">No overrides logged yet in this session.</Flex>
          )}
        </Flex>
      </Modal>
    </Flex>
  );
}
