import { useCycleClosed } from '@/context/useCycleClosed';
import { Card } from '@/components/ui/Card';
import { PageShell } from '@/components/ui/Shell';
import { Checkbox, FormField, Input, Label, Textarea } from '@/components/ui/Form';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table';
import { FormSelect } from '@/components/ui/Select';
import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Edit3, GitBranch, LockOpen, PlayCircle, Plus, UserPlus, X } from 'lucide-react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { isGoalUnlockable, ROLE_BADGE_CLASSES } from '@/lib/appraisalUtils';
import { formatPercent, getErrorMessage } from '@/lib/utils';
import { AccessRequestStatus, CycleStatus, UserRole } from '@/types/enums';
import { AlertBanner, Badge, FieldError, Flex, Grid, Modal, StatusPill } from '@/components/ui';
import type {
  AccessRequestDto,
  AppraisalCycle,
  EmployeeProfile,
  TeamGoalRowDto,
  DirectoryEntry,
  CompetencyFrameworkDto,
} from '@/types/api';
import { BadgeTone } from '@/types/enums';
import { Button } from '@/components/ui/Button';
import { PersonSearch } from '@/components/ui/PersonSearch';
import { SegmentedTabs } from '@/components/ui/Tabs';

enum AdminSection {
  Users = 'users',
  AccessRequests = 'access-requests',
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

const approveAccessSchema = z
  .object({
    assignedRole: z.enum(UserRole),
    employeeCode: z.string().trim().min(2, 'Employee code is required').max(32),
    designation: z.string().trim().min(2, 'Designation is required').max(120),
    departmentId: z.string().min(1, 'Department is required'),
    l1ManagerId: z.string(),
    decisionNote: z.string().max(500),
  })
  .refine((values) => values.assignedRole !== UserRole.Employee || values.l1ManagerId.trim().length > 0, {
    message: 'Every Employee must have a Manager',
    path: ['l1ManagerId'],
  });
type ApproveAccessFormValues = z.infer<typeof approveAccessSchema>;

const denyAccessSchema = z.object({
  decisionNote: z.string().trim().max(500),
});
type DenyAccessFormValues = z.infer<typeof denyAccessSchema>;

const ACCESS_REQUEST_BADGE_TONES: Record<AccessRequestStatus, BadgeTone> = {
  [AccessRequestStatus.Pending]: BadgeTone.Amber,
  [AccessRequestStatus.Approved]: BadgeTone.Emerald,
  [AccessRequestStatus.Denied]: BadgeTone.Crimson,
};

function AccessRequestActionButtons({
  request,
  onApprove,
  onDeny,
}: {
  request: AccessRequestDto;
  onApprove: (req: AccessRequestDto) => void;
  onDeny: (req: AccessRequestDto) => void;
}) {
  const handleApproveClick = () => {
    onApprove(request);
  };

  const handleDenyClick = () => {
    onDeny(request);
  };

  return (
    <Flex direction="row" gap="2" className="justify-end">
      <Button type="button" onClick={handleApproveClick} variant="success" size="sm">
        <Check className="h-3.5 w-3.5" /> Approve
      </Button>
      <Button type="button" onClick={handleDenyClick} variant="danger" size="sm">
        <X className="h-3.5 w-3.5" /> Deny
      </Button>
    </Flex>
  );
}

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
    <Flex className="gap-2.5 p-4" direction="col">
      <Flex direction="row" align="start" justify="between" gap="2">
        <Flex direction="col">
          <Flex className="font-medium text-zinc-900">{user.fullName}</Flex>
          <Flex direction="row" className="text-xs text-zinc-500">
            {user.employeeCode} &bull; {user.designation} &bull; {user.departmentName}
          </Flex>
          <Flex className="text-[11px] text-zinc-400">{user.email}</Flex>
        </Flex>
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${ROLE_BADGE_CLASSES[user.role]}`}
        >
          {user.role}
        </span>
      </Flex>
      <Flex direction="row" align="center" justify="between" className="text-xs text-zinc-600">
        <Flex direction="row" align="center" gap="1">
          <GitBranch className="h-3.5 w-3.5 text-zinc-400" />
          <span>
            Reports to: <strong>{user.l1ManagerName ?? 'Top Level'}</strong>
          </span>
        </Flex>
        <Button type="button" onClick={handleEditMobileUser} variant="secondary" size="sm">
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
    <TableRow className="hover:bg-zinc-50/60">
      <TableCell className="px-5 py-3.5">
        <Flex align="center" gap="2">
          <span className="font-medium text-zinc-900">{user.fullName}</span>
          {user.isActive === false && (
            <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600">
              Inactive
            </span>
          )}
        </Flex>
        <Flex direction="row" className="text-xs text-zinc-500">
          {user.employeeCode} &bull; {user.designation} &bull; {user.email}
        </Flex>
      </TableCell>
      <TableCell className="px-5 py-3.5 text-xs text-zinc-600">{user.departmentName}</TableCell>
      <TableCell className="px-5 py-3.5">
        <span
          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${ROLE_BADGE_CLASSES[user.role]}`}
        >
          {user.role}
        </span>
      </TableCell>
      <TableCell className="px-5 py-3.5 text-xs text-zinc-700">
        {user.l1ManagerName ? (
          <span className="inline-flex items-center gap-1 font-medium">
            <GitBranch className="h-3.5 w-3.5 text-zinc-400" />
            {user.l1ManagerName}
          </span>
        ) : (
          <span className="text-zinc-400">Top Level</span>
        )}
      </TableCell>
      <TableCell className="px-5 py-3.5 text-xs text-zinc-500">{user.l2ManagerName ?? '—'}</TableCell>
      <TableCell className="px-5 py-3.5 text-right">
        <Button type="button" onClick={handleEditDirectoryUser} variant="secondary" size="sm">
          <Edit3 className="h-3.5 w-3.5" /> Edit Role / Manager
        </Button>
      </TableCell>
    </TableRow>
  );
}

