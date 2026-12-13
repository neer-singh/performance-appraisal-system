import { afterEach, describe, expect, it } from '@jest/globals';
import { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { api, httpClient, setApiDevUserId } from '@/lib/api';
import { UserRole } from '@/types/enums';

const originalAdapter = httpClient.defaults.adapter;

afterEach(() => {
  httpClient.defaults.adapter = originalAdapter;
  setApiDevUserId(null);
});

describe('API endpoint contracts', () => {
  it('uses the expected verb and resource path for every service operation', async () => {
    const calls: Array<{ invoke: () => Promise<unknown>; method: string; url: string }> = [
      { invoke: api.getUsersSwitcher, method: 'GET', url: '/api/org/users-switcher' },
      { invoke: api.getMe, method: 'GET', url: '/api/org/me' },
      { invoke: api.getDepartments, method: 'GET', url: '/api/org/departments' },
      { invoke: api.getCycles, method: 'GET', url: '/api/org/cycles' },
      {
        invoke: () =>
          api.createCycle({
            name: 'Annual',
            fiscalYear: '2026-27',
            goalSettingStart: '2026-01-01',
            goalSettingEnd: '2026-02-01',
            minKras: 3,
            maxKras: 5,
          }),
        method: 'POST',
        url: '/api/org/cycles',
      },
      { invoke: () => api.activateCycle('c1'), method: 'POST', url: '/api/org/cycles/c1/activate' },
      // Admin Portal user & reporting tree endpoints
      { invoke: api.getAdminUsers, method: 'GET', url: '/api/org/admin/users' },
      { invoke: api.getMyAccessStatus, method: 'GET', url: '/api/org/access-requests/me' },
      {
        invoke: () =>
          api.submitAccessRequest({
            requestedRole: UserRole.Employee,
            reason: 'Need access to annual goals',
          }),
        method: 'POST',
        url: '/api/org/access-requests',
      },
      { invoke: api.getAdminAccessRequests, method: 'GET', url: '/api/org/admin/access-requests' },
      {
        invoke: () =>
          api.reviewAccessRequest('req-1', {
            decision: 'Approved',
            assignedRole: UserRole.Employee,
            departmentId: 'd1',
          }),
        method: 'POST',
        url: '/api/org/admin/access-requests/req-1/review',
      },
      {
        invoke: () =>
          api.createUser({
            employeeCode: 'e1',
            fullName: 'Ada',
            email: 'ada@example.test',
            designation: 'Engineer',
            departmentId: 'd1',
            role: UserRole.Employee,
          }),
        method: 'POST',
        url: '/api/org/admin/users',
      },
      {
        invoke: () =>
          api.updateUser('u1', {
            fullName: 'Ada',
            designation: 'Engineer',
            departmentId: 'd1',
            role: UserRole.Employee,
            isActive: true,
          }),
        method: 'PUT',
        url: '/api/org/admin/users/u1',
      },
      { invoke: () => api.getMyGoals('c1'), method: 'GET', url: '/api/appraisals/cycles/c1/goals/me' },
      { invoke: () => api.saveMyGoals('c1', []), method: 'PUT', url: '/api/appraisals/cycles/c1/goals/me' },
      {
        invoke: () => api.submitMyGoals('c1'),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/goals/me/submit',
      },
      { invoke: () => api.getTeamGoals('c1'), method: 'GET', url: '/api/appraisals/cycles/c1/goals/team' },
      {
        invoke: () => api.getEmployeeGoals('c1', 'e1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/goals/employee/e1',
      },
      {
        invoke: () => api.getEmployeeTimeline('c1', 'e1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/goals/employee/e1/timeline',
      },
      {
        invoke: () => api.reviewEmployeeGoals('c1', 'e1', 'Approved'),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/goals/employee/e1/review',
      },
      {
        invoke: () => api.unlockEmployeeGoals('c1', 'e1', 'Correction'),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/goals/employee/e1/unlock',
      },
      {
        invoke: () => api.getCompetencyFrameworks(),
        method: 'GET',
        url: '/api/appraisals/competency-frameworks',
      },
      {
        invoke: () => api.getCompetencyFrameworks('d1', UserRole.Manager),
        method: 'GET',
        url: '/api/appraisals/competency-frameworks?departmentId=d1&role=Manager',
      },
      {
        invoke: () =>
          api.saveCompetencyFramework({
            name: 'Engineering',
            departmentId: 'd1',
            role: UserRole.Manager,
            isActive: true,
            items: [],
          }),
        method: 'POST',
        url: '/api/appraisals/competency-frameworks',
      },
      {
        invoke: () => api.getMyAppraisalReview('c1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/reviews/me',
      },
      {
        invoke: () => api.getEmployeeAppraisalReview('c1', 'e1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/reviews/employee/e1',
      },
      {
        invoke: () => api.saveMySelfAppraisal('c1', { ratings: [], competencyRatings: [] }),
        method: 'PUT',
        url: '/api/appraisals/cycles/c1/reviews/me/self',
      },
      {
        invoke: () => api.submitMySelfAppraisal('c1'),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/reviews/me/self/submit',
      },
      {
        invoke: () => api.submitL1Review('c1', 'e1', { kraRatings: [], competencyRatings: [] }),
        method: 'PUT',
        url: '/api/appraisals/cycles/c1/reviews/employee/e1/l1',
      },
      {
        invoke: () => api.submitL2Review('c1', 'e1', { kraRatings: [], competencyRatings: [] }),
        method: 'PUT',
        url: '/api/appraisals/cycles/c1/reviews/employee/e1/l2',
      },
      {
        invoke: () => api.getL2PrivateNotes('c1', 'e1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/reviews/employee/e1/l2-private-notes',
      },
      {
        invoke: () => api.calibrateReview('c1', 'e1'),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/reviews/employee/e1/calibrate',
      },
      {
        invoke: () => api.nominatePeers('c1', ['e2']),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/feedback/me/nominations',
      },
      {
        invoke: () => api.getMyPeerNominations('c1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/feedback/me/nominations',
      },
      {
        invoke: () => api.getPeerNominationsForEmployee('c1', 'e1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/feedback/employee/e1/nominations',
      },
      {
        invoke: () => api.decidePeerNomination('c1', 'n1', true),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/feedback/nominations/n1/approve',
      },
      {
        invoke: () => api.decidePeerNomination('c1', 'n2', false),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/feedback/nominations/n2/reject',
      },
      {
        invoke: () => api.submitPeerFeedback('c1', 'n1', { score: 4, quote: 'Good work' }),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/feedback/nominations/n1/response',
      },
      {
        invoke: () => api.getMyPeerFeedbackAggregate('c1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/feedback/me/aggregate',
      },
      {
        invoke: () => api.getMyPeerFeedbackInvitations('c1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/feedback/me/invitations',
      },
      {
        invoke: () => api.createCalibrationSession('c1', 'Panel'),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/calibration/sessions',
      },
      {
        invoke: () => api.getCalibrationSessions('c1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/calibration/sessions',
      },
      {
        invoke: () => api.getCalibrationAdjustments('c1', 's1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/calibration/sessions/s1',
      },
      {
        invoke: () =>
          api.saveCalibrationAdjustment('c1', 's1', 'e1', {
            performance: 4,
            potential: 4,
            reason: 'Evidence',
          }),
        method: 'PUT',
        url: '/api/appraisals/cycles/c1/calibration/sessions/s1/employees/e1',
      },
      {
        invoke: () => api.getCalibrationAudit('c1', 's1', 'e1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/calibration/sessions/s1/employees/e1/audit',
      },
      {
        invoke: () =>
          api.recommendCompensation('c1', 'e1', {
            incrementPercent: 5,
            promotionRecommended: false,
            reason: 'Performance',
          }),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/compensation/employee/e1',
      },
      {
        invoke: () =>
          api.decideCompensation('c1', 'r1', 'manager', { decision: 'Approve', reason: 'Approved' }),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/compensation/r1/manager-approval',
      },
      {
        invoke: () => api.decideCompensation('c1', 'r1', 'admin', { decision: 'Reject', reason: 'Budget' }),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/compensation/r1/admin-approval',
      },
      {
        invoke: () => api.getCycleCompensation('c1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/compensation',
      },
      {
        invoke: () => api.getCompensationRecommendation('c1', 'e1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/compensation/employee/e1',
      },
      {
        invoke: () => api.getEmployeePips('c1', 'e1'),
        method: 'GET',
        url: '/api/appraisals/cycles/c1/pip/employee/e1',
      },
      {
        invoke: () =>
          api.createPip('c1', 'e1', {
            goal: 'Improve',
            successCriteria: 'Measurable',
            day30Objective: '30',
            day60Objective: '60',
            day90Objective: '90',
          }),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/pip/employee/e1',
      },
      {
        invoke: () => api.acknowledgePip('c1', 'p1', 'Acknowledged'),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/pip/p1/acknowledge',
      },
      {
        invoke: () => api.cosignPip('c1', 'p1'),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/pip/p1/hr-cosign',
      },
      {
        invoke: () => api.updatePipMilestone('c1', 'p1', 'm1', { status: 'Complete' }),
        method: 'PUT',
        url: '/api/appraisals/cycles/c1/pip/p1/milestones/m1',
      },
      {
        invoke: () => api.addPipCheckIn('c1', 'p1', { note: 'Progress' }),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/pip/p1/checkins',
      },
      {
        invoke: () => api.completePip('c1', 'p1', 'Met goals'),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/pip/p1/complete',
      },
      {
        invoke: () => api.cancelPip('c1', 'p1', 'No longer required'),
        method: 'POST',
        url: '/api/appraisals/cycles/c1/pip/p1/cancel',
      },
      {
        invoke: () => api.getGoalsAnalytics('c 1&'),
        method: 'GET',
        url: '/api/analytics/goals-summary?cycleId=c%201%26',
      },
      {
        invoke: () => api.getPeopleAnalytics('c1'),
        method: 'GET',
        url: '/api/analytics/people-summary?cycleId=c1',
      },
      { invoke: api.getMyNotifications, method: 'GET', url: '/api/notifications/me' },
      { invoke: () => api.markNotificationRead('n1'), method: 'POST', url: '/api/notifications/n1/read' },
      { invoke: api.markAllNotificationsRead, method: 'POST', url: '/api/notifications/read-all' },
    ];
    const captured: Array<{ method: string; url: string }> = [];
    const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
      captured.push({ method: config.method!.toUpperCase(), url: config.url! });
      return { data: {}, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
    };
    httpClient.defaults.adapter = adapter;

    await Promise.all(calls.map(({ invoke }) => invoke()));

    expect(captured).toEqual(calls.map(({ method, url }) => ({ method, url })));
  });

  it('handles empty identity, no-content success, payload-title, network and non-Axios errors', async () => {
    const seenHeaders: Array<string | null> = [];
    httpClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      seenHeaders.push(config.headers.get('X-Dev-User-Id')?.toString() ?? null);
      return { data: undefined, status: 204, statusText: 'No Content', headers: new AxiosHeaders(), config };
    };
    setApiDevUserId(null);
    await expect(api.markNotificationRead('n1')).resolves.toBeUndefined();
    expect(seenHeaders).toEqual([null]);

    const errors = [
      { payload: { title: 'Forbidden' }, status: 403, message: 'Forbidden' },
      { payload: undefined, status: 503, message: 'Request failed (503)' },
      { payload: undefined, status: undefined, message: 'Offline' },
    ];
    for (const { payload, status, message } of errors) {
      httpClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
        throw new AxiosError(
          'Offline',
          'ERR_NETWORK',
          config,
          undefined,
          status
            ? { data: payload, status, statusText: 'Error', headers: new AxiosHeaders(), config }
            : undefined,
        );
      };
      await expect(api.getMe()).rejects.toMatchObject({
        message,
        status: status ?? 0,
      });
    }

    const unexpected = new Error('unexpected adapter failure');
    httpClient.defaults.adapter = async () => {
      throw unexpected;
    };
    await expect(api.getMe()).rejects.toBe(unexpected);
  });
});
