export enum UserRole {
  Admin = 'Admin',
  Manager = 'Manager',
  Employee = 'Employee',
}

export enum AccessRequestStatus {
  Pending = 'Pending',
  Approved = 'Approved',
  Denied = 'Denied',
}

export enum GoalStatus {
  NotStarted = 'NotStarted',
  Draft = 'Draft',
  Submitted = 'Submitted',
  ChangesRequested = 'ChangesRequested',
  Approved = 'Approved',
  Locked = 'Locked',
}

export enum CycleStatus {
  Draft = 'Draft',
  Active = 'Active',
  Closed = 'Closed',
}

export enum AppraisalReviewStatus {
  NotStarted = 'NotStarted',
  SelfDraft = 'SelfDraft',
  SelfSubmitted = 'SelfSubmitted',
  L1Submitted = 'L1Submitted',
  L2Submitted = 'L2Submitted',
  Calibrated = 'Calibrated',
}

export enum ReviewLevel {
  Self = 'Self',
  L1 = 'L1',
  L2 = 'L2',
}

export enum PipStatus {
  PendingApprovals = 'PendingApprovals',
  Active = 'Active',
  Completed = 'Completed',
  Cancelled = 'Cancelled',
}

export enum PipMilestoneStatus {
  Pending = 'Pending',
  InProgress = 'InProgress',
  Completed = 'Completed',
}

export enum CompensationStatus {
  Draft = 'Draft',
  Recommended = 'Recommended',
  ManagerApproved = 'ManagerApproved',
  Approved = 'Approved',
}

export enum FeedbackNominationStatus {
  Pending = 'Pending',
  Submitted = 'Submitted',
}

export enum NavTab {
  OkrsGoals = 'okrs-goals',
  TeamAlignment = 'team-alignment',
  PeopleCycles = 'people-cycles',
  SelfReview = 'self-review',
  ManagerReviews = 'manager-reviews',
  Feedback360 = 'feedback-360',
  Calibration = 'calibration',
  Compensation = 'compensation',
  GrowthPip = 'growth-pip',
  PeopleAnalytics = 'people-analytics',
}

export enum BadgeTone {
  Slate = 'slate',
  Emerald = 'emerald',
  Crimson = 'crimson',
  Cobalt = 'cobalt',
  Amber = 'amber',
  Blue = 'blue',
}

export enum FeedbackActionMode {
  Respond = 'respond',
  Nominate = 'nominate',
}

export enum CalibrationViewTab {
  NineBox = 'nine-box',
  Distribution = 'distribution',
}
