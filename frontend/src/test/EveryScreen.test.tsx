import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useAuth } from '@/context/AuthContext';
import { api, httpClient } from '@/lib/api';
import { App } from '@/App';
import { AdminPortalPage } from '@/pages/AdminPortalPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { CalibrationPage } from '@/pages/CalibrationPage';
import { CompensationPage } from '@/pages/CompensationPage';
import { Feedback360Page } from '@/pages/Feedback360Page';
import { GrowthPipPage } from '@/pages/GrowthPipPage';
import { IdpPage } from '@/pages/IdpPage';
import { ManagerReviewsPage } from '@/pages/ManagerReviewsPage';
import { MyGoalsPage } from '@/pages/MyGoalsPage';
import { ReviewFormPage } from '@/pages/ReviewFormPage';
import { SelfReviewPage } from '@/pages/SelfReviewPage';
import { TeamGoalsPage } from '@/pages/TeamGoalsPage';
import { permissionsFor } from '@/test/permissionsFor';
import {
  PREVIEW_CYCLES,
  PREVIEW_DEPARTMENTS,
  PREVIEW_USERS,
  getPreviewGoalPlan,
  getPreviewTeamRows,
} from '@/test/fixtures';

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
  AuthProvider: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/auth/PasswordLoginGate', () => ({
  PasswordLoginGate: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/charts/EChartBox', () => ({ EChartBox: () => null }));

// A live connection that delivers one message, drops, and comes back.
jest.mock('@microsoft/signalr', () => {
  const later = (run: () => void) => setTimeout(run, 0);
  const connection = {
    on: (_: string, handle: (item: unknown) => void) =>
      later(() =>
        handle({ id: 'n1', title: 'New goal', message: 'Please review', link: '#goals', isRead: false }),
      ),
    onreconnecting: (run: () => void) => later(run),
    onreconnected: (run: () => void) => later(run),
    onclose: (run: () => void) => later(run),
    start: () => Promise.resolve(),
    stop: () => Promise.resolve(),
  };
  const builder = {
    withUrl: () => builder,
    withAutomaticReconnect: () => builder,
    configureLogging: () => builder,
    build: () => connection,
  };
  return {
    HubConnectionBuilder: function () {
      return builder;
    },
    LogLevel: {},
  };
});

const when = '2026-12-01T10:00:00Z';
const [first, second] = [PREVIEW_USERS[0]!, PREVIEW_USERS[PREVIEW_USERS.length - 1]!];

