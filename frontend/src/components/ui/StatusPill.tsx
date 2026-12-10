import type { GoalStatus } from '../../types/api';

const STATUS_STYLES: Record<GoalStatus, { label: string; classes: string }> = {
  NotStarted: {
    label: 'Not Started',
    classes: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  Draft: {
    label: 'Draft',
    classes: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  Submitted: {
    label: 'Submitted',
    classes: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  ChangesRequested: {
    label: 'Changes Requested',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  Approved: {
    label: 'Approved',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  Locked: {
    label: 'Locked',
    classes: 'bg-violet-50 text-violet-700 border-violet-200',
  },
};

export function StatusPill({ status }: { status: GoalStatus }) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.Draft;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${style.classes}`}
    >
      {style.label}
    </span>
  );
}
