/** Goal categories and progress steps. Keep in step with GoalOptions in the AppraisalService. */
export const GOAL_CATEGORIES = [
  { value: 'Objective', label: 'Objective' },
  { value: 'Behaviour', label: 'Behaviour' },
  { value: 'Innovative', label: 'Innovative' },
  { value: 'PersonalDevelopment', label: 'Personal development' },
] as const;

export const GOAL_PROGRESS = [
  { value: 'NotStarted', label: 'Not started' },
  { value: 'InProgress', label: 'In progress' },
  { value: 'Completed', label: 'Completed' },
  // Only a manager or an Admin closes a goal.
  { value: 'Closed', label: 'Closed' },
] as const;

export type GoalProgress = (typeof GOAL_PROGRESS)[number]['value'];

export const goalCategoryLabel = (value?: string) =>
  GOAL_CATEGORIES.find((c) => c.value === value)?.label ?? 'Objective';

export const goalProgressLabel = (value?: string) =>
  GOAL_PROGRESS.find((p) => p.value === value)?.label ?? 'Not started';

/** Finished by the employee, or already closed by the manager. */
export const isGoalDone = (value?: string) => value === 'Completed' || value === 'Closed';

export const DATE_ORDER_MESSAGE = 'The end date cannot be before the start date.';

/** The only step an employee can take from here, or null when the goal is finished. */
export function nextGoalProgress(value?: string): GoalProgress | null {
  if (value === 'InProgress') return 'Completed';
  if (isGoalDone(value)) return null;
  return 'InProgress';
}
