import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { AppraisalReviewStatus, ReviewLevel } from '@/types/enums';
import type { EmployeeProfile } from '@/types/api';
import { Stars } from '@/components/ui/StarRating';
import {
  Section,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';

/** The person's competency ratings from this cycle's review, shown above their development plan. */
export function CompetencyRatingsTable({
  cycleId,
  person,
  isSelf,
}: {
  cycleId: string;
  person: EmployeeProfile;
  isSelf: boolean;
}) {
  const frameworks = useQuery({
    queryKey: ['competency-frameworks', person.departmentId, person.role],
    queryFn: () => api.getCompetencyFrameworks(person.departmentId ?? undefined, person.role),
  });
  const review = useQuery({
    queryKey: ['idp-review', cycleId, person.id, isSelf],
    queryFn: () =>
      isSelf ? api.getMyAppraisalReview(cycleId) : api.getEmployeeAppraisalReview(cycleId, person.id),
    retry: false,
  });
  const items = frameworks.data?.flatMap((framework) => framework.items) ?? [];
  if (!items.length) return null;

  // The person sees the manager's ratings only once the review is final.
  const hideManager = isSelf && review.data?.status !== AppraisalReviewStatus.Calibrated;
  const scoreAt = (itemId: string, level: ReviewLevel) =>
    review.data?.competencyRatings?.find((r) => r.competencyItemId === itemId && r.level === level)?.score;

  return (
    <Section title={isSelf ? 'Your competency ratings' : 'Competency ratings'}>
      <TableContainer>
        <Table aria-label="Competency ratings" className="min-w-0">
          <TableHeader>
            <TableRow>
              <TableHead>Competency</TableHead>
              <TableHead>Self rating</TableHead>
              <TableHead>Manager rating</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id}>
                <TableCell>{item.name}</TableCell>
                <TableCell>
                  <Stars value={scoreAt(item.id, ReviewLevel.Self)} label={`${item.name} (self)`} />
                </TableCell>
                <TableCell>
                  {hideManager ? (
                    'After final rating'
                  ) : (
                    <Stars value={scoreAt(item.id, ReviewLevel.L1)} label={`${item.name} (manager)`} />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Section>
  );
}
