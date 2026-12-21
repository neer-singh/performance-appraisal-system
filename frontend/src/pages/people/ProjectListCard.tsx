import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import type { DepartmentDto } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Input } from '@/components/ui/Form';
import { Toast } from '@/components/ui/Toast';
import {
  Flex,
  Section,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';

function ProjectRow({
  project,
  handleRemove,
}: {
  project: DepartmentDto;
  handleRemove: (id: string) => void;
}) {
  const handleConfirmRemove = () => handleRemove(project.id);
  return (
    <TableRow>
      <TableCell>{project.name}</TableCell>
      <TableCell>
        <ConfirmButton
          size="sm"
          variant="secondary"
          question={`Delete ${project.name}?`}
          detail="Only a project or team with nobody in it can be deleted."
          onConfirm={handleConfirmRemove}
        >
          Delete
        </ConfirmButton>
      </TableCell>
    </TableRow>
  );
}

/** The "Project or team" pick list. */
export function ProjectListCard() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const projects = useQuery({ queryKey: ['departments'], queryFn: api.getDepartments });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['departments'] });
  const add = useMutation({
    mutationFn: () => api.addDepartment(name.trim()),
    onSuccess: async () => {
      setName('');
      await refresh();
    },
  });
  const remove = useMutation({ mutationFn: (id: string) => api.deleteDepartment(id), onSuccess: refresh });
  const failed = add.error ?? remove.error;

  const handleChangeName = (event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value);
  const handleAdd = () => add.mutate();
  const handleRemove = (id: string) => remove.mutate(id);

  return (
    <Section title="Project or team list">
      <TableContainer className="max-h-80 overflow-y-auto">
        <Table aria-label="Project or team list" className="min-w-0">
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.data?.map((project) => (
              <ProjectRow key={project.id} project={project} handleRemove={handleRemove} />
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <span className="pp-field-label">New project or team</span>
      <Input
        value={name}
        onChange={handleChangeName}
        maxLength={120}
        placeholder="Name"
        aria-label="New project or team"
      />
      {failed && <Toast tone="error">{getErrorMessage(failed, 'That did not work.')}</Toast>}
      <Flex direction="row">
        <Button type="button" disabled={!name.trim() || add.isPending} onClick={handleAdd}>
          Add
        </Button>
      </Flex>
    </Section>
  );
}
