import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { FieldError } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Form';
import { Flex } from '@/components/ui/Layout';
import { Select } from '@/components/ui/Select';

const ADD_NEW = '__add_new__';

/** Picks the project or team a person works on. Admins can add a new one from the same field. */
export function ProjectField({
  value,
  onChange,
  id,
}: {
  value: string;
  onChange: (departmentId: string) => void;
  id?: string;
}) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['departments'], queryFn: api.getDepartments });

  const addMutation = useMutation({
    mutationFn: (name: string) => api.addDepartment(name),
    onSuccess: async (dept) => {
      await queryClient.invalidateQueries({ queryKey: ['departments'] });
      onChange(dept.id);
      setAdding(false);
      setNewName('');
      setError(null);
    },
    onError: (err) => setError(getErrorMessage(err, 'Could not add this project or team.')),
  });

  const options = [
    ...(list.data ?? []).map((d) => ({ value: d.id, label: d.name })),
    { value: ADD_NEW, label: '+ Add new project or team...' },
  ];

  const handleSelectProject = (next: string) => {
    if (next === ADD_NEW) {
      setAdding(true);
      return;
    }
    setAdding(false);
    onChange(next);
  };
  const handleProjectNameInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    setNewName(event.target.value);
  };
  const handleAddProject = () => {
    const name = newName.trim();
    if (name) addMutation.mutate(name);
  };
  const handleCancelAddProject = () => {
    setAdding(false);
    setNewName('');
    setError(null);
  };

  return (
    <Flex direction="col" gap="2">
      <Select
        id={id}
        options={options}
        value={value}
        onValueChange={handleSelectProject}
        placeholder="Choose project or team"
        aria-label="Project or team"
      />
      {adding && (
        <Flex direction="row" gap="2" align="center">
          <Input
            value={newName}
            onChange={handleProjectNameInput}
            placeholder="Project or team name"
            aria-label="New project or team name"
            maxLength={120}
          />
          <Button
            type="button"
            size="sm"
            onClick={handleAddProject}
            disabled={!newName.trim() || addMutation.isPending}
          >
            Add
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={handleCancelAddProject}>
            Cancel
          </Button>
        </Flex>
      )}
      <FieldError message={error ?? undefined} />
    </Flex>
  );
}
