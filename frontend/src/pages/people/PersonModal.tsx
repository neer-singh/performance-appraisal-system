import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { UserRole } from '@/types/enums';
import type { EmployeeProfile } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Toast } from '@/components/ui/Toast';
import {
  CheckboxField,
  Flex,
  FormField,
  Grid,
  Input,
  PickListField,
  ProjectField,
  Select,
  Textarea,
} from '@/components/ui';

import { FormShell } from '@/pages/people/FormShell';

type PersonValues = {
  employeeCode: string;
  fullName: string;
  email: string;
  jobTitle: string;
  departmentId: string;
  managerId: string;
  joinedOn: string;
  responsibility: string;
  userType: UserRole;
  keyResponsibilities: string;
  isActive: boolean;
};

const USER_TYPES = [
  { value: UserRole.Employee, label: 'Employee' },
  { value: UserRole.Manager, label: 'Manager' },
  { value: UserRole.Admin, label: 'Admin' },
];

const toValues = (person: EmployeeProfile | null): PersonValues => ({
  employeeCode: person?.employeeCode ?? '',
  fullName: person?.fullName ?? '',
  email: person?.email ?? '',
  jobTitle: person?.designation ?? '',
  departmentId: person?.departmentId ?? '',
  managerId: person?.l1ManagerId ?? '',
  joinedOn: person?.joinedAtUtc ? person.joinedAtUtc.slice(0, 10) : '',
  responsibility: person?.responsibility ?? '',
  userType: person?.role ?? UserRole.Employee,
  keyResponsibilities: person?.keyResponsibilities ?? '',
  isActive: person?.isActive ?? true,
});

function validate(values: PersonValues, isNew: boolean): string | null {
  if (isNew && values.employeeCode.trim().length < 2) return 'Enter the employee ID.';
  if (values.fullName.trim().length < 2) return 'Enter the full name.';
  if (isNew && !/^\S+@\S+\.\S+$/.test(values.email.trim())) return 'Enter a valid work email.';
  if (values.jobTitle.trim().length < 2) return 'Choose the job title.';
  if (!values.departmentId) return 'Choose the project or team.';
  if (values.userType === UserRole.Employee && !values.managerId) return 'Choose this employee’s manager.';
  return null;
}

