import { GOAL_STATUS_STYLES } from '@/lib/appraisalUtils';
import type { GoalStatus } from '@/types/api';

export function StatusPill({ status }: { status: GoalStatus }) {
  const style = GOAL_STATUS_STYLES[status] ?? GOAL_STATUS_STYLES.Draft;
  return <span className={`pp-status-pill ${style.classes}`}>{style.label}</span>;
}
