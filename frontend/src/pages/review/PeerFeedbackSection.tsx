import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Stars } from '@/components/ui/StarRating';
import {
  Badge,
  Section,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import { BadgeTone } from '@/types/enums';

/** 360 degree feedback about this person, beside the manager's review. The person never sees it. */
export function PeerFeedbackSection({
  cycleId,
  employeeId,
  name,
}: {
  cycleId: string;
  employeeId: string;
  name: string;
}) {
  const feedback = useQuery({
    queryKey: ['feedback-results', cycleId, employeeId],
    queryFn: () => api.getFeedbackResults(cycleId, employeeId),
    retry: false,
  });
  const replies = (feedback.data ?? []).filter((item) => item.score);
  if (!replies.length) return null;
  const average = replies.reduce((sum, item) => sum + (item.score ?? 0), 0) / replies.length;

  return (
    <Section
      title={`360 feedback about ${name}`}
      actions={<Badge tone={BadgeTone.Crimson}>Hidden from the employee</Badge>}
    >
      <p className="pp-hint-sm">
        {replies.length} {replies.length === 1 ? 'person' : 'people'} replied · average{' '}
        <Stars value={average} label="360 average" showValue />
      </p>
      <TableContainer>
        <Table aria-label="360 feedback" className="min-w-0">
          <TableHeader>
            <TableRow>
              <TableHead>From</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Comment</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {replies.map((item) => (
              <TableRow key={item.id}>
                <TableCell>{item.providerName}</TableCell>
                <TableCell>
                  <Stars value={item.score} label={item.providerName} />
                </TableCell>
                <TableCell>{item.comment}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Section>
  );
}