/** Add or edit one person. Every field matches a line of the review form. */
export function PersonModal({
  person,
  inline = false,
  managers,
  handleClosePerson,
}: {
  person: EmployeeProfile | null;
  inline?: boolean;
  managers: EmployeeProfile[];
  handleClosePerson: () => void;
}) {
  const isNew = person === null;
  // The form on the page and the edit dialog can be open together, so their field ids differ.
  const prefix = inline ? 'new-' : '';
  const queryClient = useQueryClient();
  const [values, setValues] = useState<PersonValues>(() => toValues(person));
  const [problem, setProblem] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: () => {
      const common = {
        fullName: values.fullName.trim(),
        designation: values.jobTitle.trim(),
        departmentId: values.departmentId,
        l1ManagerId: values.managerId || null,
        role: values.userType,
        responsibility: values.responsibility,
        joinedOn: values.joinedOn || undefined,
        keyResponsibilities: values.keyResponsibilities.trim(),
      };
      return person
        ? api.updateUser(person.id, { ...common, isActive: values.isActive })
        : api.createUser({ ...common, employeeCode: values.employeeCode.trim(), email: values.email.trim() });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      handleClosePerson();
    },
    onError: (err) => setProblem(getErrorMessage(err, 'Could not save this person.')),
  });

  const set = <K extends keyof PersonValues>(key: K, value: PersonValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
  };
  const handleEmployeeCodeInput = (event: React.ChangeEvent<HTMLInputElement>) =>
    set('employeeCode', event.target.value);
  const handleFullNameInput = (event: React.ChangeEvent<HTMLInputElement>) =>
    set('fullName', event.target.value);
  const handleEmailInput = (event: React.ChangeEvent<HTMLInputElement>) => set('email', event.target.value);
  const handleJobTitleChange = (value: string) => set('jobTitle', value);
  const handleProjectChange = (value: string) => set('departmentId', value);
  const handleManagerChange = (value: string) => set('managerId', value);
  const handleJoinedInput = (event: React.ChangeEvent<HTMLInputElement>) =>
    set('joinedOn', event.target.value);
  const handleResponsibilityChange = (value: string) => set('responsibility', value);
  const handleUserTypeChange = (value: string) => set('userType', value as UserRole);
  const handleKeyResponsibilitiesInput = (event: React.ChangeEvent<HTMLTextAreaElement>) =>
    set('keyResponsibilities', event.target.value);
  const handleActiveChange = (event: React.ChangeEvent<HTMLInputElement>) =>
    set('isActive', event.target.checked);

  const handleSavePerson = () => {
    const message = validate(values, isNew);
    setProblem(message);
    if (!message) saveMutation.mutate();
  };

  const managerOptions = [
    { value: '', label: 'No manager (top level)' },
    ...managers
      .filter((m) => m.id !== person?.id)
      .map((m) => ({ value: m.id, label: `${m.fullName} (${m.employeeCode})` })),
  ];

  return (
    <FormShell
      inline={inline}
      id="add-person"
      handleCloseShell={handleClosePerson}
      title={isNew ? 'Add a person' : `Edit ${person.fullName}`}
      description="These details fill the employee information on the review form."
      maxWidthClass="max-w-2xl"
    >
      <Flex direction="col" gap="4">
        <Grid cols="1-sm-2" gap="4">
          <FormField label="Employee ID" htmlFor={`${prefix}person-code`}>
            <Input
              id={`${prefix}person-code`}
              value={values.employeeCode}
              onChange={handleEmployeeCodeInput}
              disabled={!isNew}
            />
          </FormField>
          <FormField label="Full name" htmlFor={`${prefix}person-name`}>
            <Input id={`${prefix}person-name`} value={values.fullName} onChange={handleFullNameInput} />
          </FormField>
          <FormField label="Work email" htmlFor={`${prefix}person-email`}>
            <Input
              id={`${prefix}person-email`}
              type="email"
              value={values.email}
              onChange={handleEmailInput}
              disabled={!isNew}
            />
          </FormField>
          <FormField label="Job title" htmlFor={`${prefix}person-title`}>
            <PickListField
              kind="designations"
              id={`${prefix}person-title`}
              value={values.jobTitle}
              onChange={handleJobTitleChange}
              placeholder="Choose job title"
            />
          </FormField>
          <FormField label="Project or team" htmlFor={`${prefix}person-project`}>
            <ProjectField
              id={`${prefix}person-project`}
              value={values.departmentId}
              onChange={handleProjectChange}
            />
          </FormField>
          <FormField label="Manager" htmlFor={`${prefix}person-manager`}>
            <Select
              id={`${prefix}person-manager`}
              options={managerOptions}
              value={values.managerId}
              onValueChange={handleManagerChange}
              aria-label="Manager"
            />
          </FormField>
          <FormField label="Date of joining" htmlFor={`${prefix}person-joined`}>
            <Input
              id={`${prefix}person-joined`}
              type="date"
              value={values.joinedOn}
              onChange={handleJoinedInput}
            />
          </FormField>
          <FormField label="User type" htmlFor={`${prefix}person-type`}>
            <Select
              id={`${prefix}person-type`}
              options={USER_TYPES}
              value={values.userType}
              onValueChange={handleUserTypeChange}
              aria-label="User type"
            />
          </FormField>
        </Grid>
        <FormField label="Roles and responsibilities" htmlFor={`${prefix}person-role-resp`}>
          <PickListField
            kind="responsibilities"
            id={`${prefix}person-role-resp`}
            value={values.responsibility}
            onChange={handleResponsibilityChange}
            placeholder="Choose (optional)"
            noneLabel="None"
          />
        </FormField>
        <FormField
          label="Key responsibilities"
          htmlFor={`${prefix}person-key`}
          hint="One per line, in the person’s own words."
        >
          <Textarea
            id={`${prefix}person-key`}
            rows={4}
            maxLength={2000}
            value={values.keyResponsibilities}
            onChange={handleKeyResponsibilitiesInput}
          />
        </FormField>
        {!isNew && (
          <CheckboxField
            label="This person is active"
            checked={values.isActive}
            onChange={handleActiveChange}
          />
        )}
        {problem && <Toast tone="error">{problem}</Toast>}
        <Flex direction="row" justify="end" gap="2">
          <Button type="button" variant="secondary" onClick={handleClosePerson}>
            {inline ? 'Clear' : 'Cancel'}
          </Button>
          <Button type="button" onClick={handleSavePerson} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Saving...' : isNew ? 'Save person' : 'Save changes'}
          </Button>
        </Flex>
      </Flex>
    </FormShell>
  );
}