/** One believable answer for every address the screens read; `stage` moves the records through their life. */
function answer(url: string, role: string, stage: number): unknown {
  const goalStatus = ['Draft', 'Submitted', 'Approved', 'Locked', 'ChangesRequested'][stage % 5]!;
  const reviewStatus = ['SelfDraft', 'SelfSubmitted', 'L1Submitted', 'L2Submitted', 'Calibrated'][stage % 5]!;
  const plan = getPreviewGoalPlan('c1', second.id);
  const kras = plan.kras.map((kra, i) => ({
    ...kra,
    status: ['NotStarted', 'InProgress', 'Done', 'Closed'][(i + stage) % 4],
    editRequestStatus: [null, 'Requested', 'New', 'Approved'][(i + stage) % 4],
    editRequestReason: 'Scope changed',
    startDate: i % 2 ? '2026-04-01' : null,
    endDate: i % 2 ? '2026-12-01' : null,
    managerRating: i % 2 ? 4 : null,
  }));
  const goals = { ...plan, kras, status: goalStatus, updatedAtUtc: when };
  const people = PREVIEW_USERS;
  const team = getPreviewTeamRows('emp-niraj').map((row, i) => ({
    ...row,
    relationship: i % 2 ? 'Skip-Level' : 'Direct (L1)',
    status: i % 3 ? 'Approved' : goalStatus,
  }));
  const review = {
    id: 'r1',
    cycleId: 'c1',
    employeeId: second.id,
    goalPlanId: 'p1',
    status: reviewStatus,
    selfRatings: plan.kras.map((k) => ({
      kraId: k.id,
      achievementSummary: 'Done',
      score: 4,
      kpiActuals: [],
    })),
    managerKraRatings: plan.kras.map((k) => ({ kraId: k.id, reviewerId: first.id, level: 'L1', score: 3 })),
    competencyRatings: [{ competencyItemId: 'ci1', reviewerId: second.id, level: 'Self', score: 4 }],
    compositeScore: 3.6,
    kraCompositeScore: 3.5,
    competencyCompositeScore: 3.8,
    kraWeightPercent: 70,
    competencyWeightPercent: 30,
    overallRating: 'Meets Expectations',
    overallComments: 'Good',
    returnReason: stage % 2 ? 'Add detail' : null,
    returnedByName: 'Asha',
    selfSkippedReason: stage === 1 ? 'On leave' : null,
  };
  const pay = ['PendingManager', 'PendingAdmin', 'Approved', 'Rejected', 'PendingManager'].map(
    (status, i) => ({
      id: `pay${i}`,
      cycleId: 'c1',
      employeeId: people[i % people.length]!.id,
      incrementPercent: 5,
      promotionRecommended: i % 2 === 0,
      newJobTitle: 'Lead',
      reason: 'Strong year',
      status,
      recommendedById: first.id,
      createdAtUtc: when,
    }),
  );
  const pip = {
    id: 'pip1',
    cycleId: 'c1',
    employeeId: second.id,
    createdById: first.id,
    goal: 'Fewer defects',
    successCriteria: 'Two a month',
    status: ['PendingApprovals', 'Active', 'Completed', 'PendingApprovals', 'Active'][stage % 5],
    startedAtUtc: when,
    cosignedAtUtc: stage % 2 ? when : null,
    milestones: [
      {
        id: 'm1',
        objective: 'Pair review',
        startDate: '2027-01-01',
        endDate: '2027-02-01',
        status: 'Pending',
      },
    ],
    checkIns: [{ id: 'ci1', note: 'Started', createdAtUtc: when, authorName: 'Asha' }],
  };
  const feedback = [
    {
      id: 'f1',
      providerId: first.id,
      providerName: 'Asha',
      status: 'Submitted',
      score: 4,
      comment: 'Helpful',
      employeeId: second.id,
      employeeName: second.fullName,
      createdAtUtc: when,
    },
    {
      id: 'f2',
      providerId: second.id,
      providerName: 'Ravi',
      status: 'Pending',
      employeeId: first.id,
      employeeName: first.fullName,
      createdAtUtc: when,
    },
  ];
  const idp = {
    cycleId: 'c1',
    employeeId: second.id,
    shortTermGoals: 'Learn',
    longTermGoals: 'Lead',
    strengths: 'Care',
    areasForImprovement: 'Design',
    developmentActivities: 'Course',
    supportNeeded: 'Time',
    progressTracking: 'Monthly',
    employeeSignedAtUtc: stage % 2 ? when : null,
    managerSignedAtUtc: stage === 3 ? when : null,
    returnReason: stage === 2 ? 'More detail' : null,
  };
  const frameworks = [
    {
      id: 'fw1',
      name: 'Core',
      isActive: true,
      departmentId: null,
      role: null,
      items: [{ id: 'ci1', name: 'Teamwork', description: 'Works with others', weight: 100 }],
    },
  ];
  const routes: [RegExp, unknown][] = [
    [
      /permissions/,
      { permissions: permissionsFor(role), extra: [], defaults: [], all: permissionsFor('Admin') },
    ],
    [/features/, []],
    [/trash\/items/, [{ id: 't1', label: 'Old goal' }]],
    [
      /trash/,
      [{ id: 'd1', kind: 'person', label: 'Person · Old', by: 'Admin', reason: 'Twice', deletedAtUtc: when }],
    ],
    [/goals\/team/, team],
    [
      /reviews\/team/,
      people.map((p, i) => ({ employeeId: p.id, status: reviewStatus, selfSkipped: i === 1 })),
    ],
    [
      /timeline|audit/,
      [{ id: 'a1', actorId: first.id, actorRole: 'Admin', action: 'GoalApproved', createdAtUtc: when }],
    ],
    [/goals\/(me|employee)/, goals],
    [/l2-private-notes/, [{ id: 'n1', authorId: first.id, note: 'Agree', createdAtUtc: when }]],
    [/reviews\/(me|employee)/, review],
    [/competency-frameworks/, frameworks],
    [/feedback\/me\/requests|feedback\/sent|feedback\/employee/, feedback],
    [
      /calibration\/sessions\/[^/]+$/,
      [{ employeeId: second.id, rating: 3, reason: 'Fair', createdAtUtc: when }],
    ],
    [/calibration\/sessions/, [{ id: 's1', name: 'Q4', createdAtUtc: when }]],
    [
      /calibration/,
      people.map((p) => ({
        employeeId: p.id,
        fullName: p.fullName,
        departmentName: p.departmentName,
        compositeScore: 3.5,
        status: reviewStatus,
      })),
    ],
    [/compensation\/employee/, pay[2]],
    [/compensation/, pay],
    [/pip\/employee/, stage === 4 ? [] : [pip]],
    [/idp/, idp],
    [
      /progress/,
      people.map((p, i) => ({
        employeeId: p.id,
        employeeCode: p.employeeCode,
        fullName: p.fullName,
        project: p.departmentName,
        goals: goalStatus,
        selfReview: reviewStatus,
        managerReviewed: i % 2 === 0,
        needsSeniorReview: true,
        seniorReviewed: false,
        calibrated: false,
        employeeSigned: false,
        managerSigned: false,
        idp: 'Draft',
      })),
    ],
    [
      /goals-summary/,
      {
        totalEmployees: 7,
        completionRatePct: 50,
        submittedOrApprovedCount: 3,
        approvedOrLockedCount: 2,
        avgKrasPerEmployee: 2,
        meanWeightage: 100,
        weightageCompliantCount: 2,
        weightageCompliancePct: 100,
        statusFunnel: [{ status: 'Approved', count: 2, percentage: 50 }],
        departmentProgress: [
          {
            departmentName: 'Core',
            total: 3,
            submittedOrApproved: 2,
            approvedOrLocked: 1,
            completionPct: 33,
          },
        ],
      },
    ],
    [
      /people-summary/,
      {
        employeeCount: 7,
        managerCalibration: {
          managerCount: 2,
          eligibleManagerCount: 1,
          minimumEmployeesPerManager: 5,
          meanLeniencyZScore: 0.1,
          meanSeverityZScore: 0.2,
          leniencyOutlierCount: 1,
          severityOutlierCount: 0,
          anonymizedManagerZScores: [{ leniencyZScore: 1, severityZScore: 0, employeeSampleCount: 6 }],
        },
        ratingDistribution: {
          sampleSize: 4,
          bands: [{ rating: 4, count: 4, actualPct: 100, guidelinePct: 15 }],
        },
        ratingByProject: [
          {
            projectName: 'Core',
            sampleSize: 3,
            bands: [{ rating: 3, count: 3, actualPct: 100, guidelinePct: 60 }],
          },
        ],
        pipCompletion: { planCount: 1, completedCount: 0, completionPct: 0, statusCounts: { Active: 1 } },
        compensationBudget: {
          budgetGuidelinePercentPerEmployee: 8,
          budgetCapacityPercentPoints: 56,
          approvedIncrementPercentPoints: 8,
          pendingIncrementPercentPoints: 2,
          reservedIncrementPercentPoints: 10,
          utilizationPct: stage % 2 ? null : 14,
          basis: 'points',
        },
      },
    ],
    [/pending/, { goalPlans: 1, reviews: 2, feedback: 0, compensation: 1 }],
    [/team-skills/, people.map((p) => ({ employeeId: p.id, skillName: 'React', years: 1, rating: 4 }))],
    [/skills/, [{ id: 'sk1', skillName: 'React', years: 3, rating: 4, employeeId: second.id }]],
    [
      /notifications/,
      {
        unreadCount: 1,
        items: [
          {
            id: 'n2',
            title: 'Sign',
            message: 'Sign the form',
            isRead: false,
            createdAtUtc: when,
            link: '#idp',
          },
          { id: 'n3', title: 'Done', message: 'All done', isRead: true, createdAtUtc: when },
        ],
      },
    ],
    [/departments/, PREVIEW_DEPARTMENTS],
    [/job-titles|designations|pick-lists/, ['Engineer', 'Lead']],
    [
      /cycles\/?($|\?)/,
      ['Draft', 'Active', 'Closed'].map((status, i) => ({
        ...PREVIEW_CYCLES[0]!,
        id: `c${i}`,
        name: `Cycle ${status}`,
        status,
        reviewPeriodStart: i ? '2026-04-01' : null,
        reviewPeriodEnd: i ? '2027-03-31' : null,
      })),
    ],
    [
      /people\/[^/]+$/,
      { ...second, keyResponsibilities: 'Build', joinedOn: '2025-01-01', responsibility: 'Dev' },
    ],
    [/users|people|directory|reporting/, people],
  ];
  return routes.find(([pattern]) => pattern.test(url))?.[1] ?? [];
}

