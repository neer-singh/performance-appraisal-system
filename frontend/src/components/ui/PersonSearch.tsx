import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '@/lib/api';
import type { DirectoryEntry } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Form';
import { Flex } from '@/components/ui/Layout';

interface PersonSearchProps {
  id: string;
  label: React.ReactNode;
  selected: DirectoryEntry[];
  onChange: (next: DirectoryEntry[]) => void;
  /** Allow several people; otherwise a new pick replaces the old one. */
  multiple?: boolean;
  /** Limit results to the signed-in user's direct and skip-level reports (Admin: everyone). */
  reportsOnly?: boolean;
  excludeIds?: string[];
  /** Limit results to people who can be someone's manager. */
  managersOnly?: boolean;
  /** Shown only while the user is not typing a search. */
  error?: string;
}

function ResultRow({ person, onPick }: { person: DirectoryEntry; onPick: (p: DirectoryEntry) => void }) {
  const handlePick = () => onPick(person);
  return (
    <Button
      variant="ghost"
      className="h-auto w-full shrink-0 flex-col items-start gap-0 text-left whitespace-normal"
      onClick={handlePick}
    >
      <span className="text-foreground">{person.fullName}</span>
      <span className="text-[11px] font-normal">
        {person.designation} · {person.departmentName}
      </span>
    </Button>
  );
}

function SelectedChip({
  person,
  onRemove,
}: {
  person: DirectoryEntry;
  onRemove: (p: DirectoryEntry) => void;
}) {
  const handleRemove = () => onRemove(person);
  return (
    <Button variant="secondary" size="sm" onClick={handleRemove} aria-label={`Remove ${person.fullName}`}>
      {person.fullName} <X className="h-3.5 w-3.5" />
    </Button>
  );
}

/** Search-as-you-type people picker backed by the directory endpoint (never a full list). */
export function PersonSearch({
  id,
  label,
  selected,
  onChange,
  multiple = false,
  reportsOnly = false,
  excludeIds = [],
  managersOnly = false,
  error,
}: PersonSearchProps) {
  const [term, setTerm] = useState('');
  const query = term.trim();
  const results = useQuery({
    queryKey: ['directory', query, reportsOnly, managersOnly],
    queryFn: () =>
      managersOnly ? api.getDirectory(query, reportsOnly, true) : api.getDirectory(query, reportsOnly),
    enabled: query.length > 0,
  });
  const taken = new Set([...excludeIds, ...selected.map((p) => p.id)]);
  const matches = (results.data ?? []).filter((p) => !taken.has(p.id));

  const handleTermChange = (event: React.ChangeEvent<HTMLInputElement>) => setTerm(event.target.value);
  const handlePick = (person: DirectoryEntry) => {
    onChange(multiple ? [...selected, person] : [person]);
    setTerm('');
  };
  const handleRemove = (person: DirectoryEntry) => onChange(selected.filter((p) => p.id !== person.id));

  return (
    <Flex direction="col" gap="2">
      <Label htmlFor={id}>{label}</Label>
      {selected.length > 0 && (
        <Flex direction="row" wrap="wrap" gap="2">
          {selected.map((person) => (
            <SelectedChip key={person.id} person={person} onRemove={handleRemove} />
          ))}
        </Flex>
      )}
      {(multiple || selected.length === 0) && (
        <Input
          id={id}
          value={term}
          onChange={handleTermChange}
          placeholder="Type a name to search"
          autoComplete="off"
        />
      )}
      {!query && error && <p className="text-xs text-red-700">{error}</p>}
      {query && (
        <Flex
          direction="col"
          className="max-h-56 overflow-x-hidden overflow-y-auto rounded-xl border border-border p-1"
        >
          {matches.map((person) => (
            <ResultRow key={person.id} person={person} onPick={handlePick} />
          ))}
          {results.isFetched && matches.length === 0 && (
            <p className="px-3 py-2 text-xs text-muted-foreground">No one matches that name.</p>
          )}
          {results.isError && <p className="px-3 py-2 text-xs text-red-700">Search failed. Try again.</p>}
        </Flex>
      )}
    </Flex>
  );
}
