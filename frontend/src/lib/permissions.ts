import { NavTab } from '@/types/enums';

export type Can = (permission: string) => boolean;

/** Any one of these keys opens the page. The interface never looks at the user's role. */
export const TAB_PERMISSION: Record<NavTab, string[]> = {
  [NavTab.OkrsGoals]: ['goals.read'],
  [NavTab.MySkills]: ['goals.read'],
  [NavTab.TeamAlignment]: ['goals.review'],
  [NavTab.PeopleCycles]: ['users.manage', 'cycles.manage', 'frameworks.manage'],
  [NavTab.SelfReview]: ['selfreview.read'],
  [NavTab.ReviewForm]: ['selfreview.read'],
  [NavTab.Idp]: ['selfreview.read'],
  [NavTab.ManagerReviews]: ['reviews.manage'],
  [NavTab.Feedback360]: ['feedback.respond'],
  [NavTab.Calibration]: ['calibration.read'],
  [NavTab.Compensation]: ['compensation.read'],
  [NavTab.GrowthPip]: ['pip.read'],
  [NavTab.PeopleAnalytics]: ['analytics.read'],
};

/** The pages this user may open, in menu order. A page missing from this list has no route at all. */
export const permittedTabs = (can: Can): NavTab[] =>
  Object.values(NavTab).filter((tab) => TAB_PERMISSION[tab].some(can));

/** The requested page when it is permitted, otherwise the first permitted page, otherwise none. */
export const resolveTab = (tab: NavTab, can: Can): NavTab | null => {
  const allowed = permittedTabs(can);
  return allowed.includes(tab) ? tab : (allowed[0] ?? null);
};
