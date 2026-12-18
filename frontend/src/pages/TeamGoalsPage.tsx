import { Toast } from '@/components/ui/Toast';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { useCycleClosed } from '@/context/useCycleClosed';
import { Card } from '@/components/ui/Card';
import { PageShell } from '@/components/ui/Shell';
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
import { isGoalApprovedOrLocked } from '@/lib/appraisalUtils';
import { formatShortDate, getErrorMessage } from '@/lib/utils';
import { GOAL_PROGRESS, goalCategoryLabel } from '@/lib/goalOptions';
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
        <strong>Change requested:</strong> {reason}
      </p>
      <Flex direction="row" gap="2">
        <Button size="sm" disabled={disabled} onClick={handleApproveChange}>
          Approve change
        </Button>
        <Button size="sm" variant="secondary" disabled={disabled} onClick={handleRejectChange}>
          Reject
        </Button>
      </Flex>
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

export function TeamGoalsPage() {
  const { activeCycle, currentUser } = useAuth();
  const cycleClosed = useCycleClosed();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';

  const [globalFilter, setGlobalFilter] = useState('');
  const [selectedEmp, setSelectedEmp] = useState<TeamGoalRowDto | null>(null);
  const [kraComments, setKraComments] = useState<Record<string, string>>({});
  const [reviewError, setReviewError] = useState<string | null>(null);

  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, currentUser?.id],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId),
  });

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
    }: {
      empId: string;
      decision: GoalStatus.Approved | GoalStatus.ChangesRequested;
      comments: { kraId: string; comment: string }[];
    }) => {
      return api.reviewEmployeeGoals(cycleId, empId, decision, comments);
    },
    onSuccess: () => {
      setReviewError(null);
      setKraComments({});
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['emp-goals', cycleId, selectedEmp?.employeeId] });
      queryClient.invalidateQueries({ queryKey: ['analytics-goals', cycleId] });
    },
    onError: (err) => {
      setReviewError(getErrorMessage(err, 'Review failed.'));
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ kraId, status }: { kraId: string; status: string }) =>
      api.updateGoalStatus(cycleId, kraId, status),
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

  const handleGoalProgressChange = (kraId: string, status: string) => {
    statusMutation.mutate({ kraId, status });
  };

  const handleSelectTeamMember = useCallback((row: TeamGoalRowDto) => {
    setReviewError(null);
    setKraComments({});
    setSelectedEmp((current) => (current?.employeeId === row.employeeId ? null : row));
  }, []);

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
    });
  };

  const handleSubmitChangesRequested = () => {
    if (!selectedEmp) return;
    reviewMutation.mutate({
      empId: selectedEmp.employeeId,
      decision: GoalStatus.ChangesRequested,
      comments: enteredComments,
    });
  };

  const rows = useMemo(() => {
    return teamQuery.data ?? [];
  }, [teamQuery.data]);

  const summary = useMemo(() => {
    return {
      total: rows.length,
      pendingReview: rows.filter((r) => r.status === GoalStatus.Submitted).length,
      changesRequested: rows.filter((r) => r.status === GoalStatus.ChangesRequested).length,
      approved: rows.filter((r) => isGoalApprovedOrLocked(r.status)).length,
    };
  }, [rows]);

  const expandedId = selectedEmp?.employeeId;

  const columns = useMemo(
    () => [
      columnHelper.accessor('fullName', {
        header: 'Team Member',
        cell: (info) => (
          <Flex direction="col">
            <Flex align="center" gap="1.5" className="pp-name">
              <span>{info.getValue()}</span>
              {info.row.original.role === UserRole.Manager && <span className="pp-team-tag">Manager</span>}
            </Flex>
            <Flex className="pp-muted-xs">
              {info.row.original.designation} &bull; {info.row.original.departmentName}
            </Flex>
          </Flex>
        ),
      }),
      columnHelper.accessor('relationship', {
        header: 'Reporting Level',
        cell: (info) => (
          <Flex>
            <span
              className={`pp-level-pill ${
                info.getValue() === 'Direct (L1)'
                  ? 'pp-tone-red'
                  : info.getValue() === 'Skip-Level (L2+)'
                    ? 'pp-tone-indigo'
                    : 'pp-tone-neutral'
              }`}
            >
              {info.getValue() === 'Direct (L1)'
                ? 'Direct report'
                : info.getValue() === 'Skip-Level (L2+)'
                  ? 'Indirect report'
                  : info.getValue()}
            </span>
            {info.row.original.l1ManagerName && (
              <Flex className="pp-team-meta">Manager: {info.row.original.l1ManagerName}</Flex>
            )}
          </Flex>
        ),
      }),
      columnHelper.accessor('joinedAtUtc', {
        header: 'Date of joining',
        cell: (info) => <span className="tabular-nums">{formatShortDate(info.getValue())}</span>,
      }),
      columnHelper.accessor('kraCount', {
        header: 'Goals',
        cell: (info) => <span className="pp-numeric">{info.getValue()}</span>,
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
    [handleSelectTeamMember, expandedId],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { globalFilter },
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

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
      <Flex className="gap-5" direction="col">
        <Flex align="center" justify="between" wrap="wrap" gap="2" className="pp-team-goal">
          <Flex direction="row" align="center" gap="2">
            <StatusPill status={resolvedDetail.status} />
          </Flex>

          {!cycleClosed && resolvedDetail.status === GoalStatus.Submitted && (
            <Flex direction="row" align="center" gap="2">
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

        {reviewError && <Toast tone="error">{reviewError}</Toast>}

        {resolvedDetail.kras.length === 0 ? (
          <p className="pp-hint-sm">Employee has not saved any Goals yet.</p>
        ) : (
          <Flex className="gap-3" direction="col">
            {resolvedDetail.kras.map((kra, idx) => (
              <Card direction="col" key={kra.id ?? idx} className="p-4">
                <Flex direction="row" align="start" justify="between" gap="2">
                  <Flex>
                    <Flex className="pp-team-goal-title">
                      {idx + 1}. {kra.title}
                    </Flex>
                    {kra.description && <p className="pp-team-goal-note">{kra.description}</p>}
                  </Flex>
                  <Badge tone={BadgeTone.Slate}>{goalCategoryLabel(kra.category)}</Badge>
                </Flex>
                {isGoalApprovedOrLocked(resolvedDetail.status) && kra.id && (
                  <Flex direction="row" align="center" gap="2">
                    <span className="pp-muted-xs">Progress</span>
                    <GoalProgressSelect
                      kraId={kra.id}
                      title={kra.title}
                      value={kra.status ?? 'NotStarted'}
                      disabled={statusMutation.isPending}
                      onChange={handleGoalProgressChange}
                    />
                    {kra.status === 'Completed' && (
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
      </Flex>
    );
  };

  return (
    <PageShell data-testid="team-goals-page">
      <PageHeader
        title="Team Goals & Reviews"
        subtitle="Review each goal's clarity and track its progress across your reporting tree."
      />

      {/* Summary KPI Cards */}
      <Grid cols="1-sm-2" gap="4" className="pp-stat-grid">
        <Card direction="col" className="p-4">
          <Flex className="pp-label-muted">People (not counting you)</Flex>
          <Flex className="pp-metric">{summary.total}</Flex>
        </Card>
        <Flex direction="col" className="pp-tile-blue">
          <Flex className="pp-tile-blue-label">Pending Review</Flex>
          <Flex className="pp-metric-blue">{summary.pendingReview}</Flex>
        </Flex>
        <Flex direction="col" className="pp-tile-amber">
          <Flex className="pp-tile-amber-label">Changes Requested</Flex>
          <Flex className="pp-metric-amber">{summary.changesRequested}</Flex>
        </Flex>
        <Flex direction="col" className="pp-tile-emerald">
          <Flex className="pp-tile-emerald-label">Approved / Locked</Flex>
          <Flex className="pp-metric-emerald">{summary.approved}</Flex>
        </Flex>
      </Grid>

      {/* Responsive Cards (Mobile) + TanStack Table (Tablet/Desktop) */}
      <Card direction="col">
        <Flex align="center" justify="between" className="pp-team-head">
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
        </Flex>

        {/* One table for every screen size; a row expands in place to show the goals */}
        <TableContainer>
          <Table aria-label="Team goals">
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
                <React.Fragment key={row.id}>
                  <TableRow className="hover:bg-zinc-50/70">
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                  {row.original.employeeId === expandedId && (
                    <TableRow>
                      <TableCell colSpan={columns.length} className="pp-team-expand">
                        {renderGoalDetail()}
                      </TableCell>
                    </TableRow>
                  )}
                </React.Fragment>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </PageShell>
  );
}