/** The same record with every optional value missing and every list empty. */
const OPTIONAL = new Set(
  'activatedAtUtc actorLeniencyZScore actorSampleCount actorSeverityZScore adminApproverId anonymizedManagerZScores approvedAtUtc approvedBy calibratedAtUtc category closedAtUtc comment competencyCompositeScore competencyRatings completedAtUtc compositeScore cosignedAtUtc cosignedById cycleType departmentId developmentPlan direction doneAtUtc editRequestReason editRequestStatus employeeAcknowledgedAtUtc employeeAcknowledgement employeeSignedAtUtc endDate goalComments growthAreas id incrementBudgetPercent isActive joinedAtUtc keyResponsibilities kpiActuals kraComments kraCompositeScore l1GrowthAreas l1ManagerEmail l1ManagerId l1ManagerName l1Strengths l1SubmittedAtUtc l2GrowthAreas l2ManagerId l2ManagerName l2Strengths l2SubmittedAtUtc lockedAtUtc manager managerApproverId managerNote managerRating managerSignedAtUtc meanLeniencyZScore meanSeverityZScore milestoneId newJobTitle note overallComments overallRating performanceMeasure privateNote ratingByProject reason responsibility returnReason returnedByName reviewPeriodEnd reviewPeriodStart role score selfSkippedReason selfSubmittedAtUtc sortOrder startDate status strengths submittedAtUtc updatedAtUtc utilizationPct'.split(
    ' ',
  ),
);
// A name that is required in any record stays.
const REQUIRED = new Set(
  'achievementSummary action actorId actorRole approvedIncrementPercentPoints approvedOrLocked approvedOrLockedCount areasForImprovement authorId avgKrasPerEmployee bands basis behavioralAnchors body budgetCapacityPercentPoints budgetGuidelinePercentPerEmployee by calibrated checkIns code comment compensationBudget competencyItemId competencyRatings competencyWeightPercent completedCount completionPct completionRatePct correlationId createdAtUtc createdById cycleId dayNumber decision deletedAtUtc departmentId departmentName departmentProgress description designation developmentActivities dueAtUtc eligibleManagerCount email employeeCode employeeCount employeeId employeeName employeeSampleCount employeeSigned eventType fiscalYear fullName goal goalPlanId goalSettingEnd goalSettingStart goals headline id idp incrementPercent isActive isRead items kpis kraCount kraId kraRatings kraTitle kraWeightPercent kras label leniencyOutlierCount leniencyZScore level longTermGoals managerCalibration managerCount managerKraRatings managerReviewed managerSigned maxKras meanWeightage measurementMethod metricName milestones minKras minimumEmployeesPerManager name needsSeniorReview note objective pendingIncrementPercentPoints pipCompletion planCount progressTracking project projectName promotionRecommended providerId providerName rating ratingDistribution ratings reason recipientEmail recommendedById relationship requestedByName reservedIncrementPercentPoints reviewerId reviewerName reviewerRole reviews role sampleSize score selfRatings selfReview selfSkipped seniorReviewed severityOutlierCount severityZScore shortTermGoals skillName snapshotCount sortOrder startedAtUtc status statusCounts statusFunnel strengths subject submittedOrApproved submittedOrApprovedCount successCriteria supportNeeded targetValue title total totalEmployees totalWeightage unit unreadCount weightage weightageCompliantCount years'.split(
    ' ',
  ),
);
function bare(record: unknown): unknown {
  if (!record || typeof record !== 'object') return record;
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [
      key,
      Array.isArray(value) ? [] : OPTIONAL.has(key) && !REQUIRED.has(key) ? undefined : value,
    ]),
  );
}

