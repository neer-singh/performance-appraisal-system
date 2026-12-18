import { permittedTabs, resolveTab } from '@/lib/permissions';
import { permissionsFor } from '@/test/permissionsFor';
import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { AlertBanner, Card, CardContent, Flex, Grid, PageHeader, StatusPill } from '@/components/ui';
import {
  computeCompositeScore,
  computeWeightedKraAverage,
  getManagerReviewLevel,
  getNineBoxPlacement,
  getPerformanceBand,
  isGoalApprovedOrLocked,
  isGoalEditable,
  isGoalUnlockable,
} from '@/lib/appraisalUtils';
import { getPreviewGoalPlan, getPreviewTeamRows } from '@/test/fixtures';
import { formatPercent, formatScore, getErrorMessage, roundTo } from '@/lib/utils';
import { GoalStatus, NavTab, ReviewLevel, UserRole } from '@/types/enums';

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
        <PageHeader title="People Analytics" subtitle="Cycle Measure overview" />
        <AlertBanner tone="error">Failed to load metrics</AlertBanner>
      </>,
    );
    expect(screen.getByText('People Analytics')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load metrics');
  });
});

describe('Domain enums & shared appraisal utilities', () => {
  it('computes weighted Goal average, composite score, bands, and 9-box placement', () => {
    const kraAvg = computeWeightedKraAverage([
      { score: 5, weightage: 40 },
      { score: 4, weightage: 60 },
    ]);
    expect(roundTo(kraAvg, 2)).toBe(4.4);
    expect(computeWeightedKraAverage([])).toBe(0);
    expect(computeCompositeScore(kraAvg, 4.0, 70, 30)).toBe(4.28);
    expect(computeCompositeScore(4, 3)).toBe(3.7);
    expect(getPerformanceBand(4.28)).toEqual({ band: 4, label: 'Exceeds Expectations' });
    expect(getPerformanceBand(0)).toEqual({ band: 3, label: 'Meets Expectations' });
    expect(getNineBoxPlacement(3, 3)).toBe('High Potential · High Performance');
    expect(getNineBoxPlacement(1, 1)).toBe('Low Potential · Low Performance');
  });

  it('enforces role/status guards and formatting helpers cleanly', () => {
    render(
      <>
        <StatusPill status={GoalStatus.Approved} />
        <StatusPill status={'Unknown' as GoalStatus} />
      </>,
    );
    expect(screen.getByText('Approved')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(isGoalEditable(GoalStatus.Draft)).toBe(true);
    expect(isGoalEditable(GoalStatus.Approved)).toBe(false);
    expect(isGoalUnlockable(GoalStatus.Locked)).toBe(true);
    expect(isGoalUnlockable(GoalStatus.Draft)).toBe(false);
    expect(isGoalApprovedOrLocked(GoalStatus.Approved)).toBe(true);
    expect(isGoalApprovedOrLocked(GoalStatus.NotStarted)).toBe(false);
    expect(getManagerReviewLevel('Skip-Level (L2)')).toBe(ReviewLevel.L2);
    expect(getManagerReviewLevel()).toBe(ReviewLevel.L1);
    // A page the user may not open has no route: it falls back to their first page, or to none at all.
    expect(permittedTabs(() => false)).toEqual([]);
    expect(resolveTab(NavTab.GrowthPip, () => false)).toBeNull();
    expect(permittedTabs((key) => key === 'pip.read')).toEqual([NavTab.GrowthPip]);
    expect(resolveTab(NavTab.OkrsGoals, (key) => key === 'pip.read')).toBe(NavTab.GrowthPip);
    expect(resolveTab(NavTab.PeopleCycles, (key) => permissionsFor(UserRole.Employee).includes(key))).toBe(
      NavTab.OkrsGoals,
    );
    expect(resolveTab(NavTab.PeopleCycles, (key) => permissionsFor(UserRole.Manager).includes(key))).toBe(
      NavTab.OkrsGoals,
    );
    expect(formatPercent(80)).toBe('80.00%');
    expect(formatPercent(null)).toBe('0.00%');
    expect(formatScore(null)).toBe('—');
    expect(getErrorMessage(new Error('Boom'), 'Fallback')).toBe('Boom');
    expect(getErrorMessage('unknown', 'Fallback')).toBe('Fallback');

    expect(getPreviewGoalPlan('c1', 'emp-priya').status).toBe(GoalStatus.Approved);
    expect(getPreviewGoalPlan('c1', 'emp-aarav').status).toBe(GoalStatus.Draft);
    expect(getPreviewGoalPlan('c1', 'emp-kavita').status).toBe(GoalStatus.Submitted);
    expect(getPreviewTeamRows('emp-niraj')[1]?.relationship).toBe('Skip-Level (L2)');
    expect(getPreviewTeamRows('emp-kavita').length).toBeGreaterThan(0);
    expect(getPreviewTeamRows('emp-aarav')).toHaveLength(0);
    expect(getPreviewTeamRows('emp-prangya').length).toBeGreaterThanOrEqual(3);
  });
});
