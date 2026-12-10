import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LockOpen, PlayCircle, Plus } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StatusPill } from '../components/ui/StatusPill';
import { Modal } from '../components/ui/Modal';
import type { TeamGoalRowDto } from '../types/api';

export function HrOperationsPage() {
  const { cycles, activeCycle } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [fiscalYear, setFiscalYear] = useState('FY 2026-27');
  const [start, setStart] = useState('2026-07-01');
  const [end, setEnd] = useState('2026-07-31');

  const [unlockTarget, setUnlockTarget] = useState<TeamGoalRowDto | null>(null);
  const [unlockReason, setUnlockReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId),
  });

  const createCycleMutation = useMutation({
    mutationFn: () =>
      api.createCycle({
        name,
        fiscalYear,
        goalSettingStart: start,
        goalSettingEnd: end,
        minKras: 1,
        maxKras: 8,
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setName('');
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['cycles'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Failed to create cycle'),
  });

  const activateMutation = useMutation({
    mutationFn: (id: string) => api.activateCycle(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cycles'] }),
  });

  const unlockMutation = useMutation({
    mutationFn: ({ empId, reason }: { empId: string; reason: string }) =>
      api.unlockEmployeeGoals(cycleId, empId, reason),
    onSuccess: () => {
      setUnlockTarget(null);
      setUnlockReason('');
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['analytics-goals', cycleId] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Failed to unlock goals'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">HR Operations &amp; Governance</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage appraisal cycles, freeze org reporting snapshots, and audit-logged goal unlocks.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
        >
          <Plus className="h-4 w-4" /> Create Appraisal Cycle
        </button>
      </div>

      {/* Cycles List */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-slate-900">Appraisal Cycles</h2>
        <div className="mt-3 space-y-2.5">
          {cycles.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-900">{c.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      c.status === 'Active'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  {c.fiscalYear} &bull; Window: {c.goalSettingStart} to {c.goalSettingEnd} &bull; Snapshots:{' '}
                  {c.snapshotCount}
                </div>
              </div>

              {c.status === 'Draft' && (
                <button
                  type="button"
                  disabled={activateMutation.isPending}
                  onClick={() => activateMutation.mutate(c.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <PlayCircle className="h-3.5 w-3.5" /> Activate &amp; Snapshot Org
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Governance Table for Unlock */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Goal Plan Governance ({activeCycle?.name ?? 'Cycle'})
          </h2>
        </div>
        <div className="divide-y divide-slate-200 md:hidden">
          {(teamQuery.data ?? []).map((row) => {
            const canUnlock = row.status === 'Approved' || row.status === 'Locked';
            return (
              <div key={row.employeeId} className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900">{row.fullName}</div>
                    <div className="text-xs text-slate-500">
                      {row.departmentName} &bull; L1: {row.l1ManagerName ?? '—'}
                    </div>
                  </div>
                  <StatusPill status={row.status} />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="tabular-nums">Weightage: {row.totalWeightage.toFixed(2)}%</span>
                  {canUnlock && (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setUnlockTarget(row);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <LockOpen className="h-3.5 w-3.5" /> Unlock
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">L1 Manager</th>
                <th className="px-4 py-3">Weightage</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">HR Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(teamQuery.data ?? []).map((row) => {
                const canUnlock = row.status === 'Approved' || row.status === 'Locked';
                return (
                  <tr key={row.employeeId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">{row.fullName}</td>
                    <td className="px-4 py-3 text-slate-600">{row.departmentName}</td>
                    <td className="px-4 py-3 text-slate-600">{row.l1ManagerName ?? '—'}</td>
                    <td className="px-4 py-3 tabular-nums">{row.totalWeightage.toFixed(2)}%</td>
                    <td className="px-4 py-3">
                      <StatusPill status={row.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canUnlock ? (
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMsg(null);
                            setUnlockTarget(row);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <LockOpen className="h-3.5 w-3.5" /> Unlock
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Cycle Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Appraisal Cycle"
        description="Creates a Draft cycle. Activate it when ready to freeze reporting snapshots."
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-slate-700">Cycle Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., FY 2026-27 Mid-Year Review"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="text-xs font-medium text-slate-700">Fiscal Year</label>
              <input
                value={fiscalYear}
                onChange={(e) => setFiscalYear(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Start Date</label>
              <input
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">End Date</label>
              <input
                type="date"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!name.trim() || createCycleMutation.isPending}
              onClick={() => createCycleMutation.mutate()}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              Create Draft Cycle
            </button>
          </div>
        </div>
      </Modal>

      {/* Unlock Goals Audit Modal */}
      <Modal
        open={Boolean(unlockTarget)}
        onClose={() => setUnlockTarget(null)}
        title={`Unlock Goals for ${unlockTarget?.fullName ?? ''}`}
        description="Unlocking an Approved/Locked plan requires an audit reason (minimum 5 characters)."
      >
        <div className="space-y-3">
          <textarea
            rows={3}
            value={unlockReason}
            onChange={(e) => setUnlockReason(e.target.value)}
            placeholder="e.g., Role transition / Q2 OKR realignment approved by Director"
            className="w-full rounded-lg border border-slate-200 p-3 text-sm"
          />
          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setUnlockTarget(null)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={unlockReason.trim().length < 5 || unlockMutation.isPending}
              onClick={() => unlockMutation.mutate({ empId: unlockTarget!.employeeId, reason: unlockReason.trim() })}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              Confirm Unlock &amp; Log Audit
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
