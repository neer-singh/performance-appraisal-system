import React, { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { isGoalUnlockable, ROLE_BADGE_CLASSES } from '@/lib/appraisalUtils';
import { getPreviewTeamRows, PREVIEW_DEPARTMENTS, PREVIEW_USERS } from '@/lib/previewData';
import { formatPercent, getErrorMessage } from '@/lib/utils';
import { CycleStatus, UserRole } from '@/types/enums';
import { AlertBanner, FieldError, Flex, Grid, Modal, StatusPill } from '@/components/ui';
import type { AppraisalCycle, EmployeeProfile, TeamGoalRowDto } from '@/types/api';
import { Button } from '@/components/ui/Button';

enum AdminSection {
  Users = 'users',
  Cycles = 'cycles',
  Governance = 'governance',
  Competencies = 'competencies',
}

const DEFAULT_ANCHOR = '1: Needs guidance; 3: Consistently meets bar; 5: Sets org standard.';

const makeInitialFwItems = () => [
  { name: '', description: '', behavioralAnchors: DEFAULT_ANCHOR },
  { name: '', description: '', behavioralAnchors: DEFAULT_ANCHOR },
  { name: '', description: '', behavioralAnchors: DEFAULT_ANCHOR },
  { name: '', description: '', behavioralAnchors: DEFAULT_ANCHOR },
];

const competencyFrameworkSchema = z.object({
  name: z.string().trim().min(2, 'Framework name is required'),
  role: z.enum(['', UserRole.Employee, UserRole.Manager]),
  departmentId: z.string(),
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1, 'Criterion name is required'),
        description: z.string(),
        behavioralAnchors: z.string().trim().min(1, 'Behavioral anchors are required'),
      }),
    )
    .min(4, 'At least 4 criteria are required')
    .max(6, 'At most 6 criteria allowed'),
});
type CompetencyFrameworkFormValues = z.infer<typeof competencyFrameworkSchema>;

const createCycleSchema = z
  .object({
    name: z.string().trim().min(3, 'Cycle name is required'),
    fiscalYear: z.string().trim().min(4, 'Fiscal year is required'),
    goalSettingStart: z.string().min(1, 'Start date is required'),
    goalSettingEnd: z.string().min(1, 'End date is required'),
  })
  .refine((values) => values.goalSettingEnd >= values.goalSettingStart, {
    message: 'End date must be on or after start date',
    path: ['goalSettingEnd'],
  });
type CreateCycleFormValues = z.infer<typeof createCycleSchema>;

const unlockGoalsSchema = z.object({
  reason: z.string().trim().min(5, 'Audit reason must be at least 5 characters'),
});
type UnlockGoalsFormValues = z.infer<typeof unlockGoalsSchema>;

const addUserSchema = z
  .object({
    employeeCode: z.string().trim().min(2, 'Employee code is required'),
    fullName: z.string().trim().min(2, 'Full name is required'),
    email: z.string().trim().email('Valid work email is required'),
    designation: z.string().trim().min(2, 'Designation is required'),
    role: z.enum(UserRole),
    departmentId: z.string().min(1, 'Department is required'),
    l1ManagerId: z.string(),
  })
  .refine((values) => values.role !== UserRole.Employee || values.l1ManagerId.trim().length > 0, {
    message: 'Every Employee must be assigned to a Manager',
    path: ['l1ManagerId'],
  });
type AddUserFormValues = z.infer<typeof addUserSchema>;

const editUserSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required'),
    designation: z.string().trim().min(2, 'Designation is required'),
    role: z.enum(UserRole),
    departmentId: z.string().min(1, 'Department is required'),
    l1ManagerId: z.string(),
    isActive: z.boolean(),
  })
  .refine((values) => values.role !== UserRole.Employee || values.l1ManagerId.trim().length > 0, {
    message: 'Every Employee must have a Manager',
    path: ['l1ManagerId'],
  });
type EditUserFormValues = z.infer<typeof editUserSchema>;

