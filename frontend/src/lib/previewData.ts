import {
  type AppraisalCycle,
  CycleStatus,
  type DepartmentDto,
  type EmployeeProfile,
  type GoalPlanDto,
  type GoalsAnalyticsSummary,
  GoalStatus,
  type TeamGoalRowDto,
  UserRole,
} from '@/types/api';

export const PREVIEW_DEPARTMENTS: DepartmentDto[] = [
  { id: 'dept-leadership', name: 'Leadership', code: 'EXEC' },
  { id: 'dept-platform', name: 'Platform Engineering', code: 'PLAT' },
];

export const PREVIEW_USERS: EmployeeProfile[] = [
  {
    id: 'emp-prangya',
    employeeCode: 'EMP-001',
    fullName: 'Prangya Mishra',
    email: 'prangya.mishra@andortech.com',
    designation: 'Director',
    departmentId: 'dept-leadership',
    departmentName: 'Leadership',
    l1ManagerId: null,
    l1ManagerName: null,
    l2ManagerId: null,
    l2ManagerName: null,
    role: UserRole.Admin,
    isActive: true,
  },
  {
    id: 'emp-niraj',
    employeeCode: 'EMP-002',
    fullName: 'Niraj Singh',
    email: 'niraj.kumar@andortech.com',
    designation: 'Engineering Director',
    departmentId: 'dept-platform',
    departmentName: 'Platform',
    l1ManagerId: null,
    l1ManagerName: null,
    l2ManagerId: null,
    l2ManagerName: null,
    role: UserRole.Manager,
    isActive: true,
  },
  {
    id: 'emp-kavita',
    employeeCode: 'EMP-003',
    fullName: 'Kavita Rao',
    email: 'kavita.rao@andortech.com',
    designation: 'Eng. Manager',
    departmentId: 'dept-platform',
    departmentName: 'Core Platform',
    l1ManagerId: 'emp-niraj',
    l1ManagerName: 'Niraj Singh',
    l2ManagerId: null,
    l2ManagerName: null,
    role: UserRole.Manager,
    isActive: true,
  },
  {
    id: 'emp-aarav',
    employeeCode: 'EMP-004',
    fullName: 'Aarav Mehta',
    email: 'aarav.mehta@andortech.com',
    designation: 'Senior Backend Engineer',
    departmentId: 'dept-platform',
    departmentName: 'Platform',
    l1ManagerId: 'emp-kavita',
    l1ManagerName: 'Kavita Rao',
    l2ManagerId: 'emp-niraj',
    l2ManagerName: 'Niraj Singh',
    role: UserRole.Employee,
    isActive: true,
  },
  {
    id: 'emp-priya',
    employeeCode: 'EMP-005',
    fullName: 'Priya Nair',
    email: 'priya.nair@andortech.com',
    designation: 'Senior SWE',
    departmentId: 'dept-platform',
    departmentName: 'Platform',
    l1ManagerId: 'emp-kavita',
    l1ManagerName: 'Kavita Rao',
    l2ManagerId: 'emp-niraj',
    l2ManagerName: 'Niraj Singh',
    role: UserRole.Employee,
    isActive: true,
  },
];

export const PREVIEW_CYCLES: AppraisalCycle[] = [
  {
    id: 'cycle-fy2627',
    name: 'FY 2026-27 Annual Appraisal',
    fiscalYear: 'FY 2026-27',
    status: CycleStatus.Active,
    goalSettingStart: '2026-04-01',
    goalSettingEnd: '2026-05-15',
    minKras: 3,
    maxKras: 6,
    snapshotCount: 5,
    createdAtUtc: '2026-03-25T10:00:00Z',
    activatedAtUtc: '2026-04-01T09:00:00Z',
  },
];

