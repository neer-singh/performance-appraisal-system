import { NavTab } from '@/types/enums';
import { useOpenPerson } from '@/lib/openPerson';
import { StarRating, Stars } from '@/components/ui/StarRating';
import { usePermissions } from '@/context/usePermissions';
import { Toast } from '@/components/ui/Toast';
import { formatStatus } from '@/lib/utils';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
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
  LoadingSkeleton,
  Modal,
  PageHeader,
  Section,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { getPerformanceBand } from '@/lib/appraisalUtils';
import { formatDateTime, getErrorMessage } from '@/lib/utils';
import { AppraisalReviewStatus, BadgeTone } from '@/types/enums';
import type { AppraisalReviewDto } from '@/types/api';
import { themeColor } from '@/lib/theme';

interface LiveCalibrationRow {
  id: string;
  name: string;
  title: string;
  l1Score: number;
  band: number;
  status: 'Calibrated' | 'Pending';
  rating: number;
}

// Same curve as RATING_GUIDELINE in the analytics service.
const TARGET_DISTRIBUTION = [5, 15, 60, 15, 5];
const BAND_SHORT = ['1★', '2★', '3★', '4★', '5★'];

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
  rating,
  reason,
  isAdmin,
  isAdjustmentPending,
  isFinalizePending,
  onRatingChange,
  onReasonChange,
  onSaveAdjustment,
  onOpenAudit,
  onFinalizeReview,
  peerAverage,
  onSendBack,
}: {
  person: LiveCalibrationRow;
  review?: AppraisalReviewDto;
  sessionId: string;
  rating: number;
  reason: string;
  isAdmin: boolean;
  isAdjustmentPending: boolean;
  isFinalizePending: boolean;
  onRatingChange: (employeeId: string, nextValue: number) => void;
  onReasonChange: (employeeId: string, nextValue: string) => void;
  onSaveAdjustment: (input: { employeeId: string; rating: number; reason: string }) => void;
  onOpenAudit: (target: { employeeId: string; name: string }) => void;
  onFinalizeReview: (employeeId: string) => void;
  peerAverage: number;
  onSendBack: (input: { employeeId: string; reason: string }) => void;
}) {
  const cycleClosed = useCycleClosed();
  // A finalized rating has been released to the employee, so it can no longer change.
  const isFinalized = review?.status === AppraisalReviewStatus.Calibrated;
  const handleSelectRating = (value: number) => {
    onRatingChange(person.id, value);
  };

  const handleOverrideReasonChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onReasonChange(person.id, event.target.value);
  };

  const handleSaveCalibrationRow = () => {
    onSaveAdjustment({
      employeeId: person.id,
      rating,
      reason,
    });
  };

  const handleOpenCalibrationAudit = () => {
    onOpenAudit({ employeeId: person.id, name: person.name });
  };

  const handleSendBackReview = () => {
    onSendBack({ employeeId: person.id, reason: reason.trim() });
  };

  const handleFinalizeEmployeeReview = () => {
    onFinalizeReview(person.id);
  };

  return (
    <TableRow>
      <TableCell>
        <Flex direction="col" gap="0">
          <span className="pp-strong">{person.name}</span>
          <span className="pp-muted-xs">
            {person.title} · {review ? formatStatus(review.status) : 'Review unavailable'}
          </span>
        </Flex>
      </TableCell>
      <TableCell>
        <Stars value={person.l1Score} label={`${person.name} (manager score)`} showValue />
      </TableCell>
      <TableCell>
        {peerAverage ? <Stars value={peerAverage} label={`${person.name} (360 average)`} showValue /> : '—'}
      </TableCell>
      <TableCell>
        <StarRating
          compact
          value={rating}
          label={`${person.name} (calibrated)`}
          disabled={cycleClosed || isFinalized || !sessionId || isAdjustmentPending}
          handlePickStar={handleSelectRating}
        />
      </TableCell>
      <TableCell>
        <Input
          aria-label={`Calibration reason for ${person.name}`}
          value={reason}
          disabled={cycleClosed || isFinalized}
          onChange={handleOverrideReasonChange}
          placeholder="Reason to change or send back *"
          size="sm"
        />
      </TableCell>
      <TableCell>
        <Flex direction="row" align="center" wrap="wrap" gap="2">
          <Badge tone={isFinalized ? BadgeTone.Emerald : BadgeTone.Amber}>
            {isFinalized ? 'Finalized' : person.status}
          </Badge>
          {!cycleClosed && !isFinalized && sessionId && (
            <Button
              size="sm"
              disabled={!rating || !reason.trim() || isAdjustmentPending}
              onClick={handleSaveCalibrationRow}
            >
              Save
            </Button>
          )}
          {sessionId && (
            <Button size="sm" variant="secondary" onClick={handleOpenCalibrationAudit}>
              <History className="pp-icon-sm" />
              <span>History</span>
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
              Finalize
            </ConfirmButton>
          )}
          {!cycleClosed && isAdmin && review?.status === AppraisalReviewStatus.L2Submitted && (
            <ConfirmButton
              size="sm"
              variant="secondary"
              disabled={reason.trim().length < 5}
              question="Send this review back?"
              detail="It returns to the manager, who reviews it again."
              onConfirm={handleSendBackReview}
            >
              Send back
            </ConfirmButton>
          )}
        </Flex>
      </TableCell>
    </TableRow>
  );
}

