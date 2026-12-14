import { useCycleClosed } from '@/context/useCycleClosed';
import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { BadgeTone, UserRole } from '@/types/enums';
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
  Select,
  Textarea,
} from '@/components/ui';
import { PersonSearch } from '@/components/ui/PersonSearch';

const SCORES = [1, 2, 3, 4, 5].map((score) => ({ value: String(score), label: `${score} / 5` }));

function TaskRow({ cycleId, task }: { cycleId: string; task: FeedbackTaskDto }) {
  const queryClient = useQueryClient();
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const cycleClosed = useCycleClosed();
  const submit = useMutation({
    mutationFn: () => api.submitFeedback(cycleId, task.id, { score, comment }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['feedback-tasks', cycleId] }),
  });

  const handleScoreChange = (value: string) => setScore(Number(value));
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
          <Select
            value={score ? String(score) : ''}
            placeholder="Select rating"
            onValueChange={handleScoreChange}
            aria-label={`Rating for ${task.employeeName}`}
            className="w-32"
            options={SCORES}
          />
          <Textarea
            aria-label={`Feedback comment for ${task.employeeName}`}
            maxLength={2000}
            value={comment}
            onChange={handleCommentChange}
            placeholder="Choose a rating and write a comment"
          />
          {submit.isError && (
            <AlertBanner tone="error">
              {getErrorMessage(submit.error, 'Unable to submit feedback.')}
            </AlertBanner>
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
                  <AlertBanner tone="error">
                    {getErrorMessage(request.error, 'Unable to request feedback.')}
                  </AlertBanner>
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
  const { currentUser, activeCycle } = useAuth();
  const cycleId = activeCycle?.id ?? '';
  const tasks = useQuery({
    queryKey: ['feedback-tasks', cycleId],
    queryFn: () => api.getMyFeedbackTasks(cycleId),
    enabled: Boolean(cycleId),
  });
  const canRequest = currentUser?.role === UserRole.Manager || currentUser?.role === UserRole.Admin;

  if (tasks.isLoading) return <LoadingSkeleton className="h-72" />;

  return (
    <PageShell data-testid="feedback-360-page">
      <PageHeader title="360° Feedback" subtitle={activeCycle?.fiscalYear ?? ''} />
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
