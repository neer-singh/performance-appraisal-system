import { StarRating } from '@/components/ui/StarRating';
import { usePermissions } from '@/context/usePermissions';
import { Toast } from '@/components/ui/Toast';
import { useCycleClosed } from '@/context/useCycleClosed';
import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { BadgeTone } from '@/types/enums';
import type { DirectoryEntry, FeedbackResultDto, FeedbackTaskDto } from '@/types/api';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Flex,
  Label,
  LoadingSkeleton,
  PageHeader,
  PageShell,
  Textarea,
} from '@/components/ui';
import { PersonSearch } from '@/components/ui/PersonSearch';

function TaskRow({ cycleId, task }: { cycleId: string; task: FeedbackTaskDto }) {
  const queryClient = useQueryClient();
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const cycleClosed = useCycleClosed();
  const submit = useMutation({
    mutationFn: () => api.submitFeedback(cycleId, task.id, { score, comment }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['feedback-tasks', cycleId] }),
  });

  const handlePickFeedbackStar = (value: number) => setScore(value);
  const handleCommentChange = (event: React.ChangeEvent<HTMLTextAreaElement>) =>
    setComment(event.target.value);
  const handleSubmitFeedbackTask = () => submit.mutate();

  return (
    <Flex direction="col" gap="3" className="pp-feedback-item">
      <Flex direction="row" justify="between" align="center" gap="2">
        <span className="pp-heading-sm">Feedback on {task.employeeName}</span>
        <Badge tone={task.submittedAtUtc ? BadgeTone.Emerald : BadgeTone.Amber}>
          {task.submittedAtUtc ? 'Submitted' : 'Awaiting your response'}
        </Badge>
      </Flex>
      {task.note && <p className="pp-hint-xs">{task.note}</p>}
      {!task.submittedAtUtc && !cycleClosed && (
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

/** Average, response rate and a 1-5 spread of the ratings that have come back. */
function RatingSummary({ results }: { results: FeedbackResultDto[] }) {
  const rated = results.filter((r) => r.submittedAtUtc && typeof r.score === 'number');
  if (results.length === 0) return null;
  const average = rated.length ? rated.reduce((sum, r) => sum + (r.score ?? 0), 0) / rated.length : null;

  return (
    <Flex direction="col" gap="3" className="pp-feedback-summary" data-testid="feedback-rating-summary">
      <Flex direction="row" wrap="wrap" gap="6">
        <Flex direction="col">
          <span className="pp-feedback-figure">{average === null ? '—' : average.toFixed(1)}</span>
          <span className="pp-hint-xs">Average rating out of 5</span>
        </Flex>
        <Flex direction="col">
          <span className="pp-feedback-figure">
            {rated.length} of {results.length}
          </span>
          <span className="pp-hint-xs">People have replied</span>
        </Flex>
      </Flex>
      <Flex direction="col" gap="1" aria-label="How the ratings are spread">
        {[5, 4, 3, 2, 1].map((score) => {
          const count = rated.filter((r) => r.score === score).length;
          const percent = rated.length ? Math.round((count / rated.length) * 100) : 0;
          return (
            <Flex key={score} direction="row" align="center" gap="2" className="pp-feedback-bar-row">
              <span className="pp-feedback-bar-label">{score} / 5</span>
              <Flex className="pp-feedback-bar-track">
                <Flex className="pp-feedback-bar-fill" style={{ width: `${percent}%` }} />
              </Flex>
              <span className="pp-feedback-bar-count">{count}</span>
            </Flex>
          );
        })}
      </Flex>
    </Flex>
  );
}

function ResultRow({ result }: { result: FeedbackResultDto }) {
  return (
    <Flex direction="col" gap="1" className="pp-feedback-card">
      <Flex direction="row" justify="between" align="center" gap="2">
        <span className="font-semibold">{result.providerName}</span>
        <Badge tone={result.submittedAtUtc ? BadgeTone.Emerald : BadgeTone.Amber}>
          {result.submittedAtUtc ? `${result.score} / 5` : 'Waiting'}
        </Badge>
      </Flex>
      {result.comment && <p>{result.comment}</p>}
      <p className="pp-hint-xs">Requested by {result.requestedByName}</p>
    </Flex>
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>Request feedback</CardTitle>
        <CardDescription>
          Only you, the employee&apos;s managers and Admin see the answers. The employee does not.
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        {Boolean(sent.data?.length) && (
          <Flex direction="col" gap="1" className="pp-feedback-quote">
            <span className="font-semibold">Requests you have sent</span>
            {sent.data?.map((item) => (
              <span key={item.employeeId}>
                {item.employeeName}: {item.answered} of {item.asked} answered
              </span>
            ))}
          </Flex>
        )}
        <PersonSearch
          id="feedback-employee"
          label="About whom"
          selected={employee}
          onChange={handleEmployeeChange}
          reportsOnly
          excludeIds={currentUser ? [currentUser.id] : []}
        />
        {employeeId && (
          <>
            {!cycleClosed && (
              <>
                <PersonSearch
                  id="feedback-providers"
                  label="Ask these people"
                  selected={providers}
                  onChange={handleProvidersChange}
                  multiple
                  excludeIds={[employeeId, ...(results.data ?? []).map((r) => r.providerId)]}
                />
                <Label htmlFor="feedback-note">Note to providers (optional)</Label>
                <Textarea id="feedback-note" maxLength={1000} value={note} onChange={handleNoteChange} />
                {request.isError && (
                  <Toast tone="error">{getErrorMessage(request.error, 'Unable to request feedback.')}</Toast>
                )}
                <Button disabled={providers.length === 0 || request.isPending} onClick={handleRequest}>
                  Send request
                </Button>
                {providers.length === 0 && <p className="pp-hint-xs">Choose at least one person to ask.</p>}
              </>
            )}
            {results.isError && (
              <AlertBanner tone="error">
                {getErrorMessage(results.error, 'Unable to load feedback.')}
              </AlertBanner>
            )}
            <RatingSummary results={results.data ?? []} />
            {(results.data ?? []).map((result) => (
              <ResultRow key={result.id} result={result} />
            ))}
            {results.data?.length === 0 && <p className="pp-hint-sm">No feedback requested yet.</p>}
          </>
        )}
      </CardContent>
    </Card>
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
      <PageHeader title="360 Degree Feedback" subtitle={activeCycle?.fiscalYear ?? ''} />
      {canRequest && <ManageFeedback cycleId={cycleId} />}
      <Card>
        <CardHeader>
          <CardTitle>Feedback asked of you</CardTitle>
          <CardDescription>Submitted feedback cannot be edited.</CardDescription>
        </CardHeader>
        <CardContent className="gap-3">
          {tasks.isError && <AlertBanner tone="error">Unable to load feedback requests.</AlertBanner>}
          {tasks.data?.length === 0 && <p className="pp-hint-sm">Nobody has asked for your feedback yet.</p>}
          {(tasks.data ?? []).map((task) => (
            <TaskRow key={task.id} cycleId={cycleId} task={task} />
          ))}
        </CardContent>
      </Card>
    </PageShell>
  );
}
