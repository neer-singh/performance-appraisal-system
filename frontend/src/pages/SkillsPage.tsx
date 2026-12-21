import { StarRating, Stars } from '@/components/ui/StarRating';
import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { Toast } from '@/components/ui/Toast';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import {
  AlertBanner,
  Button,
  Flex,
  Grid,
  Input,
  LoadingSkeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import type { SkillDto } from '@/types/api';

const RATINGS = ['Just started', 'Basic', 'Good', 'Very good', 'Expert'];

function RemoveSkillButton({ name, onRemove }: { name: string; onRemove: (name: string) => void }) {
  const handleRemoveSkill = () => {
    onRemove(name);
  };

  return (
    <ConfirmButton
      question={`Remove ${name}?`}
      detail="It is removed from your skills."
      onConfirm={handleRemoveSkill}
      aria-label={`Remove ${name}`}
      variant="secondary"
      size="sm"
    >
      Remove
    </ConfirmButton>
  );
}

function SkillsEditor({ skills }: { skills: SkillDto[] }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [years, setYears] = useState('');
  const [rating, setRating] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saveMutation = useMutation({
    onMutate: () => {
      setError(null);
      setNotice(null);
    },
    mutationFn: (list: SkillDto[]) =>
      api.saveMySkills(list.map((s) => ({ skillName: s.skillName, years: s.years, rating: s.rating }))),
    onSuccess: (saved) => {
      queryClient.setQueryData(['my-skills'], saved);
      setNotice('Skills saved.');
    },
    onError: (err) => setError(`Skills not saved. ${getErrorMessage(err, 'Please try again.')}`),
  });

  const yearsValid = years.trim() !== '' && Number(years) >= 0 && Number(years) <= 50;
  const canAdd = Boolean(name.trim() && rating && yearsValid) && !saveMutation.isPending;
  const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

  const handleNameInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    setName(event.target.value);
  };
  const handleYearsInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    setYears(event.target.value);
  };
  const handleRatingPick = (value: number) => {
    setRating(String(value));
  };
  // A skill that is already listed is updated rather than listed twice.
  const handleAddSkill = () => {
    const added = { skillName: name.trim(), years: Number(years), rating: Number(rating) };
    const others = skills.filter((s) => !sameName(s.skillName, added.skillName));
    saveMutation.mutate([...others, added], {
      onSuccess: () => {
        setName('');
        setYears('');
        setRating('');
      },
    });
  };
  const handleRemoveSkill = (skillName: string) => {
    saveMutation.mutate(skills.filter((s) => s.skillName !== skillName));
  };

  return (
    <>
      {notice && <Toast tone="success">{notice}</Toast>}
      {error && <Toast tone="error">{error}</Toast>}

      <Flex direction="col" gap="4" className="pp-print-hide">
        <p className="pp-hint-xs">Adding a skill you already listed updates it.</p>
        <Grid cols="1-md-3" gap="4">
          <Flex direction="col" gap="1">
            <span className="pp-field-label">Skill</span>
            <Input
              value={name}
              onChange={handleNameInput}
              placeholder="Skill (e.g., React, SQL, Testing)"
              aria-label="Skill name"
              maxLength={60}
            />
          </Flex>
          <Flex direction="col" gap="1">
            <span className="pp-field-label">Years used</span>
            <Input
              value={years}
              onChange={handleYearsInput}
              type="number"
              min={0}
              max={50}
              step="0.5"
              inputMode="decimal"
              placeholder="0"
              aria-label="Years used"
            />
          </Flex>
          <Flex direction="col" gap="1">
            <span className="pp-field-label">Rating</span>
            <StarRating
              value={Number(rating) || 0}
              label="this skill"
              names={RATINGS}
              handlePickStar={handleRatingPick}
            />
          </Flex>
        </Grid>
        {years.trim() !== '' && !yearsValid && (
          <p className="pp-hint-xs">Years must be a number from 0 to 50.</p>
        )}
        <Flex direction="row">
          <Button type="button" onClick={handleAddSkill} disabled={!canAdd}>
            {saveMutation.isPending ? 'Saving...' : 'Add skill'}
          </Button>
        </Flex>
      </Flex>

      <Flex direction="col" gap="2">
        {skills.length === 0 ? (
          <p className="pp-hint-sm">No skills added yet.</p>
        ) : (
          <TableContainer>
            <Table aria-label="Your skills">
              <TableHeader>
                <TableRow>
                  <TableHead>Skill</TableHead>
                  <TableHead>Years used</TableHead>
                  <TableHead>Rating</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {skills.map((skill) => (
                  <TableRow key={skill.skillName}>
                    <TableCell>{skill.skillName}</TableCell>
                    <TableCell>{skill.years}</TableCell>
                    <TableCell>
                      <Stars value={skill.rating} label={skill.skillName} names={RATINGS} />
                    </TableCell>
                    <TableCell>
                      <RemoveSkillButton name={skill.skillName} onRemove={handleRemoveSkill} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Flex>
    </>
  );
}

/** The employee's own skills, shown inside the Skills Assessment part of the development plan. */
export function MySkillsPanel() {
  const query = useQuery({ queryKey: ['my-skills'], queryFn: () => api.getMySkills() });

  if (query.isError)
    return (
      <AlertBanner tone="error">{getErrorMessage(query.error, 'Unable to load your skills.')}</AlertBanner>
    );
  if (!query.data) return <LoadingSkeleton className="h-48" />;
  return <SkillsEditor skills={query.data} />;
}
