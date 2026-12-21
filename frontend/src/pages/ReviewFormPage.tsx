import { useOpenPerson } from '@/lib/openPerson';
import { NavTab } from '@/types/enums';
import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { usePermissions } from '@/context/usePermissions';
import { OVERALL_RATINGS } from '@/lib/reviewForm';
import { getManagerReviewLevel } from '@/lib/appraisalUtils';
import { useCycleClosed } from '@/context/useCycleClosed';
import { ManagerReviewEditor } from '@/pages/review/ManagerReviewEditor';
import { formatReviewPeriod, formatShortDate } from '@/lib/utils';
import { goalCategoryLabel, goalProgressLabel } from '@/lib/goalOptions';
import type { AppraisalReviewDto, GoalPlanDto } from '@/types/api';
import { AppraisalReviewStatus, ReviewLevel } from '@/types/enums';
import { Button } from '@/components/ui/Button';
import { StarRating, Stars } from '@/components/ui/StarRating';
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
import { PageShell, Section } from '@/components/ui/Shell';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Flex direction="col" gap="1">
      <span className="pp-label-muted">{label}</span>
      <span className="pp-people-value">{children || '—'}</span>
    </Flex>
  );
}

import { SignOffSection } from '@/pages/review/SignOffSection';

const lines = (text?: string | null) =>
  (text ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** The employee performance review form, filled from the live review. */
export function ReviewFormPage() {
  const { currentUser, activeCycle } = useAuth();
  const { can } = usePermissions();
  const cycleClosed = useCycleClosed();
  const cycleId = activeCycle?.id ?? '';
  const myId = currentUser?.id ?? '';
  const asked = useOpenPerson(NavTab.TeamReviewForm);
  const [pickedId, setPickedId] = useState(asked?.id ?? '');
  const teamTab = window.location.hash === `#${NavTab.TeamReviewForm}`;

  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId) && (can('goals.review') || can('people.read.all')),
    retry: false,
  });
  const employeeId = pickedId || (teamTab && teamQuery.data?.[0]?.employeeId) || myId;
  const isSelf = employeeId === myId;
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

  const handlePickPerson = (value: string) => setPickedId(value);
  const handlePrintForm = () => window.print();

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
  const period = formatReviewPeriod(activeCycle);
  // A manager whose turn it is fills the ratings right here; everyone else reads the form.
  const teamRow = teamQuery.data?.find((row) => row.employeeId === employeeId);
  const myLevel =
    can('reviews.private') &&
    (review.status === AppraisalReviewStatus.L1Submitted ||
      review.status === AppraisalReviewStatus.L2Submitted)
      ? ReviewLevel.L2
      : getManagerReviewLevel(teamRow?.relationship);
  const isMyTurn =
    review.status ===
    (myLevel === ReviewLevel.L1 ? AppraisalReviewStatus.SelfSubmitted : AppraisalReviewStatus.L1Submitted);
  const fillingFor = !isSelf && !cycleClosed && can('reviews.manage') && isMyTurn ? teamRow : undefined;

  return (
    <PageShell data-testid="review-form-page">
      <Flex direction="col" gap="4" className="pp-review-form">
        <PageHeader
          title="Employee Performance Review Form"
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

        {isSelf && !managerSees && (
          <AlertBanner tone="warning">
            Manager ratings and comments are shown to the employee only after calibration.
          </AlertBanner>
        )}

        {fillingFor ? (
          <ManagerReviewEditor selectedEmployee={fillingFor} />
        ) : (
          <>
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
                      <TableHead>Focus Area</TableHead>
                      <TableHead>Progress</TableHead>
                      <TableHead>Self rating</TableHead>
                      <TableHead>Manager rating</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {goals.kras.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5}>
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
                            {kra.performanceMeasure && (
                              <span className="pp-muted-xs">
                                Performance measure: {kra.performanceMeasure}
                              </span>
                            )}
                          </Flex>
                        </TableCell>
                        <TableCell>{goalCategoryLabel(kra.category)}</TableCell>
                        <TableCell>{goalProgressLabel(kra.status)}</TableCell>
                        <TableCell>
                          <Stars
                            value={review.selfRatings.find((r) => r.kraId === kra.id)?.score}
                            label={`${kra.title} (self)`}
                          />
                        </TableCell>
                        <TableCell>
                          {kra.managerRating ? (
                            <StarRating value={kra.managerRating} label={kra.title} />
                          ) : (
                            '—'
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              {review?.goalComments && (
                <>
                  <span className="pp-label-muted">Goal comments</span>
                  <p className="pp-form-text">{review.goalComments}</p>
                </>
              )}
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
              <Stars
                value={
                  review.overallRating
                    ? OVERALL_RATINGS.length - OVERALL_RATINGS.findIndex((x) => x === review.overallRating)
                    : null
                }
                label="overall rating"
              />
              {review.overallRating && <p className="pp-form-text">{review.overallRating}</p>}
              <Flex direction="col" gap="1">
                <span className="pp-label-muted">Overall comments</span>
                <p className="pp-form-text">{review.overallComments || '—'}</p>
              </Flex>
            </Section>

            <SignOffSection
              cycleId={cycleId}
              employeeId={employeeId}
              review={review}
              employeeName={person.fullName}
              managerName={person.l1ManagerName}
              isSelf={isSelf}
              queryKey={['form-review', cycleId, employeeId]}
            />
          </>
        )}
      </Flex>
    </PageShell>
  );
}