export function getPreviewGoalPlan(cycleId: string, employeeId: string): GoalPlanDto {
  return {
    id: `plan-${employeeId}`,
    cycleId,
    employeeId,
    status:
      employeeId === 'emp-priya'
        ? GoalStatus.Approved
        : employeeId === 'emp-aarav'
          ? GoalStatus.Draft
          : GoalStatus.Submitted,
    totalWeightage: 100,
    submittedAtUtc: '2026-05-10T11:30:00Z',
    approvedAtUtc: employeeId === 'emp-priya' ? '2026-05-12T15:00:00Z' : null,
    approvedBy: employeeId === 'emp-priya' ? 'Kavita Rao' : null,
    kras: [
      {
        id: 'kra-1',
        title: 'Platform Reliability & API Latency',
        description: 'Improve gateway availability and reduce p99 latency under peak traffic.',
        weightage: 40,
        sortOrder: 1,
        kpis: [
          {
            id: 'kpi-1',
            metricName: 'p99 Gateway Latency',
            targetValue: '< 185',
            unit: 'ms',
            measurementMethod: 'Datadog APM telemetry',
            sortOrder: 1,
          },
          {
            id: 'kpi-2',
            metricName: 'Service Availability SLO',
            targetValue: '99.98',
            unit: '%',
            measurementMethod: 'Prometheus uptime probe',
            sortOrder: 2,
          },
        ],
      },
      {
        id: 'kra-2',
        title: 'Microservices Architecture & Eventing',
        description: 'Move synchronous webhook notification retries to idempotent RabbitMQ workers.',
        weightage: 35,
        sortOrder: 2,
        kpis: [
          {
            id: 'kpi-3',
            metricName: 'Webhook Retry Failure Rate',
            targetValue: '-60',
            unit: '%',
            measurementMethod: 'RabbitMQ DLQ metrics',
            sortOrder: 1,
          },
        ],
      },
      {
        id: 'kra-3',
        title: 'Engineering Mentorship & Code Reviews',
        description: 'Maintain PR review turnaround SLAs and author platform RFCs.',
        weightage: 25,
        sortOrder: 3,
        kpis: [
          {
            id: 'kpi-4',
            metricName: 'PR Review SLA',
            targetValue: '< 24',
            unit: 'hours',
            measurementMethod: 'GitHub Insights',
            sortOrder: 1,
          },
        ],
      },
    ],
    reviews:
      employeeId === 'emp-priya'
        ? [
            {
              id: 'rev-1',
              reviewerId: 'emp-kavita',
              reviewerName: 'Kavita Rao',
              reviewerRole: 'Manager',
              decision: 'Approved',
              comment: 'Well-balanced 100% weightage across reliability and eventing goals.',
              createdAtUtc: '2026-05-12T15:00:00Z',
            },
          ]
        : [],
  };
}

export function getPreviewTeamRows(actorId: string): TeamGoalRowDto[] {
  const allRows: TeamGoalRowDto[] = [
    {
      employeeId: 'emp-kavita',
      employeeCode: 'EMP-003',
      fullName: 'Kavita Rao',
      email: 'kavita.rao@andortech.com',
      designation: 'Eng. Manager',
      departmentName: 'Core Platform',
      role: UserRole.Manager,
      l1ManagerId: 'emp-niraj',
      l1ManagerName: 'Niraj Singh',
      relationship: 'Direct (L1)',
      status: GoalStatus.Approved,
      kraCount: 3,
      totalWeightage: 100,
    },
    {
      employeeId: 'emp-aarav',
      employeeCode: 'EMP-004',
      fullName: 'Aarav Mehta',
      email: 'aarav.mehta@andortech.com',
      designation: 'Senior Backend Engineer',
      departmentName: 'Platform',
      role: UserRole.Employee,
      l1ManagerId: 'emp-kavita',
      l1ManagerName: 'Kavita Rao',
      relationship: actorId === 'emp-niraj' ? 'Skip-Level (L2)' : 'Direct (L1)',
      status: GoalStatus.Submitted,
      kraCount: 3,
      totalWeightage: 100,
    },
    {
      employeeId: 'emp-priya',
      employeeCode: 'EMP-005',
      fullName: 'Priya Nair',
      email: 'priya.nair@andortech.com',
      designation: 'Senior SWE',
      departmentName: 'Platform',
      role: UserRole.Employee,
      l1ManagerId: 'emp-kavita',
      l1ManagerName: 'Kavita Rao',
      relationship: actorId === 'emp-niraj' ? 'Skip-Level (L2)' : 'Direct (L1)',
      status: GoalStatus.Approved,
      kraCount: 3,
      totalWeightage: 100,
    },
  ];
  if (actorId === 'emp-kavita') return allRows.filter((r) => r.l1ManagerId === 'emp-kavita');
  if (actorId === 'emp-aarav' || actorId === 'emp-priya') return [];
  return allRows;
}

export const PREVIEW_ANALYTICS: GoalsAnalyticsSummary = {
  totalEmployees: 200,
  completionRatePct: 92.5,
  submittedOrApprovedCount: 185,
  approvedOrLockedCount: 168,
  avgKrasPerEmployee: 3.4,
  meanWeightage: 100,
  weightageCompliantCount: 185,
  statusFunnel: [
    { status: GoalStatus.Draft, count: 15 },
    { status: GoalStatus.Submitted, count: 17 },
    { status: GoalStatus.ChangesRequested, count: 8 },
    { status: GoalStatus.Approved, count: 112 },
    { status: GoalStatus.Locked, count: 48 },
  ],
  departmentProgress: [
    {
      departmentName: 'Engineering',
      total: 96,
      submittedOrApproved: 94,
      approvedOrLocked: 92,
      completionPct: 95.8,
    },
    {
      departmentName: 'Product',
      total: 30,
      submittedOrApproved: 28,
      approvedOrLocked: 27,
      completionPct: 90.0,
    },
    {
      departmentName: 'QA & DevOps',
      total: 42,
      submittedOrApproved: 39,
      approvedOrLocked: 37,
      completionPct: 88.1,
    },
    {
      departmentName: 'People Ops',
      total: 32,
      submittedOrApproved: 31,
      approvedOrLocked: 30,
      completionPct: 93.8,
    },
  ],
};
