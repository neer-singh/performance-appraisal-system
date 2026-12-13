import { BadgeTone, GoalStatus, NavTab, ReviewLevel, UserRole } from '@/types/enums';
import { clampNumber, roundTo } from '@/lib/utils';

export const EMPLOYEE_ALLOWED_TABS: ReadonlyArray<NavTab> = [
  NavTab.OkrsGoals,
  NavTab.SelfReview,
  NavTab.Feedback360,
  NavTab.GrowthPip,
];

export const MANAGER_DENIED_TABS: ReadonlyArray<NavTab> = [NavTab.PeopleCycles];

export const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  [UserRole.Admin]: 'bg-red-50 text-red-700 border-red-200',
  [UserRole.Manager]: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  [UserRole.Employee]: 'bg-zinc-100 text-zinc-700 border-zinc-200',
};

export const ROLE_TONE_MAP: Record<UserRole, BadgeTone> = {
  [UserRole.Admin]: BadgeTone.Crimson,
  [UserRole.Manager]: BadgeTone.Cobalt,
  [UserRole.Employee]: BadgeTone.Slate,
};

export const GOAL_STATUS_STYLES: Record<GoalStatus, { label: string; classes: string }> = {
  [GoalStatus.NotStarted]: {
    label: 'Not Started',
    classes: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  },
  [GoalStatus.Draft]: {
    label: 'Draft',
    classes: 'bg-zinc-100 text-zinc-700 border-zinc-300',
  },
  [GoalStatus.Submitted]: {
    label: 'Submitted',
    classes: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  [GoalStatus.ChangesRequested]: {
    label: 'Changes Requested',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  [GoalStatus.Approved]: {
    label: 'Approved',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  [GoalStatus.Locked]: {
    label: 'Locked',
    classes: 'bg-violet-50 text-violet-700 border-violet-200',
  },
};

export const PERFORMANCE_BANDS = [
  { band: 1, label: 'Needs Improvement' },
  { band: 2, label: 'Developing' },
  { band: 3, label: 'Meets Expectations' },
  { band: 4, label: 'Exceeds Expectations' },
  { band: 5, label: 'Outstanding' },
] as const;

export const NINE_BOX_LABELS: ReadonlyArray<ReadonlyArray<string>> = [
  [
    'Low Potential · High Performance',
    'Moderate Potential · High Performance',
    'High Potential · High Performance',
  ],
  [
    'Low Potential · Medium Performance',
    'Moderate Potential · Medium Performance',
    'High Potential · Medium Performance',
  ],
  [
    'Low Potential · Low Performance',
    'Moderate Potential · Low Performance',
    'High Potential · Low Performance',
  ],
];

export function isManagerOrAdmin(role?: UserRole | null): boolean {
  return role === UserRole.Manager || role === UserRole.Admin;
}

export function isGoalEditable(status: GoalStatus): boolean {
  return status === GoalStatus.Draft || status === GoalStatus.ChangesRequested;
}

export function isGoalUnlockable(status: GoalStatus): boolean {
  return status === GoalStatus.Approved || status === GoalStatus.Locked;
}

export function isGoalApprovedOrLocked(status: GoalStatus): boolean {
  return status === GoalStatus.Approved || status === GoalStatus.Locked;
}

export function resolveTabForRole(tab: NavTab, role?: UserRole | null): NavTab {
  if (role === UserRole.Employee && !EMPLOYEE_ALLOWED_TABS.includes(tab)) {
    return NavTab.OkrsGoals;
  }
  if (role === UserRole.Manager && MANAGER_DENIED_TABS.includes(tab)) {
    return NavTab.TeamAlignment;
  }
  return tab;
}

export function computeWeightedKraAverage(kras: ReadonlyArray<{ score: number; weightage: number }>): number {
  const totalWeight = kras.reduce((sum, item) => sum + item.weightage, 0);
  if (totalWeight <= 0) return 0;
  return kras.reduce((sum, item) => sum + (item.score * item.weightage) / 100, 0);
}

export function computeCompositeScore(
  kraAvg: number,
  compAvg: number,
  kraWeightPercent = 70,
  competencyWeightPercent = 30,
): number {
  return roundTo(kraAvg * (kraWeightPercent / 100) + compAvg * (competencyWeightPercent / 100), 2);
}

export function getPerformanceBand(score: number): { band: number; label: string } {
  const band = score > 0 ? clampNumber(Math.round(score), 1, 5) : 3;
  const matched = PERFORMANCE_BANDS.find((entry) => entry.band === band) ?? PERFORMANCE_BANDS[2];
  return { band, label: matched.label };
}

export function getNineBoxPlacement(performance: number, potential: number): string {
  const perfRow = clampNumber(3 - performance, 0, 2);
  const potCol = clampNumber(potential - 1, 0, 2);
  return NINE_BOX_LABELS[perfRow]?.[potCol] ?? 'Core Performer';
}

export function getManagerReviewLevel(relationship?: string): ReviewLevel.L1 | ReviewLevel.L2 {
  return relationship?.startsWith('Skip-Level') ? ReviewLevel.L2 : ReviewLevel.L1;
}

/** The employee's next step for a goal plan, shown on the goals summary card. */
export function getGoalNextStep(status: GoalStatus): string {
  switch (status) {
    case GoalStatus.Submitted:
      return 'Awaiting manager';
    case GoalStatus.Approved:
    case GoalStatus.Locked:
      return 'Goals agreed';
    case GoalStatus.ChangesRequested:
      return 'Revise → Submit';
    default:
      return 'Draft → Submit';
  }
}
