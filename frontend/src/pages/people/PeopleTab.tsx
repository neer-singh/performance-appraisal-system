import { useAuth } from '@/context/AuthContext';
import { AdminOpenCard } from '@/pages/people/AdminOpenCard';
import { ProjectListCard } from '@/pages/people/ProjectListCard';
import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, FileUp, Pencil, UserPlus } from 'lucide-react';
import { api } from '@/lib/api';
import { ROLE_BADGE_CLASSES } from '@/lib/appraisalUtils';
import { formatShortDate } from '@/lib/utils';
import { UserRole } from '@/types/enums';
import type { EmployeeProfile } from '@/types/api';
import { Button } from '@/components/ui/Button';
import {
  AlertBanner,
  Flex,
  Grid,
  Input,
  LoadingSkeleton,
  Section,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import { PersonModal } from '@/pages/people/PersonModal';
import { ImportPeopleModal } from '@/pages/people/ImportPeopleModal';

const PAGE_SIZE = 25;

function InfoItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Flex direction="col" gap="1">
      <span className="pp-label-muted">{label}</span>
      <span className="pp-people-value">{children}</span>
    </Flex>
  );
}

function PersonRow({
  person,
  expanded,
  handleToggle,
  handleEdit,
}: {
  person: EmployeeProfile;
  expanded: boolean;
  handleToggle: (id: string) => void;
  handleEdit: (person: EmployeeProfile) => void;
}) {
  const handleToggleRow = () => handleToggle(person.id);
  const handleEditRow = () => handleEdit(person);
  const lines = (person.keyResponsibilities ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <>
      <TableRow>
        <TableCell>{person.employeeCode}</TableCell>
        <TableCell>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleToggleRow}
            aria-expanded={expanded}
            aria-label={`${expanded ? 'Hide' : 'Show'} details of ${person.fullName}`}
            className="pp-people-name"
          >
            {expanded ? <ChevronUp className="pp-icon-sm" /> : <ChevronDown className="pp-icon-sm" />}
            <span className="pp-name">{person.fullName}</span>
          </Button>
        </TableCell>
        <TableCell>{person.designation}</TableCell>
        <TableCell>{person.departmentName}</TableCell>
        <TableCell>{person.l1ManagerName ?? 'Top level'}</TableCell>
        <TableCell>
          <span className={`pp-role-pill ${ROLE_BADGE_CLASSES[person.role]}`}>{person.role}</span>
          {person.isActive === false && <span className="pp-admin-tag">Inactive</span>}
        </TableCell>
        <TableCell>
          <Button type="button" variant="secondary" size="sm" onClick={handleEditRow}>
            <Pencil className="pp-icon-sm" /> Edit
          </Button>
        </TableCell>
      </TableRow>
      {expanded && (
        <TableRow>
          <TableCell colSpan={7} className="pp-people-detail">
            <Grid cols="1-sm-3" gap="4">
              <InfoItem label="Date of joining">{formatShortDate(person.joinedAtUtc)}</InfoItem>
              <InfoItem label="Job title">{person.designation}</InfoItem>
              <InfoItem label="Project or team">{person.departmentName}</InfoItem>
              <InfoItem label="Manager">{person.l1ManagerName ?? 'Top level'}</InfoItem>
              <InfoItem label="Work email">{person.email}</InfoItem>
              <InfoItem label="Roles and responsibilities">{person.responsibility || '—'}</InfoItem>
            </Grid>
            <Flex direction="col" gap="1" className="pp-people-key">
              <span className="pp-label-muted">Key responsibilities</span>
              {lines.length === 0 ? (
                <span className="pp-muted-xs">Not filled in yet.</span>
              ) : (
                <ol className="pp-people-list">
                  {lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ol>
              )}
            </Flex>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

export function PeopleTab() {
  const usersQuery = useQuery({ queryKey: ['admin-users'], queryFn: api.getAdminUsers });
  const [filter, setFilter] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<EmployeeProfile | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const { currentUser } = useAuth();

  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);
  const managers = useMemo(
    () => users.filter((u) => u.role !== UserRole.Employee && u.isActive !== false),
    [users],
  );
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q
      ? users.filter((u) =>
          [u.fullName, u.employeeCode, u.email, u.designation, u.departmentName]
            .join(' ')
            .toLowerCase()
            .includes(q),
        )
      : users;
  }, [users, filter]);
  const counts = useMemo(
    () => ({
      admins: users.filter((u) => u.role === UserRole.Admin).length,
      managers: users.filter((u) => u.role === UserRole.Manager).length,
      employees: users.filter((u) => u.role === UserRole.Employee).length,
    }),
    [users],
  );

  const [newFormKey, setNewFormKey] = useState(0);
  const handleFilterInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFilter(event.target.value);
    setLimit(PAGE_SIZE);
  };
  const handleToggleRow = (id: string) => setExpandedId((current) => (current === id ? null : id));
  const handleAddPerson = () => {
    const field = document.getElementById('new-person-code');
    field?.scrollIntoView?.({ block: 'center' });
    field?.focus();
  };
  const handleResetNewPerson = () => setNewFormKey((key) => key + 1);
  const handleEditPerson = (person: EmployeeProfile) => {
    setEditing(person);
    setFormOpen(true);
  };
  const handleCloseForm = () => setFormOpen(false);
  const handleOpenImport = () => setImportOpen(true);
  const handleCloseImport = () => setImportOpen(false);
  const handleShowMore = () => setLimit((current) => current + PAGE_SIZE);

  if (usersQuery.isLoading) return <LoadingSkeleton className="h-48" />;
  if (usersQuery.isError)
    return <AlertBanner tone="error">Unable to load people. Try again in a moment.</AlertBanner>;

  return (
    <Flex direction="col" gap="4">
      <Section
        title="People"
        actions={
          <>
            <Button type="button" variant="secondary" onClick={handleOpenImport}>
              <FileUp className="pp-icon-sm" /> Import CSV
            </Button>
            <Button type="button" onClick={handleAddPerson}>
              <UserPlus className="pp-icon-sm" /> Add person
            </Button>
          </>
        }
      >
        <Flex direction="col" gap="1">
          <span className="pp-field-label">Search people</span>
          <Input
            aria-label="Search people"
            placeholder="Search by name, ID, email, job title or project"
            value={filter}
            onChange={handleFilterInput}
          />
          <span className="pp-muted-xs">
            {users.length} people · {counts.admins} admins · {counts.managers} managers · {counts.employees}{' '}
            employees
          </span>
        </Flex>

        <TableContainer>
          <Table aria-label="People">
            <TableHeader>
              <TableRow>
                <TableHead>Employee ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Job title</TableHead>
                <TableHead>Project or team</TableHead>
                <TableHead>Manager</TableHead>
                <TableHead>User type</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.slice(0, limit).map((person) => (
                <PersonRow
                  key={person.id}
                  person={person}
                  expanded={expandedId === person.id}
                  handleToggle={handleToggleRow}
                  handleEdit={handleEditPerson}
                />
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        {shown.length === 0 && <p className="pp-hint-sm">No one matches this search.</p>}
        {shown.length > limit && (
          <Flex justify="center">
            <Button type="button" variant="secondary" onClick={handleShowMore}>
              Show more ({shown.length - limit} left)
            </Button>
          </Flex>
        )}

        {formOpen && (
          <PersonModal
            key={editing?.id ?? 'new'}
            person={editing}
            managers={managers}
            handleClosePerson={handleCloseForm}
          />
        )}
        <ImportPeopleModal open={importOpen} onClose={handleCloseImport} />
      </Section>
      <PersonModal
        key={`new-${newFormKey}`}
        person={null}
        inline
        managers={managers}
        handleClosePerson={handleResetNewPerson}
      />
      <ProjectListCard />
      <AdminOpenCard people={users.filter((u) => u.isActive !== false && u.id !== currentUser?.id)} />
    </Flex>
  );
}
