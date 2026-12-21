import { usePermissions } from '@/context/usePermissions';
import { PageShell } from '@/components/ui/Shell';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { OVERALL_RATINGS } from '@/lib/reviewForm';
import { api } from '@/lib/api';
import { CycleProgressSection } from '@/pages/analytics/CycleProgressSection';
import { useAuth } from '@/context/AuthContext';
import { formatStatus } from '@/lib/utils';
import { BadgeTone } from '@/types/enums';
import {
  AlertBanner,
  Badge,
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
  Button,
  StatRow,
  Section,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';

const RATING_BAND_NAMES = [...OVERALL_RATINGS].reverse();
const ALL_PROJECTS = 'all';

const percentOf = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

function Meter({ label, percent, detail }: { label: string; percent: number; detail: string }) {
  return (
    <Flex direction="col" gap="1">
      <Flex direction="row" justify="between" gap="2" className="text-sm">
        <span>{label}</span>
        <span className="pp-strong">
          {percent}% <span className="pp-muted-xs">({detail})</span>
        </span>
      </Flex>
      <Flex className="pp-meter">
        <Flex className="pp-meter-fill" style={{ width: `${percent}%` }} />
      </Flex>
    </Flex>
  );
}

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

  const handleExportReport = () => window.print();

  if (analyticsQuery.isLoading || peopleQuery.isLoading) {
    return <LoadingSkeleton />;
  }
  if (analyticsQuery.isError || peopleQuery.isError || !data || !people) {
    return <AlertBanner tone="error">Unable to load analytics right now. Please try again.</AlertBanner>;
  }

  const splitRows =
    splitProject === ALL_PROJECTS && projectSplits.length > 0
      ? projectSplits.map((p) => ({ name: p.projectName, bands: p.bands }))
      : [
          {
            name: splitProject === ALL_PROJECTS ? 'All projects and teams' : splitProject,
            bands: shownSplit?.bands ?? [],
          },
        ];
  const stageTotal = data.statusFunnel.reduce((sum, stage) => sum + stage.count, 0);

  return (
    <PageShell data-testid="people-analytics-page">
      <PageHeader
        title="Human Resources (HR) Dashboard"
        subtitle="Progress and rating patterns for this cycle."
        actions={
          <Flex direction="row" align="center" gap="2">
            <Badge tone={BadgeTone.Emerald}>{activeCycle?.fiscalYear ?? 'FY 2026-27'} · Active</Badge>
            <Button size="sm" className="pp-print-hide" onClick={handleExportReport}>
              Export Report
            </Button>
          </Flex>
        }
      />

      <StatRow
        stats={[
          { label: 'Cycle progress', value: `${data.completionRatePct}%` },
          {
            label: 'Goal plans approved or locked',
            value: `${data.approvedOrLockedCount} / ${data.totalEmployees}`,
          },
          {
            label: `Used of ${people.compensationBudget.budgetGuidelinePercentPerEmployee}% increment budget`,
            value:
              people.compensationBudget.utilizationPct == null
                ? '—'
                : `${people.compensationBudget.utilizationPct}%`,
          },
          {
            label: 'Improvement plans completed',
            value: `${people.pipCompletion.completedCount} of ${people.pipCompletion.planCount}`,
          },
        ]}
      />

      <Grid cols="1-md-2" gap="4" align="start">
        <Section title="Goals by stage">
          {data.statusFunnel.map((stage) => (
            <Meter
              key={stage.status}
              label={formatStatus(stage.status)}
              percent={percentOf(stage.count, stageTotal)}
              detail={String(stage.count)}
            />
          ))}
        </Section>
        <Section title="Progress by project or team">
          {data.departmentProgress.map((team) => (
            <Meter
              key={team.departmentName}
              label={team.departmentName}
              percent={percentOf(team.approvedOrLocked, team.total)}
              detail={`${team.approvedOrLocked} of ${team.total} approved`}
            />
          ))}
        </Section>
      </Grid>

      <Section
        title="Final rating split"
        description={`Final ratings compared with the target split. Sample: ${shownSplit?.sampleSize ?? 0}. A project or team appears only when at least 3 people have a final rating.`}
      >
        <Select
          aria-label="Project or team for rating split"
          value={splitProject}
          onValueChange={handleSplitProjectChange}
          options={[
            { value: ALL_PROJECTS, label: 'All projects and teams' },
            ...projectSplits.map((p) => ({ value: p.projectName, label: p.projectName })),
          ]}
        />
        <TableContainer>
          <Table aria-label="Final rating split">
            <TableHeader>
              <TableRow>
                <TableHead>Project or team</TableHead>
                {RATING_BAND_NAMES.map((name, index) => (
                  <TableHead key={name} title={name}>
                    <span className="pp-stars-fill-text" aria-label={name}>
                      {'★'.repeat(index + 1)}
                    </span>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {splitRows.map((row) => (
                <TableRow key={row.name}>
                  <TableCell>{row.name}</TableCell>
                  {RATING_BAND_NAMES.map((name, index) => (
                    <TableCell key={name}>
                      {row.bands.find((band) => band.rating === index + 1)?.count ?? 0}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Section>

      <StatRow
        stats={[
          { label: 'Average goals per person', value: data.avgKrasPerEmployee.toFixed(1) },
          {
            label: 'Managers with enough reviews',
            value: `${people.managerCalibration.eligibleManagerCount} / ${people.managerCalibration.managerCount}`,
            subtext: `Managers with at least ${people.managerCalibration.minimumEmployeesPerManager} employees each`,
          },
          {
            label: 'Increment set aside',
            value: `${people.compensationBudget.reservedIncrementPercentPoints.toFixed(2)} pts`,
            subtext: `Approved ${people.compensationBudget.approvedIncrementPercentPoints.toFixed(2)} · pending ${people.compensationBudget.pendingIncrementPercentPoints.toFixed(2)}`,
          },
        ]}
      />
      <CycleProgressSection cycleId={cycleId} />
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
    </PageShell>
  );
}
