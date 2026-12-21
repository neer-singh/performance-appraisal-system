import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { formatShortDate, getErrorMessage } from '@/lib/utils';
import { CycleStatus } from '@/types/enums';
import type { DeletedRecordDto, TrashItemDto } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Input } from '@/components/ui/Form';
import { Select } from '@/components/ui/Select';
import { Toast } from '@/components/ui/Toast';
import {
  Flex,
  Grid,
  Section,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';

const KINDS = [
  { value: 'person', label: 'Person' },
  { value: 'cycle', label: 'Draft cycle' },
  { value: 'goal', label: 'Goal' },
  { value: 'review', label: 'Review' },
  { value: 'rating', label: 'Rating' },
  { value: 'feedback', label: 'Feedback' },
  { value: 'idp', label: 'Development plan' },
  { value: 'pay', label: 'Pay' },
  { value: 'pip', label: 'Improvement plan' },
];
/** People and cycles are kept by the organisation service, everything else by the appraisal service. */
const isOrgKind = (kind: string) => kind === 'person' || kind === 'cycle';
const MAX_MATCHES = 8;

type Deleted = DeletedRecordDto & { kind?: string };

function MatchButton({ item, handlePick }: { item: TrashItemDto; handlePick: (item: TrashItemDto) => void }) {
  const handlePickMatch = () => handlePick(item);
  return (
    <Button type="button" variant="ghost" size="sm" className="pp-person-option" onClick={handlePickMatch}>
      {item.label}
    </Button>
  );
}

function DeletedRow({
  record,
  disabled,
  handleRestore,
}: {
  record: Deleted;
  disabled: boolean;
  handleRestore: (record: Deleted) => void;
}) {
  const handleRestoreRow = () => handleRestore(record);
  return (
    <TableRow>
      <TableCell>{record.label}</TableCell>
      <TableCell>{record.by}</TableCell>
      <TableCell>{record.reason}</TableCell>
      <TableCell>{formatShortDate(record.deletedAtUtc)}</TableCell>
      <TableCell>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={handleRestoreRow}
          aria-label={`Restore ${record.label}`}
        >
          Restore
        </Button>
      </TableCell>
    </TableRow>
  );
}

/** Admin: delete a record with a reason, and bring it back. */
export function DeleteRestoreTab() {
  const { activeCycle, cycles, currentUser } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const [kind, setKind] = useState('goal');
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<TrashItemDto | null>(null);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const itemsQuery = useQuery({
    queryKey: ['trash-items', cycleId, kind],
    queryFn: () => api.getTrashItems(cycleId, kind),
    enabled: Boolean(cycleId) && !isOrgKind(kind),
  });
  const peopleQuery = useQuery({
    queryKey: ['admin-users'],
    queryFn: api.getAdminUsers,
    enabled: kind === 'person',
  });
  const orgDeletedQuery = useQuery({ queryKey: ['trash-org'], queryFn: api.getDeletedOrgRecords });
  const deletedQuery = useQuery({
    queryKey: ['trash', cycleId],
    queryFn: () => api.getDeletedRecords(cycleId),
    enabled: Boolean(cycleId),
  });

  const items: TrashItemDto[] =
    kind === 'person'
      ? (peopleQuery.data ?? [])
          .filter((p) => p.isActive !== false && p.id !== currentUser?.id)
          .map((p) => ({ id: p.id, label: `${p.fullName} · ${p.employeeCode}` }))
      : kind === 'cycle'
        ? cycles
            .filter((c) => c.status === CycleStatus.Draft)
            .map((c) => ({ id: c.id, label: c.name ?? c.fiscalYear }))
        : (itemsQuery.data ?? []);
  const needle = search.trim().toLowerCase();
  const matches = items.filter((x) => x.label.toLowerCase().includes(needle)).slice(0, MAX_MATCHES);
  const deleted: Deleted[] = [...(orgDeletedQuery.data ?? []), ...(deletedQuery.data ?? [])].sort((a, b) =>
    b.deletedAtUtc.localeCompare(a.deletedAtUtc),
  );

  const refresh = async (text: string) => {
    setMessage({ tone: 'success', text });
    setPicked(null);
    setSearch('');
    setReason('');
    await queryClient.invalidateQueries();
  };
  const fail = (err: unknown) =>
    setMessage({ tone: 'error', text: getErrorMessage(err, 'That did not work.') });

  const deleteMutation = useMutation<unknown, Error>({
    mutationFn: () => {
      const id = picked!.id;
      if (kind === 'cycle') return api.deleteCycle(id, reason.trim());
      if (kind === 'person') return api.deleteOrgRecord({ kind, itemId: id, reason: reason.trim() });
      return api.deleteRecord(cycleId, { kind, itemId: id, reason: reason.trim() });
    },
    onSuccess: () => refresh('Deleted. You can restore it below.'),
    onError: fail,
  });
  const restoreMutation = useMutation<unknown, Error, Deleted>({
    mutationFn: (record) =>
      record.kind ? api.restoreOrgRecord(record.kind, record.id) : api.restoreRecord(record.id),
    onSuccess: () => refresh('Restored.'),
    onError: fail,
  });

  const handleChangeKind = (next: string) => {
    setKind(next);
    setPicked(null);
    setSearch('');
    setMessage(null);
  };
  const handleSearch = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(event.target.value);
    setPicked(null);
  };
  const handlePick = (item: TrashItemDto) => {
    setPicked(item);
    setSearch(item.label);
  };
  const handleChangeReason = (event: React.ChangeEvent<HTMLInputElement>) => setReason(event.target.value);
  const handleDelete = () => deleteMutation.mutate();
  const handleRestore = (record: Deleted) => restoreMutation.mutate(record);

  return (
    <Section title="Admin: delete and restore">
      <Grid cols="1-sm-2" gap="4">
        <Flex direction="col" gap="1">
          <span className="pp-field-label">What to delete</span>
          <Select aria-label="What to delete" value={kind} onValueChange={handleChangeKind} options={KINDS} />
        </Flex>
        <Flex direction="col" gap="1">
          <span className="pp-field-label">Which one</span>
          <Input
            value={search}
            onChange={handleSearch}
            placeholder="Type to search..."
            aria-label="Which one"
          />
          {!picked && needle && (
            <Flex direction="col" gap="1">
              {matches.map((item) => (
                <MatchButton key={item.id} item={item} handlePick={handlePick} />
              ))}
              {matches.length === 0 && <p className="pp-hint-sm">Nothing matches.</p>}
            </Flex>
          )}
        </Flex>
      </Grid>
      <Flex direction="col" gap="1">
        <span className="pp-field-label">Reason</span>
        <Input
          value={reason}
          onChange={handleChangeReason}
          maxLength={500}
          placeholder="Every change is recorded with a reason"
          aria-label="Reason for deleting"
        />
      </Flex>
      {message && <Toast tone={message.tone}>{message.text}</Toast>}
      <Flex direction="row">
        <ConfirmButton
          question={`Delete ${picked?.label ?? 'this record'}?`}
          detail="It disappears from the app until you restore it."
          onConfirm={handleDelete}
          disabled={!picked || reason.trim().length < 5 || deleteMutation.isPending}
          variant="secondary"
        >
          Delete
        </ConfirmButton>
      </Flex>
      {deleted.length === 0 ? (
        <p className="pp-hint-sm">Nothing has been deleted.</p>
      ) : (
        <TableContainer>
          <Table aria-label="Deleted items">
            <TableHeader>
              <TableRow>
                <TableHead>Deleted item</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Deleted on</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {deleted.map((record) => (
                <DeletedRow
                  key={record.id}
                  record={record}
                  disabled={restoreMutation.isPending}
                  handleRestore={handleRestore}
                />
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Section>
  );
}
