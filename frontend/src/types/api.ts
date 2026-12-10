export type UserRole = 'Admin' | 'Manager' | 'Employee';

export type GoalStatus = 'NotStarted' | 'Draft' | 'Submitted' | 'ChangesRequested' | 'Approved' | 'Locked';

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
}

export interface AppraisalCycle {
  id: string;
  name: string;
  fiscalYear: string;
  status: 'Draft' | 'Active' | 'Closed';
  goalSettingStart: string;
  goalSettingEnd: string;
  minKras: number;
  maxKras: number;
  snapshotCount: number;
  createdAtUtc: string;
  activatedAtUtc?: string | null;
}

export interface KpiDto {
  id?: string;
  metricName: string;
  targetValue: string;
  unit: string;
  measurementMethod: string;
  sortOrder?: number;
}

export interface KraDto {
  id?: string;
  title: string;
  description: string;
  weightage: number;
  sortOrder?: number;
  kpis: KpiDto[];
}

export interface KraReviewDto {
  id: string;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: string;
  decision: string;
  comment?: string | null;
  createdAtUtc: string;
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
