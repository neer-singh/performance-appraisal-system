import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import type { CompetencyFrameworkDto } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Toast } from '@/components/ui/Toast';
import { AlertBanner, Flex, Input, LoadingSkeleton } from '@/components/ui';

const STANDARD_COMPETENCIES = [
  'Quality of Work',
  'Productivity',
  'Communication Skills',
  'Teamwork',
  'Problem Solving',
  'Initiative',
  'Time Management',
  'Adaptability',
  'Technical/Job Knowledge',
];

const MAX_COMPETENCIES = 12;

function CompetencyRow({
  index,
  name,
  handleRename,
  handleRemove,
}: {
  index: number;
  name: string;
  handleRename: (index: number, name: string) => void;
  handleRemove: (index: number) => void;
}) {
  const handleNameInput = (event: React.ChangeEvent<HTMLInputElement>) =>
    handleRename(index, event.target.value);
  const handleRemoveRow = () => handleRemove(index);
  return (
    <Flex direction="row" align="center" gap="2">
      <span className="pp-comp-number">{index + 1}.</span>
      <Input value={name} onChange={handleNameInput} aria-label={`Competency ${index + 1}`} maxLength={80} />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={handleRemoveRow}
        aria-label={`Remove competency ${index + 1}`}
      >
        <Trash2 className="pp-icon-sm" />
      </Button>
    </Flex>
  );
}

function CompetencyEditor({ framework }: { framework: CompetencyFrameworkDto | null }) {
  const queryClient = useQueryClient();
  const [names, setNames] = useState<string[]>(
    () => framework?.items.map((i) => i.name) ?? [...STANDARD_COMPETENCIES],
  );
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const saveMutation = useMutation({
    mutationFn: () => {
      const clean = names.map((n) => n.trim());
      const old = new Map((framework?.items ?? []).map((i) => [i.name, i]));
      const payload = {
        name: framework?.name ?? 'Core competencies',
        role: null,
        departmentId: null,
        isActive: true,
        items: clean.map((name, i) => ({
          name,
          description: old.get(name)?.description ?? name,
          behavioralAnchors:
            old.get(name)?.behavioralAnchors ?? '1: Needs improvement; 3: Meets expectations; 5: Excellent.',
          sortOrder: i + 1,
        })),
      };
      return framework
        ? api.updateCompetencyFramework(framework.id, payload)
        : api.saveCompetencyFramework(payload);
    },
    onSuccess: async () => {
      setSaved(true);
      setProblem(null);
      await queryClient.invalidateQueries({ queryKey: ['competency-frameworks-admin'] });
      await queryClient.invalidateQueries({ queryKey: ['competency-frameworks'] });
    },
    onError: (err) => {
      setSaved(false);
      setProblem(getErrorMessage(err, 'Could not save the competencies.'));
    },
  });

  const handleRename = (index: number, name: string) => {
    setSaved(false);
    setNames((current) => current.map((n, i) => (i === index ? name : n)));
  };
  const handleRemove = (index: number) => {
    setSaved(false);
    setNames((current) => current.filter((_, i) => i !== index));
  };
  const handleAddCompetency = () => {
    setSaved(false);
    setNames((current) => [...current, '']);
  };
  const handleUseStandard = () => {
    setSaved(false);
    setNames([...STANDARD_COMPETENCIES]);
  };
  const handleSaveCompetencies = () => {
    const clean = names.map((n) => n.trim());
    if (clean.length === 0 || clean.some((n) => !n)) {
      setProblem('Give every competency a name, or remove the empty ones.');
      return;
    }
    if (new Set(clean.map((n) => n.toLowerCase())).size !== clean.length) {
      setProblem('Each competency name must be different.');
      return;
    }
    setProblem(null);
    saveMutation.mutate();
  };

  return (
    <Card direction="col" className="p-4">
      <Flex direction="col" gap="3">
        <p className="pp-muted-xs">
          Everyone is rated on these from 1 to 5, along with their goals. Reviews already finished keep the
          list they were rated on. A new list applies to reviews not yet rated.
        </p>
        {names.map((name, index) => (
          <CompetencyRow
            key={index}
            index={index}
            name={name}
            handleRename={handleRename}
            handleRemove={handleRemove}
          />
        ))}
        <Flex direction="row" gap="2" wrap="wrap">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleAddCompetency}
            disabled={names.length >= MAX_COMPETENCIES}
          >
            <Plus className="pp-icon-sm" /> Add competency
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={handleUseStandard}>
            Use the 9 standard competencies
          </Button>
        </Flex>
        {problem && <Toast tone="error">{problem}</Toast>}
        {saved && <Toast tone="success">Competencies saved.</Toast>}
        <Flex justify="end">
          <Button type="button" onClick={handleSaveCompetencies} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Saving...' : 'Save competencies'}
          </Button>
        </Flex>
      </Flex>
    </Card>
  );
}

/** The competencies every person is rated on, alongside their goals. */
export function CompetenciesTab() {
  const query = useQuery({
    queryKey: ['competency-frameworks-admin'],
    queryFn: () => api.getCompetencyFrameworks(),
  });
  if (query.isLoading) return <LoadingSkeleton className="h-32" />;
  if (query.isError) return <AlertBanner tone="error">Unable to load competencies.</AlertBanner>;
  const framework = (query.data ?? []).find((f) => f.isActive) ?? null;
  return <CompetencyEditor key={framework?.id ?? 'none'} framework={framework} />;
}
