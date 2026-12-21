import { NavTab } from '@/types/enums';

const PAGES: Record<string, NavTab> = {
  GoalSubmitted: NavTab.TeamAlignment,
  GoalChangeRequested: NavTab.TeamAlignment,
  SelfReviewSubmitted: NavTab.ManagerReviews,
  SelfReviewSentBack: NavTab.SelfReview,
  ReviewSentBack: NavTab.ManagerReviews,
  L1ReviewSubmitted: NavTab.ManagerReviews,
  AppraisalCalibrated: NavTab.SelfReview,
  FeedbackRequested: NavTab.Feedback360,
  CompensationRecommended: NavTab.Compensation,
  CompensationApproved: NavTab.Compensation,
  IdpSentBack: NavTab.Idp,
  PipCreated: NavTab.GrowthPip,
  PipActivated: NavTab.GrowthPip,
};

/** The page a notification is about; a manager's decision on goals opens the person's own goals. */
export function notificationPage(eventType: string): NavTab | null {
  return PAGES[eventType] ?? (eventType.startsWith('Goal') ? NavTab.OkrsGoals : null);
}

const MINUTE = 60_000;
const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'} ago`;

/** "2 hours ago", "Yesterday", "3 days ago"; older ones show the date. */
export function timeAgo(value: string, now: Date = new Date()): string {
  const then = new Date(value);
  const minutes = Math.floor((now.getTime() - then.getTime()) / MINUTE);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return plural(minutes, 'minute');
  if (minutes < 24 * 60) return plural(Math.floor(minutes / 60), 'hour');
  const days = Math.floor(minutes / (24 * 60));
  if (days === 1) return 'Yesterday';
  if (days < 7) return plural(days, 'day');
  return then.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
