import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { useCycleClosed } from '@/context/useCycleClosed';
import { Card } from '@/components/ui/Card';
import { FieldError } from '@/components/ui/Feedback';
import { PageShell } from '@/components/ui/Shell';
import { Input, Textarea } from '@/components/ui/Form';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table';
import React, { useCallback, useMemo, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Eye, MessageSquareWarning, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { isGoalApprovedOrLocked } from '@/lib/appraisalUtils';
import { formatPercent, getErrorMessage } from '@/lib/utils';
import { GoalStatus, UserRole } from '@/types/enums';
import {
  AlertBanner,
  Drawer,
  Flex,
  Grid,
  LoadingSkeleton,
  Modal,
  PageHeader,
  StatusPill,
} from '@/components/ui';
import type { TeamGoalRowDto } from '@/types/api';
import { Button } from '@/components/ui/Button';

const columnHelper = createColumnHelper<TeamGoalRowDto>();

function TeamGoalActionButton({
  item,
  onSelect,
}: {
  item: TeamGoalRowDto;
  onSelect: (row: TeamGoalRowDto) => void;
}) {
  const handleOpenGoalReview = () => {
    onSelect(item);
  };

  return (
    <Button type="button" onClick={handleOpenGoalReview} variant="secondary" size="sm">
      <Eye className="pp-icon-sm" />
      {item.status === GoalStatus.Submitted ? 'Review' : 'View'}
    </Button>
  );
}

export function TeamGoalsPage() {
  const { activeCycle, currentUser } = useAuth();
  const cycleClosed = useCycleClosed();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';

  const [globalFilter, setGlobalFilter] = useState('');
  const [selectedEmp, setSelectedEmp] = useState<TeamGoalRowDto | null>(null);
  const [changesModalOpen, setChangesModalOpen] = useState(false);
  const [comment, setComment] = useState('');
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
    mutationFn: ({
      empId,
      decision,
      note,
    }: {
      empId: string;
      decision: GoalStatus.Approved | GoalStatus.ChangesRequested;
      note?: string;
    }) => {
      return api.reviewEmployeeGoals(cycleId, empId, decision, note);
    },
    onSuccess: () => {
      setReviewError(null);
      setChangesModalOpen(false);
      setComment('');
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['emp-goals', cycleId, selectedEmp?.employeeId] });
      queryClient.invalidateQueries({ queryKey: ['analytics-goals', cycleId] });
    },
    onError: (err) => {
      setReviewError(getErrorMessage(err, 'Review failed.'));
    },
  });

  const handleSelectTeamMember = useCallback((row: TeamGoalRowDto) => {
    setReviewError(null);
    setSelectedEmp(row);
  }, []);

  const handleCloseGoalReviewDrawer = () => {
    setSelectedEmp(null);
  };

  const handleSearchFilterChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setGlobalFilter(event.target.value);
  };

  const handleOpenChangesModal = () => {
    setReviewError(null);
    setChangesModalOpen(true);
  };

  const handleCloseChangesModal = () => {
    setChangesModalOpen(false);
  };

  const handleChangesCommentChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setComment(event.target.value);
  };

  const handleApproveEmployeeGoals = () => {
    if (!selectedEmp) return;
    reviewMutation.mutate({
      empId: selectedEmp.employeeId,
      decision: GoalStatus.Approved,
      note: 'Approved after review.',
    });
  };

  const handleSubmitChangesRequested = () => {
    if (!selectedEmp) return;
    reviewMutation.mutate({
      empId: selectedEmp.employeeId,
      decision: GoalStatus.ChangesRequested,
      note: comment.trim(),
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
              {info.getValue()}
            </span>
            {info.row.original.l1ManagerName && (
              <Flex className="pp-team-meta">L1: {info.row.original.l1ManagerName}</Flex>
            )}
          </Flex>
        ),
      }),
      columnHelper.accessor('kraCount', {
        header: 'KRAs',
        cell: (info) => <span className="pp-numeric">{info.getValue()}</span>,
      }),
      columnHelper.accessor('totalWeightage', {
        header: 'Weightage',
        cell: (info) => <span className="tabular-nums">{formatPercent(info.getValue())}</span>,
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        cell: (info) => <StatusPill status={info.getValue()} />,
      }),
      columnHelper.display({
        id: 'actions',
        header: '',
        cell: (info) => <TeamGoalActionButton item={info.row.original} onSelect={handleSelectTeamMember} />,
      }),
    ],
    [handleSelectTeamMember],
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

  return (
    <PageShell data-testid="team-goals-page">
      <PageHeader
        title="Team Goals & Reviews"
        subtitle="Review KRA/KPI clarity and 100% weightage balance across your reporting tree."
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

        {/* Mobile Card View */}
        <Flex direction="col" className="pp-mobile-list">
          {table.getRowModel().rows.map((row) => {
            const item = row.original;
            return (
              <Flex key={row.id} className="pp-card-stack" direction="col">
                <Flex direction="row" align="start" justify="between" gap="2">
                  <Flex direction="col">
                    <Flex direction="row" align="center" gap="1.5" className="pp-name">
                      <span>{item.fullName}</span>
                      <span className="pp-team-count">{item.relationship}</span>
                    </Flex>
                    <Flex className="pp-muted-xs">
                      {item.designation} &bull; {item.departmentName}
                      {item.l1ManagerName ? ` • L1: ${item.l1ManagerName}` : ''}
                    </Flex>
                  </Flex>
                  <StatusPill status={item.status} />
                </Flex>
                <Flex direction="row" align="center" justify="between" className="pp-note">
                  <span className="tabular-nums">
                    KRAs: <strong>{item.kraCount}</strong> &bull; Weightage:{' '}
                    <strong>{formatPercent(item.totalWeightage)}</strong>
                  </span>
                  <TeamGoalActionButton item={item} onSelect={handleSelectTeamMember} />
                </Flex>
              </Flex>
            );
          })}
        </Flex>

        {/* Desktop Table View */}
        <Flex className="pp-desktop-table">
          <Table className="pp-data-table">
            <TableHeader>
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id}>
                  {hg.headers.map((header) => (
                    <TableHead key={header.id} className="pp-team-cell">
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
                    <TableCell key={cell.id} className="pp-team-cell-tall">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Flex>
      </Card>

      {/* Drill-down Review Drawer */}
      <Drawer
        open={Boolean(selectedEmp)}
        onClose={handleCloseGoalReviewDrawer}
        title={selectedEmp ? `${selectedEmp.fullName} — Goal Plan` : ''}
        subtitle={selectedEmp ? `${selectedEmp.designation} • ${selectedEmp.departmentName}` : ''}
      >
        {(() => {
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
                  <span className="pp-team-goal-figure">
                    Total Weightage: {formatPercent(resolvedDetail.totalWeightage)}
                  </span>
                </Flex>

                {!cycleClosed && resolvedDetail.status === GoalStatus.Submitted && (
                  <Flex direction="row" align="center" gap="2">
                    <Button type="button" onClick={handleOpenChangesModal} variant="amber" size="sm">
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

              {reviewError && (
                <AlertBanner tone="error" className="pp-pad-xs">
                  {reviewError}
                </AlertBanner>
              )}

              {resolvedDetail.kras.length === 0 ? (
                <p className="pp-hint-sm">Employee has not saved any KRAs yet.</p>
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
                        <span className="pp-team-goal-weight">{formatPercent(kra.weightage)}</span>
                      </Flex>
                      <Flex className="pp-team-kpis" direction="col">
                        {kra.kpis.map((kpi, kIdx) => (
                          <Flex
                            direction="row"
                            key={kpi.id ?? kIdx}
                            align="center"
                            justify="between"
                            className="text-xs"
                          >
                            <span className="text-muted-foreground">{kpi.metricName}</span>
                            <span className="pp-team-kpi-value">
                              {kpi.targetValue} {kpi.unit}
                            </span>
                          </Flex>
                        ))}
                      </Flex>
                    </Card>
                  ))}
                </Flex>
              )}
            </Flex>
          );
        })()}
      </Drawer>

      {/* Mandatory Comment Modal for Request Changes */}
      <Modal
        open={changesModalOpen}
        onClose={handleCloseChangesModal}
        title="Request Changes on Goal Plan"
        description="Provide clear, actionable feedback so the employee knows what to revise."
      >
        <Flex className="gap-4" direction="col">
          <Textarea
            rows={4}
            value={comment}
            onChange={handleChangesCommentChange}
            placeholder="e.g., Please refine KPI targets for KRA 2 and adjust weightages..."
          />
          <FieldError message={reviewError ?? undefined} />
          <Flex direction="row" justify="end" gap="2">
            <Button type="button" onClick={handleCloseChangesModal} variant="secondary">
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!comment.trim() || reviewMutation.isPending}
              onClick={handleSubmitChangesRequested}
              variant="warning"
            >
              Send Back for Revision
            </Button>
          </Flex>
        </Flex>
      </Modal>
    </PageShell>
  );
}
