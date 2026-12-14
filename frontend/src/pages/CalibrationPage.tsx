import { formatStatus } from '@/lib/utils';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { RowDetails } from '@/components/ui/RowDetails';
import { useCycleClosed } from '@/context/useCycleClosed';
import { PageShell } from '@/components/ui/Shell';
import { Input, Label } from '@/components/ui/Form';
import { Select } from '@/components/ui/Select';
import React, { useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { EChartsOption } from 'echarts';
import { History, Plus } from 'lucide-react';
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
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { getNineBoxPlacement, getPerformanceBand, isManagerOrAdmin } from '@/lib/appraisalUtils';
import { formatDateTime, getErrorMessage } from '@/lib/utils';
import { AppraisalReviewStatus, BadgeTone, UserRole } from '@/types/enums';
import type { AppraisalReviewDto } from '@/types/api';
import { themeColor } from '@/lib/theme';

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

// Same curve as RATING_GUIDELINE in the analytics service.
const TARGET_DISTRIBUTION = [5, 15, 60, 15, 5];
const BAND_SHORT = ['1\nDeveloping', '2\nEmerging', '3\nProficient', '4\nStrong', '5\nRole model'];

export function CalibrationPage() {
  return <LiveCalibrationPage />;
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
  const cycleClosed = useCycleClosed();
  const handleSelectPerformanceLevel = (value: string) => {
    onPerformanceChange(person.id, Number(value));
  };

  const handleSelectPotentialLevel = (value: string) => {
    onPotentialChange(person.id, Number(value));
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
    <Grid className="pp-calibration-row">
      <Flex direction="col">
        <Flex className="font-semibold">{person.name}</Flex>
        <Flex className="pp-muted-xs">
          {person.title} · {review ? formatStatus(review.status) : 'Review unavailable'}
        </Flex>
      </Flex>
      <Badge tone={BadgeTone.Slate}>Composite {person.l1Score ? person.l1Score.toFixed(2) : '—'}</Badge>
      <RowDetails name={person.name}>
        <Select
          value={performance ? String(performance) : ''}
          placeholder="Select performance"
          onValueChange={handleSelectPerformanceLevel}
          aria-label={`Performance for ${person.name}`}
          disabled={cycleClosed || !sessionId || isAdjustmentPending}
          data-testid="performance-level-select"
          size="sm"
          className="w-auto"
          options={[
            { value: '1', label: 'Performance 1 · Low' },
            { value: '2', label: 'Performance 2 · Medium' },
            { value: '3', label: 'Performance 3 · High' },
          ]}
        />
        <Select
          value={potential ? String(potential) : ''}
          placeholder="Select potential"
          onValueChange={handleSelectPotentialLevel}
          aria-label={`Potential for ${person.name}`}
          disabled={cycleClosed || !sessionId || isAdjustmentPending}
          data-testid="potential-level-select"
          size="sm"
          className="w-auto"
          options={[
            { value: '1', label: 'Potential 1 · Low' },
            { value: '2', label: 'Potential 2 · Medium' },
            { value: '3', label: 'Potential 3 · High' },
          ]}
        />
        <Input
          aria-label={`Calibration reason for ${person.name}`}
          value={reason}
          disabled={cycleClosed}
          onChange={handleOverrideReasonChange}
          placeholder="Reason for override *"
          size="sm"
        />
        <Flex align="center" wrap="wrap" gap="2">
          {!cycleClosed && sessionId && (
            <Button
              size="sm"
              disabled={!performance || !potential || !reason.trim() || isAdjustmentPending}
              onClick={handleSaveCalibrationRow}
            >
              Save
            </Button>
          )}
          {sessionId && (
            <Button size="sm" variant="secondary" onClick={handleOpenCalibrationAudit}>
              <History className="pp-icon-sm" />
              <span>Audit</span>
            </Button>
          )}
          {!cycleClosed && isAdmin && review?.status === AppraisalReviewStatus.L2Submitted && (
            <ConfirmButton
              size="sm"
              disabled={isFinalizePending}
              question="Finalize this review?"
              detail="The final score is released to the employee. This cannot be undone."
              onConfirm={handleFinalizeEmployeeReview}
            >
              Finalize Review
            </ConfirmButton>
          )}
        </Flex>
      </RowDetails>
    </Grid>
  );
}

function LiveCalibrationPage() {
  const { currentUser, activeCycle, selectedUserId } = useAuth();
  const [nameFilter, setNameFilter] = useState('');
  const handleNameFilterChange = (event: React.ChangeEvent<HTMLInputElement>) =>
    setNameFilter(event.target.value);
  const cycleClosed = useCycleClosed();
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

  const handleSelectCalibrationSession = (value: string) => {
    setSelectedSessionByCycle((prev) => ({ ...prev, [cycleId]: value }));
    localStorage.setItem(storageKey, value);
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
    // Nobody is placed in the matrix until they have a score or a saved adjustment.
    const suggested = score > 0 ? Math.max(1, Math.min(3, Math.round(score) - 2 || 2)) : 0;
    const performance = adjustment?.performance ?? suggested;
    const potential = adjustment?.potential ?? (score > 0 ? 2 : 0);
    return {
      id: person.employeeId,
      name: person.fullName,
      title: `${person.designation} · ${person.departmentName}`,
      l1Score: score,
      band,
      bandLabel,
      nineBox: performance && potential ? getNineBoxPlacement(performance, potential) : '',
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
    xAxis: { type: 'category', data: BAND_SHORT, axisLabel: { interval: 0, fontSize: 11 } },
    yAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
    series: [
      { name: 'Actual %', type: 'bar', data: distributions, itemStyle: { color: themeColor('primary') } },
      {
        name: 'Target %',
        type: 'bar',
        data: TARGET_DISTRIBUTION,
        itemStyle: { color: themeColor('border-strong') },
      },
    ],
  };

  return (
    <PageShell data-testid="calibration-page">
      <PageHeader
        title="Calibration & 9-Box"
        subtitle="Cycle-scoped adjustments are audited with required reasons."
        actions={
          !cycleClosed && currentUser?.role === UserRole.Admin ? (
            <Button disabled={createSessionMutation.isPending} onClick={handleOpenCreateSessionModal}>
              <Plus className="pp-icon" />
              <span>New Calibration Session</span>
            </Button>
          ) : undefined
        }
      />
      {sessionsQuery.isLoading && <LoadingSkeleton className="pp-calibration-skeleton" />}
      {sessionsQuery.isError && (
        <AlertBanner tone="error" className="text-sm">
          Unable to load calibration sessions.
        </AlertBanner>
      )}
      {!!sessionsQuery.data?.length && (
        <Label className="pp-narrow-form">
          Calibration session
          <Select
            value={sessionId}
            onValueChange={handleSelectCalibrationSession}
            aria-label="Calibration session"
            data-testid="calibration-session-select"
            options={[
              ...sessionsQuery.data.map((session) => ({
                value: session.id,
                label: `${session.name} · ${new Date(session.createdAtUtc).toLocaleDateString('en-IN', { dateStyle: 'medium' })}`,
              })),
            ]}
          />
        </Label>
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
            {roster.filter((row) => row.l1Score > 0).length < 5 && (
              <p className="pp-hint-xs">Fewer than 5 rated people: too few to compare with the guideline.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>3×3 9-Box Talent Matrix</CardTitle>
            <CardDescription>Potential vs. performance from saved adjustments.</CardDescription>
          </CardHeader>
          <CardContent>
            <Grid cols="3" gap="2">
              {nineBoxCells.flat().map((cell) => {
                const members = roster.filter((row) => row.nineBox === cell);
                return (
                  <Flex direction="col" key={cell} className="pp-nine-box-cell">
                    <Flex className="font-semibold">{cell}</Flex>
                    <Flex className="pp-nav-group" direction="col">
                      {members.map((member) => (
                        <Flex key={member.id}>{member.name}</Flex>
                      ))}
                    </Flex>
                  </Flex>
                );
              })}
            </Grid>
            {roster.some((row) => !row.nineBox) && (
              <p className="pp-calibration-footnote">
                Not rated yet ({roster.filter((row) => !row.nineBox).length}):{' '}
                {roster
                  .filter((row) => !row.nineBox)
                  .map((row) => row.name)
                  .join(', ')}
              </p>
            )}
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
        <CardContent className="gap-3">
          <Input
            aria-label="Search people"
            placeholder="Search by name"
            value={nameFilter}
            onChange={handleNameFilterChange}
            className="max-w-sm"
          />
          {roster
            .filter((row) => row.name.toLowerCase().includes(nameFilter.trim().toLowerCase()))
            .map((person) => (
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
          {!roster.length && <Flex className="pp-hint-sm">No employees in your calibration scope.</Flex>}
        </CardContent>
      </Card>

      <Modal
        open={newSessionOpen}
        onClose={handleCloseCreateSessionModal}
        title="Create Calibration Session"
        description="Start a new committee calibration session for the active cycle."
      >
        <form className="space-y-3" onSubmit={handleCreateSessionSubmit}>
          <Label className="pp-stack">
            Session Name *
            <Input {...registerSession('name')} placeholder="e.g., Engineering Q4 Calibration" />
            <FieldError message={sessionErrors.name?.message} />
          </Label>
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
        <Flex className="pp-audit-list" direction="col">
          {auditQuery.isLoading && <LoadingSkeleton className="pp-audit-skeleton" />}
          {auditQuery.data?.map((entry, idx) => (
            <Flex direction="col" key={idx} className="pp-info-box">
              <Flex direction="row" align="center" justify="between" className="pp-strong">
                <span>{entry.action}</span>
                <span className="text-zinc-500">{formatDateTime(entry.createdAtUtc)}</span>
              </Flex>
              <Flex className="pp-top-note">{entry.reason}</Flex>
            </Flex>
          ))}
          {!auditQuery.isLoading && (auditQuery.data ?? []).length === 0 && (
            <Flex className="pp-muted-xs">No overrides logged yet in this session.</Flex>
          )}
        </Flex>
      </Modal>
    </PageShell>
  );
}
