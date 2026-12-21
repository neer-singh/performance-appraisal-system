import { describe, expect, it } from '@jest/globals';
import { isSkillFilterOn, NO_SKILL_FILTER, peopleWithSkill } from '@/lib/skillFilter';

const skills = [
  { employeeId: 'a', skillName: 'React', years: 5, rating: 4 },
  { employeeId: 'b', skillName: 'React', years: 1, rating: 5 },
  { employeeId: 'b', skillName: 'SQL', years: 6, rating: 2 },
];

describe('team skill filter', () => {
  it('needs one skill to meet the name, years and rating together', () => {
    expect([...peopleWithSkill(skills, { skill: 'reac', minYears: '3', minRating: 4 })]).toEqual(['a']);
    expect([...peopleWithSkill(skills, { skill: '', minYears: '6', minRating: 0 })]).toEqual(['b']);
    expect(isSkillFilterOn(NO_SKILL_FILTER)).toBe(false);
    expect(isSkillFilterOn({ ...NO_SKILL_FILTER, minRating: 3 })).toBe(true);
  });
});