const screens: [string, () => React.JSX.Element][] = [
  ['admin', AdminPortalPage],
  ['analytics', AnalyticsPage],
  ['calibration', CalibrationPage],
  ['pay', CompensationPage],
  ['feedback', Feedback360Page],
  ['pip', GrowthPipPage],
  ['idp', IdpPage],
  ['reviews', ManagerReviewsPage],
  ['goals', MyGoalsPage],
  ['form', ReviewFormPage],
  ['self', SelfReviewPage],
  ['team', TeamGoalsPage],
  ['whole app', App],
];

const originalAdapter = httpClient.defaults.adapter;
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 0)));

const typed = new WeakSet<Element>();
/** Types into every field once: a filled one is first cleared, so blank and filled are both tried. */
let badInput = false;
let dates = 0;
function fillFields() {
  for (const field of document.querySelectorAll<HTMLInputElement>('input, textarea')) {
    if (field.disabled || field.type === 'file' || typed.has(field)) continue;
    typed.add(field);
    const good = { number: '4', date: '2027-01-15' }[field.type] ?? 'asha@andortech.com';
    // Out of range, each date earlier than the one before, and too short.
    const bad = { number: '400', date: `2027-01-${28 - (dates++ % 27)}` }[field.type] ?? 'a';
    const value = badInput ? bad : good;
    if (field.value) fireEvent.change(field, { target: { value: '' } });
    fireEvent.change(field, { target: { value } });
    fireEvent.blur(field);
  }
}

