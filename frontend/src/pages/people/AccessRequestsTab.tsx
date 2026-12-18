import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { api } from '@/lib/api';
import { formatShortDate, getErrorMessage } from '@/lib/utils';
import { AccessRequestStatus, UserRole } from '@/types/enums';
import type { AccessRequestDto } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Toast } from '@/components/ui/Toast';
import {
  AlertBanner,
  Flex,
  FormField,
  Grid,
  Input,
  LoadingSkeleton,
  Modal,
  PickListField,
  ProjectField,
  Select,
  Textarea,
} from '@/components/ui';

const ROLE_OPTIONS = [
  { value: UserRole.Employee, label: 'Employee' },
  { value: UserRole.Manager, label: 'Manager' },
  { value: UserRole.Admin, label: 'Admin' },
];

function ReviewModal({
  request,
  mode,
  handleCloseReview,
}: {
  request: AccessRequestDto;
  mode: 'approve' | 'deny';
  handleCloseReview: () => void;
}) {
  const queryClient = useQueryClient();
  const approving = mode === 'approve';
  const usersQuery = useQuery({ queryKey: ['admin-users'], queryFn: api.getAdminUsers });
  const [role, setRole] = useState<UserRole>(request.requestedRole);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [managerId, setManagerId] = useState('');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const reviewMutation = useMutation({
    mutationFn: () =>
      api.reviewAccessRequest(request.id, {
        decision: approving ? 'Approved' : 'Denied',
        assignedRole: approving ? role : null,
        employeeCode: approving ? code.trim() : null,
        designation: approving ? title.trim() : null,
        departmentId: approving ? projectId : null,
        l1ManagerId: approving && managerId ? managerId : null,
        decisionNote: note.trim() || null,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      handleCloseReview();
    },
    onError: (err) => setProblem(getErrorMessage(err, 'Could not save this decision.')),
  });

  const managers = (usersQuery.data ?? []).filter(
    (u) => u.role !== UserRole.Employee && u.isActive !== false,
  );
  const managerOptions = [
    { value: '', label: 'No manager' },
    ...managers.map((m) => ({ value: m.id, label: m.fullName })),
  ];

  const handleProjectChange = (v: string) => setProjectId(v);
  const handleRoleChange = (v: string) => setRole(v as UserRole);
  const handleCodeInput = (e: React.ChangeEvent<HTMLInputElement>) => setCode(e.target.value);
  const handleTitleChange = (v: string) => setTitle(v);
  const handleManagerChange = (v: string) => setManagerId(v);
  const handleNoteInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => setNote(e.target.value);
  const handleSubmitAccessDecision = () => {
    if (
      approving &&
      (code.trim().length < 2 ||
        title.trim().length < 2 ||
        !projectId ||
        (role === UserRole.Employee && !managerId))
    ) {
      setProblem('Fill in the employee ID, job title, project or team and, for an employee, the manager.');
      return;
    }
    setProblem(null);
    reviewMutation.mutate();
  };

  return (
    <Modal
      open
      onClose={handleCloseReview}
      title={`${approving ? 'Approve' : 'Deny'} access for ${request.fullName}`}
      description={request.email}
    >
      <Flex direction="col" gap="3">
        {approving && (
          <Grid cols="1-sm-2" gap="3">
            <FormField label="User type" htmlFor="ar-role">
              <Select
                id="ar-role"
                options={ROLE_OPTIONS}
                value={role}
                onValueChange={handleRoleChange}
                aria-label="User type"
              />
            </FormField>
            <FormField label="Employee ID" htmlFor="ar-code">
              <Input id="ar-code" value={code} onChange={handleCodeInput} />
            </FormField>
            <FormField label="Job title" htmlFor="ar-title">
              <PickListField
                kind="designations"
                id="ar-title"
                value={title}
                onChange={handleTitleChange}
                placeholder="Choose job title"
              />
            </FormField>
            <FormField label="Project or team" htmlFor="ar-project">
              <ProjectField id="ar-project" value={projectId} onChange={handleProjectChange} />
            </FormField>
            <FormField label="Manager" htmlFor="ar-manager">
              <Select
                id="ar-manager"
                options={managerOptions}
                value={managerId}
                onValueChange={handleManagerChange}
                aria-label="Manager"
              />
            </FormField>
          </Grid>
        )}
        <FormField label="Note (optional)" htmlFor="ar-note">
          <Textarea id="ar-note" rows={2} value={note} onChange={handleNoteInput} />
        </FormField>
        {problem && <Toast tone="error">{problem}</Toast>}
        <Flex direction="row" justify="end" gap="2">
          <Button type="button" variant="secondary" onClick={handleCloseReview}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={approving ? 'success' : 'danger'}
            onClick={handleSubmitAccessDecision}
            disabled={reviewMutation.isPending}
          >
            {approving ? 'Approve' : 'Deny'}
          </Button>
        </Flex>
      </Flex>
    </Modal>
  );
}

function RequestRow({
  request,
  handleReview,
}: {
  request: AccessRequestDto;
  handleReview: (r: AccessRequestDto, m: 'approve' | 'deny') => void;
}) {
  const handleApprove = () => handleReview(request, 'approve');
  const handleDeny = () => handleReview(request, 'deny');
  return (
    <Card direction="col" className="p-4">
      <Flex direction="row" justify="between" align="start" wrap="wrap" gap="3">
        <Flex direction="col" gap="1">
          <span className="pp-name">{request.fullName}</span>
          <span className="pp-muted-xs">
            {request.email} · wants {request.requestedRole} access · {formatShortDate(request.submittedAtUtc)}
          </span>
          <span className="pp-muted-xs">Reason: {request.reason}</span>
        </Flex>
        <Flex direction="row" gap="2">
          <Button type="button" variant="success" size="sm" onClick={handleApprove}>
            <Check className="pp-icon-sm" /> Approve
          </Button>
          <Button type="button" variant="danger" size="sm" onClick={handleDeny}>
            <X className="pp-icon-sm" /> Deny
          </Button>
        </Flex>
      </Flex>
    </Card>
  );
}

export function AccessRequestsTab() {
  const requestsQuery = useQuery({
    queryKey: ['admin-access-requests'],
    queryFn: api.getAdminAccessRequests,
  });
  const [target, setTarget] = useState<{ request: AccessRequestDto; mode: 'approve' | 'deny' } | null>(null);
  const handleReview = (request: AccessRequestDto, mode: 'approve' | 'deny') => setTarget({ request, mode });
  const handleCloseReview = () => setTarget(null);

  if (requestsQuery.isLoading) return <LoadingSkeleton className="h-24" />;
  if (requestsQuery.isError) return <AlertBanner tone="error">Unable to load access requests.</AlertBanner>;
  const pending = (requestsQuery.data ?? []).filter((r) => r.status === AccessRequestStatus.Pending);

  return (
    <Flex direction="col" gap="3">
      {pending.length === 0 && <p className="pp-hint-sm">No one is waiting for access.</p>}
      {pending.map((r) => (
        <RequestRow key={r.id} request={r} handleReview={handleReview} />
      ))}
      {target && (
        <ReviewModal
          key={target.request.id}
          request={target.request}
          mode={target.mode}
          handleCloseReview={handleCloseReview}
        />
      )}
    </Flex>
  );
}