function MobileAdminUserCard({
  user,
  onEdit,
}: {
  user: EmployeeProfile;
  onEdit: (target: EmployeeProfile) => void;
}) {
  const handleEditMobileUser = () => {
    onEdit(user);
  };

  return (
    <Flex className="space-y-2.5 p-4" direction="col">
      <Flex direction="row" align="start" justify="between" gap="2">
        <Flex direction="col">
          <Flex className="font-medium text-slate-900">{user.fullName}</Flex>
          <Flex direction="row" className="text-xs text-slate-500">
            {user.employeeCode} &bull; {user.designation} &bull; {user.departmentName}
          </Flex>
          <Flex className="text-[11px] text-slate-400">{user.email}</Flex>
        </Flex>
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${ROLE_BADGE_CLASSES[user.role]}`}
        >
          {user.role}
        </span>
      </Flex>
      <Flex direction="row" align="center" justify="between" className="text-xs text-slate-600">
        <Flex direction="row" align="center" gap="1">
          <GitBranch className="h-3.5 w-3.5 text-slate-400" />
          <span>
            Reports to: <strong>{user.l1ManagerName ?? 'Top Level'}</strong>
          </span>
        </Flex>
        <Button
          type="button"
          onClick={handleEditMobileUser}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          variant="ghost"
        >
          <Edit3 className="h-3.5 w-3.5" /> Edit
        </Button>
      </Flex>
    </Flex>
  );
}

function DesktopAdminUserRow({
  user,
  onEdit,
}: {
  user: EmployeeProfile;
  onEdit: (target: EmployeeProfile) => void;
}) {
  const handleEditDirectoryUser = () => {
    onEdit(user);
  };

  return (
    <tr className="hover:bg-slate-50/60">
      <td className="px-5 py-3.5">
        <Flex align="center" gap="2">
          <span className="font-medium text-slate-900">{user.fullName}</span>
          {user.isActive === false && (
            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
              Inactive
            </span>
          )}
        </Flex>
        <Flex direction="row" className="text-xs text-slate-500">
          {user.employeeCode} &bull; {user.designation} &bull; {user.email}
        </Flex>
      </td>
      <td className="px-5 py-3.5 text-xs text-slate-600">{user.departmentName}</td>
      <td className="px-5 py-3.5">
        <span
          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${ROLE_BADGE_CLASSES[user.role]}`}
        >
          {user.role}
        </span>
      </td>
      <td className="px-5 py-3.5 text-xs text-slate-700">
        {user.l1ManagerName ? (
          <span className="inline-flex items-center gap-1 font-medium">
            <GitBranch className="h-3.5 w-3.5 text-slate-400" />
            {user.l1ManagerName}
          </span>
        ) : (
          <span className="text-slate-400">Top Level</span>
        )}
      </td>
      <td className="px-5 py-3.5 text-xs text-slate-500">{user.l2ManagerName ?? '—'}</td>
      <td className="px-5 py-3.5 text-right">
        <Button
          type="button"
          onClick={handleEditDirectoryUser}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          variant="ghost"
        >
          <Edit3 className="h-3.5 w-3.5" /> Edit Role / Manager
        </Button>
      </td>
    </tr>
  );
}

function AdminCycleRow({
  cycle,
  isActivating,
  onActivate,
}: {
  cycle: AppraisalCycle;
  isActivating: boolean;
  onActivate: (cycleId: string) => void;
}) {
  const handleActivateDraftCycle = () => {
    onActivate(cycle.id);
  };

  return (
    <Flex
      align="center"
      justify="between"
      wrap="wrap"
      gap="3"
      className="rounded-lg border border-slate-200 px-4 py-3"
    >
      <Flex direction="col">
        <Flex direction="row" align="center" gap="2">
          <span className="text-sm font-medium text-slate-900">{cycle.name}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
              cycle.status === CycleStatus.Active
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {cycle.status}
          </span>
        </Flex>
        <Flex direction="row" className="mt-0.5 text-xs text-slate-500">
          {cycle.fiscalYear} &bull; Window: {cycle.goalSettingStart} to {cycle.goalSettingEnd} &bull;
          Snapshots: {cycle.snapshotCount}
        </Flex>
      </Flex>

      {cycle.status === CycleStatus.Draft && (
        <Button
          type="button"
          disabled={isActivating}
          onClick={handleActivateDraftCycle}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          variant="ghost"
        >
          <PlayCircle className="h-3.5 w-3.5" /> Activate &amp; Snapshot Org
        </Button>
      )}
    </Flex>
  );
}

