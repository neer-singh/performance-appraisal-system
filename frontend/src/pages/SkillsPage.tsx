import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { Toast } from '@/components/ui/Toast';
import { StarRating } from '@/components/ui/StarRating';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import {
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Flex,
  Input,
  LoadingSkeleton,
  PageHeader,
  PageShell,
} from '@/components/ui';
import type { SkillDto } from '@/types/api';

interface SkillRow {
  key: number;
  skillName: string;
  years: string;
  rating: string;
}

let nextKey = 1;
const blankRow = (): SkillRow => ({ key: nextKey++, skillName: '', years: '', rating: '3' });
const toRows = (skills: SkillDto[]): SkillRow[] =>
  skills.map((s) => ({
    key: nextKey++,
    skillName: s.skillName,
    years: String(s.years),
    rating: String(s.rating),
  }));

function SkillEditorRow({
  row,
  index,
  onChange,
  onRemove,
}: {
  row: SkillRow;
  index: number;
  onChange: (key: number, patch: Partial<SkillRow>) => void;
  onRemove: (key: number) => void;
}) {
  const handleNameInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    onChange(row.key, { skillName: event.target.value });
  };
  const handleYearsInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    onChange(row.key, { years: event.target.value });
  };
  const handlePickSkillRating = (value: number) => {
    onChange(row.key, { rating: String(value) });
  };
  const handleRemoveRow = () => {
    onRemove(row.key);
  };

  return (
    <Flex direction="row" wrap="wrap" align="center" gap="2" className="pp-skill-row">
      <Input
        value={row.skillName}
        onChange={handleNameInput}
        placeholder="Skill (e.g., React, SQL, Testing)"
        aria-label={`Skill ${index + 1} name`}
        maxLength={60}
        className="pp-skill-name"
      />
      <Input
        value={row.years}
        onChange={handleYearsInput}
        type="number"
        min={0}
        max={50}
        step="0.5"
        inputMode="decimal"
        placeholder="Years used"
        aria-label={`Skill ${index + 1} years`}
        className="pp-skill-years"
      />
      <StarRating
        value={Number(row.rating)}
        label={row.skillName.trim() || `skill ${index + 1}`}
        handlePickStar={handlePickSkillRating}
      />
      <ConfirmButton
        question="Remove this skill?"
        detail="It is removed when you press Save skills."
        onConfirm={handleRemoveRow}
        aria-label={`Remove skill ${index + 1}`}
        variant="danger-ghost"
        size="icon"
      >
        <Trash2 className="pp-icon-sm" />
      </ConfirmButton>
    </Flex>
  );
}

function SkillsEditor({ skills }: { skills: SkillDto[] }) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<SkillRow[]>(() => (skills.length ? toRows(skills) : [blankRow()]));
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saveMutation = useMutation({
    onMutate: () => {
      setError(null);
      setNotice(null);
    },
    mutationFn: (list: SkillRow[]) =>
      api.saveMySkills(
        list.map((r) => ({
          skillName: r.skillName.trim(),
          years: Number(r.years),
          rating: Number(r.rating),
        })),
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData(['my-skills'], saved);
      setNotice('Skills saved.');
    },
    onError: (err) => setError(`Skills not saved. ${getErrorMessage(err, 'Please try again.')}`),
  });

  const filled = rows.filter((r) => r.skillName.trim() || r.years.trim());
  const names = filled.map((r) => r.skillName.trim().toLowerCase());
  const problem = filled.some((r) => !r.skillName.trim())
    ? 'Give every row a skill name.'
    : filled.some(
          (r) =>
            !Number.isFinite(Number(r.years)) ||
            r.years.trim() === '' ||
            Number(r.years) < 0 ||
            Number(r.years) > 50,
        )
      ? 'Years must be a number from 0 to 50.'
      : new Set(names).size !== names.length
        ? 'Each skill can be listed only once.'
        : null;

  const handleChangeRow = (key: number, patch: Partial<SkillRow>) => {
    setNotice(null);
    setRows((current) => current.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  const handleRemoveRow = (key: number) => {
    setNotice(null);
    setRows((current) => current.filter((r) => r.key !== key));
  };
  const handleAddRow = () => {
    setRows((current) => [...current, blankRow()]);
  };
  const handleSaveSkills = () => {
    saveMutation.mutate(filled);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your skills</CardTitle>
        <CardDescription>
          List each skill, how many years you have used it, and rate yourself from 1 (just started) to 5
          (expert).
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-3">
        {rows.map((row, index) => (
          <SkillEditorRow
            key={row.key}
            row={row}
            index={index}
            onChange={handleChangeRow}
            onRemove={handleRemoveRow}
          />
        ))}
        {problem && <p className="pp-hint-xs">{problem}</p>}
        {notice && <Toast tone="success">{notice}</Toast>}
        {error && <Toast tone="error">{error}</Toast>}
        <Flex direction="row" gap="2">
          <Button type="button" variant="secondary" onClick={handleAddRow}>
            <Plus className="pp-icon-sm" /> Add skill
          </Button>
          <Button
            type="button"
            onClick={handleSaveSkills}
            disabled={Boolean(problem) || saveMutation.isPending}
          >
            <Save className="pp-icon-sm" /> {saveMutation.isPending ? 'Saving...' : 'Save skills'}
          </Button>
        </Flex>
      </CardContent>
    </Card>
  );
}

export function SkillsPage() {
  const query = useQuery({ queryKey: ['my-skills'], queryFn: () => api.getMySkills() });

  return (
    <PageShell data-testid="skills-page">
      <PageHeader title="My Skills" subtitle="Tell your manager what you are good at." />
      {query.isLoading && <LoadingSkeleton className="h-48" />}
      {query.isError && (
        <AlertBanner tone="error">{getErrorMessage(query.error, 'Unable to load your skills.')}</AlertBanner>
      )}
      {query.data && <SkillsEditor skills={query.data} />}
    </PageShell>
  );
}
