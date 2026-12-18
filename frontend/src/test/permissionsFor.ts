/** Mirrors OrgService PermissionCatalog defaults, for tests that fake the signed-in user. */
const employee = [
  'goals.read',
  'kpi.read',
  'kpi.edit',
  'selfreview.read',
  'selfreview.edit',
  'feedback.respond',
  'pip.read',
];
const manager = [
  ...employee,
  'goals.review',
  'reviews.manage',
  'feedback.request',
  'calibration.read',
  'compensation.read',
  'compensation.recommend',
  'compensation.approve',
  'pip.manage',
  'analytics.read',
];
const admin = [
  ...manager,
  'people.read.all',
  'users.manage',
  'cycles.manage',
  'frameworks.manage',
  'reviews.private',
  'calibration.manage',
  'compensation.finalize',
  'pip.cosign',
  'analytics.org',
];

export const permissionsFor = (role?: string): string[] =>
  role === 'Admin' ? admin : role === 'Manager' ? manager : role === 'Employee' ? employee : [];
