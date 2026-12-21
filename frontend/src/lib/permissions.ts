import { NavTab } from '@/types/enums';

export type Can = (permission: string) => boolean;

/** Any one of these keys opens the page. The interface never looks at the user's role. */
export const TAB_PERMISSION: Record<NavTab, string[]> = {
  [NavTab.OkrsGoals]: ['goals.read'],
  [NavTab.TeamAlignment]: ['goals.review'],
  [NavTab.PeopleCycles]: ['users.manage', 'cycles.manage', 'frameworks.manage'],
  [NavTab.SelfReview]: ['selfreview.read'],
  [NavTab.ReviewForm]: ['selfreview.read'],
  [NavTab.TeamReviewForm]: ['reviews.manage'],
  [NavTab.Idp]: ['selfreview.read'],
  [NavTab.ManagerReviews]: ['reviews.manage'],
  [NavTab.Feedback360]: ['feedback.respond'],
  [NavTab.Calibration]: ['calibration.read'],
  [NavTab.Compensation]: ['compensation.read'],
  [NavTab.GrowthPip]: ['pip.read'],
  [NavTab.PeopleAnalytics]: ['analytics.read'],
};

/** Pages that sit under one menu entry, shown as tabs. The first one is the entry itself. */
export const SECTION_TABS = [
  {
    tabs: [
      { id: NavTab.OkrsGoals, label: 'My goals' },
      { id: NavTab.TeamAlignment, label: 'Team goals' },
    ],
  },
  {
    tabs: [
      { id: NavTab.SelfReview, label: 'My self-appraisal' },
      { id: NavTab.ReviewForm, label: 'Full review form' },
    ],
  },
  {
    tabs: [
      { id: NavTab.ManagerReviews, label: 'Team reviews' },
      { id: NavTab.TeamReviewForm, label: 'Review form' },
    ],
  },
];

/** The menu entry that stands for a page. */
export const menuTab = (tab: NavTab): NavTab =>
  SECTION_TABS.find((section) => section.tabs.some((t) => t.id === tab))?.tabs[0].id ?? tab;

/** The pages this user may open, in menu order. A page missing from this list has no route at all. */
export const permittedTabs = (can: Can): NavTab[] =>
  Object.values(NavTab).filter((tab) => TAB_PERMISSION[tab].some(can));

/** The requested page when it is permitted, otherwise the first permitted page, otherwise none. */
export const resolveTab = (tab: NavTab, can: Can): NavTab | null => {
  const allowed = permittedTabs(can);
  return allowed.includes(tab) ? tab : (allowed[0] ?? null);
};
