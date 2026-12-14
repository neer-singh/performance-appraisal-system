import { getAccessToken, refreshSession } from '@/lib/session';
import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import type {
  AccessRequestDto,
  AppraisalCycle,
  AppraisalReviewDto,
  AuditEventDto,
  CalibrationAdjustmentDto,
  CalibrationSessionDto,
  CompetencyFrameworkDto,
  CompensationRecommendationDto,
  DepartmentDto,
  DirectoryEntry,
  FeedbackResultDto,
  FeedbackTaskDto,
  EmployeeProfile,
  GoalPlanDto,
  GoalsAnalyticsSummary,
  KraDto,
  L2PrivateNoteDto,
  MyAccessStatusDto,
  NotificationInboxResponse,
  PeopleAnalyticsSummary,
  PipCheckInDto,
  PipMilestoneDto,
  PipPlanDto,
  SaveSelfAppraisalRequest,
  SubmitManagerReviewRequest,
  TeamGoalRowDto,
  UserRole,
} from '@/types/api';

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

interface ErrorPayload {
  error?: string;
  title?: string;
  code?: string;
  errors?: string[];
}

export const httpClient = axios.create({
  headers: {
    'Content-Type': 'application/json',
  },
});

export const SESSION_EXPIRED_EVENT = 'pas:session-expired';

httpClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

// Password sessions: an expired access token is renewed once from the refresh cookie, then the call is retried.
httpClient.interceptors.response.use(undefined, async (error: unknown) => {
  if (!(error instanceof AxiosError) || error.response?.status !== 401 || !getAccessToken()) {
    throw error;
  }
  const original = error.config as (AxiosRequestConfig & { _retried?: boolean }) | undefined;
  if (!original || original._retried) throw error;
  original._retried = true;
  const renewed = await refreshSession();
  if (!renewed) {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    throw error;
  }
  return httpClient.request(original);
});

async function request<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  try {
    const response = await httpClient.request<T>({ url, ...config });
    if (response.status === 204) {
      return undefined as T;
    }
    return response.data;
  } catch (err) {
    if (err instanceof AxiosError) {
      const status = err.response?.status ?? 0;
      const payload = err.response?.data as ErrorPayload | undefined;
      const message =
        payload?.error ??
        payload?.title ??
        (status > 0 ? `Request failed (${status})` : err.message || 'Network request failed');
      const code = payload?.code;
      const errors = Array.isArray(payload?.errors) ? payload.errors : undefined;
      throw new ApiError(message, status, errors, code);
    }
    throw err;
  }
}

const get = <T>(url: string) => request<T>(url, { method: 'GET' });
const post = <T>(url: string, data?: unknown) => request<T>(url, { method: 'POST', data });
const put = <T>(url: string, data?: unknown) => request<T>(url, { method: 'PUT', data });
const del = <T>(url: string) => request<T>(url, { method: 'DELETE' });