function AdminCycleRow({
  cycle,
  isActivating,
  onActivate,
  onEdit,
  onDelete,
  onClose,
  onReopen,
}: {
  onClose: (cycle: AppraisalCycle) => void;
  onReopen: (cycle: AppraisalCycle) => void;
  cycle: AppraisalCycle;
  isActivating: boolean;
  onActivate: (cycle: AppraisalCycle) => void;
  onEdit: (cycle: AppraisalCycle) => void;
  onDelete: (cycle: AppraisalCycle) => void;
}) {
  const handleCloseCycle = () => onClose(cycle);
  const handleReopenCycle = () => onReopen(cycle);
  const handleEditCycle = () => onEdit(cycle);
  const handleDeleteCycle = () => onDelete(cycle);
  const handleActivateDraftCycle = () => {
    onActivate(cycle);
  };

  return (
    <Flex
      direction="row"
      align="center"
      justify="between"
      wrap="wrap"
      gap="3"
      className="rounded-lg border border-zinc-200 px-4 py-3"
    >
      <Flex direction="col">
        <Flex direction="row" align="center" gap="2">
          <span className="text-sm font-medium text-zinc-900">{cycle.name}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
              cycle.status === CycleStatus.Active
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-zinc-100 text-zinc-600'
            }`}
          >
            {cycle.status}
          </span>
        </Flex>
        <Flex direction="row" className="mt-0.5 text-xs text-zinc-500">
          {cycle.fiscalYear} &bull; Goal setting: {cycle.goalSettingStart} to {cycle.goalSettingEnd} &bull;
          People included: {cycle.snapshotCount}
        </Flex>
      </Flex>

      <Flex direction="row" gap="2" wrap="wrap">
        {cycle.status !== CycleStatus.Closed && (
          <Button type="button" onClick={handleEditCycle} variant="secondary" size="sm">
            <Edit3 className="h-3.5 w-3.5" /> Edit
          </Button>
        )}
        {cycle.status === CycleStatus.Active && (
          <Button type="button" onClick={handleCloseCycle} variant="secondary" size="sm">
            Close cycle
          </Button>
        )}
        {cycle.status === CycleStatus.Closed && (
          <Button type="button" onClick={handleReopenCycle} variant="secondary" size="sm">
            Reopen cycle
          </Button>
        )}
        {cycle.status === CycleStatus.Draft && (
          <>
            <Button type="button" onClick={handleDeleteCycle} variant="danger" size="sm">
              Delete
            </Button>
            <Button
              type="button"
              disabled={isActivating}
              onClick={handleActivateDraftCycle}
              variant="success-soft"
              size="sm"
            >
              <PlayCircle className="h-3.5 w-3.5" /> Activate cycle
            </Button>
          </>
        )}
      </Flex>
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
      className={`inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 ${
        compact ? 'py-1' : 'py-1.5'
      } text-xs font-medium text-zinc-700 hover:bg-zinc-100`}
      variant="ghost"
    >
      <LockOpen className="h-3.5 w-3.5" /> Reopen goals
    </Button>
  );
}

function FrameworkActions({
  framework,
  onEdit,
  onDelete,
}: {
  framework: CompetencyFrameworkDto;
  onEdit: (target: CompetencyFrameworkDto) => void;
  onDelete: (target: CompetencyFrameworkDto) => void;
}) {
  const handleEditFramework = () => onEdit(framework);
  const handleDeleteFramework = () => onDelete(framework);
  return (
    <Flex direction="row" gap="2">
      <Button type="button" onClick={handleEditFramework} variant="secondary" size="sm">
        <Edit3 className="h-3.5 w-3.5" /> Edit
      </Button>
      <Button type="button" onClick={handleDeleteFramework} variant="danger" size="sm">
        Delete
      </Button>
    </Flex>
  );
}

function ManagerSearch({
  id,
  label,
  value,
  people,
  onChange,
  error,
  excludeId,
}: {
  id: string;
  label: React.ReactNode;
  value: string;
  people: EmployeeProfile[];
  onChange: (next: string) => void;
  error?: string;
  excludeId?: string;
}) {
  const current = people.find((person) => person.id === value);
  const handleSelectManager = (next: DirectoryEntry[]) => onChange(next[0]?.id ?? '');
  return (
    <Flex direction="col" gap="1" className="col-span-full">
      <PersonSearch
        id={id}
        label={label}
        selected={current ? [current] : []}
        onChange={handleSelectManager}
        excludeIds={excludeId ? [excludeId] : []}
        managersOnly
        error={error}
      />
    </Flex>
  );
}

function RemoveCriterionButton({ index, onRemove }: { index: number; onRemove: (idx: number) => void }) {
  const handleRemoveCriterionRow = () => {
    onRemove(index);
  };

  return (
    <Button type="button" onClick={handleRemoveCriterionRow} variant="danger-ghost">
      Remove
    </Button>
  );
}

export function AdminPortalPage() {
  const { cycles, activeCycle, selectedUserId } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';

  const [section, setSection] = useState<AdminSection>(AdminSection.Users);
  const [fwOpen, setFwOpen] = useState(false);
  const [createCycleOpen, setCreateCycleOpen] = useState(false);
  const [unlockTarget, setUnlockTarget] = useState<TeamGoalRowDto | null>(null);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EmployeeProfile | null>(null);
  const [approveTarget, setApproveTarget] = useState<AccessRequestDto | null>(null);
  const [denyTarget, setDenyTarget] = useState<AccessRequestDto | null>(null);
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

  const watchedFwItems = useWatch({ control: fwForm.control, name: 'items' });
  const unnamedCriteria = (watchedFwItems ?? []).flatMap((item, idx) => (item.name?.trim() ? [] : [idx + 1]));
  const cycleClosed = useCycleClosed();
  const [peopleFilter, setPeopleFilter] = useState('');
  const [activateTarget, setActivateTarget] = useState<AppraisalCycle | null>(null);
  const [editCycleId, setEditCycleId] = useState<string | null>(null);
  const [editFrameworkId, setEditFrameworkId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'cycle' | 'framework' | 'reopen';
    id: string;
    name: string;
  } | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [closeTarget, setCloseTarget] = useState<AppraisalCycle | null>(null);
  const pendingQuery = useQuery({
    queryKey: ['cycle-pending', closeTarget?.id],
    queryFn: () => api.getCyclePending(closeTarget!.id),
    enabled: Boolean(closeTarget),
  });
  const closeMutation = useMutation({
    mutationFn: (id: string) => api.closeCycle(id),
    onSuccess: async () => {
      setCloseTarget(null);
      setErrorMsg(null);
      await queryClient.invalidateQueries();
    },
    onError: (err) => setErrorMsg(getErrorMessage(err, 'Failed to close the cycle')),
  });
  const cycleName = useWatch({ control: cycleForm.control, name: 'name' });
  const watchedIsActive = useWatch({ control: editUserForm.control, name: 'isActive' });
  const watchedAddRole = useWatch({ control: addUserForm.control, name: 'role' });
  const watchedEditRole = useWatch({ control: editUserForm.control, name: 'role' });

  const approveAccessForm = useForm<ApproveAccessFormValues>({
    resolver: zodResolver(approveAccessSchema),
    mode: 'onChange',
    defaultValues: {
      assignedRole: UserRole.Employee,
      employeeCode: '',
      designation: '',
      departmentId: '',
      l1ManagerId: '',
      decisionNote: '',
    },
  });

  const denyAccessForm = useForm<DenyAccessFormValues>({
    resolver: zodResolver(denyAccessSchema),
    mode: 'onChange',
    defaultValues: {
      decisionNote: '',
    },
  });

  const watchedApproveRole = useWatch({ control: approveAccessForm.control, name: 'assignedRole' });

  const adminUsersQuery = useQuery({
    queryKey: ['admin-users'],
    queryFn: api.getAdminUsers,
  });

  const accessRequestsQuery = useQuery({
    queryKey: ['admin-access-requests'],
    queryFn: api.getAdminAccessRequests,
  });

  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: api.getDepartments,
  });

  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, selectedUserId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId),
  });

  const frameworksQuery = useQuery({
    queryKey: ['competency-frameworks-admin', selectedUserId],
    queryFn: () => api.getCompetencyFrameworks(),
  });

  const saveFramework = (payload: Parameters<typeof api.saveCompetencyFramework>[0]) =>
    editFrameworkId
      ? api.updateCompetencyFramework(editFrameworkId, payload)
      : api.saveCompetencyFramework(payload);

  const deleteMutation = useMutation({
    mutationFn: () =>
      deleteTarget!.kind === 'reopen'
        ? api.reopenCycle(deleteTarget!.id, deleteReason.trim())
        : deleteTarget!.kind === 'cycle'
          ? api.deleteCycle(deleteTarget!.id, deleteReason.trim())
          : api.deleteCompetencyFramework(deleteTarget!.id, deleteReason.trim()),
    onSuccess: async () => {
      setDeleteTarget(null);
      setErrorMsg(null);
      await queryClient.invalidateQueries();
    },
    onError: (err) => setErrorMsg(getErrorMessage(err, 'Failed to delete')),
  });

  const saveFrameworkMutation = useMutation({
    mutationFn: (values: CompetencyFrameworkFormValues) =>
      saveFramework({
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

  const users = useMemo(() => adminUsersQuery.data ?? [], [adminUsersQuery.data]);
  const departments = useMemo(() => departmentsQuery.data ?? [], [departmentsQuery.data]);

  const saveCycle = async (payload: Parameters<typeof api.createCycle>[0]): Promise<unknown> =>
    editCycleId ? api.updateCycle(editCycleId, payload) : api.createCycle(payload);

  const createCycleMutation = useMutation({
    mutationFn: (values: CreateCycleFormValues) =>
      saveCycle({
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
      queryClient.invalidateQueries({ queryKey: ['directory'] });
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
      queryClient.invalidateQueries({ queryKey: ['directory'] });
      queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (err) => setErrorMsg(getErrorMessage(err, 'Failed to update user')),
  });

  const approveAccessMutation = useMutation({
    mutationFn: (values: ApproveAccessFormValues) =>
      api.reviewAccessRequest(approveTarget!.id, {
        decision: 'Approved',
        assignedRole: values.assignedRole,
        employeeCode: values.employeeCode.trim(),
        designation: values.designation.trim(),
        departmentId: values.departmentId,
        l1ManagerId: values.l1ManagerId || null,
        decisionNote: values.decisionNote.trim() || null,
      }),
    onSuccess: async () => {
      setApproveTarget(null);
      approveAccessForm.reset();
      setErrorMsg(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-access-requests'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      await queryClient.invalidateQueries({ queryKey: ['directory'] });
      await queryClient.invalidateQueries({ queryKey: ['team-goals', cycleId] });
      await queryClient.invalidateQueries({ queryKey: ['cycles'] });
    },
    onError: (err) => setErrorMsg(getErrorMessage(err, 'Failed to approve access request')),
  });

  const denyAccessMutation = useMutation({
    mutationFn: (values: DenyAccessFormValues) =>
      api.reviewAccessRequest(denyTarget!.id, {
        decision: 'Denied',
        decisionNote: values.decisionNote.trim() || null,
      }),
    onSuccess: async () => {
      setDenyTarget(null);
      denyAccessForm.reset();
      setErrorMsg(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-access-requests'] });
    },
    onError: (err) => setErrorMsg(getErrorMessage(err, 'Failed to deny access request')),
  });

  const handleOpenAddUserModal = () => {
    setErrorMsg(null);
    addUserForm.reset({
      employeeCode: `EMP-${String(users.length + 1).padStart(3, '0')}`,
      fullName: '',
      email: '',
      designation: '',
      departmentId: departments[0]?.id ?? '',
      l1ManagerId: '',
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
    setEditCycleId(null);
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
    setEditFrameworkId(null);
    fwForm.reset({ name: '', role: '', departmentId: '', items: makeInitialFwItems() });
    setFwOpen(true);
  };

  const handleSelectSection = (next: AdminSection) => setSection(next);
  const handlePeopleFilterChange = (event: React.ChangeEvent<HTMLInputElement>) =>
    setPeopleFilter(event.target.value);
  const handleOpenEditCycleModal = (cycle: AppraisalCycle) => {
    setErrorMsg(null);
    setEditCycleId(cycle.id);
    cycleForm.reset(
      {
        name: cycle.name,
        fiscalYear: cycle.fiscalYear,
        goalSettingStart: cycle.goalSettingStart,
        goalSettingEnd: cycle.goalSettingEnd,
      },
      { keepDefaultValues: true },
    );
    void cycleForm.trigger();
    setCreateCycleOpen(true);
  };
  const handleOpenEditFramework = (framework: CompetencyFrameworkDto) => {
    setErrorMsg(null);
    setEditFrameworkId(framework.id);
    fwForm.reset(
      {
        name: framework.name,
        role: (framework.role ?? '') as '' | UserRole.Manager | UserRole.Employee,
        departmentId: framework.departmentId ?? '',
        items: framework.items.map((item) => ({
          name: item.name,
          description: item.description ?? '',
          behavioralAnchors: item.behavioralAnchors,
        })),
      },
      { keepDefaultValues: true },
    );
    void fwForm.trigger();
    setFwOpen(true);
  };
  const openDelete = (kind: 'cycle' | 'framework' | 'reopen', id: string, name: string) => {
    setErrorMsg(null);
    setDeleteReason('');
    setDeleteTarget({ kind, id, name });
  };
  const handleDeleteCycleRequest = (cycle: AppraisalCycle) => openDelete('cycle', cycle.id, cycle.name);
  const handleDeleteFramework = (framework: CompetencyFrameworkDto) =>
    openDelete('framework', framework.id, framework.name);
  const handleReopenRequest = (cycle: AppraisalCycle) => openDelete('reopen', cycle.id, cycle.name);
  const handleCloseRequest = (cycle: AppraisalCycle) => {
    setErrorMsg(null);
    setCloseTarget(cycle);
  };
  const handleDismissCloseModal = () => setCloseTarget(null);
  const handleConfirmClose = () => closeMutation.mutate(closeTarget!.id);
  const handleCloseDeleteModal = () => setDeleteTarget(null);
  const handleDeleteReasonChange = (event: React.ChangeEvent<HTMLTextAreaElement>) =>
    setDeleteReason(event.target.value);
  const handleConfirmDelete = () => deleteMutation.mutate();
  const handleActivateRequest = (cycle: AppraisalCycle) => setActivateTarget(cycle);
  const handleCloseActivateModal = () => setActivateTarget(null);
  const handleConfirmActivate = () => {
    if (activateTarget) activateMutation.mutate(activateTarget.id);
    setActivateTarget(null);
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

  const handleOpenApproveAccessModal = (request: AccessRequestDto) => {
    setErrorMsg(null);
    setApproveTarget(request);
    approveAccessForm.reset({
      assignedRole: request.requestedRole,
      employeeCode: `EMP-${String(users.length + 1).padStart(3, '0')}`,
      designation: 'Software Engineer',
      departmentId: departments[0]?.id ?? '',
      l1ManagerId: '',
      decisionNote: '',
    });
  };

  const handleCloseApproveAccessModal = () => {
    setApproveTarget(null);
  };

  const handleOpenDenyAccessModal = (request: AccessRequestDto) => {
    setErrorMsg(null);
    setDenyTarget(request);
    denyAccessForm.reset({ decisionNote: '' });
  };

  const handleCloseDenyAccessModal = () => {
    setDenyTarget(null);
  };

  const handleSubmitApproveAccessRequest = (values: ApproveAccessFormValues) => {
    approveAccessMutation.mutate(values);
  };

  const handleSubmitDenyAccessRequest = (values: DenyAccessFormValues) => {
    denyAccessMutation.mutate(values);
  };

  const handleAppendFrameworkCriterion = () => {
    appendFwItem({ name: '', description: '', behavioralAnchors: DEFAULT_ANCHOR });
  };

  const handleRemoveFrameworkCriterion = (idx: number) => {
    removeFwItem(idx);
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

  const governanceRows = teamQuery.data ?? [];
  const matchesFilter = (...fields: Array<string | null | undefined>) =>
    fields.join(' ').toLowerCase().includes(peopleFilter.trim().toLowerCase());
  const shownUsers = users.filter((u) => matchesFilter(u.fullName, u.email, u.departmentName));
  const shownGovernanceRows = governanceRows.filter((r) => matchesFilter(r.fullName, r.departmentName));
  const accessRequests = accessRequestsQuery.data ?? [];
  const pendingAccessRequestCount = accessRequests.filter(
    (r) => r.status === AccessRequestStatus.Pending,
  ).length;

  return (
    <PageShell data-testid="people-cycles-page">
      <Flex direction="row" align="center" justify="between" wrap="wrap" gap="3">
        <Flex direction="col">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900">People &amp; Cycles</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Manage people, who reports to whom, appraisal cycles, goal plans and competencies.
          </p>
        </Flex>

        <Flex direction="row" align="center" wrap="wrap" gap="2">
          <Button type="button" onClick={handleOpenAddUserModal} variant="secondary">
            <UserPlus className="h-4 w-4 text-primary" /> Add User
          </Button>
          <Button type="button" onClick={handleOpenCreateCycleModal}>
            <Plus className="h-4 w-4" /> Create Appraisal Cycle
          </Button>
        </Flex>
      </Flex>

      {/* Summary KPI Cards */}
      <Grid cols="2-lg-4" gap="4">
        <Card direction="col" className="p-4">
          <Flex className="text-xs font-medium text-zinc-500">Total Users</Flex>
          <Flex className="text-metric mt-1">{orgCounts.total}</Flex>
        </Card>
        <Flex direction="col" className="rounded-xl border border-red-200 bg-red-50/40 p-4">
          <Flex className="text-xs font-medium text-primary-strong">Admins</Flex>
          <Flex className="text-metric mt-1 text-primary-strong">{orgCounts.admins}</Flex>
        </Flex>
        <Flex direction="col" className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
          <Flex className="text-xs font-medium text-indigo-700">Managers</Flex>
          <Flex className="text-metric mt-1 text-indigo-700">{orgCounts.managers}</Flex>
        </Flex>
        <Card direction="col" className="p-4">
          <Flex className="text-xs font-medium text-zinc-500">Employees</Flex>
          <Flex className="text-metric mt-1">{orgCounts.employees}</Flex>
        </Card>
      </Grid>

      <SegmentedTabs
        value={section}
        onChange={handleSelectSection}
        options={[
          { id: AdminSection.Users, label: `People (${users.length})` },
          ...(accessRequests.length > 0
            ? [{ id: AdminSection.AccessRequests, label: `Access requests (${pendingAccessRequestCount})` }]
            : []),
          { id: AdminSection.Cycles, label: `Appraisal cycles (${cycles.length})` },
          { id: AdminSection.Governance, label: 'Goal plans' },
          { id: AdminSection.Competencies, label: `Competencies (${frameworksQuery.data?.length ?? 0})` },
        ]}
      />

      {(section === AdminSection.Users || section === AdminSection.Governance) && (
        <Input
          aria-label="Search people"
          placeholder="Search by name, email or department"
          value={peopleFilter}
          onChange={handlePeopleFilterChange}
          className="max-w-sm"
        />
      )}

      {/* Section 1: Users & Reporting Tree */}
      {section === AdminSection.Users && (
        <Card direction="col">
          <Flex
            align="center"
            justify="between"
            wrap="wrap"
            gap="2"
            className="border-b border-zinc-200 px-5 py-3.5"
          >
            <Flex direction="col">
              <h2 className="text-sm font-semibold text-zinc-900">People and reporting lines</h2>
              <p className="text-xs text-zinc-500">
                Managers see the goals and reviews of everyone who reports to them, directly or indirectly.
              </p>
            </Flex>
          </Flex>

          {/* Mobile Card List */}
          <Flex direction="col" className="divide-y divide-zinc-200 md:hidden">
            {shownUsers.map((u) => (
              <MobileAdminUserCard key={u.id} user={u} onEdit={handleOpenEditUserModal} />
            ))}
          </Flex>

          {/* Desktop Table */}
          <Flex className="hidden overflow-x-auto md:block">
            <Table className="w-full text-left text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead className="px-5 py-3">User</TableHead>
                  <TableHead className="px-5 py-3">Department</TableHead>
                  <TableHead className="px-5 py-3">Role</TableHead>
                  <TableHead className="px-5 py-3">Reports To (L1)</TableHead>
                  <TableHead className="px-5 py-3">Skip-Level (L2)</TableHead>
                  <TableHead className="px-5 py-3 text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-zinc-200">
                {shownUsers.map((u) => (
                  <DesktopAdminUserRow key={u.id} user={u} onEdit={handleOpenEditUserModal} />
                ))}
              </TableBody>
            </Table>
          </Flex>
        </Card>
      )}

      {/* Section 1b: Self-Service Access Requests */}
      {section === AdminSection.AccessRequests && (
        <Card direction="col">
          <Flex
            align="center"
            justify="between"
            wrap="wrap"
            gap="2"
            className="border-b border-zinc-200 px-5 py-3.5"
          >
            <Flex direction="col">
              <h2 className="text-sm font-semibold text-zinc-900">Access Requests Queue</h2>
              <p className="text-xs text-zinc-500">People who signed in but have no employee record yet.</p>
            </Flex>
          </Flex>

          {accessRequests.length === 0 ? (
            <Flex className="p-5 text-sm text-zinc-500">No access requests found.</Flex>
          ) : (
            <>
              <Flex direction="col" className="divide-y divide-zinc-200 md:hidden">
                {accessRequests.map((req) => (
                  <Flex key={req.id} className="gap-2 p-4" direction="col">
                    <Flex direction="row" align="start" justify="between" gap="2">
                      <Flex direction="col">
                        <span className="font-medium text-zinc-900">{req.fullName}</span>
                        <span className="text-xs text-zinc-500">{req.email}</span>
                      </Flex>
                      <Badge tone={ACCESS_REQUEST_BADGE_TONES[req.status]}>{req.status}</Badge>
                    </Flex>
                    <p className="text-xs text-zinc-700">
                      Requested: <strong>{req.requestedRole}</strong> &bull; {req.reason}
                    </p>
                    {req.status === AccessRequestStatus.Pending && (
                      <AccessRequestActionButtons
                        request={req}
                        onApprove={handleOpenApproveAccessModal}
                        onDeny={handleOpenDenyAccessModal}
                      />
                    )}
                  </Flex>
                ))}
              </Flex>

              <Flex className="hidden overflow-x-auto md:block">
                <Table className="w-full text-left text-sm">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-5 py-3">Requester</TableHead>
                      <TableHead className="px-5 py-3">Requested Role</TableHead>
                      <TableHead className="px-5 py-3">Reason</TableHead>
                      <TableHead className="px-5 py-3">Status</TableHead>
                      <TableHead className="px-5 py-3 text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-zinc-200">
                    {accessRequests.map((req) => (
                      <TableRow key={req.id} className="hover:bg-zinc-50/60">
                        <TableCell className="px-5 py-3">
                          <Flex direction="col">
                            <span className="font-medium text-zinc-900">{req.fullName}</span>
                            <span className="text-xs text-zinc-500">{req.email}</span>
                          </Flex>
                        </TableCell>
                        <TableCell className="px-5 py-3 text-xs font-medium text-zinc-700">
                          {req.requestedRole}
                        </TableCell>
                        <TableCell className="px-5 py-3 text-xs text-zinc-600">{req.reason}</TableCell>
                        <TableCell className="px-5 py-3">
                          <Badge tone={ACCESS_REQUEST_BADGE_TONES[req.status]}>{req.status}</Badge>
                        </TableCell>
                        <TableCell className="px-5 py-3 text-right">
                          {req.status === AccessRequestStatus.Pending ? (
                            <AccessRequestActionButtons
                              request={req}
                              onApprove={handleOpenApproveAccessModal}
                              onDeny={handleOpenDenyAccessModal}
                            />
                          ) : (
                            <span className="text-xs text-zinc-500">
                              {req.reviewerName ? `Reviewed by ${req.reviewerName}` : 'Reviewed'}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Flex>
            </>
          )}
        </Card>
      )}

      {/* Section 2: Cycles */}
      {section === AdminSection.Cycles && (
        <Card direction="col" className="p-5">
          <h2 className="text-sm font-semibold text-zinc-900">Appraisal Cycles</h2>
          <Flex className="mt-3 gap-2.5" direction="col">
            {cycles.map((c) => (
              <AdminCycleRow
                key={c.id}
                cycle={c}
                isActivating={activateMutation.isPending}
                onActivate={handleActivateRequest}
                onEdit={handleOpenEditCycleModal}
                onDelete={handleDeleteCycleRequest}
                onClose={handleCloseRequest}
                onReopen={handleReopenRequest}
              />
            ))}
          </Flex>
        </Card>
      )}

      {/* Section 3: Goal Plan Governance & Unlock */}
      {section === AdminSection.Governance && (
        <Card direction="col">
          <Flex className="border-b border-zinc-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-zinc-900">
              Goal plans ({activeCycle?.name ?? 'Cycle'})
            </h2>
          </Flex>

          <Flex direction="col" className="divide-y divide-zinc-200 md:hidden">
            {shownGovernanceRows.map((row) => {
              const canUnlock = !cycleClosed && isGoalUnlockable(row.status);
              return (
                <Flex key={row.employeeId} className="gap-2 p-4" direction="col">
                  <Flex direction="row" align="start" justify="between" gap="2">
                    <Flex direction="col">
                      <Flex className="font-medium text-zinc-900">{row.fullName}</Flex>
                      <Flex direction="row" className="text-xs text-zinc-500">
                        {row.departmentName} &bull; {row.role} &bull; Mgr: {row.l1ManagerName ?? 'Top Level'}
                      </Flex>
                    </Flex>
                    <StatusPill status={row.status} />
                  </Flex>
                  <Flex align="center" justify="between" className="text-xs text-zinc-600">
                    <span className="tabular-nums">Weightage: {formatPercent(row.totalWeightage)}</span>
                    {canUnlock ? (
                      <UnlockPlanButton row={row} compact onSelectUnlockTarget={handleOpenUnlockGoalsModal} />
                    ) : (
                      <span className="text-zinc-400">No unlock needed</span>
                    )}
                  </Flex>
                </Flex>
              );
            })}
          </Flex>

          <Flex className="hidden overflow-x-auto md:block">
            <Table className="w-full text-left text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead className="px-5 py-3">User</TableHead>
                  <TableHead className="px-5 py-3">Role</TableHead>
                  <TableHead className="px-5 py-3">Reports To</TableHead>
                  <TableHead className="px-5 py-3">Status</TableHead>
                  <TableHead className="px-5 py-3">Weightage</TableHead>
                  <TableHead className="px-5 py-3 text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-zinc-200">
                {shownGovernanceRows.map((row) => {
                  const canUnlock = !cycleClosed && isGoalUnlockable(row.status);
                  return (
                    <TableRow key={row.employeeId} className="hover:bg-zinc-50/60">
                      <TableCell className="px-5 py-3">
                        <Flex className="font-medium text-zinc-900">{row.fullName}</Flex>
                        <Flex direction="row" className="text-xs text-zinc-500">
                          {row.designation} &bull; {row.departmentName}
                        </Flex>
                      </TableCell>
                      <TableCell className="px-5 py-3 text-xs text-zinc-600">{row.role}</TableCell>
                      <TableCell className="px-5 py-3 text-xs text-zinc-600">
                        {row.l1ManagerName ?? 'Top Level'}
                      </TableCell>
                      <TableCell className="px-5 py-3">
                        <StatusPill status={row.status} />
                      </TableCell>
                      <TableCell className="px-5 py-3 text-xs tabular-nums">
                        {formatPercent(row.totalWeightage)}
                      </TableCell>
                      <TableCell className="px-5 py-3 text-right">
                        {canUnlock ? (
                          <UnlockPlanButton row={row} onSelectUnlockTarget={handleOpenUnlockGoalsModal} />
                        ) : (
                          <span className="text-xs text-zinc-400">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Flex>
        </Card>
      )}

      {/* Section 4: Competency Frameworks */}
      {section === AdminSection.Competencies && (
        <Card direction="col">
          <Flex
            align="center"
            justify="between"
            wrap="wrap"
            gap="2"
            className="border-b border-zinc-200 px-5 py-3.5"
          >
            <Flex direction="col">
              <h2 className="text-sm font-semibold text-zinc-900">Competency &amp; Behavioral Rubrics</h2>
              <p className="text-xs text-zinc-500">
                Behaviours everyone is rated on, alongside their goals. They count for 30% of the final
                rating.
              </p>
            </Flex>
            {
              <Button type="button" onClick={handleOpenFrameworkModal} size="sm">
                <Plus className="h-3.5 w-3.5" /> Add Competency Framework
              </Button>
            }
          </Flex>
          <Flex direction="col" className="divide-y divide-zinc-200">
            {(frameworksQuery.data ?? []).map((fw) => (
              <Flex key={fw.id} className="gap-2 p-5" direction="col">
                <Flex direction="row" align="center" justify="between" wrap="wrap" gap="2">
                  <Flex direction="col">
                    <Flex className="font-semibold text-zinc-900">{fw.name}</Flex>
                    <Flex direction="row" className="text-xs text-zinc-500">
                      Role: {fw.role ?? 'All Roles'} &bull; Department:{' '}
                      {fw.departmentId
                        ? (departments.find((d) => d.id === fw.departmentId)?.name ?? fw.departmentId)
                        : 'All Departments'}
                    </Flex>
                  </Flex>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                    {fw.items.length} criteria
                  </span>
                  <FrameworkActions
                    framework={fw}
                    onEdit={handleOpenEditFramework}
                    onDelete={handleDeleteFramework}
                  />
                </Flex>
                <Grid cols="1-md-2" gap="2">
                  {fw.items.map((item) => (
                    <Flex
                      direction="col"
                      key={item.id}
                      className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs"
                    >
                      <Flex className="font-semibold text-zinc-800">{item.name}</Flex>
                      <Flex className="mt-1 text-zinc-600">{item.behavioralAnchors}</Flex>
                    </Flex>
                  ))}
                </Grid>
              </Flex>
            ))}
            {(frameworksQuery.data ?? []).length === 0 && (
              <Flex className="p-5 text-sm text-zinc-500">No competency frameworks found.</Flex>
            )}
          </Flex>
        </Card>
      )}

      <Modal
        open={Boolean(activateTarget)}
        onClose={handleCloseActivateModal}
        title={`Activate ${activateTarget?.name ?? ''}?`}
        description="This records who reports to whom for the cycle and cannot be undone."
      >
        <Flex direction="row" justify="end" gap="2">
          <Button type="button" onClick={handleCloseActivateModal} variant="secondary">
            Cancel
          </Button>
          <Button type="button" onClick={handleConfirmActivate} variant="success">
            Activate
          </Button>
        </Flex>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={handleCloseDeleteModal}
        title={`${deleteTarget?.kind === 'reopen' ? 'Reopen' : 'Delete'} ${deleteTarget?.name ?? ''}?`}
        description={
          deleteTarget?.kind === 'reopen'
            ? 'Changes become possible again. Give a reason (at least 5 characters); it is recorded.'
            : 'Give a reason (at least 5 characters). The record is kept for audit but no longer shown.'
        }
      >
        <Flex direction="col" gap="3">
          <Textarea
            aria-label={deleteTarget?.kind === 'reopen' ? 'Reason for reopening' : 'Reason for deleting'}
            rows={3}
            value={deleteReason}
            onChange={handleDeleteReasonChange}
          />
          <FieldError message={errorMsg ?? undefined} />
          <Flex direction="row" justify="end" gap="2">
            <Button type="button" onClick={handleCloseDeleteModal} variant="secondary">
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleteReason.trim().length < 5 || deleteMutation.isPending}
            >
              {deleteTarget?.kind === 'reopen' ? 'Reopen' : 'Delete'}
            </Button>
          </Flex>
        </Flex>
      </Modal>

      <Modal
        open={Boolean(closeTarget)}
        onClose={handleDismissCloseModal}
        title={`Close ${closeTarget?.name ?? ''}?`}
        description="Goals, reviews, feedback, calibration and compensation become read-only. Growth plans continue. An Admin can reopen it."
      >
        <Flex direction="col" gap="3">
          <p className="text-sm">
            {pendingQuery.data
              ? `Still unfinished: ${pendingQuery.data.goalPlans} goal plans, ${pendingQuery.data.reviews} reviews, ${pendingQuery.data.feedback} feedback requests, ${pendingQuery.data.compensation} compensation approvals.`
              : pendingQuery.isError
                ? 'Could not check for unfinished work.'
                : 'Checking for unfinished work…'}
          </p>
          <FieldError message={errorMsg ?? undefined} />
          <Flex direction="row" justify="end" gap="2">
            <Button type="button" onClick={handleDismissCloseModal} variant="secondary">
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirmClose}
              disabled={pendingQuery.isLoading || closeMutation.isPending}
            >
              Close cycle
            </Button>
          </Flex>
        </Flex>
      </Modal>

      {/* Competency Framework Modal */}
      <Modal
        open={fwOpen}
        onClose={handleCloseFrameworkModal}
        title={editFrameworkId ? 'Edit competency framework' : 'Create Competency Framework'}
        description="Define measurable behavioral competencies scored 1–5 alongside cycle KRAs."
      >
        <form onSubmit={fwForm.handleSubmit(handleSaveCompetencyFramework)} className="space-y-3">
          <FormField
            label="Framework Name *"
            htmlFor="fw-name-input"
            error={fwForm.formState.errors.name?.message}
          >
            <Input
              id="fw-name-input"
              {...fwForm.register('name')}
              placeholder="e.g., Engineering Leadership Rubric"
            />
          </FormField>
          <Grid cols="1-sm-2" gap="3">
            <FormField label="Role Scope" htmlFor="fw-role-field">
              <FormSelect
                id="fw-role-field"
                control={fwForm.control}
                name="role"
                data-testid="fw-role-select"
                options={[
                  { value: '', label: 'All Roles' },
                  { value: UserRole.Employee, label: 'Employee' },
                  { value: UserRole.Manager, label: 'Manager' },
                ]}
              />
            </FormField>
            <FormField label="Department Scope" htmlFor="fw-department-id-field">
              <FormSelect
                id="fw-department-id-field"
                control={fwForm.control}
                name="departmentId"
                data-testid="fw-department-id-select"
                options={[
                  { value: '', label: 'All Departments' },
                  ...departments.map((d) => ({ value: d.id, label: d.name })),
                ]}
              />
            </FormField>
          </Grid>
          <Flex className="gap-2" direction="col">
            <Flex align="center" justify="between">
              <span className="text-xs font-medium text-zinc-700">
                Competency Criteria * (4 to 6 items required, currently {fwFields.length})
              </span>
              {fwFields.length < 6 && (
                <Button type="button" onClick={handleAppendFrameworkCriterion} variant="link">
                  + Add Criterion
                </Button>
              )}
            </Flex>
            <Flex className="gap-2" direction="col">
              {fwFields.map((field, idx) => {
                const itemError = fwForm.formState.errors.items?.[idx];
                return (
                  <Flex
                    key={field.id}
                    className="gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3"
                    direction="col"
                  >
                    <Flex align="center" gap="2">
                      <Input
                        {...fwForm.register(`items.${idx}.name`)}
                        placeholder={`Criterion ${idx + 1} name *`}
                        size="sm"
                      />
                      {fwFields.length > 4 && (
                        <RemoveCriterionButton index={idx} onRemove={handleRemoveFrameworkCriterion} />
                      )}
                    </Flex>
                    <FieldError message={itemError?.name?.message} />
                    <Input
                      {...fwForm.register(`items.${idx}.behavioralAnchors`)}
                      placeholder="Behavioral anchors (1–5 scale)"
                      size="sm"
                    />
                    <FieldError message={itemError?.behavioralAnchors?.message} />
                  </Flex>
                );
              })}
            </Flex>
          </Flex>
          {unnamedCriteria.length > 0 && (
            <p className="text-xs text-muted-foreground">
              To save, name criterion {unnamedCriteria.join(', ')}.
            </p>
          )}
          {errorMsg && (
            <AlertBanner tone="error" className="p-2 text-xs">
              {errorMsg}
            </AlertBanner>
          )}
          <Flex direction="row" justify="end" gap="2" className="pt-2">
            <Button type="button" onClick={handleCloseFrameworkModal} variant="secondary">
              Cancel
            </Button>
            <Button type="submit" disabled={!fwForm.formState.isValid || saveFrameworkMutation.isPending}>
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
        description="The new person is also added to any active appraisal cycle."
      >
        <form onSubmit={addUserForm.handleSubmit(handleCreateOrganizationUser)} className="space-y-3">
          <Grid cols="1-sm-2" gap="3">
            <FormField
              label="Employee Code"
              htmlFor="add-user-employee-code-input"
              error={addUserForm.formState.errors.employeeCode?.message}
            >
              <Input
                id="add-user-employee-code-input"
                {...addUserForm.register('employeeCode')}
                placeholder="EMP-006"
              />
            </FormField>
            <FormField
              label="Full Name"
              htmlFor="add-user-full-name-input"
              error={addUserForm.formState.errors.fullName?.message}
            >
              <Input
                id="add-user-full-name-input"
                {...addUserForm.register('fullName')}
                placeholder="e.g., Rohan Verma"
              />
            </FormField>
          </Grid>

          <Grid cols="1-sm-2" gap="3">
            <FormField
              label="Work Email"
              htmlFor="add-user-email-input"
              error={addUserForm.formState.errors.email?.message}
            >
              <Input
                id="add-user-email-input"
                type="email"
                {...addUserForm.register('email')}
                placeholder="rohan@andortech.com"
              />
            </FormField>
            <FormField
              label="Designation"
              htmlFor="add-user-designation-input"
              error={addUserForm.formState.errors.designation?.message}
            >
              <Input
                id="add-user-designation-input"
                {...addUserForm.register('designation')}
                placeholder="QA Engineer"
              />
            </FormField>
          </Grid>

          <Grid cols="1-sm-3" gap="3">
            <FormField label="Role" htmlFor="add-user-role-field">
              <FormSelect
                id="add-user-role-field"
                control={addUserForm.control}
                name="role"
                data-testid="add-user-role-select"
                options={[
                  { value: UserRole.Employee, label: 'Employee' },
                  { value: UserRole.Manager, label: 'Manager' },
                  { value: UserRole.Admin, label: 'Admin' },
                ]}
              />
            </FormField>
            <FormField
              label="Department"
              htmlFor="add-user-department-id-field"
              error={addUserForm.formState.errors.departmentId?.message}
            >
              <FormSelect
                id="add-user-department-id-field"
                control={addUserForm.control}
                name="departmentId"
                data-testid="add-user-department-id-select"
                options={[...departments.map((d) => ({ value: d.id, label: d.name }))]}
              />
            </FormField>
            <Controller
              control={addUserForm.control}
              name="l1ManagerId"
              render={({ field, fieldState }) => (
                <ManagerSearch
                  id="add-user-l1-manager-id-field"
                  label={<>Reports To (Manager){watchedAddRole === UserRole.Employee ? ' *' : ''}</>}
                  value={field.value}
                  people={users}
                  onChange={field.onChange}
                  error={fieldState.error?.message}
                />
              )}
            />
          </Grid>

          <p className="text-[11px] text-zinc-500">
            {watchedAddRole === UserRole.Employee
              ? 'Required for employees.'
              : 'Optional: A Manager can report to another Manager (superior sees subtree only; peer managers stay isolated).'}
          </p>

          <FieldError message={errorMsg ?? undefined} />

          <Flex direction="row" justify="end" gap="2" className="pt-2">
            <Button type="button" onClick={handleCloseAddUserModal} variant="secondary">
              Cancel
            </Button>
            <Button type="submit" disabled={createUserMutation.isPending}>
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
            <FormField
              label="Full Name"
              htmlFor="edit-user-full-name-input"
              error={editUserForm.formState.errors.fullName?.message}
            >
              <Input id="edit-user-full-name-input" {...editUserForm.register('fullName')} />
            </FormField>
            <FormField
              label="Designation"
              htmlFor="edit-user-designation-input"
              error={editUserForm.formState.errors.designation?.message}
            >
              <Input id="edit-user-designation-input" {...editUserForm.register('designation')} />
            </FormField>
          </Grid>

          <Grid cols="1-sm-3" gap="3">
            <FormField label="Role" htmlFor="edit-user-role-field">
              <FormSelect
                id="edit-user-role-field"
                control={editUserForm.control}
                name="role"
                data-testid="edit-user-role-select"
                options={[
                  { value: UserRole.Employee, label: 'Employee' },
                  { value: UserRole.Manager, label: 'Manager' },
                  { value: UserRole.Admin, label: 'Admin' },
                ]}
              />
            </FormField>
            <FormField label="Department" htmlFor="edit-user-department-id-field">
              <FormSelect
                id="edit-user-department-id-field"
                control={editUserForm.control}
                name="departmentId"
                data-testid="edit-user-department-id-select"
                options={[...departments.map((d) => ({ value: d.id, label: d.name }))]}
              />
            </FormField>
            <Controller
              control={editUserForm.control}
              name="l1ManagerId"
              render={({ field, fieldState }) => (
                <ManagerSearch
                  id="edit-user-l1-manager-id-field"
                  label={<>Reports To (L1 Manager){watchedEditRole === UserRole.Employee ? ' *' : ''}</>}
                  value={field.value}
                  people={users}
                  onChange={field.onChange}
                  error={fieldState.error?.message}
                  excludeId={editTarget?.id}
                />
              )}
            />
          </Grid>

          <p className="text-[11px] text-zinc-500">
            {watchedEditRole === UserRole.Employee
              ? 'Required for employees.'
              : 'Optional for managers and admins.'}
          </p>

          <Label className="flex items-center gap-2">
            <Checkbox {...editUserForm.register('isActive')} />
            Active (can sign in)
          </Label>
          {!watchedIsActive && (
            <p className="text-xs text-red-700">
              This person will not be able to sign in, and is left out of new cycles.
            </p>
          )}

          <FieldError message={errorMsg ?? undefined} />

          <Flex direction="row" justify="end" gap="2" className="pt-2">
            <Button type="button" onClick={handleCloseEditUserModal} variant="secondary">
              Cancel
            </Button>
            <Button type="submit" disabled={updateUserMutation.isPending}>
              Save Changes
            </Button>
          </Flex>
        </form>
      </Modal>

      {/* Create Cycle Modal */}
      <Modal
        open={createCycleOpen}
        onClose={handleCloseCreateCycleModal}
        title={editCycleId ? 'Edit appraisal cycle' : 'Create Appraisal Cycle'}
        description={
          editCycleId
            ? 'Change the name, year or goal-setting dates.'
            : 'Creates a draft. Activating it later records who reports to whom for this cycle.'
        }
      >
        <form onSubmit={cycleForm.handleSubmit(handleCreateDraftAppraisalCycle)} className="space-y-3">
          <FormField
            label="Cycle Name"
            htmlFor="cycle-name-input"
            error={cycleForm.formState.errors.name?.message}
          >
            <Input
              id="cycle-name-input"
              {...cycleForm.register('name')}
              placeholder="e.g., FY 2026-27 Mid-Year Review"
            />
          </FormField>
          <Grid cols="1-sm-3" gap="3">
            <FormField
              label="Fiscal Year"
              htmlFor="cycle-fiscal-year-input"
              error={cycleForm.formState.errors.fiscalYear?.message}
            >
              <Input id="cycle-fiscal-year-input" {...cycleForm.register('fiscalYear')} />
            </FormField>
            <FormField
              label="Goal setting starts"
              htmlFor="cycle-goal-setting-start-input"
              error={cycleForm.formState.errors.goalSettingStart?.message}
            >
              <Input
                id="cycle-goal-setting-start-input"
                type="date"
                {...cycleForm.register('goalSettingStart')}
              />
            </FormField>
            <FormField
              label="Goal setting ends"
              htmlFor="cycle-goal-setting-end-input"
              error={cycleForm.formState.errors.goalSettingEnd?.message}
            >
              <Input
                id="cycle-goal-setting-end-input"
                type="date"
                {...cycleForm.register('goalSettingEnd')}
              />
            </FormField>
          </Grid>
          {!cycleName?.trim() && (
            <p className="text-xs text-muted-foreground">Enter a cycle name to continue.</p>
          )}
          <FieldError message={errorMsg ?? undefined} />
          <Flex direction="row" justify="end" gap="2" className="pt-2">
            <Button type="button" onClick={handleCloseCreateCycleModal} variant="secondary">
              Cancel
            </Button>
            <Button type="submit" disabled={!cycleForm.formState.isValid || createCycleMutation.isPending}>
              {editCycleId ? 'Save cycle' : 'Create Draft Cycle'}
            </Button>
          </Flex>
        </form>
      </Modal>

      {/* Unlock Goals Audit Modal */}
      <Modal
        open={Boolean(unlockTarget)}
        onClose={handleCloseUnlockGoalsModal}
        title={`Reopen goals for ${unlockTarget?.fullName ?? ''}`}
        description="The plan goes back to the employee to edit and submit again. Give a reason (at least 5 characters); it is recorded."
      >
        <form onSubmit={unlockForm.handleSubmit(handleUnlockEmployeeGoalPlan)} className="space-y-3">
          <Flex direction="col">
            <Textarea
              rows={3}
              {...unlockForm.register('reason')}
              placeholder="e.g., Role transition / Q2 OKR realignment approved by Director"
            />
            <FieldError message={unlockForm.formState.errors.reason?.message} />
          </Flex>
          <FieldError message={errorMsg ?? undefined} />
          <Flex direction="row" justify="end" gap="2">
            <Button type="button" onClick={handleCloseUnlockGoalsModal} variant="secondary">
              Cancel
            </Button>
            <Button type="submit" disabled={!unlockForm.formState.isValid || unlockMutation.isPending}>
              Reopen goals
            </Button>
          </Flex>
        </form>
      </Modal>

      {/* Approve Access Request Modal */}
      <Modal
        open={Boolean(approveTarget)}
        onClose={handleCloseApproveAccessModal}
        title={`Approve Access: ${approveTarget?.fullName ?? ''}`}
        description={`Assign employee details and reporting line for ${approveTarget?.email ?? ''}.`}
      >
        <form
          onSubmit={approveAccessForm.handleSubmit(handleSubmitApproveAccessRequest)}
          className="space-y-3"
        >
          <Grid cols="1-sm-2" gap="3">
            <FormField
              label="Employee Code"
              htmlFor="approve-access-employee-code-input"
              error={approveAccessForm.formState.errors.employeeCode?.message}
            >
              <Input
                id="approve-access-employee-code-input"
                {...approveAccessForm.register('employeeCode')}
              />
            </FormField>
            <FormField label="Assigned Role" htmlFor="approve-access-assigned-role-field">
              <FormSelect
                id="approve-access-assigned-role-field"
                control={approveAccessForm.control}
                name="assignedRole"
                data-testid="approve-access-assigned-role-select"
                options={[
                  { value: UserRole.Employee, label: 'Employee' },
                  { value: UserRole.Manager, label: 'Manager' },
                  { value: UserRole.Admin, label: 'Admin' },
                ]}
              />
            </FormField>
          </Grid>

          <Grid cols="1-sm-2" gap="3">
            <FormField
              label="Designation"
              htmlFor="approve-access-designation-input"
              error={approveAccessForm.formState.errors.designation?.message}
            >
              <Input id="approve-access-designation-input" {...approveAccessForm.register('designation')} />
            </FormField>
            <FormField
              label="Department"
              htmlFor="approve-access-department-id-field"
              error={approveAccessForm.formState.errors.departmentId?.message}
            >
              <FormSelect
                id="approve-access-department-id-field"
                control={approveAccessForm.control}
                name="departmentId"
                data-testid="approve-access-department-id-select"
                options={[...departments.map((d) => ({ value: d.id, label: d.name }))]}
              />
            </FormField>
          </Grid>

          <Controller
            control={approveAccessForm.control}
            name="l1ManagerId"
            render={({ field, fieldState }) => (
              <ManagerSearch
                id="approve-access-l1-manager-id-field"
                label={
                  <>
                    Reports To (L1 Manager){' '}
                    {watchedApproveRole === UserRole.Employee ? ' *' : ' (Optional for Top-Level)'}
                  </>
                }
                value={field.value}
                people={users}
                onChange={field.onChange}
                error={fieldState.error?.message}
              />
            )}
          />

          <FormField label="Decision Note (Optional)" htmlFor="approve-access-decision-note-input">
            <Input
              id="approve-access-decision-note-input"
              {...approveAccessForm.register('decisionNote')}
              placeholder="e.g., Added to Engineering team"
            />
          </FormField>

          <FieldError message={errorMsg ?? undefined} />

          <Flex direction="row" justify="end" gap="2" className="pt-2">
            <Button type="button" onClick={handleCloseApproveAccessModal} variant="secondary">
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!approveAccessForm.formState.isValid || approveAccessMutation.isPending}
              variant="success"
            >
              Approve &amp; Onboard User
            </Button>
          </Flex>
        </form>
      </Modal>

      {/* Deny Access Request Modal */}
      <Modal
        open={Boolean(denyTarget)}
        onClose={handleCloseDenyAccessModal}
        title={`Deny Access: ${denyTarget?.fullName ?? ''}`}
        description={`Provide an optional reason for denying ${denyTarget?.email ?? ''}.`}
      >
        <form onSubmit={denyAccessForm.handleSubmit(handleSubmitDenyAccessRequest)} className="space-y-3">
          <FormField label="Decision Note (Optional)" htmlFor="deny-access-decision-note-input">
            <Textarea
              id="deny-access-decision-note-input"
              rows={3}
              {...denyAccessForm.register('decisionNote')}
              placeholder="e.g., External contractor account not eligible for annual appraisal cycle"
            />
          </FormField>
          <FieldError message={errorMsg ?? undefined} />
          <Flex direction="row" justify="end" gap="2">
            <Button type="button" onClick={handleCloseDenyAccessModal} variant="secondary">
              Cancel
            </Button>
            <Button type="submit" disabled={denyAccessMutation.isPending}>
              Confirm Deny
            </Button>
          </Flex>
        </form>
      </Modal>
    </PageShell>
  );
}
