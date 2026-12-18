import { usePermissions } from '@/context/usePermissions';
import { PageShell } from '@/components/ui/Shell';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { EChartsOption } from 'echarts';
import { OVERALL_RATINGS } from '@/lib/reviewForm';
import { api } from '@/lib/api';
import { CycleProgressSection } from '@/pages/analytics/CycleProgressSection';
import { useAuth } from '@/context/AuthContext';
import { BadgeTone } from '@/types/enums';
import { EChartBox } from '@/components/charts/EChartBox';
import {
  AlertBanner,
  Badge,
  BentoStatCard,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Flex,
  Grid,
  LoadingSkeleton,
  PageHeader,
  Select,
} from '@/components/ui';
import { themeColor } from '@/lib/theme';
import { splitStatusLabel } from '@/lib/chartLabels';

const RATING_BAND_NAMES = [...OVERALL_RATINGS].reverse();
const ALL_PROJECTS = 'all';

export function AnalyticsPage() {
  const { activeCycle, currentUser } = useAuth();
  const cycleId = activeCycle?.id ?? '';
  const { can } = usePermissions();
  const canAccessAnalytics = can('analytics.read');
  const [splitProject, setSplitProject] = useState(ALL_PROJECTS);
  const handleSplitProjectChange = (value: string) => setSplitProject(value);

  const analyticsQuery = useQuery({
    queryKey: ['analytics-goals', cycleId, currentUser?.id],
    queryFn: () => api.getGoalsAnalytics(cycleId),
    enabled: Boolean(cycleId && currentUser?.id && canAccessAnalytics),
  });
  const peopleQuery = useQuery({
    queryKey: ['analytics-people', cycleId, currentUser?.id],
    queryFn: () => api.getPeopleAnalytics(cycleId),
    enabled: Boolean(cycleId && currentUser?.id && canAccessAnalytics),
  });

  const data = analyticsQuery.data;
  const people = peopleQuery.data;
  const projectSplits = people?.ratingByProject ?? [];
  const shownSplit =
    splitProject === ALL_PROJECTS
      ? people?.ratingDistribution
      : (projectSplits.find((p) => p.projectName === splitProject) ?? people?.ratingDistribution);

  const funnelOption = useMemo<EChartsOption>(() => {
    if (!data) return {};
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 40, right: 20, top: 24, bottom: 40 },
      xAxis: {
        type: 'category',
        data: data.statusFunnel.map((s) => s.status),
        axisLabel: {
          fontSize: 11,
          color: themeColor('muted-foreground'),
          interval: 0,
          formatter: splitStatusLabel,
        },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: themeColor('subtle-foreground') },
      },
      series: [
        {
          name: 'Employees',
          type: 'bar',
          barWidth: '48%',
          data: data.statusFunnel.map((s) => s.count),
          itemStyle: {
            borderRadius: [8, 8, 0, 0],
            color: (params) => {
              const palette = [
                themeColor('subtle-foreground'),
                themeColor('chart-info'),
                themeColor('chart-warning'),
                themeColor('chart-success'),
                themeColor('primary'),
              ];
              return palette[params.dataIndex % palette.length];
            },
          },
        },
      ],
    };
  }, [data]);

  const deptOption = useMemo<EChartsOption>(() => {
    if (!data) return {};
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { fontSize: 11, color: themeColor('muted-foreground') } },
      grid: { left: 105, right: 20, top: 16, bottom: 40 },
      xAxis: { type: 'value', minInterval: 1 },
      yAxis: {
        type: 'category',
        data: data.departmentProgress.map((d) => d.departmentName),
        axisLabel: { color: themeColor('foreground'), fontSize: 12 },
      },
      series: [
        {
          name: 'Approved / Locked',
          type: 'bar',
          stack: 'total',
          data: data.departmentProgress.map((d) => d.approvedOrLocked),
          itemStyle: { color: themeColor('chart-success') },
        },
        {
          name: 'Submitted',
          type: 'bar',
          stack: 'total',
          data: data.departmentProgress.map((d) => Math.max(0, d.submittedOrApproved - d.approvedOrLocked)),
          itemStyle: { color: themeColor('secondary') },
        },
        {
          name: 'Remaining',
          type: 'bar',
          stack: 'total',
          data: data.departmentProgress.map((d) => Math.max(0, d.total - d.submittedOrApproved)),
          itemStyle: { color: themeColor('accent') },
        },
      ],
    };
  }, [data]);

  if (analyticsQuery.isLoading || peopleQuery.isLoading) {
    return <LoadingSkeleton />;
  }
  if (analyticsQuery.isError || peopleQuery.isError || !data || !people) {
    return <AlertBanner tone="error">Unable to load analytics right now. Please try again.</AlertBanner>;
  }

  if (!data) return null;

  return (
    <PageShell data-testid="people-analytics-page">
      <PageHeader
        title="People Analytics"
        subtitle="Progress and rating patterns for this cycle."
        actions={<Badge tone={BadgeTone.Emerald}>{activeCycle?.fiscalYear ?? 'FY 2026-27'} · Active</Badge>}
      />

      {/* 4 Bento KPI Cards */}
      <Grid cols="1-sm-2" gap="4" className="pp-stat-grid">
        <BentoStatCard
          label="Cycle progress"
          value={`${data.completionRatePct}%`}
          subtext={'Goals submitted, approved or locked'}
          accent="emerald"
        />
        <BentoStatCard
          label="Goal plans approved or locked"
          value={`${data.approvedOrLockedCount} / ${data.totalEmployees}`}
          subtext={`${Math.round((data.approvedOrLockedCount / Math.max(1, data.totalEmployees)) * 100)}% complete`}
          accent="cobalt"
        />
        <BentoStatCard
          label="Average goals per person"
          value={data.avgKrasPerEmployee.toFixed(1)}
          subtext="In the active cycle"
        />
      </Grid>

      {/* Charts Grid */}
      <Grid cols="1" gap="6" className="lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Goals by stage</CardTitle>
            <CardDescription>How many goals are at each stage, for the people you can see.</CardDescription>
          </CardHeader>
          <CardContent>
            <EChartBox option={funnelOption} height={260} />
          </CardContent>
        </Card>

        {
          <Card>
            <CardHeader>
              <CardTitle>Final rating split</CardTitle>
              <CardDescription>
                Final ratings compared with the target split. Sample: {shownSplit?.sampleSize}. A project or
                team appears only when at least 3 people have a final rating.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Select
                aria-label="Project or team for rating split"
                value={splitProject}
                onValueChange={handleSplitProjectChange}
                options={[
                  { value: ALL_PROJECTS, label: 'All projects and teams' },
                  ...projectSplits.map((p) => ({ value: p.projectName, label: p.projectName })),
                ]}
              />
              <EChartBox
                option={{
                  tooltip: { trigger: 'axis' },
                  legend: { top: 0, right: 0 },
                  grid: { left: 36, right: 16, top: 32, bottom: 28 },
                  xAxis: {
                    type: 'category',
                    axisLabel: { interval: 0, fontSize: 11, width: 84, overflow: 'break' },
                    data: shownSplit?.bands.map(
                      (band) => `${band.rating}\n${RATING_BAND_NAMES[band.rating - 1] ?? ''}`,
                    ),
                  },
                  yAxis: { type: 'value', axisLabel: { formatter: '{value}%' } },
                  series: [
                    {
                      name: 'Actual %',
                      type: 'bar',
                      data: shownSplit?.bands.map((band) => band.actualPct),
                      itemStyle: { color: themeColor('primary') },
                    },
                    {
                      name: 'Guideline %',
                      type: 'bar',
                      data: shownSplit?.bands.map((band) => band.guidelinePct),
                      itemStyle: { color: themeColor('border-strong') },
                    },
                  ],
                }}
                height={260}
              />
            </CardContent>
          </Card>
        }
      </Grid>

      <Grid cols="1" gap="6" className="lg:grid-cols-12">
        <Card className="lg:col-span-12">
          <CardHeader>
            <CardTitle>Progress by project or team</CardTitle>
            <CardDescription>
              Approved or locked, submitted and pending goals for each project or team.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EChartBox option={deptOption} height={240} />
          </CardContent>
        </Card>
      </Grid>
      {people && (
        <Grid cols="1-sm-2" gap="4" className="pp-stat-grid">
          <BentoStatCard
            label="Managers with enough reviews"
            value={`${people.managerCalibration.eligibleManagerCount} / ${people.managerCalibration.managerCount}`}
            subtext={`Managers with at least ${people.managerCalibration.minimumEmployeesPerManager} employees each`}
            accent="cobalt"
          />
          <BentoStatCard
            label="Improvement plans completed"
            value={`${people.pipCompletion.completionPct}%`}
            subtext={`${people.pipCompletion.completedCount} of ${people.pipCompletion.planCount} plans completed`}
            accent="emerald"
          />
          <BentoStatCard
            label="Increment set aside"
            value={`${people.compensationBudget.reservedIncrementPercentPoints.toFixed(2)} pts`}
            subtext={`Approved ${people.compensationBudget.approvedIncrementPercentPoints.toFixed(2)} · pending ${people.compensationBudget.pendingIncrementPercentPoints.toFixed(2)}`}
          />
          <BentoStatCard
            label="Increment budget used"
            value={
              people.compensationBudget.utilizationPct == null
                ? '—'
                : `${people.compensationBudget.utilizationPct}%`
            }
            subtext="Counted in percentage points, not in salary amounts"
            accent="crimson"
          />
        </Grid>
      )}
      <CycleProgressSection cycleId={cycleId} />
      {people && (
        <Card>
          <CardHeader>
            <CardTitle>How you rate compared with other managers</CardTitle>
            <CardDescription>
              {can('analytics.org')
                ? `Only anonymized scores for managers with at least ${people.managerCalibration.minimumEmployeesPerManager} reviewed employees are shown.`
                : `Your score is shown only when your sample meets the ${people.managerCalibration.minimumEmployeesPerManager}-employee minimum.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="pp-analytics-grid">
            <Flex direction="row" className="pp-tile">
              Your leniency score (higher means you rate more generously):{' '}
              <strong>
                {people.managerCalibration.actorLeniencyZScore == null
                  ? 'Suppressed / unavailable'
                  : people.managerCalibration.actorLeniencyZScore.toFixed(3)}
              </strong>
            </Flex>
            <Flex direction="row" className="pp-tile">
              Your strictness score (higher means you rate more strictly):{' '}
              <strong>
                {people.managerCalibration.actorSeverityZScore == null
                  ? 'Suppressed / unavailable'
                  : people.managerCalibration.actorSeverityZScore.toFixed(3)}
              </strong>
            </Flex>
          </CardContent>
        </Card>
      )}
    </PageShell>
  );
}
