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

export type PickListKind = 'designations' | 'responsibilities';

/**
 * A dropdown fed by a shared list (designations or responsibilities). Admins and managers can pick
 * "Add new..." to put a new entry on the list for everyone.
 */
export function PickListField({
  kind,
  value,
  onChange,
  id,
  placeholder,
  ariaLabel,
  noneLabel,
}: {
  kind: PickListKind;
  value: string;
  onChange: (value: string) => void;
  id?: string;
  placeholder?: string;
  ariaLabel?: string;
  /** Shows an empty choice with this label, for optional fields. */
  noneLabel?: string;
}) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const list = useQuery({ queryKey: ['lookup', kind], queryFn: () => api.getLookup(kind) });

  const addMutation = useMutation({
    mutationFn: (name: string) => api.addLookup(kind, name),
    onSuccess: (names, name) => {
      queryClient.setQueryData(['lookup', kind], names);
      onChange(names.find((n) => n.toLowerCase() === name.toLowerCase()) ?? name);
      setAdding(false);
      setNewName('');
      setError(null);
    },
    onError: (err) => setError(getErrorMessage(err, 'Could not add this to the list.')),
  });

  const names = list.data ?? [];
  const known = value === '' || names.includes(value);
  const options = [
    ...(noneLabel ? [{ value: '', label: noneLabel }] : []),
    ...(known ? [] : [{ value, label: value }]),
    ...names.map((name) => ({ value: name, label: name })),
    { value: ADD_NEW, label: '+ Add new...' },
  ];

  const handleValueChange = (next: string) => {
    if (next === ADD_NEW) {
      setAdding(true);
      return;
    }
    setAdding(false);
    onChange(next);
  };

  const handleNameInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    setNewName(event.target.value);
  };

  const handleAddName = () => {
    const name = newName.trim();
    if (name) addMutation.mutate(name);
  };

  const handleCancelAdd = () => {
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
        onValueChange={handleValueChange}
        placeholder={placeholder}
        aria-label={ariaLabel}
      />
      {adding && (
        <Flex direction="row" gap="2" align="center">
          <Input
            value={newName}
            onChange={handleNameInput}
            placeholder="Type the new name"
            aria-label="New name"
            maxLength={80}
          />
          <Button
            type="button"
            size="sm"
            onClick={handleAddName}
            disabled={!newName.trim() || addMutation.isPending}
          >
            Add
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={handleCancelAdd}>
            Cancel
          </Button>
        </Flex>
      )}
      <FieldError message={error ?? undefined} />
    </Flex>
  );
}