function UnlockPlanButton({
  row,
  compact,
  onSelectUnlockTarget,
}: {
  row: TeamGoalRowDto;
  compact?: boolean;
  onSelectUnlockTarget: (target: TeamGoalRowDto) => void;
}) {
  const handleSelectUnlockRow = () => {
    onSelectUnlockTarget(row);
  };

  return (
    <Button
      type="button"
      onClick={handleSelectUnlockRow}
      className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 ${
        compact ? 'py-1' : 'py-1.5'
      } text-xs font-medium text-slate-700 hover:bg-slate-100`}
      variant="ghost"
    >
      <LockOpen className="h-3.5 w-3.5" /> Unlock
    </Button>
  );
}

function RemoveCriterionButton({ index, onRemove }: { index: number; onRemove: (idx: number) => void }) {
  const handleRemoveCriterionRow = () => {
    onRemove(index);
  };

  return (
    <Button
      type="button"
      onClick={handleRemoveCriterionRow}
      className="text-xs font-medium text-slate-500 hover:text-red-600"
      variant="ghost"
    >
      Remove
    </Button>
  );
}

export function AdminPortalPage() {
  const { cycles, activeCycle, isPreviewMode, selectedUserId } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';

  const [section, setSection] = useState<AdminSection>(AdminSection.Users);
  const [fwOpen, setFwOpen] = useState(false);
  const [createCycleOpen, setCreateCycleOpen] = useState(false);
  const [unlockTarget, setUnlockTarget] = useState<TeamGoalRowDto | null>(null);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EmployeeProfile | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fwForm = useForm<CompetencyFrameworkFormValues>({
    resolver: zodResolver(competencyFrameworkSchema),
    mode: 'onChange',
    defaultValues: {
      name: '',
      role: '',
      departmentId: '',
      items: makeInitialFwItems(),
    },
  });
  const {
    fields: fwFields,
    append: appendFwItem,
    remove: removeFwItem,
  } = useFieldArray({
    control: fwForm.control,
    name: 'items',
  });

  const cycleForm = useForm<CreateCycleFormValues>({
    resolver: zodResolver(createCycleSchema),
    mode: 'onChange',
    defaultValues: {
      name: '',
      fiscalYear: 'FY 2026-27',
      goalSettingStart: '2026-07-01',
      goalSettingEnd: '2026-07-31',
    },
  });

  const unlockForm = useForm<UnlockGoalsFormValues>({
    resolver: zodResolver(unlockGoalsSchema),
    mode: 'onChange',
    defaultValues: { reason: '' },
  });

  const addUserForm = useForm<AddUserFormValues>({
    resolver: zodResolver(addUserSchema),
    mode: 'onChange',
    defaultValues: {
      employeeCode: '',
      fullName: '',
      email: '',
      designation: '',
      role: UserRole.Employee,
      departmentId: '',
      l1ManagerId: '',
    },
  });

  const editUserForm = useForm<EditUserFormValues>({
    resolver: zodResolver(editUserSchema),
    mode: 'onChange',
    defaultValues: {
      fullName: '',
      designation: '',
      role: UserRole.Employee,
      departmentId: '',
      l1ManagerId: '',
      isActive: true,
    },
  });

  const watchedAddRole = useWatch({ control: addUserForm.control, name: 'role' });
  const watchedEditRole = useWatch({ control: editUserForm.control, name: 'role' });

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
    mutationFn: (values: CompetencyFrameworkFormValues) =>
      api.saveCompetencyFramework({
        name: values.name.trim(),
        role: values.role || null,
        departmentId: values.departmentId || null,
        isActive: true,
        items: values.items.map((item, idx) => ({
          name: item.name.trim(),
          description: item.description.trim() || item.name.trim(),
          behavioralAnchors: item.behavioralAnchors.trim(),
          sortOrder: idx + 1,
        })),
      }),
    onSuccess: async () => {
      setFwOpen(false);
      fwForm.reset({ name: '', role: '', departmentId: '', items: makeInitialFwItems() });
      setErrorMsg(null);
      await queryClient.invalidateQueries({ queryKey: ['competency-frameworks-admin'] });
      await queryClient.invalidateQueries({ queryKey: ['competency-frameworks'] });
    },
    onError: (err) => setErrorMsg(getErrorMessage(err, 'Failed to save competency framework')),
  });

  const users = useMemo(
    () => (isPreviewMode ? PREVIEW_USERS : (adminUsersQuery.data ?? [])),
    [adminUsersQuery.data, isPreviewMode],
  );
  const departments = useMemo(
    () => (isPreviewMode ? PREVIEW_DEPARTMENTS : (departmentsQuery.data ?? [])),
    [departmentsQuery.data, isPreviewMode],
  );
  const previewTeamRows = useMemo(
    () => (isPreviewMode ? getPreviewTeamRows('emp-prangya') : []),
    [isPreviewMode],
  );

  const managerCandidates = useMemo(
    () =>
      users.filter(
        (u) =>
          u.isActive !== false &&
          (u.role === UserRole.Manager || u.role === UserRole.Admin) &&
          u.id !== editTarget?.id,
      ),
    [users, editTarget?.id],
  );

  const createCycleMutation = useMutation({
    mutationFn: (values: CreateCycleFormValues) =>
      api.createCycle({
        name: values.name.trim(),
        fiscalYear: values.fiscalYear.trim(),
        goalSettingStart: values.goalSettingStart,
        goalSettingEnd: values.goalSettingEnd,
        minKras: 1,
        maxKras: 8,
      }),
    onSuccess: () => {
      setCreateCycleOpen(false);
      cycleForm.reset({
        name: '',
        fiscalYear: 'FY 2026-27',
        goalSettingStart: '2026-07-01',
        goalSettingEnd: '2026-07-31',
      });
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['cycles'] });
    },
    onError: (err) => setErrorMsg(getErrorMessage(err, 'Failed to create cycle')),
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
      unlockForm.reset({ reason: '' });
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['analytics-goals', cycleId] });
    },
    onError: (err) => setErrorMsg(getErrorMessage(err, 'Failed to unlock goals')),
  });

  const createUserMutation = useMutation({
    mutationFn: (values: AddUserFormValues) =>
      api.createUser({
        employeeCode: values.employeeCode.trim(),
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        designation: values.designation.trim(),
        departmentId: values.departmentId,
        l1ManagerId: values.l1ManagerId || null,
        role: values.role,
      }),
    onSuccess: () => {
      setAddUserOpen(false);
      addUserForm.reset();
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['users-switcher'] });
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['cycles'] });
    },
    onError: (err) => setErrorMsg(getErrorMessage(err, 'Failed to add user')),
  });

  const updateUserMutation = useMutation({
    mutationFn: (values: EditUserFormValues) =>
      api.updateUser(editTarget!.id, {
        fullName: values.fullName.trim(),
        designation: values.designation.trim(),
        departmentId: values.departmentId,
        l1ManagerId: values.l1ManagerId || null,
        role: values.role,
        isActive: values.isActive,
      }),
    onSuccess: () => {
      setEditTarget(null);
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['users-switcher'] });
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (err) => setErrorMsg(getErrorMessage(err, 'Failed to update user')),
  });

  const getFallbackManagerId = () =>
    (managerCandidates.find((m) => m.role === UserRole.Manager) ?? managerCandidates[0])?.id ?? '';

  const handleOpenAddUserModal = () => {
    setErrorMsg(null);
    const defaultMgr =
      users.find((u) => u.isActive !== false && u.role === UserRole.Manager) ??
      users.find((u) => u.role === UserRole.Admin);
    addUserForm.reset({
      employeeCode: `EMP-00${users.length + 1}`,
      fullName: '',
      email: '',
      designation: '',
      departmentId: departments[0]?.id ?? '',
      l1ManagerId: defaultMgr?.id ?? '',
      role: UserRole.Employee,
    });
    setAddUserOpen(true);
  };

  const handleCloseAddUserModal = () => {
    setAddUserOpen(false);
  };

  const handleOpenEditUserModal = (user: EmployeeProfile) => {
    setErrorMsg(null);
    setEditTarget(user);
    editUserForm.reset({
      fullName: user.fullName,
      designation: user.designation,
      departmentId: user.departmentId,
      l1ManagerId: user.l1ManagerId ?? '',
      role: user.role,
      isActive: user.isActive !== false,
    });
  };

  const handleCloseEditUserModal = () => {
    setEditTarget(null);
  };

  const handleOpenCreateCycleModal = () => {
    setErrorMsg(null);
    cycleForm.reset({
      name: '',
      fiscalYear: 'FY 2026-27',
      goalSettingStart: '2026-07-01',
      goalSettingEnd: '2026-07-31',
    });
    setCreateCycleOpen(true);
  };

  const handleCloseCreateCycleModal = () => {
    setCreateCycleOpen(false);
  };

  const handleOpenFrameworkModal = () => {
    setErrorMsg(null);
    fwForm.reset({ name: '', role: '', departmentId: '', items: makeInitialFwItems() });
    setFwOpen(true);
  };

  const handleCloseFrameworkModal = () => {
    setFwOpen(false);
  };

  const handleOpenUnlockGoalsModal = (target: TeamGoalRowDto) => {
    setErrorMsg(null);
    unlockForm.reset({ reason: '' });
    setUnlockTarget(target);
  };

  const handleCloseUnlockGoalsModal = () => {
    setUnlockTarget(null);
  };

  const handleSelectUsersSection = () => {
    setSection(AdminSection.Users);
  };

  const handleSelectCyclesSection = () => {
    setSection(AdminSection.Cycles);
  };

  const handleSelectGovernanceSection = () => {
    setSection(AdminSection.Governance);
  };

  const handleSelectCompetenciesSection = () => {
    setSection(AdminSection.Competencies);
  };

  const handleAddUserRoleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextRole = event.target.value as UserRole;
    if (nextRole === UserRole.Employee && !addUserForm.getValues('l1ManagerId')) {
      const fallbackId = getFallbackManagerId();
      if (fallbackId) addUserForm.setValue('l1ManagerId', fallbackId, { shouldValidate: true });
    }
  };

  const handleEditUserRoleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextRole = event.target.value as UserRole;
    if (nextRole === UserRole.Employee && !editUserForm.getValues('l1ManagerId')) {
      const fallbackId = getFallbackManagerId();
      if (fallbackId) editUserForm.setValue('l1ManagerId', fallbackId, { shouldValidate: true });
    }
  };

  const handleAppendFrameworkCriterion = () => {
    appendFwItem({ name: '', description: '', behavioralAnchors: DEFAULT_ANCHOR });
  };

  const handleRemoveFrameworkCriterion = (idx: number) => {
    removeFwItem(idx);
  };

  const handleActivateAppraisalCycle = (id: string) => {
    activateMutation.mutate(id);
  };

  const handleSaveCompetencyFramework = (values: CompetencyFrameworkFormValues) => {
    saveFrameworkMutation.mutate(values);
  };

  const handleCreateOrganizationUser = (values: AddUserFormValues) => {
    createUserMutation.mutate(values);
  };

  const handleUpdateOrganizationUser = (values: EditUserFormValues) => {
    updateUserMutation.mutate(values);
  };

  const handleCreateDraftAppraisalCycle = (values: CreateCycleFormValues) => {
    createCycleMutation.mutate(values);
  };

  const handleUnlockEmployeeGoalPlan = (values: UnlockGoalsFormValues) => {
    if (unlockTarget) {
      unlockMutation.mutate({ empId: unlockTarget.employeeId, reason: values.reason.trim() });
    }
  };

  const orgCounts = useMemo(
    () => ({
      total: users.length,
      admins: users.filter((u) => u.role === UserRole.Admin).length,
      managers: users.filter((u) => u.role === UserRole.Manager).length,
      employees: users.filter((u) => u.role === UserRole.Employee).length,
    }),
    [users],
  );

  const governanceRows = isPreviewMode ? previewTeamRows : (teamQuery.data ?? []);

  return (
    <Flex data-testid="people-cycles-page" className="space-y-6" direction="col">
      <Flex direction="row" align="center" justify="between" wrap="wrap" gap="3">
        <Flex direction="col">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Admin Portal</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage users, 3-role access, manager-under-manager reporting hierarchy, appraisal cycles, and
            audit unlocks.
          </p>
        </Flex>

        <Flex direction="row" align="center" wrap="wrap" gap="2">
          <Button
            type="button"
            onClick={handleOpenAddUserModal}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            variant="ghost"
          >
            <UserPlus className="h-4 w-4 text-red-600" /> Add User
          </Button>
          <Button
            type="button"
            onClick={handleOpenCreateCycleModal}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
            variant="ghost"
          >
            <Plus className="h-4 w-4" /> Create Appraisal Cycle
          </Button>
        </Flex>
      </Flex>

      {/* Pluggable Auth Seam Banner */}
      <Flex
        direction="row"
        align="center"
        justify="between"
        wrap="wrap"
        gap="3"
        className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600"
      >
        <Flex direction="row" align="center" gap="2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-red-600" />
          <span>
            <strong>Auth Mode:</strong> Hardcoded {users.length}-User Switcher (No SSO / No Password). Gateway
            uses a single{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px] text-slate-800">
              IUserIdentityResolver
            </code>{' '}
            seam so Microsoft Entra SSO or Email Magic-Link can be plugged in later without touching services.
          </span>
        </Flex>
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
          3 Roles: Admin &bull; Manager &bull; Employee
        </span>
      </Flex>

      {/* Summary KPI Cards */}
      <Grid cols="2-lg-4" gap="4">
        <Flex direction="col" className="rounded-xl border border-slate-200 bg-white p-4">
          <Flex className="text-xs font-medium text-slate-500">Total Users</Flex>
          <Flex className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{orgCounts.total}</Flex>
        </Flex>
        <Flex direction="col" className="rounded-xl border border-red-200 bg-red-50/40 p-4">
          <Flex className="text-xs font-medium text-red-700">Admins</Flex>
          <Flex className="mt-1 text-2xl font-semibold text-red-700 tabular-nums">{orgCounts.admins}</Flex>
        </Flex>
        <Flex direction="col" className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
          <Flex className="text-xs font-medium text-indigo-700">Managers (incl. Nested)</Flex>
          <Flex className="mt-1 text-2xl font-semibold text-indigo-700 tabular-nums">
            {orgCounts.managers}
          </Flex>
        </Flex>
        <Flex direction="col" className="rounded-xl border border-slate-200 bg-white p-4">
          <Flex className="text-xs font-medium text-slate-500">Employees</Flex>
          <Flex className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {orgCounts.employees}
          </Flex>
        </Flex>
      </Grid>

      {/* Sub-navigation Tabs */}
      <Flex direction="row" wrap="wrap" gap="1.5" className="border-b border-slate-200 pb-2">
        <Button
          type="button"
          onClick={handleSelectUsersSection}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            section === AdminSection.Users ? 'bg-red-50 text-red-700' : 'text-slate-600 hover:bg-slate-100'
          }`}
          variant="ghost"
        >
          <Users className="h-3.5 w-3.5" /> Users &amp; Reporting Hierarchy ({users.length})
        </Button>
        <Button
          type="button"
          onClick={handleSelectCyclesSection}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            section === AdminSection.Cycles ? 'bg-red-50 text-red-700' : 'text-slate-600 hover:bg-slate-100'
          }`}
          variant="ghost"
        >
          <CalendarRange className="h-3.5 w-3.5" /> Appraisal Cycles ({cycles.length})
        </Button>
        <Button
          type="button"
          onClick={handleSelectGovernanceSection}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            section === AdminSection.Governance
              ? 'bg-red-50 text-red-700'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
          variant="ghost"
        >
          <LockOpen className="h-3.5 w-3.5" /> Goal Governance &amp; Unlock
        </Button>
        <Button
          type="button"
          onClick={handleSelectCompetenciesSection}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            section === AdminSection.Competencies
              ? 'bg-red-50 text-red-700'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
          variant="ghost"
        >
          <Award className="h-3.5 w-3.5" /> Competency Frameworks ({frameworksQuery.data?.length ?? 0})
        </Button>
      </Flex>

      {/* Section 1: Users & Reporting Tree */}
      {section === AdminSection.Users && (
        <Flex direction="col" className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <Flex
            align="center"
            justify="between"
            wrap="wrap"
            gap="2"
            className="border-b border-slate-200 px-5 py-3.5"
          >
            <Flex direction="col">
              <h2 className="text-sm font-semibold text-slate-900">
                Directory &amp; Multi-Level Manager Hierarchy
              </h2>
              <p className="text-xs text-slate-500">
                Managers can report to another Manager (e.g., Kavita Rao &rarr; Niraj Singh), enabling
                multi-level goal visibility.
              </p>
            </Flex>
          </Flex>

          {/* Mobile Card List */}
          <Flex direction="col" className="divide-y divide-slate-200 md:hidden">
            {users.map((u) => (
              <MobileAdminUserCard key={u.id} user={u} onEdit={handleOpenEditUserModal} />
            ))}
          </Flex>

          {/* Desktop Table */}
          <Flex className="hidden overflow-x-auto md:block">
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
                  <DesktopAdminUserRow key={u.id} user={u} onEdit={handleOpenEditUserModal} />
                ))}
              </tbody>
            </table>
          </Flex>
        </Flex>
      )}

      {/* Section 2: Cycles */}
      {section === AdminSection.Cycles && (
        <Flex direction="col" className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">Appraisal Cycles</h2>
          <Flex className="mt-3 space-y-2.5" direction="col">
            {cycles.map((c) => (
              <AdminCycleRow
                key={c.id}
                cycle={c}
                isActivating={activateMutation.isPending}
                onActivate={handleActivateAppraisalCycle}
              />
            ))}
          </Flex>
        </Flex>
      )}

      {/* Section 3: Goal Plan Governance & Unlock */}
      {section === AdminSection.Governance && (
        <Flex direction="col" className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <Flex className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Goal Plan Governance ({activeCycle?.name ?? 'Cycle'})
            </h2>
          </Flex>

          <Flex direction="col" className="divide-y divide-slate-200 md:hidden">
            {governanceRows.map((row) => {
              const canUnlock = isGoalUnlockable(row.status);
              return (
                <Flex key={row.employeeId} className="space-y-2 p-4" direction="col">
                  <Flex direction="row" align="start" justify="between" gap="2">
                    <Flex direction="col">
                      <Flex className="font-medium text-slate-900">{row.fullName}</Flex>
                      <Flex direction="row" className="text-xs text-slate-500">
                        {row.departmentName} &bull; {row.role} &bull; Mgr: {row.l1ManagerName ?? 'Top Level'}
                      </Flex>
                    </Flex>
                    <StatusPill status={row.status} />
                  </Flex>
                  <Flex align="center" justify="between" className="text-xs text-slate-600">
                    <span className="tabular-nums">Weightage: {formatPercent(row.totalWeightage)}</span>
                    {canUnlock ? (
                      <UnlockPlanButton row={row} compact onSelectUnlockTarget={handleOpenUnlockGoalsModal} />
                    ) : (
                      <span className="text-slate-400">No unlock needed</span>
                    )}
                  </Flex>
                </Flex>
              );
            })}
          </Flex>

          <Flex className="hidden overflow-x-auto md:block">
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
                {governanceRows.map((row) => {
                  const canUnlock = isGoalUnlockable(row.status);
                  return (
                    <tr key={row.employeeId} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3">
                        <Flex className="font-medium text-slate-900">{row.fullName}</Flex>
                        <Flex direction="row" className="text-xs text-slate-500">
                          {row.designation} &bull; {row.departmentName}
                        </Flex>
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600">{row.role}</td>
                      <td className="px-5 py-3 text-xs text-slate-600">{row.l1ManagerName ?? 'Top Level'}</td>
                      <td className="px-5 py-3">
                        <StatusPill status={row.status} />
                      </td>
                      <td className="px-5 py-3 text-xs tabular-nums">{formatPercent(row.totalWeightage)}</td>
                      <td className="px-5 py-3 text-right">
                        {canUnlock ? (
                          <UnlockPlanButton row={row} onSelectUnlockTarget={handleOpenUnlockGoalsModal} />
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Flex>
        </Flex>
      )}

      {/* Section 4: Competency Frameworks */}
      {section === AdminSection.Competencies && (
        <Flex direction="col" className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <Flex
            align="center"
            justify="between"
            wrap="wrap"
            gap="2"
            className="border-b border-slate-200 px-5 py-3.5"
          >
            <Flex direction="col">
              <h2 className="text-sm font-semibold text-slate-900">Competency &amp; Behavioral Rubrics</h2>
              <p className="text-xs text-slate-500">
                Configure 30%-weighted competency criteria scoped globally or by role/department.
              </p>
            </Flex>
            {!isPreviewMode && (
              <Button
                type="button"
                onClick={handleOpenFrameworkModal}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                variant="ghost"
              >
                <Plus className="h-3.5 w-3.5" /> Add Competency Framework
              </Button>
            )}
          </Flex>
          <Flex direction="col" className="divide-y divide-slate-200">
            {(frameworksQuery.data ?? []).map((fw) => (
              <Flex key={fw.id} className="space-y-2 p-5" direction="col">
                <Flex direction="row" align="center" justify="between" wrap="wrap" gap="2">
                  <Flex direction="col">
                    <Flex className="font-semibold text-slate-900">{fw.name}</Flex>
                    <Flex direction="row" className="text-xs text-slate-500">
                      Role: {fw.role ?? 'All Roles'} &bull; Department:{' '}
                      {fw.departmentId
                        ? (departments.find((d) => d.id === fw.departmentId)?.name ?? fw.departmentId)
                        : 'All Departments'}
                    </Flex>
                  </Flex>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                    {fw.items.length} criteria
                  </span>
                </Flex>
                <Grid cols="1-md-2" gap="2">
                  {fw.items.map((item) => (
                    <Flex
                      direction="col"
                      key={item.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                    >
                      <Flex className="font-semibold text-slate-800">{item.name}</Flex>
                      <Flex className="mt-1 text-slate-600">{item.behavioralAnchors}</Flex>
                    </Flex>
                  ))}
                </Grid>
              </Flex>
            ))}
            {(frameworksQuery.data ?? []).length === 0 && (
              <Flex className="p-5 text-sm text-slate-500">No competency frameworks found.</Flex>
            )}
          </Flex>
        </Flex>
      )}

      {/* Competency Framework Modal */}
      <Modal
        open={fwOpen}
        onClose={handleCloseFrameworkModal}
        title="Create Competency Framework"
        description="Define measurable behavioral competencies scored 1–5 alongside cycle KRAs."
      >
        <form onSubmit={fwForm.handleSubmit(handleSaveCompetencyFramework)} className="space-y-3">
          <Flex direction="col">
            <label className="text-xs font-medium text-slate-700">Framework Name *</label>
            <input
              {...fwForm.register('name')}
              placeholder="e.g., Engineering Leadership Rubric"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <FieldError message={fwForm.formState.errors.name?.message} />
          </Flex>
          <Grid cols="1-sm-2" gap="3">
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Role Scope</label>
              <select
                {...fwForm.register('role')}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">All Roles</option>
                <option value={UserRole.Employee}>Employee</option>
                <option value={UserRole.Manager}>Manager</option>
              </select>
            </Flex>
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Department Scope</label>
              <select
                {...fwForm.register('departmentId')}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Flex>
          </Grid>
          <Flex className="space-y-2" direction="col">
            <Flex align="center" justify="between">
              <span className="text-xs font-medium text-slate-700">
                Competency Criteria * (4 to 6 items required, currently {fwFields.length})
              </span>
              {fwFields.length < 6 && (
                <Button
                  type="button"
                  onClick={handleAppendFrameworkCriterion}
                  className="text-xs font-semibold text-red-600 hover:underline"
                  variant="ghost"
                >
                  + Add Criterion
                </Button>
              )}
            </Flex>
            <Flex className="max-h-60 space-y-2 overflow-y-auto pr-1" direction="col">
              {fwFields.map((field, idx) => {
                const itemError = fwForm.formState.errors.items?.[idx];
                return (
                  <Flex
                    key={field.id}
                    className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
                    direction="col"
                  >
                    <Flex align="center" gap="2">
                      <input
                        {...fwForm.register(`items.${idx}.name`)}
                        placeholder={`Criterion ${idx + 1} name *`}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                      {fwFields.length > 4 && (
                        <RemoveCriterionButton index={idx} onRemove={handleRemoveFrameworkCriterion} />
                      )}
                    </Flex>
                    <FieldError message={itemError?.name?.message} />
                    <input
                      {...fwForm.register(`items.${idx}.behavioralAnchors`)}
                      placeholder="Behavioral anchors (1–5 scale)"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <FieldError message={itemError?.behavioralAnchors?.message} />
                  </Flex>
                );
              })}
            </Flex>
          </Flex>
          {errorMsg && (
            <AlertBanner tone="error" className="p-2 text-xs">
              {errorMsg}
            </AlertBanner>
          )}
          <Flex direction="row" justify="end" gap="2" className="pt-2">
            <Button
              type="button"
              onClick={handleCloseFrameworkModal}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
              variant="ghost"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!fwForm.formState.isValid || saveFrameworkMutation.isPending}
              className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {saveFrameworkMutation.isPending ? 'Saving…' : 'Save Framework'}
            </Button>
          </Flex>
        </form>
      </Modal>

      {/* Add User Modal */}
      <Modal
        open={addUserOpen}
        onClose={handleCloseAddUserModal}
        title="Add User to Organization"
        description="Creates an employee/manager/admin record and automatically adds them to any Active cycle snapshot."
      >
        <form onSubmit={addUserForm.handleSubmit(handleCreateOrganizationUser)} className="space-y-3">
          <Grid cols="1-sm-2" gap="3">
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Employee Code</label>
              <input
                {...addUserForm.register('employeeCode')}
                placeholder="EMP-006"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <FieldError message={addUserForm.formState.errors.employeeCode?.message} />
            </Flex>
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Full Name</label>
              <input
                {...addUserForm.register('fullName')}
                placeholder="e.g., Rohan Verma"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <FieldError message={addUserForm.formState.errors.fullName?.message} />
            </Flex>
          </Grid>

          <Grid cols="1-sm-2" gap="3">
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Work Email</label>
              <input
                type="email"
                {...addUserForm.register('email')}
                placeholder="rohan@andortech.com"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <FieldError message={addUserForm.formState.errors.email?.message} />
            </Flex>
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Designation</label>
              <input
                {...addUserForm.register('designation')}
                placeholder="QA Engineer"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <FieldError message={addUserForm.formState.errors.designation?.message} />
            </Flex>
          </Grid>

          <Grid cols="1-sm-3" gap="3">
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Role</label>
              <select
                {...addUserForm.register('role', { onChange: handleAddUserRoleChange })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value={UserRole.Employee}>Employee</option>
                <option value={UserRole.Manager}>Manager</option>
                <option value={UserRole.Admin}>Admin</option>
              </select>
            </Flex>
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Department</label>
              <select
                {...addUserForm.register('departmentId')}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <FieldError message={addUserForm.formState.errors.departmentId?.message} />
            </Flex>
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">
                Reports To (Manager){watchedAddRole === UserRole.Employee ? ' *' : ''}
              </label>
              <select
                {...addUserForm.register('l1ManagerId')}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {watchedAddRole !== UserRole.Employee ? (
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
              <FieldError message={addUserForm.formState.errors.l1ManagerId?.message} />
            </Flex>
          </Grid>

          <p className="text-[11px] text-slate-500">
            {watchedAddRole === UserRole.Employee
              ? 'Required: Every Employee must be assigned to a Manager. Employees cannot view Manager or peer data.'
              : 'Optional: A Manager can report to another Manager (superior sees subtree only; peer managers stay isolated).'}
          </p>

          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

          <Flex direction="row" justify="end" gap="2" className="pt-2">
            <Button
              type="button"
              onClick={handleCloseAddUserModal}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
              variant="ghost"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!addUserForm.formState.isValid || createUserMutation.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              Create User
            </Button>
          </Flex>
        </form>
      </Modal>

      {/* Edit User Role / Manager Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={handleCloseEditUserModal}
        title={`Edit User — ${editTarget?.fullName ?? ''}`}
        description="Assign role (Admin / Manager / Employee) and reporting manager (supports manager-under-manager chains)."
      >
        <form onSubmit={editUserForm.handleSubmit(handleUpdateOrganizationUser)} className="space-y-3">
          <Grid cols="1-sm-2" gap="3">
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Full Name</label>
              <input
                {...editUserForm.register('fullName')}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <FieldError message={editUserForm.formState.errors.fullName?.message} />
            </Flex>
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Designation</label>
              <input
                {...editUserForm.register('designation')}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <FieldError message={editUserForm.formState.errors.designation?.message} />
            </Flex>
          </Grid>

          <Grid cols="1-sm-3" gap="3">
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Role</label>
              <select
                {...editUserForm.register('role', { onChange: handleEditUserRoleChange })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value={UserRole.Employee}>Employee</option>
                <option value={UserRole.Manager}>Manager</option>
                <option value={UserRole.Admin}>Admin</option>
              </select>
            </Flex>
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Department</label>
              <select
                {...editUserForm.register('departmentId')}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Flex>
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">
                Reports To (L1 Manager){watchedEditRole === UserRole.Employee ? ' *' : ''}
              </label>
              <select
                {...editUserForm.register('l1ManagerId')}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {watchedEditRole !== UserRole.Employee ? (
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
              <FieldError message={editUserForm.formState.errors.l1ManagerId?.message} />
            </Flex>
          </Grid>

          <p className="text-[11px] text-slate-500">
            {watchedEditRole === UserRole.Employee
              ? 'Required: Every Employee must have a Manager.'
              : 'Optional: Superior Managers see their reporting chain; peer Managers cannot view each other.'}
          </p>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              {...editUserForm.register('isActive')}
              className="rounded border-slate-300"
            />
            Active in directory &amp; user switcher
          </label>

          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

          <Flex direction="row" justify="end" gap="2" className="pt-2">
            <Button
              type="button"
              onClick={handleCloseEditUserModal}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
              variant="ghost"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!editUserForm.formState.isValid || updateUserMutation.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              Save Changes
            </Button>
          </Flex>
        </form>
      </Modal>

      {/* Create Cycle Modal */}
      <Modal
        open={createCycleOpen}
        onClose={handleCloseCreateCycleModal}
        title="Create Appraisal Cycle"
        description="Creates a Draft cycle. Activate it when ready to freeze reporting snapshots."
      >
        <form onSubmit={cycleForm.handleSubmit(handleCreateDraftAppraisalCycle)} className="space-y-3">
          <Flex direction="col">
            <label className="text-xs font-medium text-slate-700">Cycle Name</label>
            <input
              {...cycleForm.register('name')}
              placeholder="e.g., FY 2026-27 Mid-Year Review"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <FieldError message={cycleForm.formState.errors.name?.message} />
          </Flex>
          <Grid cols="1-sm-3" gap="3">
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Fiscal Year</label>
              <input
                {...cycleForm.register('fiscalYear')}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <FieldError message={cycleForm.formState.errors.fiscalYear?.message} />
            </Flex>
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">Start Date</label>
              <input
                type="date"
                {...cycleForm.register('goalSettingStart')}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <FieldError message={cycleForm.formState.errors.goalSettingStart?.message} />
            </Flex>
            <Flex direction="col">
              <label className="text-xs font-medium text-slate-700">End Date</label>
              <input
                type="date"
                {...cycleForm.register('goalSettingEnd')}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <FieldError message={cycleForm.formState.errors.goalSettingEnd?.message} />
            </Flex>
          </Grid>
          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
          <Flex direction="row" justify="end" gap="2" className="pt-2">
            <Button
              type="button"
              onClick={handleCloseCreateCycleModal}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
              variant="ghost"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!cycleForm.formState.isValid || createCycleMutation.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              Create Draft Cycle
            </Button>
          </Flex>
        </form>
      </Modal>

      {/* Unlock Goals Audit Modal */}
      <Modal
        open={Boolean(unlockTarget)}
        onClose={handleCloseUnlockGoalsModal}
        title={`Unlock Goals for ${unlockTarget?.fullName ?? ''}`}
        description="Unlocking an Approved/Locked plan requires an audit reason (minimum 5 characters)."
      >
        <form onSubmit={unlockForm.handleSubmit(handleUnlockEmployeeGoalPlan)} className="space-y-3">
          <Flex direction="col">
            <textarea
              rows={3}
              {...unlockForm.register('reason')}
              placeholder="e.g., Role transition / Q2 OKR realignment approved by Director"
              className="w-full rounded-lg border border-slate-200 p-3 text-sm"
            />
            <FieldError message={unlockForm.formState.errors.reason?.message} />
          </Flex>
          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
          <Flex direction="row" justify="end" gap="2">
            <Button
              type="button"
              onClick={handleCloseUnlockGoalsModal}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
              variant="ghost"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!unlockForm.formState.isValid || unlockMutation.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              Confirm Unlock &amp; Log Audit
            </Button>
          </Flex>
        </form>
      </Modal>
    </Flex>
  );
}
