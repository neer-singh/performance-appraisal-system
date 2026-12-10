import type {
  AppraisalCycle,
  AuditEventDto,
  DepartmentDto,
  EmployeeProfile,
  GoalPlanDto,
  GoalsAnalyticsSummary,
  KraDto,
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

  getGoalsAnalytics: (cycleId: string) =>
    request<GoalsAnalyticsSummary>(`/api/analytics/goals-summary?cycleId=${encodeURIComponent(cycleId)}`),
};