function LiveCalibrationPage() {
  const { activeCycle, selectedUserId } = useAuth();
  const asked = useOpenPerson(NavTab.Calibration);
  const [nameFilter, setNameFilter] = useState(asked?.name ?? '');
  const handleNameFilterChange = (event: React.ChangeEvent<HTMLInputElement>) =>
    setNameFilter(event.target.value);
  const cycleClosed = useCycleClosed();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const { can } = usePermissions();
  const canAccessCalibration = can('calibration.read');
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
  const [ratings, setRatings] = useState<Record<string, number>>({});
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
  const feedbackQueries = useQueries({
    queries: (teamQuery.data ?? []).map((person) => ({
      queryKey: ['feedback-results', cycleId, person.employeeId, selectedUserId],
      queryFn: () => api.getFeedbackResults(cycleId, person.employeeId),
      enabled: Boolean(cycleId),
      retry: false,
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
    mutationFn: (input: { employeeId: string; rating: number; reason: string }) =>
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

  const sendBackMutation = useMutation({
    mutationFn: (input: { employeeId: string; reason: string }) =>
      api.sendBackReview(cycleId, input.employeeId, input.reason),
    onSuccess: async (_result, input) => {
      await queryClient.invalidateQueries({ queryKey: ['appraisal-review', cycleId, input.employeeId] });
    },
  });

  const handleSendBackCalibration = (input: { employeeId: string; reason: string }) => {
    sendBackMutation.mutate(input);
  };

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

  const handleUpdateRating = (employeeId: string, value: number) => {
    setRatings((previous) => ({ ...previous, [employeeId]: value }));
  };

  const handleUpdateOverrideReason = (employeeId: string, reason: string) => {
    setReasons((previous) => ({ ...previous, [employeeId]: reason }));
  };

  const handleSaveCalibrationAdjustment = (input: { employeeId: string; rating: number; reason: string }) => {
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
    const { band } = getPerformanceBand(score);
    const rating = adjustment?.rating || (score > 0 ? band : 0);
    return {
      id: person.employeeId,
      name: person.fullName,
      title: `${person.designation} · ${person.departmentName}`,
      l1Score: score,
      band: rating,
      status: adjustment ? ('Calibrated' as const) : ('Pending' as const),
      rating,
    };
  });
  const peerAverages = new Map(
    people.map((person, index) => {
      const scores = (feedbackQueries[index]?.data ?? []).flatMap((item) => (item.score ? [item.score] : []));
      return [
        person.employeeId,
        scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 0,
      ];
    }),
  );
  const distributions = Array.from({ length: 5 }, (_, i) => {
    const scored = roster.filter((row) => row.band > 0);
    return scored.length
      ? Math.round((scored.filter((row) => row.band === i + 1).length / scored.length) * 100)
      : 0;
  });
  const chartOption: EChartsOption = {
    tooltip: { trigger: 'axis' },
    legend: { top: 0, right: 0 },
    grid: { left: 36, right: 16, top: 32, bottom: 28 },
    xAxis: {
      type: 'category',
      data: BAND_SHORT,
      axisLabel: { interval: 0, fontSize: 11 },
    },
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
    // Phone width: slant the rating names so they do not run into each other.
    media: [
      {
        query: { maxWidth: 440 },
        option: { grid: { left: 56, bottom: 76 }, xAxis: { axisLabel: { rotate: 40 } } },
      },
    ],
  };

  return (
    <PageShell data-testid="calibration-page">
      <PageHeader
        title="Performance Rating & Calibration"
        subtitle="Compare ratings across the team before they are shared."
        actions={
          !cycleClosed && can('calibration.manage') ? (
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
          {can('calibration.manage')
            ? 'Create a calibration session to save adjustments.'
            : 'An Admin must create a calibration session before adjustments can be saved.'}
        </AlertBanner>
      )}
      {adjustmentsQuery.isError && (
        <AlertBanner tone="error">
          {getErrorMessage(adjustmentsQuery.error, 'Unable to load calibration adjustments.')}
        </AlertBanner>
      )}
      {createSessionMutation.isError && <Toast tone="error">Unable to create calibration session.</Toast>}
      {adjustmentMutation.isError && (
        <Toast tone="error">{getErrorMessage(adjustmentMutation.error, 'Unable to save adjustment.')}</Toast>
      )}
      {sendBackMutation.isError && (
        <Toast tone="error">{getErrorMessage(sendBackMutation.error, 'Unable to send back.')}</Toast>
      )}
      {finalizeMutation.isError && (
        <Toast tone="error">
          {getErrorMessage(finalizeMutation.error, 'Unable to finalize appraisal calibration.')}
        </Toast>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Rating Distribution</CardTitle>
          <CardDescription>Actual calibrated review scores vs. guideline.</CardDescription>
        </CardHeader>
        <CardContent>
          <EChartBox option={chartOption} height={260} />
          {roster.filter((row) => row.band > 0).length < 5 && (
            <p className="pp-hint-xs">Fewer than 5 rated people: too few to compare with the guideline.</p>
          )}
        </CardContent>
      </Card>

      <Section
        title="Review Calibration Roster"
        description="Choose a calibrated rating from 1 to 5. Every change needs a reason."
      >
        <span className="pp-field-label">Search people</span>
        <Input
          aria-label="Search people"
          placeholder="Search by name"
          value={nameFilter}
          onChange={handleNameFilterChange}
        />
        <TableContainer>
          <Table aria-label="Calibration roster">
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Manager score</TableHead>
                <TableHead>360 average</TableHead>
                <TableHead>Calibrated rating</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roster
                .filter((row) => row.name.toLowerCase().includes(nameFilter.trim().toLowerCase()))
                .map((person) => (
                  <LiveCalibrationRosterRow
                    key={person.id}
                    person={person}
                    review={reviews.get(person.id)}
                    sessionId={sessionId}
                    rating={ratings[person.id] ?? person.rating}
                    reason={reasons[person.id] ?? ''}
                    isAdmin={can('calibration.manage')}
                    isAdjustmentPending={adjustmentMutation.isPending}
                    isFinalizePending={finalizeMutation.isPending}
                    onRatingChange={handleUpdateRating}
                    onReasonChange={handleUpdateOverrideReason}
                    onSaveAdjustment={handleSaveCalibrationAdjustment}
                    onOpenAudit={handleOpenAuditModal}
                    onFinalizeReview={handleFinalizeReviewCalibration}
                    peerAverage={peerAverages.get(person.id) ?? 0}
                    onSendBack={handleSendBackCalibration}
                  />
                ))}
            </TableBody>
          </Table>
        </TableContainer>
        {!roster.length && <p className="pp-hint-sm">No employees in your calibration scope.</p>}
      </Section>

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
        title={`History — ${auditTarget?.name ?? ''}`}
        description="Every rating change and its reason. Entries cannot be edited."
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
