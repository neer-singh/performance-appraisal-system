import { StarRating, Stars } from '@/components/ui/StarRating';
import { usePermissions } from '@/context/usePermissions';
import { Toast } from '@/components/ui/Toast';
import { useCycleClosed } from '@/context/useCycleClosed';
import React, { useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { BadgeTone } from '@/types/enums';
import { PERFORMANCE_BANDS } from '@/lib/appraisalUtils';
import type { DirectoryEntry, FeedbackResultDto, FeedbackTaskDto } from '@/types/api';
import {
  AlertBanner,
  Badge,
  Button,
  Flex,
  Grid,
  Label,
  LoadingSkeleton,
  PageHeader,
  PageShell,
  Section,
  StatRow,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '@/components/ui';
import { PersonSearch } from '@/components/ui/PersonSearch';

function TaskRow({ cycleId, task }: { cycleId: string; task: FeedbackTaskDto }) {
  const queryClient = useQueryClient();
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const cycleClosed = useCycleClosed();
  const [open, setOpen] = useState(false);
  const submit = useMutation({
    mutationFn: () => api.submitFeedback(cycleId, task.id, { score, comment }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['feedback-tasks', cycleId] }),
  });

  const handleOpenFeedbackForm = () => setOpen(true);
  const handlePickFeedbackStar = (value: number) => setScore(value);
  const handleCommentChange = (event: React.ChangeEvent<HTMLTextAreaElement>) =>
    setComment(event.target.value);
  const handleSubmitFeedbackTask = () => submit.mutate();

  return (
    <Flex direction="col" gap="4" className="pp-feedback-item">
      <Flex direction="row" justify="between" align="center" gap="2">
        <span className="pp-heading-sm">Feedback on {task.employeeName}</span>
        <Badge tone={task.submittedAtUtc ? BadgeTone.Emerald : BadgeTone.Amber}>
          {task.submittedAtUtc ? 'Submitted' : 'Awaiting your response'}
        </Badge>
      </Flex>
      {task.note && <p className="pp-hint-xs">{task.note}</p>}
      {!task.submittedAtUtc && !cycleClosed && !open && (
        <Button
          size="sm"
          variant="secondary"
          className="self-start"
          aria-label={`Give feedback on ${task.employeeName}`}
          onClick={handleOpenFeedbackForm}
        >
          Give feedback
        </Button>
      )}
      {!task.submittedAtUtc && !cycleClosed && open && (
        <>
          <StarRating value={score} label={task.employeeName} handlePickStar={handlePickFeedbackStar} />
          <Textarea
            aria-label={`Feedback comment for ${task.employeeName}`}
            maxLength={2000}
            value={comment}
            onChange={handleCommentChange}
            placeholder="Choose a rating and write a comment"
          />
          {submit.isError && (
            <Toast tone="error">{getErrorMessage(submit.error, 'Unable to submit feedback.')}</Toast>
          )}
          <Button
            size="sm"
            disabled={!score || !comment.trim() || submit.isPending}
            onClick={handleSubmitFeedbackTask}
          >
            Submit Feedback
          </Button>
        </>
      )}
    </Flex>
  );
}

/** How the returned ratings are spread over the 1 to 5 scale. */
function RatingSpread({ rated }: { rated: FeedbackResultDto[] }) {
  return (
    <Section title="How the ratings are spread" data-testid="feedback-rating-summary">
      {PERFORMANCE_BANDS.map(({ band, label }) => {
        const count = rated.filter((r) => r.score === band).length;
        const percent = rated.length ? Math.round((count / rated.length) * 100) : 0;
        return (
          <Flex key={band} direction="row" align="center" gap="2" className="pp-feedback-bar-row">
            <span className="pp-feedback-bar-label">
              <Stars value={band} label={label} />
            </span>
            <Flex className="pp-feedback-bar-track">
              <Flex className="pp-feedback-bar-fill" style={{ width: `${percent}%` }} />
            </Flex>
            <span className="pp-feedback-bar-count">{count}</span>
          </Flex>
        );
      })}
    </Section>
  );
}

/** Manager chain and Admin: request feedback about someone and read what comes back. */
function ManageFeedback({ cycleId }: { cycleId: string }) {
  const { currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [employee, setEmployee] = useState<DirectoryEntry[]>([]);
  const [providers, setProviders] = useState<DirectoryEntry[]>([]);
  const [note, setNote] = useState('');
  const cycleClosed = useCycleClosed();
  const employeeId = employee[0]?.id ?? '';
  const sent = useQuery({
    queryKey: ['feedback-sent', cycleId],
    queryFn: () => api.getFeedbackSent(cycleId),
    enabled: Boolean(cycleId),
  });
  const results = useQuery({
    queryKey: ['feedback-results', cycleId, employeeId],
    queryFn: () => api.getFeedbackResults(cycleId, employeeId),
    enabled: Boolean(employeeId),
  });
  const everyone = useQueries({
    queries: (employeeId ? [] : (sent.data ?? [])).map((item) => ({
      queryKey: ['feedback-results', cycleId, item.employeeId],
      queryFn: () => api.getFeedbackResults(cycleId, item.employeeId),
    })),
  });
  const request = useMutation({
    mutationFn: () =>
      api.requestFeedback(cycleId, employeeId, { providerIds: providers.map((p) => p.id), note }),
    onSuccess: async () => {
      setProviders([]);
      setNote('');
      await queryClient.invalidateQueries({ queryKey: ['feedback-sent', cycleId] });
      await queryClient.invalidateQueries({ queryKey: ['feedback-results', cycleId, employeeId] });
    },
  });

  const handleEmployeeChange = (next: DirectoryEntry[]) => {
    setEmployee(next);
    setProviders([]);
    request.reset();
  };
  const handleNoteChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => setNote(event.target.value);
  const handleRequest = () => request.mutate();
  const handleProvidersChange = (next: DirectoryEntry[]) => setProviders(next);

  const rows = results.data ?? [];
  const shown = employeeId
    ? rows.map((result) => ({ ...result, about: employee[0]?.fullName ?? '' }))
    : everyone.flatMap((query, index) =>
        (query.data ?? []).map((result) => ({ ...result, about: sent.data?.[index]?.employeeName ?? '' })),
      );
  const failed = results.error ?? everyone.find((query) => query.error)?.error;
  const rated = shown.filter((r) => r.submittedAtUtc && typeof r.score === 'number');
  const average = rated.length ? rated.reduce((sum, r) => sum + (r.score ?? 0), 0) / rated.length : null;

  return (
    <>
      <AlertBanner tone="warning">
        Feedback is visible only to the employee’s manager, that manager’s manager and Admin. The employee
        never sees it.
      </AlertBanner>

      <StatRow
        stats={[
          {
            label: 'People have replied',
            value: shown.length ? `${rated.length} of ${shown.length}` : '—',
          },
          {
            label: 'Average rating',
            value: <Stars value={average} label="average feedback" showValue />,
          },
        ]}
      />

      <Grid cols="1-xl-2" gap="4" align="start">
        <Section title="Request feedback">
          <PersonSearch
            id="feedback-employee"
            label="About whom"
            selected={employee}
            onChange={handleEmployeeChange}
            reportsOnly
            excludeIds={currentUser ? [currentUser.id] : []}
          />
          {!cycleClosed && (
            <>
              <PersonSearch
                id="feedback-providers"
                label="Ask these people"
                selected={providers}
                onChange={handleProvidersChange}
                multiple
                excludeIds={[employeeId, ...rows.map((r) => r.providerId)].filter(Boolean)}
              />
              <Label htmlFor="feedback-note">Note to providers (optional)</Label>
              <Textarea id="feedback-note" maxLength={1000} value={note} onChange={handleNoteChange} />
              {request.isError && (
                <Toast tone="error">{getErrorMessage(request.error, 'Unable to request feedback.')}</Toast>
              )}
              <Button
                className="self-start"
                disabled={!employeeId || providers.length === 0 || request.isPending}
                onClick={handleRequest}
              >
                Send request
              </Button>
              {(!employeeId || providers.length === 0) && (
                <p className="pp-hint-xs">Choose who it is about and at least one person to ask.</p>
              )}
            </>
          )}
        </Section>
        <RatingSpread rated={rated} />
      </Grid>

      <Section title="Requests you have sent">
        {failed && (
          <AlertBanner tone="error">{getErrorMessage(failed, 'Unable to load feedback.')}</AlertBanner>
        )}
        {!employeeId && !sent.data?.length && (
          <p className="pp-hint-sm">You have not asked for feedback yet.</p>
        )}
        {employeeId && results.data?.length === 0 && <p className="pp-hint-sm">No feedback requested yet.</p>}
        {shown.length > 0 && (
          <TableContainer>
            <Table aria-label="Requests you have sent">
              <TableHeader>
                <TableRow>
                  <TableHead>About</TableHead>
                  <TableHead>Asked</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Rating</TableHead>
                  <TableHead>Comment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((result) => (
                  <TableRow key={result.id}>
                    <TableCell>{result.about}</TableCell>
                    <TableCell>{result.providerName}</TableCell>
                    <TableCell>
                      <Badge tone={result.submittedAtUtc ? BadgeTone.Emerald : BadgeTone.Amber}>
                        {result.submittedAtUtc ? 'Submitted' : 'Pending'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Stars value={result.submittedAtUtc ? result.score : null} label="feedback" />
                    </TableCell>
                    <TableCell>{result.comment || '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Section>
    </>
  );
}

export function Feedback360Page() {
  const { activeCycle } = useAuth();
  const cycleId = activeCycle?.id ?? '';
  const tasks = useQuery({
    queryKey: ['feedback-tasks', cycleId],
    queryFn: () => api.getMyFeedbackTasks(cycleId),
    enabled: Boolean(cycleId),
  });
  const { can } = usePermissions();
  const canRequest = can('feedback.request');

  if (tasks.isLoading) return <LoadingSkeleton className="h-72" />;

  return (
    <PageShell data-testid="feedback-360-page">
      <PageHeader
        title="360 Degree Feedback"
        subtitle={
          canRequest ? 'Ask anyone for feedback about people in your team.' : (activeCycle?.fiscalYear ?? '')
        }
      />
      {canRequest && <ManageFeedback cycleId={cycleId} />}
      <Section title="Feedback asked of you" description="Submitted feedback cannot be edited.">
        {tasks.isError && <AlertBanner tone="error">Unable to load feedback requests.</AlertBanner>}
        {tasks.data?.length === 0 && <p className="pp-hint-sm">Nobody has asked for your feedback yet.</p>}
        {(tasks.data ?? []).map((task) => (
          <TaskRow key={task.id} cycleId={cycleId} task={task} />
        ))}
      </Section>
    </PageShell>
  );
}
