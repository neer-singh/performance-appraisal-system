import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { AlertBanner, Card, CardContent, Flex, Grid, PageHeader } from '@/components/ui';
import {
  computeCompositeScore,
  computeWeightedKraAverage,
  getNineBoxPlacement,
  getPerformanceBand,
  isGoalEditable,
  isGoalUnlockable,
  isManagerOrAdmin,
  resolveTabForRole,
} from '@/lib/appraisalUtils';
import { formatPercent, formatScore, getErrorMessage, roundTo } from '@/lib/utils';
import { GoalStatus, NavTab, UserRole } from '@/types/enums';

describe('UI Layout primitives (Flex & Grid)', () => {
  it('renders Flex container with variant classes and merges custom classes', () => {
    render(
      <Flex data-testid="flex-box" direction="col" align="center" justify="between" gap="4" className="p-2">
        <span>Item A</span>
        <span>Item B</span>
      </Flex>,
    );
    const box = screen.getByTestId('flex-box');
    expect(box).toHaveClass('flex', 'flex-col', 'items-center', 'justify-between', 'gap-4', 'p-2');
  });

  it('renders Grid container with responsive columns and gap variants', () => {
    render(
      <Grid data-testid="grid-box" cols="1-md-3" gap="6">
        <Flex>Card 1</Flex>
        <Flex>Card 2</Flex>
      </Grid>,
    );
    const grid = screen.getByTestId('grid-box');
    expect(grid).toHaveClass('grid', 'grid-cols-1', 'md:grid-cols-3', 'gap-6');
  });

  it('stacks card content vertically', () => {
    render(
      <Card data-testid="card">
        <CardContent data-testid="card-content">Card content</CardContent>
      </Card>,
    );
    expect(screen.getByTestId('card')).toHaveClass('flex-col');
    expect(screen.getByTestId('card-content')).toHaveClass('flex-col');
  });

  it('renders PageHeader and AlertBanner cleanly', () => {
    render(
      <>
        <PageHeader title="People Analytics" subtitle="Cycle KPI overview" />
        <AlertBanner tone="error">Failed to load metrics</AlertBanner>
      </>,
    );
    expect(screen.getByText('People Analytics')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load metrics');
  });
});

describe('Domain enums & shared appraisal utilities', () => {
  it('computes weighted KRA average, composite score, bands, and 9-box placement', () => {
    const kraAvg = computeWeightedKraAverage([
      { score: 5, weightage: 40 },
      { score: 4, weightage: 60 },
    ]);
    expect(roundTo(kraAvg, 2)).toBe(4.4);
    expect(computeCompositeScore(kraAvg, 4.0, 70, 30)).toBe(4.28);
    expect(getPerformanceBand(4.28)).toEqual({ band: 4, label: 'Exceeds Expectations' });
    expect(getNineBoxPlacement(3, 3)).toBe('High Potential · High Performance');
  });

  it('enforces role/status guards and formatting helpers cleanly', () => {
    expect(isManagerOrAdmin(UserRole.Admin)).toBe(true);
    expect(isManagerOrAdmin(UserRole.Manager)).toBe(true);
    expect(isManagerOrAdmin(UserRole.Employee)).toBe(false);
    expect(isGoalEditable(GoalStatus.Draft)).toBe(true);
    expect(isGoalEditable(GoalStatus.Approved)).toBe(false);
    expect(isGoalUnlockable(GoalStatus.Locked)).toBe(true);
    expect(resolveTabForRole(NavTab.PeopleCycles, UserRole.Employee)).toBe(NavTab.OkrsGoals);
    expect(resolveTabForRole(NavTab.PeopleCycles, UserRole.Manager)).toBe(NavTab.TeamAlignment);
    expect(formatPercent(80)).toBe('80.00%');
    expect(formatScore(null)).toBe('—');
    expect(getErrorMessage(new Error('Boom'), 'Fallback')).toBe('Boom');
    expect(getErrorMessage('unknown', 'Fallback')).toBe('Fallback');
  });
});
