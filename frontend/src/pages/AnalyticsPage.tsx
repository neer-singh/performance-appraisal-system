import { PageShell } from '@/components/ui/Shell';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { EChartsOption } from 'echarts';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { isManagerOrAdmin } from '@/lib/appraisalUtils';
import { BadgeTone, UserRole } from '@/types/enums';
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
} from '@/components/ui';
import { themeColor } from '@/lib/theme';
import { splitStatusLabel } from '@/lib/chartLabels';

const BELL_CURVE_LABELS = ['1 · Dev', '2 · Emg', '3 · Prof', '4 · Strg', '5 · Role'];

export function AnalyticsPage() {
  const { activeCycle, currentUser } = useAuth();
  const cycleId = activeCycle?.id ?? '';
  const canAccessAnalytics = isManagerOrAdmin(currentUser?.role);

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
  if (!canAccessAnalytics) {
    return <AlertBanner>People analytics are available to managers and HR only.</AlertBanner>;
  }

  if (analyticsQuery.isError || peopleQuery.isError || !data || !people) {
    return (
      <AlertBanner tone="error">
        Unable to load Python AnalyticsService summary. Verify the gateway and analytics service are running.
      </AlertBanner>
    );
  }

  if (!data) return null;

  return (
    <PageShell data-testid="people-analytics-page">
      <PageHeader
        title="People Analytics & Org Pulse"
        subtitle="Cycle-scoped workflow and people metrics powered by the Python analytics service."
        actions={<Badge tone={BadgeTone.Emerald}>{activeCycle?.fiscalYear ?? 'FY 2026-27'} · Active</Badge>}
      />

      {/* 4 Bento KPI Cards */}
      <Grid cols="1-sm-2" gap="4" className="lg:grid-cols-4">
        <BentoStatCard
          label="Cycle Completion"
          value={`${data.completionRatePct}%`}
          subtext={'Submitted, approved, and locked goals'}
          accent="emerald"
        />
        <BentoStatCard
          label="Calibrated / Approved"
          value={`${data.approvedOrLockedCount} / ${data.totalEmployees}`}
          subtext={`${Math.round((data.approvedOrLockedCount / Math.max(1, data.totalEmployees)) * 100)}% complete`}
          accent="cobalt"
        />
        <BentoStatCard
          label="Data Source"
          value={'Live APIs'}
          subtext={'Goals + people analytics'}
          accent="crimson"
        />
        <BentoStatCard
          label="Avg KRAs / Person"
          value={data.avgKrasPerEmployee.toFixed(1)}
          subtext="Across active cycle"
        />
      </Grid>

      {/* Charts Grid */}
      <Grid cols="1" gap="6" className="lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Goal Workflow Funnel</CardTitle>
            <CardDescription>
              Distribution across lifecycle stages within your authorized scope.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EChartBox option={funnelOption} height={260} />
          </CardContent>
        </Card>

        {
          <Card>
            <CardHeader>
              <CardTitle>Calibrated Rating Distribution</CardTitle>
              <CardDescription>
                Actual calibrated ratings compared with the configured guideline. Sample:{' '}
                {people?.ratingDistribution.sampleSize}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <EChartBox
                option={{
                  tooltip: { trigger: 'axis' },
                  legend: { top: 0, right: 0 },
                  grid: { left: 36, right: 16, top: 32, bottom: 28 },
                  xAxis: {
                    type: 'category',
                    data: people?.ratingDistribution.bands.map(
                      (band) =>
                        `${band.rating} · ${BELL_CURVE_LABELS[band.rating - 1]?.split(' · ')[1] ?? ''}`,
                    ),
                  },
                  yAxis: { type: 'value', axisLabel: { formatter: '{value}%' } },
                  series: [
                    {
                      name: 'Actual %',
                      type: 'bar',
                      data: people?.ratingDistribution.bands.map((band) => band.actualPct),
                      itemStyle: { color: themeColor('primary') },
                    },
                    {
                      name: 'Guideline %',
                      type: 'bar',
                      data: people?.ratingDistribution.bands.map((band) => band.guidelinePct),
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
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Department Completion Progress</CardTitle>
            <CardDescription>Approved/Locked vs. Submitted vs. Pending across departments.</CardDescription>
          </CardHeader>
          <CardContent>
            <EChartBox option={deptOption} height={240} />
          </CardContent>
        </Card>
      </Grid>
      {people && (
        <Grid cols="1-sm-2" gap="4" className="lg:grid-cols-4">
          <BentoStatCard
            label="Manager Calibration"
            value={`${people.managerCalibration.eligibleManagerCount} / ${people.managerCalibration.managerCount}`}
            subtext={`Eligible managers · minimum ${people.managerCalibration.minimumEmployeesPerManager} employees each`}
            accent="cobalt"
          />
          <BentoStatCard
            label="PIP Completion"
            value={`${people.pipCompletion.completionPct}%`}
            subtext={`${people.pipCompletion.completedCount} of ${people.pipCompletion.planCount} plans completed`}
            accent="emerald"
          />
          <BentoStatCard
            label="Reserved Increment"
            value={`${people.compensationBudget.reservedIncrementPercentPoints.toFixed(2)} pts`}
            subtext={`Approved ${people.compensationBudget.approvedIncrementPercentPoints.toFixed(2)} · pending ${people.compensationBudget.pendingIncrementPercentPoints.toFixed(2)}`}
          />
          <BentoStatCard
            label="Budget Utilization"
            value={
              people.compensationBudget.utilizationPct == null
                ? '—'
                : `${people.compensationBudget.utilizationPct}%`
            }
            subtext="Increment-percent-points only; not salary-weighted"
            accent="crimson"
          />
        </Grid>
      )}
      {people && (
        <Card>
          <CardHeader>
            <CardTitle>Manager Rating Calibration</CardTitle>
            <CardDescription>
              {currentUser?.role === UserRole.Admin
                ? `Only anonymized scores for managers with at least ${people.managerCalibration.minimumEmployeesPerManager} reviewed employees are shown.`
                : `Your score is shown only when your sample meets the ${people.managerCalibration.minimumEmployeesPerManager}-employee minimum.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Flex direction="row" className="rounded-xl border border-zinc-200 p-3 text-sm">
              Your leniency z-score:{' '}
              <strong>
                {people.managerCalibration.actorLeniencyZScore == null
                  ? 'Suppressed / unavailable'
                  : people.managerCalibration.actorLeniencyZScore.toFixed(3)}
              </strong>
            </Flex>
            <Flex direction="row" className="rounded-xl border border-zinc-200 p-3 text-sm">
              Your severity z-score:{' '}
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