/** Presses every control that appears, including the ones a press reveals. */
async function pressEverything() {
  const seen = new Set<Element>();
  for (let round = 0; round < 3; round += 1) {
    fillFields();
    await settle();
    const leaves = (e: Element) =>
      /^(cancel|close|back|discard)/i.test(e.textContent || e.ariaLabel || '') ? 1 : 0;
    const controls = [
      ...document.querySelectorAll(
        'button, [role=tab], [role=checkbox], [role=combobox], [role=radio], .pp-person-option, summary',
      ),
    ].sort((a, b) => leaves(a) - leaves(b));
    for (const control of controls) {
      if (seen.has(control) || !control.isConnected || (control as HTMLButtonElement).disabled) continue;
      seen.add(control);
      fillFields();
      fireEvent.pointerDown(control, { button: 0, pointerType: 'mouse' });
      fireEvent.mouseDown(control, { button: 0 });
      fireEvent.click(control);
      if (control.getAttribute('role') === 'combobox') {
        fireEvent.keyDown(control, { key: 'ArrowDown' });
        const option = document.querySelector('[role=option]');
        if (option) fireEvent.keyDown(option, { key: 'Enter' });
      }
      await settle();
    }
  }
}

describe('every screen, every role', () => {
  beforeEach(() => {
    window.print = jest.fn();
    URL.createObjectURL = () => 'blob:test';
    URL.revokeObjectURL = () => undefined;
    HTMLAnchorElement.prototype.click = jest.fn();
    window.confirm = () => true;
    Element.prototype.scrollIntoView = jest.fn();
    Element.prototype.hasPointerCapture = () => false;
  });
  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    cleanup();
    sessionStorage.clear();
    window.location.hash = '';
  });

  for (const role of ['Admin', 'Manager', 'Employee']) {
    for (const [name, Screen] of screens) {
      it(`${name} as ${role} survives use at every stage`, async () => {
        const failures: string[] = [];
        const onError = (event: ErrorEvent) => failures.push(event.message);
        window.addEventListener('error', onError);
        // Stages 5 and 6 refuse every save, 7 refuses every load, 8 has nothing yet, 9 has bare records.
        for (let stage = 0; stage < 10; stage += 1) {
          httpClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
            const url = config.url ?? '';
            if ((stage === 5 || stage === 6) && config.method !== 'get') throw new Error('Saving failed');
            if (stage === 7 && !/permissions|cycles\/?$|users/.test(url)) throw new Error('Loading failed');
            let data = answer(url, role, stage % 5);
            if (stage === 8 && !/permissions|users|cycles\/?$/.test(url))
              data = Array.isArray(data) ? [] : bare(data);
            if (stage === 9 && !/permissions/.test(url))
              data = Array.isArray(data) ? data.map(bare) : bare(data);
            return {
              data,
              status: 200,
              statusText: 'OK',
              headers: new AxiosHeaders(),
              config,
            };
          }) as AxiosAdapter;
          const user = { ...(role === 'Employee' ? second : first), role };
          jest.mocked(useAuth).mockReturnValue({
            selectedUserId: user.id,
            currentUser: user,
            cycles: PREVIEW_CYCLES,
            activeCycle: { ...PREVIEW_CYCLES[0]!, id: 'c1', status: stage === 3 ? 'Closed' : 'Active' },
            isLoading: false,
            authError: false,
            selectCycleId: jest.fn(),
          } as never);
          const view = render(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
              <Screen />
            </QueryClientProvider>,
          );
          badInput = stage === 1;
          await settle();
          await settle();
          await pressEverything();
          view.unmount();
          document.body.innerHTML = '';
        }
        window.removeEventListener('error', onError);
        expect(failures).toEqual([]);
      }, 120000);
    }
  }

  it('has a function for every address the app calls', async () => {
    httpClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => ({
      data: {},
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    })) as AxiosAdapter;
    for (const call of Object.values(api) as ((...values: unknown[]) => unknown)[]) {
      await expect(Promise.resolve(call('c1', 'e1', 'x1', { reason: 'Testing' }, []))).resolves.not.toThrow();
    }
  });
});
