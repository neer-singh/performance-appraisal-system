import { splitStatusLabel } from '@/lib/chartLabels';
import { getGoalNextStep } from '@/lib/appraisalUtils';
import { GoalStatus } from '@/types/enums';
describe('splitStatusLabel', () => {
  it('wraps camel-cased statuses and leaves single words alone', () => {
    expect(splitStatusLabel('ChangesRequested')).toBe('Changes\nRequested');
    expect(splitStatusLabel('NotStarted')).toBe('Not\nStarted');
    expect(splitStatusLabel('Locked')).toBe('Locked');
  });
});

describe('getGoalNextStep', () => {
  it('maps each goal status to the next step', () => {
    expect(getGoalNextStep(GoalStatus.NotStarted)).toBe('Draft → Submit');
    expect(getGoalNextStep(GoalStatus.Draft)).toBe('Draft → Submit');
    expect(getGoalNextStep(GoalStatus.ChangesRequested)).toBe('Revise → Submit');
    expect(getGoalNextStep(GoalStatus.Submitted)).toBe('Awaiting manager');
    expect(getGoalNextStep(GoalStatus.Approved)).toBe('Goals agreed');
    expect(getGoalNextStep(GoalStatus.Locked)).toBe('Goals agreed');
  });
});
