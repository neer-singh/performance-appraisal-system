import { NavTab } from '@/types/enums';
import { useOpenPerson } from '@/lib/openPerson';
import { TeamSkillFilter } from '@/pages/TeamSkillFilter';
import { isSkillFilterOn, NO_SKILL_FILTER, peopleWithSkill, type SkillFilterValue } from '@/lib/skillFilter';
import type { KraDto } from '@/types/api';
import { Toast } from '@/components/ui/Toast';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { useCycleClosed } from '@/context/useCycleClosed';
import { Card, StatRow } from '@/components/ui/Card';
import { PageShell, Section } from '@/components/ui/Shell';
import { SegmentedTabs } from '@/components/ui/Tabs';
import { Input, Textarea } from '@/components/ui/Form';
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import React, { useCallback, useMemo, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ChevronDown, ChevronUp, MessageSquareWarning, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { isGoalApprovedOrLocked, relationshipLabel } from '@/lib/appraisalUtils';
import { formatShortDate, getErrorMessage } from '@/lib/utils';
import { GOAL_PROGRESS, goalCategoryLabel, isGoalDone } from '@/lib/goalOptions';
import { BadgeTone, GoalStatus, UserRole } from '@/types/enums';
import {
  AlertBanner,
  Badge,
  Flex,
  Grid,
  LoadingSkeleton,
  PageHeader,
  Select,
  StatusPill,
} from '@/components/ui';
import type { TeamGoalRowDto } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { StarRating } from '@/components/ui/StarRating';

const columnHelper = createColumnHelper<TeamGoalRowDto>();

type TeamScope = 'direct' | 'all';

function GoalProgressSelect({
  kraId,
  title,
  value,
  disabled,
  onChange,
}: {
  kraId: string;
  title: string;
  value: string;
  disabled: boolean;
  onChange: (kraId: string, status: string) => void;
}) {
  const handleValueChange = (status: string) => {
    onChange(kraId, status);
  };

  return (
    <Select
      size="sm"
      options={[...GOAL_PROGRESS]}
      value={value}
      disabled={disabled}
      onValueChange={handleValueChange}
      aria-label={`Progress of ${title}`}
    />
  );
}

function GoalRatingStars({
  kraId,
  title,
  value,
  disabled,
  onChange,
}: {
  kraId: string;
  title: string;
  value: number | null | undefined;
  disabled: boolean;
  onChange: (kraId: string, rating: number) => void;
}) {
  const handlePickRating = (rating: number) => {
    onChange(kraId, rating);
  };

  return <StarRating value={value} label={title} disabled={disabled} handlePickStar={handlePickRating} />;
}

function GoalChangeDecision({
  kraId,
  reason,
  disabled,
  handleDecide,
}: {
  kraId: string;
  reason?: string | null;
  disabled: boolean;
  handleDecide: (kraId: string, approve: boolean) => void;
}) {
  const handleApproveChange = () => {
    handleDecide(kraId, true);
  };
  const handleRejectChange = () => {
    handleDecide(kraId, false);
  };

  return (
    <Flex direction="col" gap="2" className="pp-team-goal-request">
      <p className="pp-team-goal-note">
        <strong>Edit requested:</strong> {reason}
      </p>
      <Flex direction="row" gap="2">
        <Button size="sm" disabled={disabled} onClick={handleApproveChange}>
          Approve edit
        </Button>
        <Button size="sm" variant="secondary" disabled={disabled} onClick={handleRejectChange}>
          Reject
        </Button>
      </Flex>
    </Flex>
  );
}

/** A goal added after approval stays editable by the employee until the manager approves it. */
function NewGoalDecision({
  kraId,
  disabled,
  handleDecide,
}: {
  kraId: string;
  disabled: boolean;
  handleDecide: (kraId: string, approve: boolean) => void;
}) {
  const handleApproveNewGoal = () => {
    handleDecide(kraId, true);
  };

  return (
    <Flex direction="row" align="center" gap="2" className="pp-team-goal-request">
      <p className="pp-team-goal-note">
        <strong>New goal:</strong> waiting for your approval
      </p>
      <Button size="sm" disabled={disabled} onClick={handleApproveNewGoal}>
        Approve goal
      </Button>
    </Flex>
  );
}

function EmployeeSkillsList({ employeeId }: { employeeId: string }) {
  const skillsQuery = useQuery({
    queryKey: ['employee-skills', employeeId],
    queryFn: () => api.getEmployeeSkills(employeeId),
  });
  const skills = skillsQuery.data ?? [];

  return (
    <Flex direction="col" gap="2">
      <h3 className="pp-team-goal-title">Skills</h3>
      {skillsQuery.isError ? (
        <p className="pp-hint-sm">Skills could not be loaded.</p>
      ) : skills.length === 0 ? (
        <p className="pp-hint-sm">This employee has not added any skills yet.</p>
      ) : (
        <Flex direction="row" wrap="wrap" gap="2">
          {skills.map((skill) => (
            <Badge key={skill.skillName} tone={BadgeTone.Slate}>
              {skill.skillName} · {skill.years} {skill.years === 1 ? 'year' : 'years'}
            </Badge>
          ))}
        </Flex>
      )}
    </Flex>
  );
}

function TeamGoalActionButton({
  item,
  expanded,
  onSelect,
}: {
  item: TeamGoalRowDto;
  expanded: boolean;
  onSelect: (row: TeamGoalRowDto) => void;
}) {
  const handleOpenGoalReview = () => {
    onSelect(item);
  };

  return (
    <Button
      type="button"
      onClick={handleOpenGoalReview}
      variant="secondary"
      size="sm"
      aria-expanded={expanded}
    >
      {expanded ? <ChevronUp className="pp-icon-sm" /> : <ChevronDown className="pp-icon-sm" />}
      {expanded ? 'Hide' : item.status === GoalStatus.Submitted ? 'Review' : 'View'}
    </Button>
  );
}

function KraFeedbackField({
  kraId,
  label,
  value,
  onChange,
}: {
  kraId: string;
  label: string;
  value: string;
  onChange: (kraId: string, value: string) => void;
}) {
  const handleFeedbackInput = (event: React.ChangeEvent<HTMLTextAreaElement>) =>
    onChange(kraId, event.target.value);
  return (
    <Textarea
      rows={2}
      value={value}
      onChange={handleFeedbackInput}
      aria-label={label}
      maxLength={1000}
      placeholder="Feedback on this Goal (needed for Request Changes)"
    />
  );
}

/** The goal's own dates (the manager may correct them) and when it was done and closed. */
function GoalDates({
  kra,
  disabled,
  handleSaveDates,
  handleMarkClosed,
}: {
  kra: KraDto;
  disabled: boolean;
  handleSaveDates: (kra: KraDto, startDate: string, endDate: string) => void;
  handleMarkClosed: (kraId: string, status: string) => void;
}) {
  const handleCloseGoal = () => handleMarkClosed(kra.id ?? '', 'Closed');
  const start = kra.startDate ?? '';
  const end = kra.endDate ?? '';
  const handleChangeStart = (event: React.ChangeEvent<HTMLInputElement>) =>
    handleSaveDates(kra, event.target.value, end);
  const handleChangeEnd = (event: React.ChangeEvent<HTMLInputElement>) =>
    handleSaveDates(kra, start, event.target.value);

  return (
    <Grid cols="1-sm-2" gap="4">
      <Flex direction="col" gap="1">
        <span className="pp-field-label">Start date</span>
        <Input
          type="date"
          value={start}
          disabled={disabled}
          onChange={handleChangeStart}
          aria-label={`Start date of ${kra.title}`}
        />
      </Flex>
      <Flex direction="col" gap="1">
        <span className="pp-field-label">End date</span>
        <Input
          type="date"
          value={end}
          min={start}
          disabled={disabled}
          onChange={handleChangeEnd}
          aria-label={`End date of ${kra.title}`}
        />
      </Flex>
      <span className="pp-muted-xs">Done on (by employee): {formatShortDate(kra.doneAtUtc)}</span>
      <span className="pp-muted-xs">Closed on (by you): {formatShortDate(kra.closedAtUtc)}</span>
      {kra.status === 'Completed' && (
        <Flex direction="row">
          <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={handleCloseGoal}>
            Mark closed
          </Button>
        </Flex>
      )}
    </Grid>
  );
}

export function TeamGoalsPage() {
  const { activeCycle, currentUser } = useAuth();
  const cycleClosed = useCycleClosed();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';

  const [globalFilter, setGlobalFilter] = useState('');
  // undefined: nothing chosen yet, so the first plan waiting for approval opens by itself.
  const [pickedEmp, setSelectedEmp] = useState<TeamGoalRowDto | null | undefined>(undefined);
  const [kraComments, setKraComments] = useState<Record<string, string>>({});
  const [reviewError, setReviewError] = useState<string | null>(null);

  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, currentUser?.id],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId),
  });
  const asked = useOpenPerson(NavTab.TeamAlignment);
  const [askedId] = useState(asked?.id);
  const selectedEmp =
    pickedEmp === undefined
      ? (teamQuery.data?.find((row) =>
          askedId ? row.employeeId === askedId : row.status === GoalStatus.Submitted,
        ) ?? null)
      : pickedEmp;

  const detailQuery = useQuery({
    queryKey: ['emp-goals', cycleId, selectedEmp?.employeeId],
    queryFn: () => api.getEmployeeGoals(cycleId, selectedEmp!.employeeId),
    enabled: Boolean(cycleId && selectedEmp?.employeeId),
  });

  const reviewMutation = useMutation({
    onMutate: () => setReviewError(null),
    mutationFn: ({
      empId,
      decision,
      comments,
      seenUpdatedAtUtc,
    }: {
      empId: string;
      decision: GoalStatus.Approved | GoalStatus.ChangesRequested;
      comments: { kraId: string; comment: string }[];
      seenUpdatedAtUtc?: string | null;
    }) => {
      return api.reviewEmployeeGoals(cycleId, empId, decision, comments, seenUpdatedAtUtc);
    },
    onSuccess: () => {
      setReviewError(null);
      setKraComments({});
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['emp-goals', cycleId, selectedEmp?.employeeId] });
      queryClient.invalidateQueries({ queryKey: ['analytics-goals', cycleId] });
    },
    onError: (err) => {
      // Show the latest goals, in case the employee changed them.
      queryClient.invalidateQueries({ queryKey: ['emp-goals', cycleId, selectedEmp?.employeeId] });
      setReviewError(getErrorMessage(err, 'Review failed.'));
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({
      kraId,
      status,
      dates,
    }: {
      kraId: string;
      status: string;
      dates?: { startDate: string | null; endDate: string | null };
    }) => api.updateGoalStatus(cycleId, kraId, status, dates),
    onSuccess: () => {
      setReviewError(null);
      queryClient.invalidateQueries({ queryKey: ['emp-goals', cycleId, selectedEmp?.employeeId] });
    },
    onError: (err) => {
      setReviewError(getErrorMessage(err, 'Progress not updated.'));
    },
  });

  const ratingMutation = useMutation({
    mutationFn: ({ kraId, rating }: { kraId: string; rating: number }) =>
      api.rateGoal(cycleId, kraId, rating),
    onSuccess: () => {
      setReviewError(null);
      queryClient.invalidateQueries({ queryKey: ['emp-goals', cycleId, selectedEmp?.employeeId] });
    },
    onError: (err) => {
      setReviewError(getErrorMessage(err, 'Rating not saved.'));
    },
  });

  const handleGoalRatingChange = (kraId: string, rating: number) => {
    ratingMutation.mutate({ kraId, rating });
  };

  const changeDecisionMutation = useMutation({
    mutationFn: ({ kraId, approve }: { kraId: string; approve: boolean }) =>
      api.decideGoalChange(cycleId, kraId, approve),
    onSuccess: () => {
      setReviewError(null);
      queryClient.invalidateQueries({ queryKey: ['emp-goals', cycleId, selectedEmp?.employeeId] });
    },
    onError: (err) => {
      setReviewError(getErrorMessage(err, 'Decision not saved.'));
    },
  });

  const handleDecideGoalChange = (kraId: string, approve: boolean) => {
    changeDecisionMutation.mutate({ kraId, approve });
  };

  const handleGoalDatesChange = (kra: KraDto, startDate: string, endDate: string) => {
    if (!kra.id) return;
    statusMutation.mutate({
      kraId: kra.id,
      status: kra.status ?? 'NotStarted',
      dates: { startDate: startDate || null, endDate: endDate || null },
    });
  };

  const handleGoalProgressChange = (kraId: string, status: string) => {
    statusMutation.mutate({ kraId, status });
  };

  const handleSelectTeamMember = useCallback(
    (row: TeamGoalRowDto) => {
      setReviewError(null);
      setKraComments({});
      setSelectedEmp(selectedEmp?.employeeId === row.employeeId ? null : row);
    },
    [selectedEmp?.employeeId],
  );

  const handleSearchFilterChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setGlobalFilter(event.target.value);
  };

  const handleKraCommentChange = (kraId: string, value: string) =>
    setKraComments((current) => ({ ...current, [kraId]: value }));

  const enteredComments = Object.entries(kraComments)
    .filter(([, text]) => text.trim())
    .map(([kraId, text]) => ({ kraId, comment: text.trim() }));

  const handleApproveEmployeeGoals = () => {
    if (!selectedEmp) return;
    reviewMutation.mutate({
      empId: selectedEmp.employeeId,
      decision: GoalStatus.Approved,
      comments: enteredComments,
      seenUpdatedAtUtc: detailQuery.data?.updatedAtUtc,
    });
  };

  const handleSubmitChangesRequested = () => {
    if (!selectedEmp) return;
    reviewMutation.mutate({
      empId: selectedEmp.employeeId,
      decision: GoalStatus.ChangesRequested,
      comments: enteredComments,
      seenUpdatedAtUtc: detailQuery.data?.updatedAtUtc,
    });
  };

  const allRows = useMemo(() => teamQuery.data ?? [], [teamQuery.data]);
  const directRows = useMemo(() => allRows.filter((r) => r.relationship === 'Direct (L1)'), [allRows]);
  const [pickedScope, setScope] = useState<TeamScope | null>(null);
  // Open on the direct reports, unless someone outside them is waiting and would be missed.
  const hiddenWaiting = allRows.some((r) => r.status === GoalStatus.Submitted && !directRows.includes(r));
  const scope: TeamScope = pickedScope ?? (directRows.length > 0 && !hiddenWaiting ? 'direct' : 'all');
  const scopedRows = scope === 'direct' ? directRows : allRows;
  const [skillFilter, setSkillFilter] = useState<SkillFilterValue>(NO_SKILL_FILTER);
  const teamSkillsQuery = useQuery({ queryKey: ['team-skills'], queryFn: api.getTeamSkills });
  const handleChangeSkillFilter = (value: SkillFilterValue) => setSkillFilter(value);
  const rows = useMemo(() => {
    if (!isSkillFilterOn(skillFilter)) return scopedRows;
    const matching = peopleWithSkill(teamSkillsQuery.data ?? [], skillFilter);
    return scopedRows.filter((r) => matching.has(r.employeeId));
  }, [scopedRows, skillFilter, teamSkillsQuery.data]);

  const summary = useMemo(() => {
    return {
      pendingReview: rows.filter((r) => r.status === GoalStatus.Submitted).length,
      approved: rows.filter((r) => isGoalApprovedOrLocked(r.status)).length,
    };
  }, [rows]);

  const expandedId = selectedEmp?.employeeId;

  const columns = useMemo(
    () => [
      columnHelper.accessor('fullName', {
        header: 'Name',
        cell: (info) => (
          <Flex direction="col" gap="0">
            <Flex align="center" gap="2" className="pp-name">
              <span>{info.getValue()}</span>
              {info.row.original.role === UserRole.Manager && <span className="pp-team-tag">Manager</span>}
            </Flex>
            {scope === 'all' && (
              <span className="pp-muted-xs">
                {relationshipLabel(info.row.original.relationship)}
                {info.row.original.l1ManagerName && ` · Manager: ${info.row.original.l1ManagerName}`}
              </span>
            )}
          </Flex>
        ),
      }),
      columnHelper.accessor('designation', { header: 'Designation' }),
      columnHelper.accessor('joinedAtUtc', {
        header: 'Date of joining',
        cell: (info) => <span className="tabular-nums">{formatShortDate(info.getValue())}</span>,
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        cell: (info) => <StatusPill status={info.getValue()} />,
      }),
      columnHelper.display({
        id: 'actions',
        header: '',
        cell: (info) => (
          <TeamGoalActionButton
            item={info.row.original}
            expanded={info.row.original.employeeId === expandedId}
            onSelect={handleSelectTeamMember}
          />
        ),
      }),
    ],
    [handleSelectTeamMember, expandedId, scope],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { globalFilter },
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const handleScopeChange = (value: TeamScope) => {
    setScope(value);
    setSelectedEmp(undefined);
  };

  if (teamQuery.isLoading) {
    return <LoadingSkeleton className="h-64" />;
  }

  if (teamQuery.isError) {
    return <AlertBanner tone="error">Unable to load your team. Reload and try again.</AlertBanner>;
  }

  const renderGoalDetail = () => {
    const resolvedDetail = detailQuery.data;
    if (detailQuery.isLoading) {
      return <LoadingSkeleton className="pp-team-skeleton" />;
    }
    if (!resolvedDetail) return null;
    return (
      <Flex className="gap-4" direction="col">
        {reviewError && <Toast tone="error">{reviewError}</Toast>}

        {resolvedDetail.kras.length === 0 ? (
          <p className="pp-hint-sm">Employee has not saved any Goals yet.</p>
        ) : (
          <Flex className="gap-4" direction="col">
            {resolvedDetail.kras.map((kra, idx) => (
              <Card direction="col" key={kra.id ?? idx} className="p-4">
                <Flex direction="row" align="start" justify="between" gap="2">
                  <Flex direction="col" gap="1">
                    <Flex className="pp-team-goal-title">
                      {idx + 1}. {kra.title}
                    </Flex>
                    {kra.description && <p className="pp-team-goal-note">{kra.description}</p>}
                    {kra.performanceMeasure && (
                      <p className="pp-team-goal-note">Performance measure: {kra.performanceMeasure}</p>
                    )}
                  </Flex>
                  <Badge tone={BadgeTone.Slate}>{goalCategoryLabel(kra.category)}</Badge>
                </Flex>
                {isGoalApprovedOrLocked(resolvedDetail.status) && kra.id && (
                  <Flex direction="row" align="center" wrap="wrap" gap="2">
                    <span className="pp-muted-xs">Progress</span>
                    <GoalProgressSelect
                      kraId={kra.id}
                      title={kra.title}
                      value={kra.status ?? 'NotStarted'}
                      disabled={statusMutation.isPending}
                      onChange={handleGoalProgressChange}
                    />
                    {isGoalDone(kra.status) && (
                      <GoalRatingStars
                        kraId={kra.id}
                        title={kra.title}
                        value={kra.managerRating}
                        disabled={ratingMutation.isPending}
                        onChange={handleGoalRatingChange}
                      />
                    )}
                  </Flex>
                )}
                {isGoalApprovedOrLocked(resolvedDetail.status) && kra.id && (
                  <GoalDates
                    kra={kra}
                    disabled={cycleClosed || statusMutation.isPending}
                    handleSaveDates={handleGoalDatesChange}
                    handleMarkClosed={handleGoalProgressChange}
                  />
                )}
                {kra.editRequestStatus === 'New' &&
                  isGoalApprovedOrLocked(resolvedDetail.status) &&
                  kra.id && (
                    <NewGoalDecision
                      kraId={kra.id}
                      disabled={cycleClosed || changeDecisionMutation.isPending}
                      handleDecide={handleDecideGoalChange}
                    />
                  )}
                {kra.editRequestStatus === 'Requested' && kra.id && (
                  <GoalChangeDecision
                    kraId={kra.id}
                    reason={kra.editRequestReason}
                    disabled={changeDecisionMutation.isPending}
                    handleDecide={handleDecideGoalChange}
                  />
                )}
                {!cycleClosed && resolvedDetail.status === GoalStatus.Submitted && kra.id && (
                  <KraFeedbackField
                    kraId={kra.id}
                    label={`Feedback on Goal ${idx + 1}`}
                    value={kraComments[kra.id] ?? ''}
                    onChange={handleKraCommentChange}
                  />
                )}
              </Card>
            ))}
          </Flex>
        )}
        {selectedEmp && <EmployeeSkillsList employeeId={selectedEmp.employeeId} />}

        {!cycleClosed && resolvedDetail.status === GoalStatus.Submitted && (
          <Flex direction="row" align="center" justify="end" wrap="wrap" gap="2" className="pp-team-goal">
            <Button
              type="button"
              onClick={handleSubmitChangesRequested}
              disabled={enteredComments.length === 0 || reviewMutation.isPending}
              variant="amber"
              size="sm"
            >
              <MessageSquareWarning className="pp-icon-sm" /> Request Changes
            </Button>
            <ConfirmButton
              type="button"
              disabled={reviewMutation.isPending}
              question="Approve these goals?"
              detail="The plan is agreed and the employee can no longer edit it."
              onConfirm={handleApproveEmployeeGoals}
              size="sm"
            >
              <CheckCircle2 className="pp-icon-sm" /> Approve All
            </ConfirmButton>
          </Flex>
        )}
      </Flex>
    );
  };

  return (
    <PageShell data-testid="team-goals-page">
      <PageHeader title="Team Goals" subtitle="Review and approve your team’s goals." />

      <SegmentedTabs
        value={scope}
        onChange={handleScopeChange}
        options={[
          { id: 'direct', label: `Direct reports (${directRows.length})` },
          { id: 'all', label: 'Whole team' },
        ]}
      />

      <StatRow
        stats={[
          { label: 'Waiting for you', value: summary.pendingReview },
          { label: 'Approved', value: summary.approved },
        ]}
      />

      <TeamSkillFilter
        value={skillFilter}
        matching={rows.length}
        total={scopedRows.length}
        failed={teamSkillsQuery.isError}
        handleChangeValue={handleChangeSkillFilter}
      />

      <Grid cols="1-xl-2" gap="4" align="start" className="pp-team-grid">
        <Section title={scope === 'direct' ? 'Direct reports' : 'Whole team'}>
          <Flex direction="row" className="pp-team-search">
            <Search className="pp-team-search-icon" />
            <Input
              value={globalFilter}
              onChange={handleSearchFilterChange}
              placeholder="Search employee or department..."
              aria-label="Search employee or department"
              className="pl-9"
              size="sm"
            />
          </Flex>
          <TableContainer>
            <Table aria-label="Team goals" className="pp-team-table">
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id}>
                    {hg.headers.map((header) => (
                      <TableHead key={header.id}>
                        {flexRender(header.column.columnDef.header, header.getContext())}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody className="pp-rows">
                {table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id} className="hover:bg-zinc-50/70">
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Section>

        <Section title={selectedEmp ? `Review goals — ${selectedEmp.fullName}` : 'Review goals'}>
          {selectedEmp ? (
            <>
              {detailQuery.data && (
                <Flex direction="row">
                  <StatusPill status={detailQuery.data.status} />
                </Flex>
              )}
              {renderGoalDetail()}
            </>
          ) : (
            <p className="pp-hint-sm">Choose a person to see and review their goals.</p>
          )}
        </Section>
      </Grid>
    </PageShell>
  );
}
