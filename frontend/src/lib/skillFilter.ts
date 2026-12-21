import type { TeamSkillDto } from '@/types/api';

export interface SkillFilterValue {
  skill: string;
  minYears: string;
  minRating: number;
}

export const NO_SKILL_FILTER: SkillFilterValue = { skill: '', minYears: '', minRating: 0 };

export const isSkillFilterOn = (value: SkillFilterValue) =>
  Boolean(value.skill.trim() || value.minYears || value.minRating);

/** Ids of the people who have one skill that meets every part of the filter. */
export function peopleWithSkill(skills: TeamSkillDto[], value: SkillFilterValue): Set<string> {
  const name = value.skill.trim().toLowerCase();
  const years = Number(value.minYears) || 0;
  return new Set(
    skills
      .filter(
        (s) => s.skillName.toLowerCase().includes(name) && s.years >= years && s.rating >= value.minRating,
      )
      .map((s) => s.employeeId),
  );
}