export const api = {
  getMe: () => get<EmployeeProfile>('/api/org/me'),
  getDirectory: (q: string, reportsOnly = false, managersOnly = false) =>
    get<DirectoryEntry[]>(
      `/api/org/directory?q=${encodeURIComponent(q)}&reportsOnly=${reportsOnly}${managersOnly ? '&managersOnly=true' : ''}`,
    ),
  getDepartments: () => get<DepartmentDto[]>('/api/org/departments'),
  getCycles: () => get<AppraisalCycle[]>('/api/org/cycles'),
  createCycle: (payload: {
    name: string;
    fiscalYear: string;
    goalSettingStart: string;
    goalSettingEnd: string;
    minKras: number;
    maxKras: number;
  }) => post<AppraisalCycle>('/api/org/cycles', payload),
  activateCycle: (cycleId: string) => post<AppraisalCycle>(`/api/org/cycles/${cycleId}/activate`),

  // Admin Portal user & reporting tree endpoints
  getAdminUsers: () => get<EmployeeProfile[]>('/api/org/admin/users'),
  getMyAccessStatus: () => get<MyAccessStatusDto>('/api/org/access-requests/me'),
  submitAccessRequest: (payload: { requestedRole: UserRole; reason: string }) =>
    post<AccessRequestDto>('/api/org/access-requests', payload),
  getAdminAccessRequests: () => get<AccessRequestDto[]>('/api/org/admin/access-requests'),
  reviewAccessRequest: (
    requestId: string,
    payload: {
      decision: 'Approved' | 'Denied';
      assignedRole?: UserRole | null;
      employeeCode?: string | null;
      designation?: string | null;
      departmentId?: string | null;
      l1ManagerId?: string | null;
      decisionNote?: string | null;
    },
  ) => post<AccessRequestDto>(`/api/org/admin/access-requests/${requestId}/review`, payload),
  createUser: (payload: {
    employeeCode: string;
    fullName: string;
    email: string;
    designation: string;
    departmentId: string;
    l1ManagerId?: string | null;
    role: UserRole;
  }) => post<EmployeeProfile>('/api/org/admin/users', payload),
  updateUser: (
    userId: string,
    payload: {
      fullName: string;
      designation: string;
      departmentId: string;
      l1ManagerId?: string | null;
      role: UserRole;
      isActive: boolean;
    },
  ) => put<EmployeeProfile>(`/api/org/admin/users/${userId}`, payload),

  getMyGoals: (cycleId: string) => get<GoalPlanDto>(`/api/appraisals/cycles/${cycleId}/goals/me`),
  saveMyGoals: (cycleId: string, kras: KraDto[]) =>
    put<GoalPlanDto>(`/api/appraisals/cycles/${cycleId}/goals/me`, { kras }),
  submitMyGoals: (cycleId: string) => post<GoalPlanDto>(`/api/appraisals/cycles/${cycleId}/goals/me/submit`),

  getTeamGoals: (cycleId: string) => get<TeamGoalRowDto[]>(`/api/appraisals/cycles/${cycleId}/goals/team`),
  getEmployeeGoals: (cycleId: string, empId: string) =>
    get<GoalPlanDto>(`/api/appraisals/cycles/${cycleId}/goals/employee/${empId}`),
  getEmployeeTimeline: (cycleId: string, empId: string) =>
    get<AuditEventDto[]>(`/api/appraisals/cycles/${cycleId}/goals/employee/${empId}/timeline`),
  reviewEmployeeGoals: (
    cycleId: string,
    empId: string,
    decision: 'Approved' | 'ChangesRequested',
    comment?: string,
  ) =>
    post<GoalPlanDto>(`/api/appraisals/cycles/${cycleId}/goals/employee/${empId}/review`, {
      decision,
      comment: comment || null,
    }),
  unlockEmployeeGoals: (cycleId: string, empId: string, reason: string) =>
    post<GoalPlanDto>(`/api/appraisals/cycles/${cycleId}/goals/employee/${empId}/unlock`, { reason }),

  getCompetencyFrameworks: (departmentId?: string, role?: UserRole) => {
    const params = new URLSearchParams();
    if (departmentId) params.set('departmentId', departmentId);
    if (role) params.set('role', role);
    const query = params.size > 0 ? `?${params.toString()}` : '';
    return get<CompetencyFrameworkDto[]>(`/api/appraisals/competency-frameworks${query}`);
  },
  updateCycle: (
    id: string,
    payload: { name: string; fiscalYear: string; goalSettingStart: string; goalSettingEnd: string },
  ) => put<void>(`/api/org/cycles/${id}`, payload),
  closeCycle: (id: string) => post<void>(`/api/org/cycles/${id}/close`),
  reopenCycle: (id: string, reason: string) =>
    post<void>(`/api/org/cycles/${id}/reopen?reason=${encodeURIComponent(reason)}`),
  getCyclePending: (id: string) =>
    get<{ goalPlans: number; reviews: number; feedback: number; compensation: number }>(
      `/api/appraisals/cycles/${id}/pending`,
    ),
  getFeedbackSent: (cycleId: string) =>
    get<Array<{ employeeId: string; employeeName: string; asked: number; answered: number }>>(
      `/api/appraisals/cycles/${cycleId}/feedback/sent`,
    ),
  deleteCycle: (id: string, reason: string) =>
    del<void>(`/api/org/cycles/${id}?reason=${encodeURIComponent(reason)}`),
  updateCompetencyFramework: (
    id: string,
    payload: Omit<CompetencyFrameworkDto, 'id' | 'items'> & {
      items: Array<Omit<CompetencyFrameworkDto['items'][number], 'id'>>;
    },
  ) => put<CompetencyFrameworkDto>(`/api/appraisals/competency-frameworks/${id}`, payload),
  deleteCompetencyFramework: (id: string, reason: string) =>
    del<void>(`/api/appraisals/competency-frameworks/${id}?reason=${encodeURIComponent(reason)}`),
  saveCompetencyFramework: (
    payload: Omit<CompetencyFrameworkDto, 'id' | 'items'> & {
      items: Array<Omit<CompetencyFrameworkDto['items'][number], 'id'>>;
    },
  ) => post<CompetencyFrameworkDto>('/api/appraisals/competency-frameworks', payload),
  getMyAppraisalReview: (cycleId: string) =>
    get<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/me`),
  getEmployeeAppraisalReview: (cycleId: string, employeeId: string) =>
    get<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/employee/${employeeId}`),
  saveMySelfAppraisal: (cycleId: string, payload: SaveSelfAppraisalRequest) =>
    put<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/me/self`, payload),
  submitMySelfAppraisal: (cycleId: string) =>
    post<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/me/self/submit`),
  submitL1Review: (cycleId: string, employeeId: string, payload: SubmitManagerReviewRequest) =>
    put<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/employee/${employeeId}/l1`, payload),
  submitL2Review: (cycleId: string, employeeId: string, payload: SubmitManagerReviewRequest) =>
    put<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/employee/${employeeId}/l2`, payload),
  getL2PrivateNotes: (cycleId: string, employeeId: string) =>
    get<L2PrivateNoteDto[]>(
      `/api/appraisals/cycles/${cycleId}/reviews/employee/${employeeId}/l2-private-notes`,
    ),
  calibrateReview: (cycleId: string, employeeId: string) =>
    post<AppraisalReviewDto>(`/api/appraisals/cycles/${cycleId}/reviews/employee/${employeeId}/calibrate`),
  getMyFeedbackTasks: (cycleId: string) =>
    get<FeedbackTaskDto[]>(`/api/appraisals/cycles/${cycleId}/feedback/me/requests`),
  getFeedbackResults: (cycleId: string, employeeId: string) =>
    get<FeedbackResultDto[]>(`/api/appraisals/cycles/${cycleId}/feedback/employee/${employeeId}/requests`),
  requestFeedback: (cycleId: string, employeeId: string, payload: { providerIds: string[]; note: string }) =>
    post<FeedbackResultDto[]>(
      `/api/appraisals/cycles/${cycleId}/feedback/employee/${employeeId}/requests`,
      payload,
    ),
  submitFeedback: (cycleId: string, requestId: string, payload: { score: number; comment: string }) =>
    post<FeedbackTaskDto>(
      `/api/appraisals/cycles/${cycleId}/feedback/requests/${requestId}/response`,
      payload,
    ),
  createCalibrationSession: (cycleId: string, name: string) =>
    post<string>(`/api/appraisals/cycles/${cycleId}/calibration/sessions`, { name }),
  getCalibrationSessions: (cycleId: string) =>
    get<CalibrationSessionDto[]>(`/api/appraisals/cycles/${cycleId}/calibration/sessions`),
  getCalibrationAdjustments: (cycleId: string, sessionId: string) =>
    get<CalibrationAdjustmentDto[]>(`/api/appraisals/cycles/${cycleId}/calibration/sessions/${sessionId}`),
  saveCalibrationAdjustment: (
    cycleId: string,
    sessionId: string,
    employeeId: string,
    payload: { performance: number; potential: number; reason: string },
  ) =>
    put<CalibrationAdjustmentDto>(
      `/api/appraisals/cycles/${cycleId}/calibration/sessions/${sessionId}/employees/${employeeId}`,
      payload,
    ),
  getCalibrationAudit: (cycleId: string, sessionId: string, employeeId: string) =>
    get<
      Array<{
        action: string;
        beforeJson: string;
        afterJson: string;
        reason: string;
        actorId: string;
        createdAtUtc: string;
      }>
    >(`/api/appraisals/cycles/${cycleId}/calibration/sessions/${sessionId}/employees/${employeeId}/audit`),
  recommendCompensation: (
    cycleId: string,
    employeeId: string,
    payload: { incrementPercent: number; promotionRecommended: boolean; reason: string },
  ) =>
    post<CompensationRecommendationDto>(
      `/api/appraisals/cycles/${cycleId}/compensation/employee/${employeeId}`,
      payload,
    ),
  decideCompensation: (
    cycleId: string,
    recommendationId: string,
    stage: 'manager' | 'admin',
    payload: { decision: 'Approve' | 'Reject'; reason: string },
  ) =>
    post<CompensationRecommendationDto>(
      `/api/appraisals/cycles/${cycleId}/compensation/${recommendationId}/${stage}-approval`,
      payload,
    ),
  getCycleCompensation: (cycleId: string) =>
    get<CompensationRecommendationDto[]>(`/api/appraisals/cycles/${cycleId}/compensation`),
  getCompensationRecommendation: (cycleId: string, employeeId: string) =>
    get<CompensationRecommendationDto>(
      `/api/appraisals/cycles/${cycleId}/compensation/employee/${employeeId}`,
    ),

  getEmployeePips: (cycleId: string, employeeId: string) =>
    get<PipPlanDto[]>(`/api/appraisals/cycles/${cycleId}/pip/employee/${employeeId}`),
  createPip: (
    cycleId: string,
    employeeId: string,
    payload: {
      goal: string;
      successCriteria: string;
      day30Objective: string;
      day60Objective: string;
      day90Objective: string;
    },
  ) => post<PipPlanDto>(`/api/appraisals/cycles/${cycleId}/pip/employee/${employeeId}`, payload),
  acknowledgePip: (cycleId: string, planId: string, acknowledgement: string) =>
    post<PipPlanDto>(`/api/appraisals/cycles/${cycleId}/pip/${planId}/acknowledge`, { acknowledgement }),
  cosignPip: (cycleId: string, planId: string) =>
    post<PipPlanDto>(`/api/appraisals/cycles/${cycleId}/pip/${planId}/hr-cosign`),
  updatePipMilestone: (
    cycleId: string,
    planId: string,
    milestoneId: string,
    payload: { status: string; objective?: string },
  ) =>
    put<PipMilestoneDto>(
      `/api/appraisals/cycles/${cycleId}/pip/${planId}/milestones/${milestoneId}`,
      payload,
    ),
  addPipCheckIn: (cycleId: string, planId: string, payload: { milestoneId?: string | null; note: string }) =>
    post<PipCheckInDto>(`/api/appraisals/cycles/${cycleId}/pip/${planId}/checkins`, payload),
  completePip: (cycleId: string, planId: string, reason: string) =>
    post<PipPlanDto>(`/api/appraisals/cycles/${cycleId}/pip/${planId}/complete`, { reason }),
  cancelPip: (cycleId: string, planId: string, reason: string) =>
    post<PipPlanDto>(`/api/appraisals/cycles/${cycleId}/pip/${planId}/cancel`, { reason }),

  getGoalsAnalytics: (cycleId: string) =>
    get<GoalsAnalyticsSummary>(`/api/analytics/goals-summary?cycleId=${encodeURIComponent(cycleId)}`),
  getPeopleAnalytics: (cycleId: string) =>
    get<PeopleAnalyticsSummary>(`/api/analytics/people-summary?cycleId=${encodeURIComponent(cycleId)}`),

  getMyNotifications: () => get<NotificationInboxResponse>('/api/notifications/me'),
  markNotificationRead: (id: string) => post<void>(`/api/notifications/${id}/read`),
  markAllNotificationsRead: () => post<{ marked: number }>('/api/notifications/read-all'),
};
