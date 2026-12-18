import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Printer } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { usePermissions } from '@/context/usePermissions';
import { OVERALL_RATINGS } from '@/lib/reviewForm';
import { formatMonthYear, formatShortDate, getErrorMessage } from '@/lib/utils';
import { goalCategoryLabel, goalProgressLabel } from '@/lib/goalOptions';
import type { AppraisalReviewDto, GoalPlanDto } from '@/types/api';
import { ReviewLevel } from '@/types/enums';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StarRating } from '@/components/ui/StarRating';
import { Toast } from '@/components/ui/Toast';
import {
  AlertBanner,
  Flex,
  Grid,
  LoadingSkeleton,
  PageHeader,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import { PageShell } from '@/components/ui/Shell';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Flex direction="col" gap="1">
      <span className="pp-label-muted">{label}</span>
      <span className="pp-people-value">{children || '—'}</span>
    </Flex>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Flex direction="col" gap="3" className="pp-form-section">
      <h2 className="pp-heading-sm">{title}</h2>
      {children}
    </Flex>
  );
}

const lines = (text?: string | null) =>
  (text ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** The employee performance review form, filled from the live review. */
export function ReviewFormPage() {
  const { currentUser, activeCycle } = useAuth();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const cycleId = activeCycle?.id ?? '';
  const myId = currentUser?.id ?? '';
  const [pickedId, setPickedId] = useState('');
  const employeeId = pickedId || myId;
  const isSelf = employeeId === myId;

  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId) && (can('goals.review') || can('people.read.all')),
    retry: false,
  });
  const personQuery = useQuery({
    queryKey: ['person', employeeId],
    queryFn: () => api.getPerson(employeeId),
    enabled: Boolean(employeeId),
  });
  const goalsQuery = useQuery({
    queryKey: ['form-goals', cycleId, employeeId],
    queryFn: (): Promise<GoalPlanDto> =>
      isSelf ? api.getMyGoals(cycleId) : api.getEmployeeGoals(cycleId, employeeId),
    enabled: Boolean(cycleId && employeeId),
  });
  const reviewQuery = useQuery({
    queryKey: ['form-review', cycleId, employeeId],
    queryFn: (): Promise<AppraisalReviewDto> =>
      isSelf ? api.getMyAppraisalReview(cycleId) : api.getEmployeeAppraisalReview(cycleId, employeeId),
    enabled: Boolean(cycleId && employeeId),
  });
  const idpQuery = useQuery({
    queryKey: ['form-idp', cycleId, employeeId],
    queryFn: () => (isSelf ? api.getMyIdp(cycleId) : api.getEmployeeIdp(cycleId, employeeId)),
    enabled: Boolean(cycleId && employeeId),
    retry: false,
  });
  const frameworksQuery = useQuery({
    queryKey: ['competency-frameworks', 'all'],
    queryFn: () => api.getCompetencyFrameworks(undefined, undefined, true),
  });

  const signMutation = useMutation({
    mutationFn: () => api.signReview(cycleId, employeeId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['form-review', cycleId, employeeId] });
    },
  });

  const handlePickPerson = (value: string) => setPickedId(value === myId ? '' : value);
  const handlePrintForm = () => window.print();
  const handleSignForm = () => signMutation.mutate();

  const people = useMemo(
    () => [
      { value: myId, label: 'My own review form' },
      ...(teamQuery.data ?? []).map((row) => ({
        value: row.employeeId,
        label: `${row.fullName} (${row.employeeCode})`,
      })),
    ],
    [myId, teamQuery.data],
  );

  if (!activeCycle || !currentUser) return <LoadingSkeleton className="h-48" />;
  if (personQuery.isError || reviewQuery.isError || goalsQuery.isError) {
    return <AlertBanner tone="error">Unable to load this review form.</AlertBanner>;
  }
  const person = personQuery.data;
  const goals = goalsQuery.data;
  const review = reviewQuery.data;
  if (!person || !goals || !review) return <LoadingSkeleton className="h-64" />;

  // A finished review keeps the competencies it was rated on; a review not yet rated shows the current list.
  const ratedIds = new Set(review.competencyRatings.map((r) => r.competencyItemId));
  const allItems = (frameworksQuery.data ?? []).flatMap((f) =>
    f.items.map((item) => ({ item, active: f.isActive })),
  );
  const competencies = (
    ratedIds.size > 0 ? allItems.filter((x) => ratedIds.has(x.item.id)) : allItems.filter((x) => x.active)
  ).map((x) => x.item);
  const rating = (itemId: string, level: ReviewLevel) =>
    review.competencyRatings.find((r) => r.competencyItemId === itemId && r.level === level)?.score ?? 0;
  const reviewedAt = review.l2SubmittedAtUtc ?? review.l1SubmittedAtUtc;
  const strengths = [review.l1Strengths, review.l2Strengths].filter(Boolean).join('\n');
  const growth = [review.l1GrowthAreas, review.l2GrowthAreas].filter(Boolean).join('\n');
  const managerSees = !isSelf || Boolean(review.overallRating || review.l1Strengths);
  const canEmployeeSign = isSelf && Boolean(review.calibratedAtUtc) && !review.employeeSignedAtUtc;
  const canManagerSign = !isSelf && Boolean(review.l1SubmittedAtUtc) && !review.managerSignedAtUtc;
  const period = activeCycle.reviewPeriodStart
    ? `${formatMonthYear(activeCycle.reviewPeriodStart)} to ${formatMonthYear(activeCycle.reviewPeriodEnd)}`
    : activeCycle.name;

  return (
    <PageShell data-testid="review-form-page">
      <PageHeader
        title="Review Form"
        subtitle="Everything for one person’s review in one place. It fills itself from People & Cycles, goals and reviews."
        actions={
          <Flex direction="row" gap="2" className="pp-print-hide">
            {people.length > 1 && (
              <Select
                options={people}
                value={employeeId}
                onValueChange={handlePickPerson}
                aria-label="Whose form"
              />
            )}
            <Button type="button" variant="secondary" onClick={handlePrintForm}>
              <Printer className="pp-icon-sm" /> Print
            </Button>
          </Flex>
        }
      />

      <Card direction="col" className="pp-review-form p-6">
        <h1 className="pp-form-title">Employee Performance Review Form</h1>

        <Section title="Employee Information">
          <Grid cols="1-sm-3" gap="4">
            <Field label="Employee name and ID">
              {person.fullName} · {person.employeeCode}
            </Field>
            <Field label="Job title">{person.designation}</Field>
            <Field label="Project or team">{person.departmentName}</Field>
            <Field label="Manager">{person.l1ManagerName ?? ''}</Field>
            <Field label="Review period">{period}</Field>
            <Field label="Date of review">
              {reviewedAt ? formatShortDate(reviewedAt) : 'Not reviewed yet'}
            </Field>
          </Grid>
        </Section>

        <Section title="1. Key Responsibilities & Goals">
          <Flex direction="col" gap="1">
            <span className="pp-label-muted">Primary responsibilities</span>
            {lines(person.keyResponsibilities).length === 0 ? (
              <span className="pp-muted-xs">Not filled in yet.</span>
            ) : (
              <ol className="pp-people-list">
                {lines(person.keyResponsibilities).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ol>
            )}
          </Flex>
          <TableContainer>
            <Table aria-label="Goals">
              <TableHeader>
                <TableRow>
                  <TableHead>Goal</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Progress</TableHead>
                  <TableHead>Manager rating</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {goals.kras.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4}>
                      <span className="pp-muted-xs">No goals for this cycle yet.</span>
                    </TableCell>
                  </TableRow>
                )}
                {goals.kras.map((kra, i) => (
                  <TableRow key={kra.id ?? i}>
                    <TableCell>
                      <Flex direction="col">
                        <span className="pp-strong">
                          Goal {i + 1}: {kra.title}
                        </span>
                        <span className="pp-muted-xs">{kra.description}</span>
                      </Flex>
                    </TableCell>
                    <TableCell>{goalCategoryLabel(kra.category)}</TableCell>
                    <TableCell>{goalProgressLabel(kra.status)}</TableCell>
                    <TableCell>
                      {kra.managerRating ? <StarRating value={kra.managerRating} label={kra.title} /> : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Section>

        <Section title="2. Performance Competencies">
          <p className="pp-muted-xs">Rate each area from 1 (needs improvement) to 5 (excellent).</p>
          <TableContainer>
            <Table aria-label="Competencies">
              <TableHeader>
                <TableRow>
                  <TableHead>Competency</TableHead>
                  <TableHead>Self rating</TableHead>
                  <TableHead>Manager rating</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {competencies.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{item.name}</TableCell>
                    <TableCell>
                      <StarRating value={rating(item.id, ReviewLevel.Self)} label={item.name} />
                    </TableCell>
                    <TableCell>
                      {managerSees ? (
                        <StarRating value={rating(item.id, ReviewLevel.L1)} label={item.name} />
                      ) : (
                        '—'
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {goals.kras.length > 0 && !managerSees && (
            <p className="pp-muted-xs">
              Your manager’s ratings and comments will appear here after your review is calibrated.
            </p>
          )}
        </Section>

        <Section title="3. Strengths">
          <p className="pp-form-text">{strengths || '—'}</p>
        </Section>
        <Section title="4. Areas for Improvement">
          <p className="pp-form-text">{growth || '—'}</p>
        </Section>
        <Section title="5. Professional Development Plan">
          <p className="pp-form-text">{review.developmentPlan || '—'}</p>
          <p className="pp-muted-xs">
            Career goals (Development Plan page):{' '}
            {idpQuery.data?.longTermGoals || idpQuery.data?.shortTermGoals || 'Not written yet'}
            {idpQuery.data?.managerSignedAtUtc
              ? ' · Signed by employee and manager'
              : idpQuery.data?.employeeSignedAtUtc
                ? ' · Signed by employee, waiting for manager'
                : ''}
          </p>
        </Section>

        <Section title="6. Overall Performance Rating">
          <Flex direction="col" gap="1">
            {OVERALL_RATINGS.map((label) => (
              <Flex key={label} direction="row" align="center" gap="2">
                <span className={review.overallRating === label ? 'pp-check-on' : 'pp-check-off'}>
                  {review.overallRating === label && <Check className="pp-icon-sm" />}
                </span>
                <span>{label}</span>
              </Flex>
            ))}
          </Flex>
          <Flex direction="col" gap="1">
            <span className="pp-label-muted">Overall comments</span>
            <p className="pp-form-text">{review.overallComments || '—'}</p>
          </Flex>
        </Section>

        <Section title="Sign-off">
          <Grid cols="1-sm-2" gap="4">
            <Flex direction="col" gap="2">
              <span className="pp-label-muted">Employee signature</span>
              {review.employeeSignedAtUtc ? (
                <span className="pp-sign-done">
                  {person.fullName} · {formatShortDate(review.employeeSignedAtUtc)}
                </span>
              ) : (
                <span className="pp-muted-xs">Not signed yet.</span>
              )}
              {canEmployeeSign && (
                <Button
                  type="button"
                  className="pp-print-hide"
                  onClick={handleSignForm}
                  disabled={signMutation.isPending}
                >
                  Sign as employee
                </Button>
              )}
            </Flex>
            <Flex direction="col" gap="2">
              <span className="pp-label-muted">Manager signature</span>
              {review.managerSignedAtUtc ? (
                <span className="pp-sign-done">
                  {person.l1ManagerName ?? 'Manager'} · {formatShortDate(review.managerSignedAtUtc)}
                </span>
              ) : (
                <span className="pp-muted-xs">Not signed yet.</span>
              )}
              {canManagerSign && (
                <Button
                  type="button"
                  className="pp-print-hide"
                  onClick={handleSignForm}
                  disabled={signMutation.isPending}
                >
                  Sign as manager
                </Button>
              )}
            </Flex>
          </Grid>
          {signMutation.isError && (
            <Toast tone="error">{getErrorMessage(signMutation.error, 'Could not sign the form.')}</Toast>
          )}
        </Section>
      </Card>
    </PageShell>
  );
}
