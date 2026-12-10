import { useMemo, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Eye, MessageSquareWarning, Search } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StatusPill } from '../components/ui/StatusPill';
import { Drawer } from '../components/ui/Drawer';
import { Modal } from '../components/ui/Modal';
import type { TeamGoalRowDto } from '../types/api';

const columnHelper = createColumnHelper<TeamGoalRowDto>();

export function TeamGoalsPage() {
  const { activeCycle } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';

  const [globalFilter, setGlobalFilter] = useState('');
  const [selectedEmp, setSelectedEmp] = useState<TeamGoalRowDto | null>(null);
  const [changesModalOpen, setChangesModalOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);

  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId],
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
      decision: 'Approved' | 'ChangesRequested';
      note?: string;
    }) => api.reviewEmployeeGoals(cycleId, empId, decision, note),
    onSuccess: () => {
      setReviewError(null);
      setChangesModalOpen(false);
      setComment('');
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['emp-goals', cycleId, selectedEmp?.employeeId] });
      queryClient.invalidateQueries({ queryKey: ['analytics-goals', cycleId] });
    },
    onError: (err) => {
      setReviewError(err instanceof ApiError ? err.message : 'Review failed.');
    },
  });

  const rows = teamQuery.data ?? [];

  const summary = useMemo(() => {
    return {
      total: rows.length,
      pendingReview: rows.filter((r) => r.status === 'Submitted').length,
      changesRequested: rows.filter((r) => r.status === 'ChangesRequested').length,
      approved: rows.filter((r) => r.status === 'Approved' || r.status === 'Locked').length,
    };
  }, [rows]);

  const columns = useMemo(
    () => [
      columnHelper.accessor('fullName', {
        header: 'Team Member',
        cell: (info) => (
          <div>
            <div className="flex items-center gap-1.5 font-medium text-slate-900">
              <span>{info.getValue()}</span>
              {info.row.original.role === 'Manager' && (
                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                  Manager
                </span>
              )}
            </div>
            <div className="text-xs text-slate-500">
              {info.row.original.designation} &bull; {info.row.original.departmentName}
            </div>
          </div>
        ),
      }),
      columnHelper.accessor('relationship', {
        header: 'Reporting Level',
        cell: (info) => (
          <div>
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
              <div className="mt-0.5 text-[11px] text-slate-400">
                L1: {info.row.original.l1ManagerName}
              </div>
            )}
          </div>
        ),
      }),
      columnHelper.accessor('kraCount', {
        header: 'KRAs',
        cell: (info) => <span className="tabular-nums font-medium">{info.getValue()}</span>,
      }),
      columnHelper.accessor('totalWeightage', {
        header: 'Weightage',
        cell: (info) => <span className="tabular-nums">{info.getValue().toFixed(2)}%</span>,
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        cell: (info) => <StatusPill status={info.getValue()} />,
      }),
      columnHelper.display({
        id: 'actions',
        header: '',
        cell: (info) => (
          <button
            type="button"
            onClick={() => {
              setReviewError(null);
              setSelectedEmp(info.row.original);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5" />
            {info.row.original.status === 'Submitted' ? 'Review' : 'View'}
          </button>
        ),
      }),
    ],
    []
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
    return <div className="h-64 animate-pulse rounded-xl bg-slate-200/70" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Team Goals &amp; Reviews</h1>
        <p className="mt-1 text-sm text-slate-500">
          Review KRA/KPI clarity and 100% weightage balance across your reporting tree.
        </p>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Reports</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{summary.total}</div>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4">
          <div className="text-xs font-medium text-blue-700">Pending Review</div>
          <div className="mt-1 text-2xl font-semibold text-blue-700 tabular-nums">{summary.pendingReview}</div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
          <div className="text-xs font-medium text-amber-700">Changes Requested</div>
          <div className="mt-1 text-2xl font-semibold text-amber-700 tabular-nums">{summary.changesRequested}</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <div className="text-xs font-medium text-emerald-700">Approved / Locked</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">{summary.approved}</div>
        </div>
      </div>

      {/* Responsive Cards (Mobile) + TanStack Table (Tablet/Desktop) */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="relative w-full sm:w-72">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              placeholder="Search employee or department..."
              className="w-full rounded-lg border border-slate-200 py-1.5 pr-3 pl-9 text-xs focus:border-red-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Mobile Card View */}
        <div className="divide-y divide-slate-200 md:hidden">
          {table.getRowModel().rows.map((row) => {
            const item = row.original;
            return (
              <div key={row.id} className="space-y-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 font-medium text-slate-900">
                      <span>{item.fullName}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                        {item.relationship}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.designation} &bull; {item.departmentName}
                      {item.l1ManagerName ? ` • L1: ${item.l1ManagerName}` : ''}
                    </div>
                  </div>
                  <StatusPill status={item.status} />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="tabular-nums">
                    KRAs: <strong>{item.kraCount}</strong> &bull; Weightage:{' '}
                    <strong>{item.totalWeightage.toFixed(2)}%</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewError(null);
                      setSelectedEmp(item);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {item.status === 'Submitted' ? 'Review' : 'View'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table View */}
        <div className="hidden overflow-x-auto md:block">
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
        </div>
      </div>

      {/* Drill-down Review Drawer */}
      <Drawer
        open={Boolean(selectedEmp)}
        onClose={() => setSelectedEmp(null)}
        title={selectedEmp ? `${selectedEmp.fullName} — Goal Plan` : ''}
        subtitle={selectedEmp ? `${selectedEmp.designation} • ${selectedEmp.departmentName}` : ''}
      >
        {detailQuery.isLoading ? (
          <div className="h-40 animate-pulse rounded-lg bg-slate-100" />
        ) : detailQuery.data ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-2">
                <StatusPill status={detailQuery.data.status} />
                <span className="text-xs font-medium text-slate-600 tabular-nums">
                  Total Weightage: {detailQuery.data.totalWeightage.toFixed(2)}%
                </span>
              </div>

              {detailQuery.data.status === 'Submitted' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewError(null);
                      setChangesModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <MessageSquareWarning className="h-3.5 w-3.5" /> Request Changes
                  </button>
                  <button
                    type="button"
                    disabled={reviewMutation.isPending}
                    onClick={() =>
                      reviewMutation.mutate({
                        empId: selectedEmp!.employeeId,
                        decision: 'Approved',
                        note: 'Approved after review.',
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve All
                  </button>
                </div>
              )}
            </div>

            {reviewError && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {reviewError}
              </div>
            )}

            {detailQuery.data.kras.length === 0 ? (
              <p className="text-sm text-slate-500">Employee has not saved any KRAs yet.</p>
            ) : (
              <div className="space-y-3">
                {detailQuery.data.kras.map((kra, idx) => (
                  <div key={kra.id ?? idx} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {idx + 1}. {kra.title}
                        </div>
                        {kra.description && <p className="mt-1 text-xs text-slate-600">{kra.description}</p>}
                      </div>
                      <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums">
                        {kra.weightage.toFixed(2)}%
                      </span>
                    </div>
                    <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5">
                      {kra.kpis.map((kpi, kIdx) => (
                        <div key={kpi.id ?? kIdx} className="flex items-center justify-between text-xs">
                          <span className="text-slate-700">{kpi.metricName}</span>
                          <span className="font-medium text-slate-900">
                            {kpi.targetValue} {kpi.unit}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </Drawer>

      {/* Mandatory Comment Modal for Request Changes */}
      <Modal
        open={changesModalOpen}
        onClose={() => setChangesModalOpen(false)}
        title="Request Changes on Goal Plan"
        description="Provide clear, actionable feedback so the employee knows what to revise."
      >
        <div className="space-y-4">
          <textarea
            rows={4}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="e.g., Please refine KPI targets for KRA 2 and adjust weightages..."
            className="w-full rounded-lg border border-slate-200 p-3 text-sm focus:border-blue-500 focus:outline-none"
          />
          {reviewError && <p className="text-xs text-red-600">{reviewError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setChangesModalOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!comment.trim() || reviewMutation.isPending}
              onClick={() =>
                reviewMutation.mutate({
                  empId: selectedEmp!.employeeId,
                  decision: 'ChangesRequested',
                  note: comment.trim(),
                })
              }
              className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:bg-slate-300"
            >
              Send Back for Revision
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
