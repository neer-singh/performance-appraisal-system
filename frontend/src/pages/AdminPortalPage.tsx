import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  CalendarRange,
  Edit3,
  GitBranch,
  LockOpen,
  PlayCircle,
  Plus,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StatusPill } from '../components/ui/StatusPill';
import { Modal } from '../components/ui/Modal';
import { getPreviewTeamRows, PREVIEW_DEPARTMENTS, PREVIEW_USERS } from '../lib/previewData';
import type { EmployeeProfile, TeamGoalRowDto, UserRole } from '../types/api';

type AdminSection = 'users' | 'cycles' | 'governance' | 'competencies';

const ROLE_BADGES: Record<UserRole, string> = {
  Admin: 'bg-red-50 text-red-700 border-red-200',
  Manager: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Employee: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function AdminPortalPage() {
  const { cycles, activeCycle, isPreviewMode, selectedUserId } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';

  const [section, setSection] = useState<AdminSection>('users');

  // Competency framework modal state
  const [fwOpen, setFwOpen] = useState(false);
  const [fwName, setFwName] = useState('');
  const [fwRole, setFwRole] = useState<string>('');
  const [fwDeptId, setFwDeptId] = useState<string>('');
  const defaultAnchor = '1: Needs guidance; 3: Consistently meets bar; 5: Sets org standard.';
  const makeInitialFwItems = () => [
    { name: '', description: '', behavioralAnchors: defaultAnchor },
    { name: '', description: '', behavioralAnchors: defaultAnchor },
    { name: '', description: '', behavioralAnchors: defaultAnchor },
    { name: '', description: '', behavioralAnchors: defaultAnchor },
  ];
  const [fwItems, setFwItems] = useState<Array<{ name: string; description: string; behavioralAnchors: string }>>(makeInitialFwItems);

  // Cycle modal state
  const [createCycleOpen, setCreateCycleOpen] = useState(false);
  const [cycleName, setCycleName] = useState('');
  const [fiscalYear, setFiscalYear] = useState('FY 2026-27');
  const [start, setStart] = useState('2026-07-01');
  const [end, setEnd] = useState('2026-07-31');

  // Unlock modal state
  const [unlockTarget, setUnlockTarget] = useState<TeamGoalRowDto | null>(null);
  const [unlockReason, setUnlockReason] = useState('');

  // Add / Edit User modal state
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EmployeeProfile | null>(null);
  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [designation, setDesignation] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [l1ManagerId, setL1ManagerId] = useState<string>('');
  const [role, setRole] = useState<UserRole>('Employee');
  const [isActive, setIsActive] = useState(true);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const adminUsersQuery = useQuery({
    queryKey: ['admin-users'],
    queryFn: api.getAdminUsers,
    enabled: !isPreviewMode,
  });

  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: api.getDepartments,
    enabled: !isPreviewMode,
  });

  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, selectedUserId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId) && !isPreviewMode,
  });

  const frameworksQuery = useQuery({
    queryKey: ['competency-frameworks-admin', selectedUserId],
    queryFn: () => api.getCompetencyFrameworks(),
    enabled: !isPreviewMode,
  });

  const saveFrameworkMutation = useMutation({
    mutationFn: () =>
      api.saveCompetencyFramework({
        name: fwName.trim(),
        role: fwRole || null,
        departmentId: fwDeptId || null,
        isActive: true,
        items: fwItems.map((item, idx) => ({
          name: item.name.trim(),
          description: item.description.trim() || item.name.trim(),
          behavioralAnchors: item.behavioralAnchors.trim(),
          sortOrder: idx + 1,
        })),
      }),
    onSuccess: async () => {
      setFwOpen(false);
      setFwName('');
      setFwRole('');
      setFwDeptId('');
      setFwItems(makeInitialFwItems());
      setErrorMsg(null);
      await queryClient.invalidateQueries({ queryKey: ['competency-frameworks-admin'] });
      await queryClient.invalidateQueries({ queryKey: ['competency-frameworks'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Failed to save competency framework'),
  });

  const users = isPreviewMode ? PREVIEW_USERS : adminUsersQuery.data ?? [];
  const departments = isPreviewMode ? PREVIEW_DEPARTMENTS : departmentsQuery.data ?? [];
  const previewTeamRows = useMemo(() => (isPreviewMode ? getPreviewTeamRows('emp-prangya') : []), [isPreviewMode]);

  const managerCandidates = useMemo(
    () =>
      users.filter(
        (u) => u.isActive !== false && (u.role === 'Manager' || u.role === 'Admin') && u.id !== editTarget?.id
      ),
    [users, editTarget?.id]
  );

  const createCycleMutation = useMutation({
    mutationFn: () =>
      api.createCycle({
        name: cycleName,
        fiscalYear,
        goalSettingStart: start,
        goalSettingEnd: end,
        minKras: 1,
        maxKras: 8,
      }),
    onSuccess: () => {
      setCreateCycleOpen(false);
      setCycleName('');
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['cycles'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Failed to create cycle'),
  });

  const activateMutation = useMutation({
    mutationFn: (id: string) => api.activateCycle(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cycles'] }),
  });

  const unlockMutation = useMutation({
    mutationFn: ({ empId, reason }: { empId: string; reason: string }) =>
      api.unlockEmployeeGoals(cycleId, empId, reason),
    onSuccess: () => {
      setUnlockTarget(null);
      setUnlockReason('');
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['analytics-goals', cycleId] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Failed to unlock goals'),
  });

  const createUserMutation = useMutation({
    mutationFn: () =>
      api.createUser({
        employeeCode: employeeCode.trim(),
        fullName: fullName.trim(),
        email: email.trim(),
        designation: designation.trim(),
        departmentId,
        l1ManagerId: l1ManagerId || null,
        role,
      }),
    onSuccess: () => {
      setAddUserOpen(false);
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['users-switcher'] });
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['cycles'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Failed to add user'),
  });

  const updateUserMutation = useMutation({
    mutationFn: () =>
      api.updateUser(editTarget!.id, {
        fullName: fullName.trim(),
        designation: designation.trim(),
        departmentId,
        l1ManagerId: l1ManagerId || null,
        role,
        isActive,
      }),
    onSuccess: () => {
      setEditTarget(null);
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['users-switcher'] });
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Failed to update user'),
  });

  const openAddUserModal = () => {
    setErrorMsg(null);
    setEmployeeCode(`EMP-00${users.length + 1}`);
    setFullName('');
    setEmail('');
    setDesignation('');
    setDepartmentId(departments[0]?.id ?? '');
    const defaultMgr = users.find((u) => u.isActive !== false && u.role === 'Manager') ?? users.find((u) => u.role === 'Admin');
    setL1ManagerId(defaultMgr?.id ?? '');
    setRole('Employee');
    setAddUserOpen(true);
  };

  const openEditUserModal = (user: EmployeeProfile) => {
    setErrorMsg(null);
    setEditTarget(user);
    setFullName(user.fullName);
    setDesignation(user.designation);
    setDepartmentId(user.departmentId);
    setL1ManagerId(user.l1ManagerId ?? '');
    setRole(user.role);
    setIsActive(user.isActive !== false);
  };

  const orgCounts = useMemo(
    () => ({
      total: users.length,
      admins: users.filter((u) => u.role === 'Admin').length,
      managers: users.filter((u) => u.role === 'Manager').length,
      employees: users.filter((u) => u.role === 'Employee').length,
    }),
    [users]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Admin Portal</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage users, 3-role access, manager-under-manager reporting hierarchy, appraisal cycles, and audit unlocks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddUserModal}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <UserPlus className="h-4 w-4 text-red-600" /> Add User
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setCreateCycleOpen(true);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
          >
            <Plus className="h-4 w-4" /> Create Appraisal Cycle
          </button>
        </div>
      </div>

      {/* Pluggable Auth Seam Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-red-600" />
          <span>
            <strong>Auth Mode:</strong> Hardcoded {users.length}-User Switcher (No SSO / No Password). Gateway uses a single{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px] text-slate-800">
              IUserIdentityResolver
            </code>{' '}
            seam so Microsoft Entra SSO or Email Magic-Link can be plugged in later without touching services.
          </span>
        </div>
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
          3 Roles: Admin &bull; Manager &bull; Employee
        </span>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Users</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{orgCounts.total}</div>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/40 p-4">
          <div className="text-xs font-medium text-red-700">Admins</div>
          <div className="mt-1 text-2xl font-semibold text-red-700 tabular-nums">{orgCounts.admins}</div>
        </div>
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
          <div className="text-xs font-medium text-indigo-700">Managers (incl. Nested)</div>
          <div className="mt-1 text-2xl font-semibold text-indigo-700 tabular-nums">{orgCounts.managers}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Employees</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{orgCounts.employees}</div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setSection('users')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            section === 'users' ? 'bg-red-50 text-red-700' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Users className="h-3.5 w-3.5" /> Users &amp; Reporting Hierarchy ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setSection('cycles')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            section === 'cycles' ? 'bg-red-50 text-red-700' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <CalendarRange className="h-3.5 w-3.5" /> Appraisal Cycles ({cycles.length})
        </button>
        <button
          type="button"
          onClick={() => setSection('governance')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            section === 'governance' ? 'bg-red-50 text-red-700' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <LockOpen className="h-3.5 w-3.5" /> Goal Governance &amp; Unlock
        </button>
        <button
          type="button"
          onClick={() => setSection('competencies')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            section === 'competencies' ? 'bg-red-50 text-red-700' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Award className="h-3.5 w-3.5" /> Competency Frameworks ({frameworksQuery.data?.length ?? 0})
        </button>
      </div>

      {/* Section 1: Users & Reporting Tree */}
      {section === 'users' && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Directory &amp; Multi-Level Manager Hierarchy</h2>
              <p className="text-xs text-slate-500">
                Managers can report to another Manager (e.g., Kavita Rao &rarr; Niraj Singh), enabling multi-level goal visibility.
              </p>
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="divide-y divide-slate-200 md:hidden">
            {users.map((u) => (
              <div key={u.id} className="space-y-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900">{u.fullName}</div>
                    <div className="text-xs text-slate-500">
                      {u.employeeCode} &bull; {u.designation} &bull; {u.departmentName}
                    </div>
                    <div className="text-[11px] text-slate-400">{u.email}</div>
                  </div>
                  <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${ROLE_BADGES[u.role]}`}>
                    {u.role}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="flex items-center gap-1">
                    <GitBranch className="h-3.5 w-3.5 text-slate-400" />
                    Reports to: <strong>{u.l1ManagerName ?? 'Top Level'}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditUserModal(u)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Department</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Reports To (L1)</th>
                  <th className="px-5 py-3">Skip-Level (L2)</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-900">{u.fullName}</span>
                        {u.isActive === false && (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            Inactive
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        {u.employeeCode} &bull; {u.designation} &bull; {u.email}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">{u.departmentName}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${ROLE_BADGES[u.role]}`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-700">
                      {u.l1ManagerName ? (
                        <span className="inline-flex items-center gap-1 font-medium">
                          <GitBranch className="h-3.5 w-3.5 text-slate-400" />
                          {u.l1ManagerName}
                        </span>
                      ) : (
                        <span className="text-slate-400">Top Level</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">{u.l2ManagerName ?? '—'}</td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openEditUserModal(u)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit Role / Manager
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 4: Competency Frameworks */}
      {section === 'competencies' && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Competency &amp; Behavioral Rubrics</h2>
              <p className="text-xs text-slate-500">
                Configure 30%-weighted competency criteria scoped globally or by role/department.
              </p>
            </div>
            {!isPreviewMode && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setFwOpen(true);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add Competency Framework
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-200">
            {(frameworksQuery.data ?? []).map((fw) => (
              <div key={fw.id} className="space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{fw.name}</div>
                    <div className="text-xs text-slate-500">
                      Role: {fw.role ?? 'All Roles'} &bull; Department: {fw.departmentId ? (departments.find((d) => d.id === fw.departmentId)?.name ?? fw.departmentId) : 'All Departments'}
                    </div>
                  </div>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                    {fw.items.length} criteria
                  </span>
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  {fw.items.map((item) => (
                    <div key={item.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div className="font-semibold text-slate-800">{item.name}</div>
                      <div className="mt-1 text-slate-600">{item.behavioralAnchors}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {(frameworksQuery.data ?? []).length === 0 && (
              <div className="p-5 text-sm text-slate-500">No competency frameworks found.</div>
            )}
          </div>
        </div>
      )}

      {/* Competency Framework Modal */}
      <Modal
        open={fwOpen}
        onClose={() => setFwOpen(false)}
        title="Create Competency Framework"
        description="Define measurable behavioral competencies scored 1–5 alongside cycle KRAs."
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-slate-700">Framework Name *</label>
            <input
              value={fwName}
              onChange={(e) => setFwName(e.target.value)}
              placeholder="e.g., Engineering Leadership Rubric"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-700">Role Scope</label>
              <select
                value={fwRole}
                onChange={(e) => setFwRole(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">All Roles</option>
                <option value="Employee">Employee</option>
                <option value="Manager">Manager</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Department Scope</label>
              <select
                value={fwDeptId}
                onChange={(e) => setFwDeptId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">Competency Criteria * (4 to 6 items required, currently {fwItems.length})</span>
              {fwItems.length < 6 && (
                <button
                  type="button"
                  onClick={() => setFwItems((prev) => [...prev, { name: '', description: '', behavioralAnchors: defaultAnchor }])}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  + Add Criterion
                </button>
              )}
            </div>
            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {fwItems.map((item, idx) => (
                <div key={idx} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-2">
                    <input
                      value={item.name}
                      onChange={(e) => setFwItems((prev) => prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)))}
                      placeholder={`Criterion ${idx + 1} name *`}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    {fwItems.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setFwItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs font-medium text-slate-500 hover:text-red-600"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    value={item.behavioralAnchors}
                    onChange={(e) => setFwItems((prev) => prev.map((it, i) => (i === idx ? { ...it, behavioralAnchors: e.target.value } : it)))}
                    placeholder="Behavioral anchors (1–5 scale)"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
          {errorMsg && <div role="alert" className="text-xs text-red-700">{errorMsg}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFwOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!fwName.trim() || fwItems.length < 4 || fwItems.length > 6 || fwItems.some((i) => !i.name.trim() || !i.behavioralAnchors.trim()) || saveFrameworkMutation.isPending}
              onClick={() => saveFrameworkMutation.mutate()}
              className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {saveFrameworkMutation.isPending ? 'Saving…' : 'Save Framework'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Section 2: Cycles */}
      {section === 'cycles' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">Appraisal Cycles</h2>
          <div className="mt-3 space-y-2.5">
            {cycles.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900">{c.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        c.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {c.fiscalYear} &bull; Window: {c.goalSettingStart} to {c.goalSettingEnd} &bull; Snapshots:{' '}
                    {c.snapshotCount}
                  </div>
                </div>

                {c.status === 'Draft' && (
                  <button
                    type="button"
                    disabled={activateMutation.isPending}
                    onClick={() => activateMutation.mutate(c.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <PlayCircle className="h-3.5 w-3.5" /> Activate &amp; Snapshot Org
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Section 3: Goal Plan Governance & Unlock */}
      {section === 'governance' && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Goal Plan Governance ({activeCycle?.name ?? 'Cycle'})
            </h2>
          </div>

          <div className="divide-y divide-slate-200 md:hidden">
            {(isPreviewMode ? previewTeamRows : teamQuery.data ?? []).map((row) => {
              const canUnlock = row.status === 'Approved' || row.status === 'Locked';
              return (
                <div key={row.employeeId} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-slate-900">{row.fullName}</div>
                      <div className="text-xs text-slate-500">
                        {row.departmentName} &bull; {row.role} &bull; Mgr: {row.l1ManagerName ?? 'Top Level'}
                      </div>
                    </div>
                    <StatusPill status={row.status} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="tabular-nums">Weightage: {row.totalWeightage.toFixed(2)}%</span>
                    {canUnlock ? (
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setUnlockTarget(row);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <LockOpen className="h-3.5 w-3.5" /> Unlock
                      </button>
                    ) : (
                      <span className="text-slate-400">No unlock needed</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Reports To</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Weightage</th>
                  <th className="px-5 py-3 text-right">Governance Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(isPreviewMode ? previewTeamRows : teamQuery.data ?? []).map((row) => {
                  const canUnlock = row.status === 'Approved' || row.status === 'Locked';
                  return (
                    <tr key={row.employeeId} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">{row.fullName}</div>
                        <div className="text-xs text-slate-500">
                          {row.designation} &bull; {row.departmentName}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600">{row.role}</td>
                      <td className="px-5 py-3 text-xs text-slate-600">{row.l1ManagerName ?? 'Top Level'}</td>
                      <td className="px-5 py-3">
                        <StatusPill status={row.status} />
                      </td>
                      <td className="px-5 py-3 text-xs tabular-nums">{row.totalWeightage.toFixed(2)}%</td>
                      <td className="px-5 py-3 text-right">
                        {canUnlock ? (
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMsg(null);
                              setUnlockTarget(row);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <LockOpen className="h-3.5 w-3.5" /> Unlock
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 4: Competency Frameworks */}
      {section === 'competencies' && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Competency &amp; Behavioral Rubrics</h2>
              <p className="text-xs text-slate-500">
                Configure 30%-weighted competency criteria scoped globally or by role/department.
              </p>
            </div>
            {!isPreviewMode && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setFwOpen(true);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add Competency Framework
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-200">
            {(frameworksQuery.data ?? []).map((fw) => (
              <div key={fw.id} className="space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{fw.name}</div>
                    <div className="text-xs text-slate-500">
                      Role: {fw.role ?? 'All Roles'} &bull; Department: {fw.departmentId ? (departments.find((d) => d.id === fw.departmentId)?.name ?? fw.departmentId) : 'All Departments'}
                    </div>
                  </div>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                    {fw.items.length} criteria
                  </span>
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  {fw.items.map((item) => (
                    <div key={item.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div className="font-semibold text-slate-800">{item.name}</div>
                      <div className="mt-1 text-slate-600">{item.behavioralAnchors}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {(frameworksQuery.data ?? []).length === 0 && (
              <div className="p-5 text-sm text-slate-500">No competency frameworks found.</div>
            )}
          </div>
        </div>
      )}

      {/* Competency Framework Modal */}
      <Modal
        open={fwOpen}
        onClose={() => setFwOpen(false)}
        title="Create Competency Framework"
        description="Define measurable behavioral competencies scored 1–5 alongside cycle KRAs."
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-slate-700">Framework Name *</label>
            <input
              value={fwName}
              onChange={(e) => setFwName(e.target.value)}
              placeholder="e.g., Engineering Leadership Rubric"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-700">Role Scope</label>
              <select
                value={fwRole}
                onChange={(e) => setFwRole(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">All Roles</option>
                <option value="Employee">Employee</option>
                <option value="Manager">Manager</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Department Scope</label>
              <select
                value={fwDeptId}
                onChange={(e) => setFwDeptId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">Competency Criteria * (4 to 6 items required, currently {fwItems.length})</span>
              {fwItems.length < 6 && (
                <button
                  type="button"
                  onClick={() => setFwItems((prev) => [...prev, { name: '', description: '', behavioralAnchors: defaultAnchor }])}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  + Add Criterion
                </button>
              )}
            </div>
            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {fwItems.map((item, idx) => (
                <div key={idx} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-2">
                    <input
                      value={item.name}
                      onChange={(e) => setFwItems((prev) => prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)))}
                      placeholder={`Criterion ${idx + 1} name *`}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    {fwItems.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setFwItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs font-medium text-slate-500 hover:text-red-600"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    value={item.behavioralAnchors}
                    onChange={(e) => setFwItems((prev) => prev.map((it, i) => (i === idx ? { ...it, behavioralAnchors: e.target.value } : it)))}
                    placeholder="Behavioral anchors (1–5 scale)"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
          {errorMsg && <div role="alert" className="text-xs text-red-700">{errorMsg}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFwOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!fwName.trim() || fwItems.length < 4 || fwItems.length > 6 || fwItems.some((i) => !i.name.trim() || !i.behavioralAnchors.trim()) || saveFrameworkMutation.isPending}
              onClick={() => saveFrameworkMutation.mutate()}
              className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {saveFrameworkMutation.isPending ? 'Saving…' : 'Save Framework'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Add User Modal */}
      <Modal
        open={addUserOpen}
        onClose={() => setAddUserOpen(false)}
        title="Add User to Organization"
        description="Creates an employee/manager/admin record and automatically adds them to any Active cycle snapshot."
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-700">Employee Code</label>
              <input
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                placeholder="EMP-006"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Full Name</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Rohan Verma"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-700">Work Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rohan@andortech.com"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Designation</label>
              <input
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="QA Engineer"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="text-xs font-medium text-slate-700">Role</label>
              <select
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  setRole(nextRole);
                  if (nextRole === 'Employee' && !l1ManagerId) {
                    const fallbackMgr = managerCandidates.find((m) => m.role === 'Manager') ?? managerCandidates[0];
                    if (fallbackMgr) setL1ManagerId(fallbackMgr.id);
                  }
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="Employee">Employee</option>
                <option value="Manager">Manager</option>
                <option value="Admin">Admin</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Department</label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">
                Reports To (Manager){role === 'Employee' ? ' *' : ''}
              </label>
              <select
                value={l1ManagerId}
                onChange={(e) => setL1ManagerId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {role !== 'Employee' ? (
                  <option value="">None (Top Level)</option>
                ) : (
                  <option value="" disabled>
                    Select a manager...
                  </option>
                )}
                {managerCandidates.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            {role === 'Employee'
              ? 'Required: Every Employee must be assigned to a Manager. Employees cannot view Manager or peer data.'
              : 'Optional: A Manager can report to another Manager (superior sees subtree only; peer managers stay isolated).'}
          </p>

          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddUserOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                !employeeCode.trim() ||
                !fullName.trim() ||
                !email.trim() ||
                !designation.trim() ||
                !departmentId ||
                (role === 'Employee' && !l1ManagerId) ||
                createUserMutation.isPending
              }
              onClick={() => createUserMutation.mutate()}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              Create User
            </button>
          </div>
        </div>
      </Modal>

      {/* Edit User Role / Manager Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit User — ${editTarget?.fullName ?? ''}`}
        description="Assign role (Admin / Manager / Employee) and reporting manager (supports manager-under-manager chains)."
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-700">Full Name</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Designation</label>
              <input
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="text-xs font-medium text-slate-700">Role</label>
              <select
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  setRole(nextRole);
                  if (nextRole === 'Employee' && !l1ManagerId) {
                    const fallbackMgr = managerCandidates.find((m) => m.role === 'Manager') ?? managerCandidates[0];
                    if (fallbackMgr) setL1ManagerId(fallbackMgr.id);
                  }
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="Employee">Employee</option>
                <option value="Manager">Manager</option>
                <option value="Admin">Admin</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Department</label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">
                Reports To (L1 Manager){role === 'Employee' ? ' *' : ''}
              </label>
              <select
                value={l1ManagerId}
                onChange={(e) => setL1ManagerId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {role !== 'Employee' ? (
                  <option value="">None (Top Level)</option>
                ) : (
                  <option value="" disabled>
                    Select a manager...
                  </option>
                )}
                {managerCandidates.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            {role === 'Employee'
              ? 'Required: Every Employee must have a Manager.'
              : 'Optional: Superior Managers see their reporting chain; peer Managers cannot view each other.'}
          </p>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-300"
            />
            Active in directory &amp; user switcher
          </label>

          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                !fullName.trim() ||
                !designation.trim() ||
                (role === 'Employee' && !l1ManagerId) ||
                updateUserMutation.isPending
              }
              onClick={() => updateUserMutation.mutate()}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              Save Changes
            </button>
          </div>
        </div>
      </Modal>

      {/* Create Cycle Modal */}
      <Modal
        open={createCycleOpen}
        onClose={() => setCreateCycleOpen(false)}
        title="Create Appraisal Cycle"
        description="Creates a Draft cycle. Activate it when ready to freeze reporting snapshots."
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-slate-700">Cycle Name</label>
            <input
              value={cycleName}
              onChange={(e) => setCycleName(e.target.value)}
              placeholder="e.g., FY 2026-27 Mid-Year Review"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="text-xs font-medium text-slate-700">Fiscal Year</label>
              <input
                value={fiscalYear}
                onChange={(e) => setFiscalYear(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Start Date</label>
              <input
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">End Date</label>
              <input
                type="date"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateCycleOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!cycleName.trim() || createCycleMutation.isPending}
              onClick={() => createCycleMutation.mutate()}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              Create Draft Cycle
            </button>
          </div>
        </div>
      </Modal>

      {/* Unlock Goals Audit Modal */}
      <Modal
        open={Boolean(unlockTarget)}
        onClose={() => setUnlockTarget(null)}
        title={`Unlock Goals for ${unlockTarget?.fullName ?? ''}`}
        description="Unlocking an Approved/Locked plan requires an audit reason (minimum 5 characters)."
      >
        <div className="space-y-3">
          <textarea
            rows={3}
            value={unlockReason}
            onChange={(e) => setUnlockReason(e.target.value)}
            placeholder="e.g., Role transition / Q2 OKR realignment approved by Director"
            className="w-full rounded-lg border border-slate-200 p-3 text-sm"
          />
          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setUnlockTarget(null)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={unlockReason.trim().length < 5 || unlockMutation.isPending}
              onClick={() => unlockMutation.mutate({ empId: unlockTarget!.employeeId, reason: unlockReason.trim() })}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              Confirm Unlock &amp; Log Audit
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
