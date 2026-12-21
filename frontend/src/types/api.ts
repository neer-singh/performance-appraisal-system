import {
  AppraisalReviewStatus,
  CycleStatus,
  GoalStatus,
  PipMilestoneStatus,
  PipStatus,
  ReviewLevel,
  UserRole,
} from '@/types/enums';

export {
  AppraisalReviewStatus,
  CycleStatus,
  GoalStatus,
  PipMilestoneStatus,
  PipStatus,
  ReviewLevel,
  UserRole,
};

export interface DepartmentDto {
  id: string;
  name: string;
  code: string;
}

export interface DevUserOption {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  designation: string;
  departmentName: string;
  role: UserRole;
  l1ManagerName?: string | null;
}

export interface DirectoryEntry {
  id: string;
  fullName: string;
  designation: string;
  departmentName: string;
}

export interface EmployeeProfile {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  designation: string;
  departmentId: string;
  departmentName: string;
  l1ManagerId?: string | null;
  l1ManagerName?: string | null;
  l1ManagerEmail?: string | null;
  l2ManagerId?: string | null;
  l2ManagerName?: string | null;
  role: UserRole;
  isActive?: boolean;
  responsibility?: string;
  joinedAtUtc?: string | null;
  keyResponsibilities?: string;
}

export interface AppraisalCycle {
  id: string;
  name: string;
  fiscalYear: string;
  status: CycleStatus;
  goalSettingStart: string;
  goalSettingEnd: string;
  minKras: number;
  maxKras: number;
  incrementBudgetPercent?: number;
  snapshotCount: number;
  createdAtUtc: string;
  activatedAtUtc?: string | null;
  cycleType?: 'MidYear' | 'FinalYear';
  reviewPeriodStart?: string | null;
  reviewPeriodEnd?: string | null;
}

export interface KpiDto {
  id?: string;
  metricName: string;
  targetValue: string;
  unit: string;
  measurementMethod: string;
  direction?: 'Higher' | 'Lower';
  sortOrder?: number;
}

export interface KraDto {
  id?: string;
  title: string;
  description: string;
  weightage: number;
  sortOrder?: number;
  kpis: KpiDto[];
  category?: string;
  performanceMeasure?: string;
  status?: string;
  managerRating?: number | null;
  editRequestStatus?: string;
  editRequestReason?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  doneAtUtc?: string | null;
  closedAtUtc?: string | null;
}

export interface KraCommentDto {
  kraId: string;
  kraTitle: string;
  comment: string;
}

export interface KraReviewDto {
  id: string;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: string;
  decision: string;
  comment?: string | null;
  createdAtUtc: string;
  kraComments?: KraCommentDto[];
}

export interface GoalPlanDto {
  id?: string | null;
  cycleId: string;
  employeeId: string;
  status: GoalStatus;
  totalWeightage: number;
  submittedAtUtc?: string | null;
  approvedAtUtc?: string | null;
  approvedBy?: string | null;
  lockedAtUtc?: string | null;
  updatedAtUtc?: string | null;
  kras: KraDto[];
  reviews: KraReviewDto[];
}

export interface TeamReviewStatusDto {
  employeeId: string;
  status: string;
  selfSkipped: boolean;
}

export interface TeamGoalRowDto {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  email: string;
  designation: string;
  departmentName: string;
  role: UserRole;
  l1ManagerId?: string | null;
  l1ManagerName?: string | null;
  relationship: string;
  status: GoalStatus;
  kraCount: number;
  totalWeightage: number;
  updatedAtUtc?: string | null;
  joinedAtUtc?: string | null;
}

export interface CycleProgressRow {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  project: string;
  manager?: string | null;
  goals: string;
  selfReview: string;
  managerReviewed: boolean;
  needsSeniorReview: boolean;
  seniorReviewed: boolean;
  calibrated: boolean;
  employeeSigned: boolean;
  managerSigned: boolean;
  idp: string;
}

