import { GOAL_STATUS_STYLES } from '@/lib/appraisalUtils';
import type { GoalStatus } from '@/types/api';

export function StatusPill({ status }: { status: GoalStatus }) {
  const style = GOAL_STATUS_STYLES[status] ?? GOAL_STATUS_STYLES.Draft;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${style.classes}`}
    >
      {style.label}
    </span>
  );
}
