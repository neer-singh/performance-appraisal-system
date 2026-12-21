import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { api } from '@/lib/api';
import type { CycleProgressRow } from '@/types/api';
import { BadgeTone } from '@/types/enums';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import {
  AlertBanner,
  Badge,
  Flex,
  Grid,
  Input,
  LoadingSkeleton,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';

const PAGE_SIZE = 25;

type Step = {
  id: string;
  label: string;
  /** Does this step apply to the person? */
  applies: (r: CycleProgressRow) => boolean;
  done: (r: CycleProgressRow) => boolean;
};

const STEPS: Step[] = [
  {
    id: 'goals',
    label: 'Goals approved',
    applies: () => true,
    done: (r) => r.goals === 'Approved' || r.goals === 'Locked',
  },
  { id: 'self', label: 'Self-review', applies: () => true, done: (r) => r.selfReview === 'Done' },
  { id: 'manager', label: 'Manager review', applies: () => true, done: (r) => r.managerReviewed },
  {
    id: 'senior',
    label: 'Senior review',
    applies: (r) => r.needsSeniorReview,
    done: (r) => r.seniorReviewed,
  },
  { id: 'calibrated', label: 'Final rating', applies: () => true, done: (r) => r.calibrated },
  {
    id: 'signed',
    label: 'Review signed',
    applies: () => true,
    done: (r) => r.employeeSigned && r.managerSigned,
  },
  { id: 'idp', label: 'Development plan', applies: () => true, done: (r) => r.idp === 'SignedOff' },
];

const ALL = '';

function StepCell({ step, row }: { step: Step; row: CycleProgressRow }) {
  if (!step.applies(row)) return <span className="pp-muted-xs">—</span>;
  return step.done(row) ? (
    <Badge tone={BadgeTone.Emerald}>Done</Badge>
  ) : (
    <Badge tone={BadgeTone.Amber}>Waiting</Badge>
  );
}

function csvCell(value: string) {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Who is waiting on which step of the review cycle, with filters and a download for HR. */
export function CycleProgressSection({ cycleId }: { cycleId: string }) {
  const query = useQuery({
    queryKey: ['cycle-progress', cycleId],
    queryFn: () => api.getCycleProgress(cycleId),
    enabled: Boolean(cycleId),
  });
  const [search, setSearch] = useState('');
  const [project, setProject] = useState(ALL);
  const [waiting, setWaiting] = useState(ALL);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const rows = useMemo(() => query.data ?? [], [query.data]);
  const projects = useMemo(() => [...new Set(rows.map((r) => r.project))].sort(), [rows]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const step = STEPS.find((s) => s.id === waiting);
    return rows.filter(
      (r) =>
        (!q || `${r.fullName} ${r.employeeCode} ${r.manager ?? ''}`.toLowerCase().includes(q)) &&
        (project === ALL || r.project === project) &&
        (!step || (step.applies(r) && !step.done(r))),
    );
  }, [rows, search, project, waiting]);

  const handleSearchInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(event.target.value);
    setLimit(PAGE_SIZE);
  };
  const handleProjectChange = (value: string) => {
    setProject(value);
    setLimit(PAGE_SIZE);
  };
  const handleWaitingChange = (value: string) => {
    setWaiting(value);
    setLimit(PAGE_SIZE);
  };
  const handleShowMore = () => setLimit((current) => current + PAGE_SIZE);
  const handleDownloadList = () => {
    const header = ['Employee ID', 'Name', 'Project or team', 'Manager', ...STEPS.map((s) => s.label)];
    const lines = filtered.map((r) =>
      [
        r.employeeCode,
        r.fullName,
        r.project,
        r.manager ?? '',
        ...STEPS.map((s) => (!s.applies(r) ? 'Not needed' : s.done(r) ? 'Done' : 'Waiting')),
      ]
        .map(csvCell)
        .join(','),
    );
    const url = URL.createObjectURL(
      new Blob([[header.join(','), ...lines].join('\r\n')], { type: 'text/csv' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cycle-progress.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  if (query.isLoading) return <LoadingSkeleton className="h-48" />;
  if (query.isError) return <AlertBanner tone="error">Unable to load cycle progress.</AlertBanner>;

  return (
    <Card data-testid="cycle-progress">
      <CardHeader>
        <CardTitle>Who is waiting on what</CardTitle>
        <CardDescription>
          Every step of the review cycle for each person. Pick a step to see who still has to finish it.
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        <Grid cols="2-lg-4" gap="4">
          {STEPS.map((step) => {
            const applicable = rows.filter(step.applies);
            const done = applicable.filter(step.done).length;
            return (
              <Flex key={step.id} direction="col" gap="1" className="pp-tile">
                <span className="pp-label-muted">{step.label}</span>
                <span className="pp-strong">
                  {done} of {applicable.length}
                </span>
              </Flex>
            );
          })}
        </Grid>

        <Flex direction="row" wrap="wrap" gap="2" align="center">
          <Input
            aria-label="Search progress"
            placeholder="Search by name, ID or manager"
            value={search}
            onChange={handleSearchInput}
            className="pp-people-search"
          />
          <Select
            aria-label="Project or team"
            value={project}
            onValueChange={handleProjectChange}
            options={[
              { value: ALL, label: 'All projects and teams' },
              ...projects.map((p) => ({ value: p, label: p })),
            ]}
          />
          <Select
            aria-label="Still waiting on"
            value={waiting}
            onValueChange={handleWaitingChange}
            options={[
              { value: ALL, label: 'Anyone' },
              ...STEPS.map((s) => ({ value: s.id, label: `Waiting on: ${s.label}` })),
            ]}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="pp-print-hide"
            onClick={handleDownloadList}
          >
            <Download className="pp-icon-sm" /> Download list
          </Button>
        </Flex>
        <span className="pp-muted-xs">
          Showing {Math.min(limit, filtered.length)} of {filtered.length} people
        </span>

        <TableContainer>
          <Table aria-label="Cycle progress">
            <TableHeader>
              <TableRow>
                <TableHead>Name and ID</TableHead>
                <TableHead>Project or team</TableHead>
                <TableHead>Manager</TableHead>
                {STEPS.map((s) => (
                  <TableHead key={s.id}>{s.label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.slice(0, limit).map((r) => (
                <TableRow key={r.employeeId}>
                  <TableCell>
                    <Flex direction="col">
                      <span className="pp-name">{r.fullName}</span>
                      <span className="pp-muted-xs">{r.employeeCode}</span>
                    </Flex>
                  </TableCell>
                  <TableCell>{r.project}</TableCell>
                  <TableCell>{r.manager ?? '—'}</TableCell>
                  {STEPS.map((s) => (
                    <TableCell key={s.id}>
                      <StepCell step={s} row={r} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        {filtered.length === 0 && <p className="pp-hint-sm">No one matches these filters.</p>}
        {filtered.length > limit && (
          <Flex justify="center">
            <Button type="button" variant="secondary" onClick={handleShowMore}>
              Show more ({filtered.length - limit} left)
            </Button>
          </Flex>
        )}
      </CardContent>
    </Card>
  );
}
