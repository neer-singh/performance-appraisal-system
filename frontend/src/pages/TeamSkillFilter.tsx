import React from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Form';
import { StarRating } from '@/components/ui/StarRating';
import { Flex, Grid, Section } from '@/components/ui';
import { isSkillFilterOn, NO_SKILL_FILTER, type SkillFilterValue } from '@/lib/skillFilter';

export function TeamSkillFilter({
  value,
  matching,
  total,
  failed,
  handleChangeValue,
}: {
  value: SkillFilterValue;
  matching: number;
  total: number;
  failed: boolean;
  handleChangeValue: (value: SkillFilterValue) => void;
}) {
  const handleChangeSkill = (event: React.ChangeEvent<HTMLInputElement>) =>
    handleChangeValue({ ...value, skill: event.target.value });
  const handleChangeYears = (event: React.ChangeEvent<HTMLInputElement>) =>
    handleChangeValue({ ...value, minYears: event.target.value });
  const handlePickRating = (minRating: number) => handleChangeValue({ ...value, minRating });
  const handleClear = () => handleChangeValue(NO_SKILL_FILTER);

  return (
    <Section title="Filter by skill">
      <Grid cols="1-sm-3" gap="4">
        <Flex direction="col" gap="1">
          <span className="pp-field-label">Skill</span>
          <Input
            value={value.skill}
            onChange={handleChangeSkill}
            placeholder="Type a skill, e.g. React"
            aria-label="Skill"
          />
        </Flex>
        <Flex direction="col" gap="1">
          <span className="pp-field-label">Minimum years</span>
          <Input
            type="number"
            min={0}
            step="0.5"
            value={value.minYears}
            onChange={handleChangeYears}
            placeholder="Any"
            aria-label="Minimum years"
          />
        </Flex>
        <Flex direction="col" gap="1">
          <span className="pp-field-label">Minimum rating</span>
          <StarRating
            value={value.minRating}
            label="minimum skill rating"
            emptyText="Any"
            handlePickStar={handlePickRating}
          />
        </Flex>
      </Grid>
      {failed && <p className="pp-hint-sm">Skills could not be loaded.</p>}
      {isSkillFilterOn(value) && (
        <Flex direction="row" align="center" wrap="wrap" gap="2">
          <p className="pp-muted-xs">
            {matching} of {total} people match. The list below shows only matching people.
          </p>
          <Button type="button" variant="secondary" size="sm" onClick={handleClear}>
            Clear filter
          </Button>
        </Flex>
      )}
    </Section>
  );
}
