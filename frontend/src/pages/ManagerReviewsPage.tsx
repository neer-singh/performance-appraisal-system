import { NavTab } from '@/types/enums';
import { useOpenPerson } from '@/lib/openPerson';
import { ManagerReviewEditor } from '@/pages/review/ManagerReviewEditor';
import { PageShell } from '@/components/ui/Shell';
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { relationshipLabel } from '@/lib/appraisalUtils';
import {
  AlertBanner,
  Badge,
  Button,
  Input,
  LoadingSkeleton,
  PageHeader,
  Section,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import type { TeamGoalRowDto, TeamReviewStatusDto } from '@/types/api';
import { AppraisalReviewStatus } from '@/types/enums';
import { teamReviewLabel } from '@/pages/review/teamReviewStatus';

export function ManagerReviewsPage() {
  return <LiveManagerReviewsPage />;
}

function TeamMemberRow({
  person,
  selected,
  onSelect,
  review,
}: {
  person: TeamGoalRowDto;
  review?: TeamReviewStatusDto;
  selected: boolean;
  onSelect: (employeeId: string) => void;
}) {
  const handleSelectMember = () => onSelect(person.employeeId);
  const state = teamReviewLabel(person, review);

  return (
    <TableRow>
      <TableCell>
        <Button variant="ghost" size="sm" aria-pressed={selected} onClick={handleSelectMember}>
          {person.fullName} · {relationshipLabel(person.relationship)}
        </Button>
      </TableCell>
      <TableCell>
        <Badge tone={state.tone}>{state.text}</Badge>
      </TableCell>
    </TableRow>
  );
}

function SecondLevelRow({
  person,
  onSelect,
}: {
  person: TeamGoalRowDto;
  onSelect: (employeeId: string) => void;
}) {
  const handleOpenReview = () => onSelect(person.employeeId);

  return (
    <TableRow>
      <TableCell>{person.fullName}</TableCell>
      <TableCell>{person.l1ManagerName ?? '—'}</TableCell>
      <TableCell>
        <Button
          variant="secondary"
          size="sm"
          onClick={handleOpenReview}
          aria-label={`Open ${person.fullName}`}
        >
          Open
        </Button>
      </TableCell>
    </TableRow>
  );
}

function LiveManagerReviewsPage() {
  const { activeCycle, selectedUserId } = useAuth();
  const cycleId = activeCycle?.id ?? '';
  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, selectedUserId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId),
  });
  const statusQuery = useQuery({
    queryKey: ['team-reviews', cycleId, selectedUserId],
    queryFn: () => api.getTeamReviewStatuses(cycleId),
    enabled: Boolean(cycleId),
  });
  const reviewOf = (employeeId: string) => statusQuery.data?.find((row) => row.employeeId === employeeId);
  const asked = useOpenPerson(NavTab.ManagerReviews);
  const [selectedEmployeeIdInput, setSelectedEmployeeIdInput] = useState(asked?.id ?? '');
  const selectedEmployeeId =
    selectedEmployeeIdInput ||
    (teamQuery.data?.find((person) => person.status !== 'NotStarted')?.employeeId ??
      teamQuery.data?.[0]?.employeeId ??
      '');
  const selectedEmployee = teamQuery.data?.find((person) => person.employeeId === selectedEmployeeId);
  const [search, setSearch] = useState('');
  const handleSelectEmployeeForReview = (value: string) => {
    setSelectedEmployeeIdInput(value);
  };

  const handleSearchTeam = (event: React.ChangeEvent<HTMLInputElement>) => setSearch(event.target.value);
  if (teamQuery.isLoading) return <LoadingSkeleton />;
  if (teamQuery.isError) {
    return <AlertBanner tone="error">Unable to load reporting-tree reviews.</AlertBanner>;
  }
  if (!teamQuery.data?.length) {
    return <AlertBanner>No employees are assigned to your review scope.</AlertBanner>;
  }

  const shownTeam = teamQuery.data.filter((person) =>
    person.fullName.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const secondLevel = teamQuery.data.filter(
    (person) =>
      person.relationship.startsWith('Skip-Level') &&
      reviewOf(person.employeeId)?.status === AppraisalReviewStatus.L1Submitted,
  );
  return (
    <PageShell data-testid="manager-reviews-page">
      <PageHeader
        title="Manager Reviews"
        subtitle={`Rate your team on the company review form. Direct manager first, then senior manager · ${activeCycle?.fiscalYear ?? ''}`}
      />

      <Section title="My team">
        <span className="pp-field-label">Search people</span>
        <Input
          value={search}
          onChange={handleSearchTeam}
          placeholder="Search your team..."
          aria-label="Search your team"
        />
        <TableContainer className="max-h-80 overflow-y-auto">
          <Table aria-label="My team" className="min-w-0">
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shownTeam.map((person) => (
                <TeamMemberRow
                  key={person.employeeId}
                  person={person}
                  review={reviewOf(person.employeeId)}
                  selected={person.employeeId === selectedEmployeeId}
                  onSelect={handleSelectEmployeeForReview}
                />
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Section>

      {secondLevel.length > 0 && (
        <Section title="Second-level reviews waiting for you">
          <TableContainer>
            <Table aria-label="Second-level reviews waiting for you" className="min-w-0">
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Direct manager</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {secondLevel.map((person) => (
                  <SecondLevelRow
                    key={person.employeeId}
                    person={person}
                    onSelect={handleSelectEmployeeForReview}
                  />
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Section>
      )}

      {selectedEmployee && <ManagerReviewEditor selectedEmployee={selectedEmployee} />}
    </PageShell>
  );
}