export interface IdpDto {
  cycleId: string;
  employeeId: string;
  shortTermGoals: string;
  longTermGoals: string;
  strengths: string;
  areasForImprovement: string;
  developmentActivities: string;
  supportNeeded: string;
  progressTracking: string;
  managerNote?: string | null;
  employeeSignedAtUtc?: string | null;
  managerSignedAtUtc?: string | null;
  updatedAtUtc?: string | null;
  returnReason?: string | null;
  returnedByName?: string | null;
}

export type IdpFields = Pick<
  IdpDto,
  | 'shortTermGoals'
  | 'longTermGoals'
  | 'strengths'
  | 'areasForImprovement'
  | 'developmentActivities'
  | 'supportNeeded'
  | 'progressTracking'
>;

export interface TrashItemDto {
  id: string;
  label: string;
}

export interface DeletedRecordDto {
  id: string;
  label: string;
  by: string;
  reason: string;
  deletedAtUtc: string;
}

export interface TeamSkillDto {
  employeeId: string;
  skillName: string;
  years: number;
  rating: number;
}

export interface SkillDto {
  id?: string;
  skillName: string;
  years: number;
  rating: number;
}

export interface AuditEventDto {
  id: string;
  actorId: string;
  actorRole: string;
  action: string;
  reason?: string | null;
  createdAtUtc: string;
}

export interface GoalsAnalyticsSummary {
  totalEmployees: number;
  completionRatePct: number;
  submittedOrApprovedCount: number;
  approvedOrLockedCount: number;
  avgKrasPerEmployee: number;
  meanWeightage: number;
  weightageCompliantCount: number;
  statusFunnel: Array<{ status: GoalStatus; count: number }>;
  departmentProgress: Array<{
    departmentName: string;
    total: number;
    submittedOrApproved: number;
    approvedOrLocked: number;
    completionPct: number;
  }>;
}

export interface GoalSelfRatingDto {
  kraId: string;
  achievementSummary: string;
  score: number;
  kpiActuals?: { kpiId: string; actualValue: string }[];
}

export interface ManagerKraRatingDto {
  kraId: string;
  reviewerId: string;
  level: ReviewLevel.L1 | ReviewLevel.L2;
  score: number;
  comment?: string | null;
}

export interface CompetencyRatingDto {
  competencyItemId: string;
  reviewerId: string;
  level: ReviewLevel;
  score: number;
  comment?: string | null;
}

export interface CompetencyItemDto {
  id: string;
  name: string;
  description: string;
  behavioralAnchors: string;
  sortOrder: number;
}

export interface CompetencyFrameworkDto {
  id: string;
  name: string;
  role?: string | null;
  departmentId?: string | null;
  isActive: boolean;
  items: CompetencyItemDto[];
}

export interface AppraisalReviewDto {
  overallRating?: string | null;
  overallComments?: string | null;
  developmentPlan?: string | null;
  goalComments?: string | null;
  employeeSignedAtUtc?: string | null;
  managerSignedAtUtc?: string | null;
  returnReason?: string | null;
  returnedByName?: string | null;
  selfSkippedReason?: string | null;
  id: string;
  cycleId: string;
  employeeId: string;
  goalPlanId: string;
  status: AppraisalReviewStatus;
  selfSubmittedAtUtc?: string | null;
  l1SubmittedAtUtc?: string | null;
  l2SubmittedAtUtc?: string | null;
  calibratedAtUtc?: string | null;
  kraCompositeScore?: number | null;
  competencyCompositeScore?: number | null;
  compositeScore?: number | null;
  l1Strengths?: string | null;
  l1GrowthAreas?: string | null;
  l2Strengths?: string | null;
  l2GrowthAreas?: string | null;
  kraWeightPercent: number;
  competencyWeightPercent: number;
  selfRatings: GoalSelfRatingDto[];
  managerKraRatings: ManagerKraRatingDto[];
  competencyRatings: CompetencyRatingDto[];
}

export interface L2PrivateNoteDto {
  id: string;
  authorId: string;
  note: string;
  createdAtUtc: string;
}

export interface SaveSelfAppraisalRequest {
  ratings: GoalSelfRatingDto[];
  competencyRatings?: Array<{ competencyItemId: string; score: number; comment?: string | null }>;
}

