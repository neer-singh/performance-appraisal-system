import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';

interface PeerRater {
  id: string;
  name: string;
  team: string;
  status: 'Completed' | 'Invited';
}

const INITIAL_RATERS: PeerRater[] = [
  { id: 'r1', name: 'Vikram S.', team: 'SRE · Cloud Infra', status: 'Completed' },
  { id: 'r2', name: 'Priya Nair', team: 'Senior SWE · Platform', status: 'Completed' },
  { id: 'r3', name: 'Rohan K.', team: 'API Gateway · Core', status: 'Completed' },
  { id: 'r4', name: 'Sneha D.', team: 'Product Eng · Auth', status: 'Completed' },
];

const THEMES = [
  { name: 'Architectural Clarity', score: 4.6, pct: 92 },
  { name: 'Cross-Team Unblocking', score: 4.4, pct: 88 },
  { name: 'Code Review Rigor', score: 4.5, pct: 90 },
];

export function Feedback360Page() {
  const { isPreviewMode } = useAuth();
  return isPreviewMode ? <PreviewFeedback360Page /> : <LiveFeedback360Page />;
}

function PreviewFeedback360Page() {
  const { currentUser, activeCycle } = useAuth();
  const [raters, setRaters] = useState<PeerRater[]>(INITIAL_RATERS);
  const [nominateOpen, setNominateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTeam, setNewTeam] = useState('');

  const completedCount = raters.filter((r) => r.status === 'Completed').length;
  const thresholdMet = completedCount >= 3;

  const handleNominate = () => {
    if (!newName.trim()) return;
    setRaters((prev) => [
      ...prev,
      {
        id: `r-${Date.now()}`,
        name: newName.trim(),
        team: newTeam.trim() || 'Engineering',
        status: 'Invited',
      },
    ]);
    setNewName('');
    setNewTeam('');
    setNominateOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#09090B]">360° Feedback</h1>
          <p className="text-sm text-[#52525B]">
            {currentUser?.fullName ?? 'Aarav Mehta'} · {activeCycle?.fiscalYear ?? 'FY 2026-27'} · Hard
            3-response anonymity guard
          </p>
        </div>
        <Button onClick={() => setNominateOpen(true)}>
          <Plus className="h-4 w-4" />
          <span>Nominate Peer</span>
        </Button>
      </div>

      {/* Anonymity Shield Header Card */}
      <Card>
        <CardContent className="flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#09090B]">
                Anonymity Shield · {thresholdMet ? 'Threshold Met' : 'Sealed (< 3 responses)'}
              </div>
              <p className="mt-0.5 text-xs text-[#52525B]">
                Minimum 3 submitted peer responses required before aggregated theme scores and quotes unseal.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="emerald">Unsealed · {completedCount}/3 peer responses</Badge>
            <Badge tone="slate">L1 Approved by Kavita Rao</Badge>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Peer Rater Nominations */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Peer Rater Nominations ({raters.length})</CardTitle>
            <div>
              <Badge tone="emerald">100% Threshold Met</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {raters.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E4E4E7] bg-[#F4F5F7]/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#09090B]">{r.name}</div>
                  <div className="text-[11px] text-[#52525B]">{r.team}</div>
                </div>
                <Badge tone={r.status === 'Completed' ? 'emerald' : 'amber'}>
                  {r.status === 'Completed' && <CheckCircle2 className="h-3 w-3" />}
                  <span>{r.status}</span>
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Right: Aggregated Theme Feedback */}
        <div className="space-y-5 lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle>Aggregated Theme Scores (Anonymized)</CardTitle>
              <CardDescription>Synthesized from {completedCount} peer responses</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {THEMES.map((t) => (
                <div key={t.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#09090B]">{t.name}</span>
                    <span className="font-mono font-bold text-[#E9292D]">{t.score.toFixed(1)} / 5.0</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#ECEEF2]">
                    <div className="h-full rounded-full bg-[#E9292D]" style={{ width: `${t.pct}%` }} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Anonymized Peer Quotes</CardTitle>
              <CardDescription>Individual attribution is stripped before display</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-l-4 border-[#E4E4E7] border-l-emerald-600 bg-[#F4F5F7]/50 p-4">
                <div className="text-[11px] font-bold tracking-wider text-emerald-700 uppercase">
                  Strengths
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#09090B]">
                  Consistently diagnoses distributed retry bottlenecks calmly during incidents and leaves
                  constructive architectural review notes.
                </p>
              </div>
              <div className="rounded-xl border border-l-4 border-[#E4E4E7] border-l-[#4338CA] bg-[#F4F5F7]/50 p-4">
                <div className="text-[11px] font-bold tracking-wider text-[#4338CA] uppercase">
                  Growth Opportunities
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#09090B]">
                  Share architecture RFC summaries earlier with downstream product teams before finalizing API
                  contract milestones.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal
        open={nominateOpen}
        onClose={() => setNominateOpen(false)}
        title="Nominate Peer Rater"
        description="Peers receive an anonymous invite once approved by your L1 manager."
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[#52525B]" htmlFor="peer-name">
              Peer Full Name
            </label>
            <input
              id="peer-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Arjun Patel"
              className="mt-1 w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-sm focus:border-[#E9292D] focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#52525B]" htmlFor="peer-team">
              Role &amp; Squad
            </label>
            <input
              id="peer-team"
              value={newTeam}
              onChange={(e) => setNewTeam(e.target.value)}
              placeholder="e.g., DevOps Engineer · Infra"
              className="mt-1 w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-sm focus:border-[#E9292D] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setNominateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleNominate}>Send Nomination</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function LiveFeedback360Page() {
  const { currentUser, activeCycle, devUsers, selectedUserId } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const canUseFeedback = currentUser?.role === 'Employee' || currentUser?.role === 'Manager';
  const nominationsQuery = useQuery({
    queryKey: ['my-peer-nominations', cycleId, selectedUserId],
    queryFn: () => api.getMyPeerNominations(cycleId),
    enabled: Boolean(cycleId && canUseFeedback),
  });
  const aggregateQuery = useQuery({
    queryKey: ['my-peer-aggregate', cycleId, selectedUserId],
    queryFn: () => api.getMyPeerFeedbackAggregate(cycleId),
    enabled: Boolean(cycleId && canUseFeedback),
  });
  const invitationsQuery = useQuery({
    queryKey: ['my-peer-feedback-invitations', cycleId, selectedUserId],
    queryFn: () => api.getMyPeerFeedbackInvitations(cycleId),
    enabled: Boolean(cycleId && canUseFeedback),
  });
  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId, selectedUserId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId && currentUser?.role === 'Manager'),
  });
  const [selectedPeers, setSelectedPeers] = useState<string[]>([]);
  const [nominateOpen, setNominateOpen] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [responses, setResponses] = useState<Record<string, { score: number; quote: string }>>({});
  const peers = devUsers.filter(
    (user) =>
      user.id !== currentUser?.id &&
      user.role !== 'Admin' &&
      user.id !== currentUser?.l1ManagerId &&
      user.id !== currentUser?.l2ManagerId,
  );
  const directReports = teamQuery.data?.filter((person) => person.relationship.startsWith('Direct')) ?? [];
  const effectiveEmployeeId = selectedEmployeeId || directReports[0]?.employeeId || '';
  const approvalQuery = useQuery({
    queryKey: ['peer-nominations-for-approval', cycleId, effectiveEmployeeId],
    queryFn: () => api.getPeerNominationsForEmployee(cycleId, effectiveEmployeeId),
    enabled: Boolean(cycleId && effectiveEmployeeId && currentUser?.role === 'Manager'),
  });
  const nominationMutation = useMutation({
    mutationFn: () => api.nominatePeers(cycleId, selectedPeers),
    onSuccess: async () => {
      setSelectedPeers([]);
      setNominateOpen(false);
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['my-peer-nominations', cycleId] });
    },
    onError: (error) => setActionError(error instanceof Error ? error.message : 'Unable to nominate peers.'),
  });
  const decisionMutation = useMutation({
    mutationFn: ({ nominationId, approve }: { nominationId: string; approve: boolean }) =>
      api.decidePeerNomination(cycleId, nominationId, approve),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({
        queryKey: ['peer-nominations-for-approval', cycleId, effectiveEmployeeId],
      });
    },
    onError: (error) =>
      setActionError(error instanceof Error ? error.message : 'Unable to update nomination.'),
  });
  const responseMutation = useMutation({
    mutationFn: ({ nominationId, score, quote }: { nominationId: string; score: number; quote: string }) =>
      api.submitPeerFeedback(cycleId, nominationId, { score, quote }),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['my-peer-feedback-invitations', cycleId] });
    },
    onError: (error) =>
      setActionError(error instanceof Error ? error.message : 'Unable to submit peer feedback.'),
  });

  if (
    nominationsQuery.isLoading ||
    aggregateQuery.isLoading ||
    invitationsQuery.isLoading ||
    (currentUser?.role === 'Manager' && teamQuery.isLoading)
  ) {
    return <div className="h-72 animate-pulse rounded-2xl bg-zinc-200/70" />;
  }
  if (!canUseFeedback)
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600">
        360° feedback is available to employees and managers.
      </div>
    );
  if (
    nominationsQuery.isError ||
    aggregateQuery.isError ||
    invitationsQuery.isError ||
    (currentUser?.role === 'Manager' && teamQuery.isError)
  ) {
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Unable to load 360° feedback data.
      </div>
    );
  }

  const aggregate = aggregateQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#09090B]">360° Feedback</h1>
          <p className="text-sm text-[#52525B]">
            {currentUser?.fullName} · {activeCycle?.fiscalYear} · persisted anonymous feedback
          </p>
        </div>
        {currentUser?.role !== 'Admin' && (
          <Button onClick={() => setNominateOpen(true)} disabled={peers.length === 0}>
            <Plus className="h-4 w-4" />
            <span>Nominate Peers</span>
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="font-bold">
                {aggregate?.available ? 'Anonymity Threshold Met' : 'Feedback Sealed'}
              </div>
              <p className="text-xs text-[#52525B]">
                Scores remain hidden until at least three approved peer responses are submitted. Free-text
                quotes are not shown.
              </p>
            </div>
          </div>
          <Badge tone={aggregate?.available ? 'emerald' : 'amber'}>
            {aggregate?.responseCount ?? 0}/3 responses
          </Badge>
        </CardContent>
      </Card>

      {aggregate?.available && (
        <Card>
          <CardHeader>
            <CardTitle>Anonymous Feedback Aggregate</CardTitle>
            <CardDescription>Individual responses and free-text content are withheld.</CardDescription>
          </CardHeader>
          <CardContent className="flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-[#E9292D]">
              {aggregate.averageScore?.toFixed(2)}
            </span>
            <span className="text-sm text-[#52525B]">/ 5.00 · {aggregate.responseCount} responses</span>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>My Peer Nominations</CardTitle>
          <CardDescription>Nominee identities are not included in this employee-facing list.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {(nominationsQuery.data ?? []).length === 0 && (
            <p className="text-sm text-[#71717A]">No peer nominations yet.</p>
          )}
          {(nominationsQuery.data ?? []).map((nomination, index) => (
            <div
              key={nomination.id}
              className="flex items-center justify-between rounded-xl border border-[#E4E4E7] p-3 text-sm"
            >
              <span>Peer nomination {index + 1}</span>
              <Badge
                tone={
                  nomination.status === 'Approved'
                    ? 'emerald'
                    : nomination.status === 'Rejected'
                      ? 'slate'
                      : 'amber'
                }
              >
                {nomination.status}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Feedback Invitations</CardTitle>
          <CardDescription>
            Only manager-approved invitations are shown. Submitted feedback cannot be edited.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {(invitationsQuery.data ?? []).length === 0 && (
            <p className="text-sm text-[#71717A]">No approved peer-feedback invitations.</p>
          )}
          {(invitationsQuery.data ?? []).map((invitation) => {
            const response = responses[invitation.id] ?? { score: 3, quote: '' };
            const employeeName =
              devUsers.find((user) => user.id === invitation.employeeId)?.fullName ?? 'A colleague';
            return (
              <div key={invitation.id} className="space-y-3 rounded-xl border border-zinc-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">Feedback requested for {employeeName}</span>
                  <Badge tone={invitation.hasSubmitted ? 'emerald' : 'amber'}>
                    {invitation.hasSubmitted ? 'Submitted' : 'Awaiting your response'}
                  </Badge>
                </div>
                {!invitation.hasSubmitted && (
                  <div className="grid gap-2 md:grid-cols-[auto_1fr_auto] md:items-end">
                    <label className="text-xs">
                      Score
                      <select
                        aria-label={`Feedback score for ${employeeName}`}
                        value={response.score}
                        onChange={(event) =>
                          setResponses((previous) => ({
                            ...previous,
                            [invitation.id]: { ...response, score: Number(event.target.value) },
                          }))
                        }
                        className="mt-1 min-h-9 rounded-lg border border-zinc-200 bg-white px-2"
                      >
                        {[1, 2, 3, 4, 5].map((score) => (
                          <option key={score} value={score}>
                            {score} / 5
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs">
                      Constructive feedback
                      <textarea
                        aria-label={`Feedback comment for ${employeeName}`}
                        maxLength={2000}
                        value={response.quote}
                        onChange={(event) =>
                          setResponses((previous) => ({
                            ...previous,
                            [invitation.id]: { ...response, quote: event.target.value },
                          }))
                        }
                        className="mt-1 min-h-9 w-full rounded-lg border border-zinc-200 p-2 text-sm"
                      />
                    </label>
                    <Button
                      size="sm"
                      disabled={!response.quote.trim() || responseMutation.isPending}
                      onClick={() => responseMutation.mutate({ nominationId: invitation.id, ...response })}
                    >
                      Submit Feedback
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {currentUser?.role === 'Manager' && directReports.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Approve Direct-Report Nominations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <select
              aria-label="Select employee for peer nomination approval"
              value={effectiveEmployeeId}
              onChange={(event) => setSelectedEmployeeId(event.target.value)}
              className="min-h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm"
            >
              {directReports.map((person) => (
                <option key={person.employeeId} value={person.employeeId}>
                  {person.fullName}
                </option>
              ))}
            </select>
            {approvalQuery.isLoading && <div className="h-16 animate-pulse rounded-xl bg-zinc-100" />}
            {approvalQuery.isError && (
              <div role="alert" className="text-sm text-red-700">
                Unable to load nominations for approval.
              </div>
            )}
            {(approvalQuery.data ?? []).map((nomination) => (
              <div
                key={nomination.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 p-3"
              >
                <span className="text-xs">
                  Peer nominee ·{' '}
                  {devUsers.find((user) => user.id === nomination.reviewerId)?.fullName ??
                    nomination.reviewerId}
                </span>
                <div className="flex items-center gap-2">
                  <Badge tone={nomination.status === 'PendingL1' ? 'amber' : 'emerald'}>
                    {nomination.status}
                  </Badge>
                  {nomination.status === 'PendingL1' && (
                    <>
                      <Button
                        size="sm"
                        onClick={() =>
                          decisionMutation.mutate({ nominationId: nomination.id, approve: true })
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          decisionMutation.mutate({ nominationId: nomination.id, approve: false })
                        }
                      >
                        Reject
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {actionError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {actionError}
        </div>
      )}

      <Modal
        open={nominateOpen}
        onClose={() => setNominateOpen(false)}
        title="Nominate Peer Raters"
        description="Nominate peers across teams. Anonymous scores stay sealed until at least 3 approved responses are submitted."
      >
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {peers.map((peer) => (
            <label
              key={peer.id}
              className="flex items-center gap-2 rounded-lg border border-zinc-200 p-2 text-sm"
            >
              <input
                type="checkbox"
                checked={selectedPeers.includes(peer.id)}
                onChange={(event) =>
                  setSelectedPeers((previous) =>
                    event.target.checked ? [...previous, peer.id] : previous.filter((id) => id !== peer.id),
                  )
                }
              />
              <span>
                {peer.fullName} · {peer.designation} ({peer.departmentName})
              </span>
            </label>
          ))}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setNominateOpen(false)}>
            Cancel
          </Button>
          <Button
            disabled={selectedPeers.length === 0 || nominationMutation.isPending}
            onClick={() => nominationMutation.mutate()}
          >
            {nominationMutation.isPending
              ? 'Submitting…'
              : `Submit ${selectedPeers.length} Nomination${selectedPeers.length === 1 ? '' : 's'}`}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
