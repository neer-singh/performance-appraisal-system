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
import { getPreviewGoalPlan, getPreviewTeamRows } from '@/lib/previewData';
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
    <Button
      type="button"
      onClick={handleOpenGoalReview}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
      variant="ghost"
    >
      <Eye className="h-3.5 w-3.5" />
      {item.status === GoalStatus.Submitted ? 'Review' : 'View'}
    </Button>
  );
}

export function TeamGoalsPage() {
  const { activeCycle, currentUser, isPreviewMode } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';

  const [globalFilter, setGlobalFilter] = useState('');
  const [selectedEmp, setSelectedEmp] = useState<TeamGoalRowDto | null>(null);
  const [changesModalOpen, setChangesModalOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [previewDecisionMap, setPreviewDecisionMap] = useState<
    Record<string, GoalStatus.Approved | GoalStatus.ChangesRequested>
  >({});

  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, currentUser?.id],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId) && !isPreviewMode,
  });

  const detailQuery = useQuery({
    queryKey: ['emp-goals', cycleId, selectedEmp?.employeeId],
    queryFn: () => api.getEmployeeGoals(cycleId, selectedEmp!.employeeId),
    enabled: Boolean(cycleId && selectedEmp?.employeeId) && !isPreviewMode,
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
      if (isPreviewMode) {
        setPreviewDecisionMap((prev) => ({ ...prev, [empId]: decision }));
        return Promise.resolve({} as never);
      }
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
    if (!isPreviewMode) return teamQuery.data ?? [];
    return getPreviewTeamRows(currentUser?.id ?? 'emp-kavita').map((row) => ({
      ...row,
      status: previewDecisionMap[row.employeeId] ?? row.status,
    }));
  }, [isPreviewMode, teamQuery.data, currentUser?.id, previewDecisionMap]);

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
            <Flex align="center" gap="1.5" className="font-medium text-slate-900">
              <span>{info.getValue()}</span>
              {info.row.original.role === UserRole.Manager && (
                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                  Manager
                </span>
              )}
            </Flex>
            <Flex className="text-xs text-slate-500">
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
              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                info.getValue() === 'Direct (L1)'
                  ? 'bg-red-50 text-red-700'
                  : info.getValue() === 'Skip-Level (L2+)'
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              {info.getValue()}
            </span>
            {info.row.original.l1ManagerName && (
              <Flex className="mt-0.5 text-[11px] text-slate-400">L1: {info.row.original.l1ManagerName}</Flex>
            )}
          </Flex>
        ),
      }),
      columnHelper.accessor('kraCount', {
        header: 'KRAs',
        cell: (info) => <span className="tabular-nums font-medium">{info.getValue()}</span>,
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

  if (!isPreviewMode && teamQuery.isLoading) {
    return <LoadingSkeleton className="h-64" />;
  }

  return (
    <Flex data-testid="team-goals-page" className="space-y-6" direction="col">
      <PageHeader
        title="Team Goals & Reviews"
        subtitle="Review KRA/KPI clarity and 100% weightage balance across your reporting tree."
      />

      {/* Summary KPI Cards */}
      <Grid cols="1-sm-2" gap="4" className="lg:grid-cols-4">
        <Flex direction="col" className="rounded-xl border border-slate-200 bg-white p-4">
          <Flex className="text-xs font-medium text-slate-500">Total Reports</Flex>
          <Flex className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{summary.total}</Flex>
        </Flex>
        <Flex direction="col" className="rounded-xl border border-blue-200 bg-blue-50/40 p-4">
          <Flex className="text-xs font-medium text-blue-700">Pending Review</Flex>
          <Flex className="mt-1 text-2xl font-semibold text-blue-700 tabular-nums">
            {summary.pendingReview}
          </Flex>
        </Flex>
        <Flex direction="col" className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
          <Flex className="text-xs font-medium text-amber-700">Changes Requested</Flex>
          <Flex className="mt-1 text-2xl font-semibold text-amber-700 tabular-nums">
            {summary.changesRequested}
          </Flex>
        </Flex>
        <Flex direction="col" className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <Flex className="text-xs font-medium text-emerald-700">Approved / Locked</Flex>
          <Flex className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
            {summary.approved}
          </Flex>
        </Flex>
      </Grid>

      {/* Responsive Cards (Mobile) + TanStack Table (Tablet/Desktop) */}
      <Flex direction="col" className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <Flex align="center" justify="between" className="border-b border-slate-200 px-4 py-3">
          <Flex direction="row" className="relative w-full sm:w-72">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              value={globalFilter}
              onChange={handleSearchFilterChange}
              placeholder="Search employee or department..."
              className="w-full rounded-lg border border-slate-200 py-1.5 pr-3 pl-9 text-xs focus:border-red-500 focus:outline-none"
            />
          </Flex>
        </Flex>

        {/* Mobile Card View */}
        <Flex direction="col" className="divide-y divide-slate-200 md:hidden">
          {table.getRowModel().rows.map((row) => {
            const item = row.original;
            return (
              <Flex key={row.id} className="space-y-2.5 p-4" direction="col">
                <Flex direction="row" align="start" justify="between" gap="2">
                  <Flex direction="col">
                    <Flex direction="row" align="center" gap="1.5" className="font-medium text-slate-900">
                      <span>{item.fullName}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                        {item.relationship}
                      </span>
                    </Flex>
                    <Flex className="text-xs text-slate-500">
                      {item.designation} &bull; {item.departmentName}
                      {item.l1ManagerName ? ` • L1: ${item.l1ManagerName}` : ''}
                    </Flex>
                  </Flex>
                  <StatusPill status={item.status} />
                </Flex>
                <Flex direction="row" align="center" justify="between" className="text-xs text-slate-600">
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
        <Flex className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => (
                    <th key={header.id} className="px-4 py-3">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-slate-200">
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-3.5">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Flex>
      </Flex>

      {/* Drill-down Review Drawer */}
      <Drawer
        open={Boolean(selectedEmp)}
        onClose={handleCloseGoalReviewDrawer}
        title={selectedEmp ? `${selectedEmp.fullName} — Goal Plan` : ''}
        subtitle={selectedEmp ? `${selectedEmp.designation} • ${selectedEmp.departmentName}` : ''}
      >
        {(() => {
          const resolvedDetail =
            isPreviewMode && selectedEmp
              ? { ...getPreviewGoalPlan(cycleId, selectedEmp.employeeId), status: selectedEmp.status }
              : detailQuery.data;
          if (!isPreviewMode && detailQuery.isLoading) {
            return <LoadingSkeleton className="h-40 rounded-lg bg-slate-100" />;
          }
          if (!resolvedDetail) return null;
          return (
            <Flex className="space-y-5" direction="col">
              <Flex
                align="center"
                justify="between"
                wrap="wrap"
                gap="2"
                className="rounded-xl border border-[#E4E4E7] bg-[#F4F5F7] p-3.5"
              >
                <Flex direction="row" align="center" gap="2">
                  <StatusPill status={resolvedDetail.status} />
                  <span className="font-mono text-xs font-medium text-[#52525B] tabular-nums">
                    Total Weightage: {formatPercent(resolvedDetail.totalWeightage)}
                  </span>
                </Flex>

                {resolvedDetail.status === GoalStatus.Submitted && (
                  <Flex direction="row" align="center" gap="2">
                    <Button
                      type="button"
                      onClick={handleOpenChangesModal}
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      variant="ghost"
                    >
                      <MessageSquareWarning className="h-3.5 w-3.5" /> Request Changes
                    </Button>
                    <Button
                      type="button"
                      disabled={reviewMutation.isPending}
                      onClick={handleApproveEmployeeGoals}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#E9292D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#DC2626] disabled:opacity-50"
                      variant="ghost"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve All
                    </Button>
                  </Flex>
                )}
              </Flex>

              {reviewError && (
                <AlertBanner tone="error" className="p-3 text-xs">
                  {reviewError}
                </AlertBanner>
              )}

              {resolvedDetail.kras.length === 0 ? (
                <p className="text-sm text-slate-500">Employee has not saved any KRAs yet.</p>
              ) : (
                <Flex className="space-y-3" direction="col">
                  {resolvedDetail.kras.map((kra, idx) => (
                    <Flex
                      direction="col"
                      key={kra.id ?? idx}
                      className="rounded-xl border border-[#E4E4E7] bg-white p-4"
                    >
                      <Flex direction="row" align="start" justify="between" gap="2">
                        <Flex>
                          <Flex className="text-sm font-semibold text-[#09090B]">
                            {idx + 1}. {kra.title}
                          </Flex>
                          {kra.description && (
                            <p className="mt-1 text-xs text-[#52525B]">{kra.description}</p>
                          )}
                        </Flex>
                        <span className="shrink-0 rounded-md bg-[#F4F5F7] px-2 py-0.5 font-mono text-xs font-semibold tabular-nums">
                          {formatPercent(kra.weightage)}
                        </span>
                      </Flex>
                      <Flex className="mt-3 space-y-1.5 border-t border-zinc-100 pt-2.5" direction="col">
                        {kra.kpis.map((kpi, kIdx) => (
                          <Flex
                            direction="row"
                            key={kpi.id ?? kIdx}
                            align="center"
                            justify="between"
                            className="text-xs"
                          >
                            <span className="text-[#52525B]">{kpi.metricName}</span>
                            <span className="font-mono font-medium text-[#09090B]">
                              {kpi.targetValue} {kpi.unit}
                            </span>
                          </Flex>
                        ))}
                      </Flex>
                    </Flex>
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
        <Flex className="space-y-4" direction="col">
          <textarea
            rows={4}
            value={comment}
            onChange={handleChangesCommentChange}
            placeholder="e.g., Please refine KPI targets for KRA 2 and adjust weightages..."
            className="w-full rounded-lg border border-slate-200 p-3 text-sm focus:border-blue-500 focus:outline-none"
          />
          {reviewError && <p className="text-xs text-red-600">{reviewError}</p>}
          <Flex direction="row" justify="end" gap="2">
            <Button
              type="button"
              onClick={handleCloseChangesModal}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
              variant="ghost"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!comment.trim() || reviewMutation.isPending}
              onClick={handleSubmitChangesRequested}
              className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:bg-slate-300"
              variant="ghost"
            >
              Send Back for Revision
            </Button>
          </Flex>
        </Flex>
      </Modal>
    </Flex>
  );
}
