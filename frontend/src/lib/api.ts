import type {
  AppraisalCycle,
  AppraisalReviewDto,
  AuditEventDto,
  CalibrationAdjustmentDto,
  CalibrationSessionDto,
  CompetencyFrameworkDto,
  CompensationRecommendationDto,
  DepartmentDto,
  EmployeeProfile,
  GoalPlanDto,
  GoalsAnalyticsSummary,
  KraDto,
  L2PrivateNoteDto,
  NotificationInboxResponse,
  PeopleAnalyticsSummary,
  PeerFeedbackAggregateDto,
  PeerFeedbackInvitationDto,
  PeerNominationDto,
  PeerNominationStatusDto,
  PipCheckInDto,
  PipMilestoneDto,
  PipPlanDto,
  SaveSelfAppraisalRequest,
  SubmitManagerReviewRequest,
  TeamGoalRowDto,
  UserRole,
} from '../types/api';

let activeUserId: string | null = null;

/**
 * Pluggable identity hook for frontend API calls.
 * Currently sends the selected hardcoded user ID in `X-Dev-User-Id`.
 * Later, replace this with `Authorization: Bearer <token>` when SSO is enabled.
 */
export function setApiDevUserId(userId: string | null) {
  activeUserId = userId;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  errors?: string[];

  constructor(message: string, status: number, errors?: string[], code?: string) {
    super(message);
    this.status = status;
    this.errors = errors;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (activeUserId) {
    headers.set('X-Dev-User-Id', activeUserId);
  }

  const resp = await fetch(path, { ...init, headers });
  if (!resp.ok) {
    let message = `Request failed (${resp.status})`;
    let code: string | undefined;
    let errors: string[] | undefined;
    try {
      const payload = await resp.json();
      if (payload?.error) message = payload.error;
      else if (payload?.title) message = payload.title;
      if (payload?.code) code = payload.code;
      if (Array.isArray(payload?.errors)) errors = payload.errors;
    } catch {
      // ignore non-JSON error
    }
    throw new ApiError(message, resp.status, errors, code);
  }

  if (resp.status === 204) {
    return undefined as T;
  }
  return resp.json() as Promise<T>;
}

export const api = {
  getUsersSwitcher: () => request<EmployeeProfile[]>('/api/org/users-switcher'),
  getMe: () => request<EmployeeProfile>('/api/org/me'),
  getDepartments: () => request<DepartmentDto[]>('/api/org/departments'),
  getCycles: () => request<AppraisalCycle[]>('/api/org/cycles'),
  createCycle: (payload: {
    name: string;
    fiscalYear: string;
    goalSettingStart: string;
    goalSettingEnd: string;
    minKras: number;
    maxKras: number;
  }) => request<AppraisalCycle>('/api/org/cycles', { method: 'POST', body: JSON.stringify(payload) }),
  activateCycle: (cycleId: string) =>
    request<AppraisalCycle>(`/api/org/cycles/${cycleId}/activate`, { method: 'POST' }),

  // Admin Portal user & reporting tree endpoints
  getAdminUsers: () => request<EmployeeProfile[]>('/api/org/admin/users'),
  createUser: (payload: {
    employeeCode: string;
    fullName: string;
    email: string;
    designation: string;
    departmentId: string;
    l1ManagerId?: string | null;
    role: UserRole;
  }) => request<EmployeeProfile>('/api/org/admin/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUser: (
    userId: string,
    payload: {
      fullName: string;
      designation: string;
      departmentId: string;
      l1ManagerId?: string | null;
      role: UserRole;
      isActive: boolean;
    }
  ) => request<EmployeeProfile>(`/api/org/admin/users/${userId}`, { method: 'PUT', body: JSON.stringify(payload) }),

  getMyGoals: (cycleId: string) => request<GoalPlanDto>(`/api/appraisals/cycles/${cycleId}/goals/me`),
  saveMyGoals: (cycleId: string, kras: KraDto[]) =>
    request<GoalPlanDto>(`/api/appraisals/cycles/${cycleId}/goals/me`, {
      method: 'PUT',
      body: JSON.stringify({ kras }),
    }),
  submitMyGoals: (cycleId: string) =>
    request<GoalPlanDto>(`/api/appraisals/cycles/${cycleId}/goals/me/submit`, { method: 'POST' }),

  getTeamGoals: (cycleId: string) =>
    request<TeamGoalRowDto[]>(`/api/appraisals/cycles/${cycleId}/goals/team`),
  getEmployeeGoals: (cycleId: string, empId: string) =>
    request<GoalPlanDto>(`/api/appraisals/cycles/${cycleId}/goals/employee/${empId}`),
  getEmployeeTimeline: (cycleId: string, empId: string) =>
    request<AuditEventDto[]>(`/api/appraisals/cycles/${cycleId}/goals/employee/${empId}/timeline`),
  reviewEmployeeGoals: (cycleId: string, empId: string, decision: 'Approved' | 'ChangesRequested', comment?: string) =>
    request<GoalPlanDto>(`/api/appraisals/cycles/${cycleId}/goals/employee/${empId}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, comment: comment || null }),
    }),
  unlockEmployeeGoals: (cycleId: string, empId: string, reason: string) =>
    request<GoalPlanDto>(`/api/appraisals/cycles/${cycleId}/goals/employee/${empId}/unlock`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getCompetencyFrameworks: (departmentId?: string, role?: UserRole) => {
    const params = new URLSearchParams();
    if (departmentId) params.set('departmentId', departmentId);
    if (role) params.set('role', role);
    const query = params.size > 0 ? `?${params.toString()}` : '';
    return request<CompetencyFrameworkDto[]>(`/api/appraisals/competency-frameworks${query}`);
  },
  saveCompetencyFramework: (payload: Omit<CompetencyFrameworkDto, 'id' | 'items'> & {
    items: Array<Omit<CompetencyFrameworkDto['items'][number], 'id'>>;
  }) =>
    request<CompetencyFrameworkDto>('/api/appraisals/competency-frameworks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMyAppraisalReview: (cycleId: string) =>
    request<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/me`),
  getEmployeeAppraisalReview: (cycleId: string, employeeId: string) =>
    request<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/employee/${employeeId}`),
  saveMySelfAppraisal: (cycleId: string, payload: SaveSelfAppraisalRequest) =>
    request<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/me/self`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  submitMySelfAppraisal: (cycleId: string) =>
    request<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/me/self/submit`, { method: 'POST' }),
  submitL1Review: (cycleId: string, employeeId: string, payload: SubmitManagerReviewRequest) =>
    request<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/employee/${employeeId}/l1`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  submitL2Review: (cycleId: string, employeeId: string, payload: SubmitManagerReviewRequest) =>
    request<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/employee/${employeeId}/l2`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getL2PrivateNotes: (cycleId: string, employeeId: string) =>
    request<L2PrivateNoteDto[]>(`/api/appraisals/cycles/${cycleId}/reviews/employee/${employeeId}/l2-private-notes`),
  calibrateReview: (cycleId: string, employeeId: string) =>
    request<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/employee/${employeeId}/calibrate`, { method: 'POST' }),
  nominatePeers: (cycleId: string, reviewerIds: string[]) =>
    request<Array<{ id: string; reviewerId: string; status: string }>>(`/api/appraisals/cycles/${cycleId}/feedback/me/nominations`, {
      method: 'POST',
      body: JSON.stringify({ reviewerIds }),
    }),
  getMyPeerNominations: (cycleId: string) =>
    request<PeerNominationStatusDto[]>(`/api/appraisals/cycles/${cycleId}/feedback/me/nominations`),
  getPeerNominationsForEmployee: (cycleId: string, employeeId: string) =>
    request<PeerNominationDto[]>(`/api/appraisals/cycles/${cycleId}/feedback/employee/${employeeId}/nominations`),
  decidePeerNomination: (cycleId: string, nominationId: string, approve: boolean) =>
    request<PeerNominationDto>(`/api/appraisals/cycles/${cycleId}/feedback/nominations/${nominationId}/${approve ? 'approve' : 'reject'}`, {
      method: 'POST',
    }),
  submitPeerFeedback: (cycleId: string, nominationId: string, payload: { score: number; quote: string }) =>
    request<{ id: string; reviewerId: string; status: string }>(`/api/appraisals/cycles/${cycleId}/feedback/nominations/${nominationId}/response`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMyPeerFeedbackAggregate: (cycleId: string) =>
    request<PeerFeedbackAggregateDto>(`/api/appraisals/cycles/${cycleId}/feedback/me/aggregate`),
  getMyPeerFeedbackInvitations: (cycleId: string) =>
    request<PeerFeedbackInvitationDto[]>(`/api/appraisals/cycles/${cycleId}/feedback/me/invitations`),
  createCalibrationSession: (cycleId: string, name: string) =>
    request<string>(`/api/appraisals/cycles/${cycleId}/calibration/sessions`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  getCalibrationSessions: (cycleId: string) =>
    request<CalibrationSessionDto[]>(`/api/appraisals/cycles/${cycleId}/calibration/sessions`),
  getCalibrationAdjustments: (cycleId: string, sessionId: string) =>
    request<CalibrationAdjustmentDto[]>(`/api/appraisals/cycles/${cycleId}/calibration/sessions/${sessionId}`),
  saveCalibrationAdjustment: (
    cycleId: string,
    sessionId: string,
    employeeId: string,
    payload: { performance: number; potential: number; reason: string },
  ) =>
    request<CalibrationAdjustmentDto>(
      `/api/appraisals/cycles/${cycleId}/calibration/sessions/${sessionId}/employees/${employeeId}`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),
  getCalibrationAudit: (cycleId: string, sessionId: string, employeeId: string) =>
    request<Array<{ action: string; beforeJson: string; afterJson: string; reason: string; actorId: string; createdAtUtc: string }>>(
      `/api/appraisals/cycles/${cycleId}/calibration/sessions/${sessionId}/employees/${employeeId}/audit`,
    ),
  recommendCompensation: (
    cycleId: string,
    employeeId: string,
    payload: { incrementPercent: number; promotionRecommended: boolean; reason: string },
  ) =>
    request<CompensationRecommendationDto>(`/api/appraisals/cycles/${cycleId}/compensation/employee/${employeeId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  decideCompensation: (
    cycleId: string,
    recommendationId: string,
    stage: 'manager' | 'admin',
    payload: { decision: 'Approve' | 'Reject'; reason: string },
  ) =>
    request<CompensationRecommendationDto>(
      `/api/appraisals/cycles/${cycleId}/compensation/${recommendationId}/${stage}-approval`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  getCycleCompensation: (cycleId: string) =>
    request<CompensationRecommendationDto[]>(`/api/appraisals/cycles/${cycleId}/compensation`),
  getCompensationRecommendation: (cycleId: string, employeeId: string) =>
    request<CompensationRecommendationDto>(`/api/appraisals/cycles/${cycleId}/compensation/employee/${employeeId}`),

  getEmployeePips: (cycleId: string, employeeId: string) =>
    request<PipPlanDto[]>(`/api/appraisals/cycles/${cycleId}/pip/employee/${employeeId}`),
  createPip: (
    cycleId: string,
    employeeId: string,
    payload: { goal: string; successCriteria: string; day30Objective: string; day60Objective: string; day90Objective: string },
  ) =>
    request<PipPlanDto>(`/api/appraisals/cycles/${cycleId}/pip/employee/${employeeId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  acknowledgePip: (cycleId: string, planId: string, acknowledgement: string) =>
    request<PipPlanDto>(`/api/appraisals/cycles/${cycleId}/pip/${planId}/acknowledge`, {
      method: 'POST',
      body: JSON.stringify({ acknowledgement }),
    }),
  cosignPip: (cycleId: string, planId: string) =>
    request<PipPlanDto>(`/api/appraisals/cycles/${cycleId}/pip/${planId}/hr-cosign`, { method: 'POST' }),
  updatePipMilestone: (
    cycleId: string,
    planId: string,
    milestoneId: string,
    payload: { status: string; objective?: string },
  ) =>
    request<PipMilestoneDto>(`/api/appraisals/cycles/${cycleId}/pip/${planId}/milestones/${milestoneId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  addPipCheckIn: (cycleId: string, planId: string, payload: { milestoneId?: string | null; note: string }) =>
    request<PipCheckInDto>(`/api/appraisals/cycles/${cycleId}/pip/${planId}/checkins`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  completePip: (cycleId: string, planId: string, reason: string) =>
    request<PipPlanDto>(`/api/appraisals/cycles/${cycleId}/pip/${planId}/complete`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  cancelPip: (cycleId: string, planId: string, reason: string) =>
    request<PipPlanDto>(`/api/appraisals/cycles/${cycleId}/pip/${planId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getGoalsAnalytics: (cycleId: string) =>
    request<GoalsAnalyticsSummary>(`/api/analytics/goals-summary?cycleId=${encodeURIComponent(cycleId)}`),
  getPeopleAnalytics: (cycleId: string) =>
    request<PeopleAnalyticsSummary>(`/api/analytics/people-summary?cycleId=${encodeURIComponent(cycleId)}`),

  getMyNotifications: () => request<NotificationInboxResponse>('/api/notifications/me'),
  markNotificationRead: (id: string) =>
    request<void>(`/api/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () =>
    request<{ marked: number }>('/api/notifications/read-all', { method: 'POST' }),
};