export interface SubmitManagerReviewRequest {
  kraRatings: Array<{ kraId: string; score: number; comment?: string | null }>;
  competencyRatings: Array<{ competencyItemId: string; score: number; comment?: string | null }>;
  strengths?: string | null;
  growthAreas?: string | null;
  privateNote?: string | null;
  overallRating?: string | null;
  overallComments?: string | null;
  developmentPlan?: string | null;
  goalComments?: string | null;
}

export interface CalibrationAdjustmentDto {
  employeeId: string;
  rating: number;
  reason: string;
  createdAtUtc: string;
}

export interface CalibrationSessionDto {
  id: string;
  name: string;
  createdAtUtc: string;
}

export interface CompensationRecommendationDto {
  id: string;
  cycleId: string;
  employeeId: string;
  incrementPercent: number;
  promotionRecommended: boolean;
  newJobTitle?: string | null;
  reason: string;
  status: string;
  recommendedById: string;
  managerApproverId?: string | null;
  adminApproverId?: string | null;
  createdAtUtc: string;
}

export interface PipMilestoneDto {
  startDate?: string | null;
  id: string;
  dayNumber: number;
  dueAtUtc: string;
  objective: string;
  status: PipMilestoneStatus;
  completedAtUtc?: string | null;
}

export interface PipCheckInDto {
  id: string;
  milestoneId?: string | null;
  authorId: string;
  note: string;
  createdAtUtc: string;
}

export interface PipPlanDto {
  id: string;
  cycleId: string;
  employeeId: string;
  createdById: string;
  goal: string;
  successCriteria: string;
  status: PipStatus;
  startedAtUtc: string;
  activatedAtUtc?: string | null;
  employeeAcknowledgedAtUtc?: string | null;
  employeeAcknowledgement?: string | null;
  cosignedById?: string | null;
  cosignedAtUtc?: string | null;
  milestones: PipMilestoneDto[];
  checkIns: PipCheckInDto[];
}

export interface PeopleAnalyticsSummary {
  employeeCount: number;
  managerCalibration: {
    managerCount: number;
    eligibleManagerCount: number;
    minimumEmployeesPerManager: number;
    meanLeniencyZScore?: number | null;
    meanSeverityZScore?: number | null;
    leniencyOutlierCount: number;
    severityOutlierCount: number;
    actorLeniencyZScore?: number | null;
    actorSeverityZScore?: number | null;
    actorSampleCount?: number | null;
    anonymizedManagerZScores?: Array<{
      leniencyZScore: number;
      severityZScore: number;
      employeeSampleCount: number;
    }>;
  };
  ratingDistribution: {
    sampleSize: number;
    bands: Array<{ rating: number; count: number; actualPct: number; guidelinePct: number }>;
  };
  ratingByProject?: Array<{
    projectName: string;
    sampleSize: number;
    bands: Array<{ rating: number; count: number; actualPct: number; guidelinePct: number }>;
  }>;
  pipCompletion: {
    planCount: number;
    completedCount: number;
    completionPct: number;
    statusCounts: Record<string, number>;
  };
  compensationBudget: {
    budgetGuidelinePercentPerEmployee: number;
    budgetCapacityPercentPoints: number;
    approvedIncrementPercentPoints: number;
    pendingIncrementPercentPoints: number;
    reservedIncrementPercentPoints: number;
    utilizationPct?: number | null;
    basis: string;
  };
}

export interface InAppNotificationDto {
  id: string;
  recipientEmail: string;
  eventType: string;
  subject: string;
  headline: string;
  body: string;
  correlationId: string;
  isRead: boolean;
  createdAtUtc: string;
}

export interface NotificationInboxResponse {
  items: InAppNotificationDto[];
  unreadCount: number;
}

export interface FeedbackResultDto {
  id: string;
  providerId: string;
  providerName: string;
  requestedByName: string;
  note?: string | null;
  score?: number | null;
  comment?: string | null;
  submittedAtUtc?: string | null;
}

export interface FeedbackTaskDto {
  id: string;
  employeeName: string;
  note?: string | null;
  submittedAtUtc?: string | null;
}
