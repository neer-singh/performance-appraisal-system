import { PageShell } from '@/components/ui/Shell';
import { Checkbox, Input, Label, Textarea } from '@/components/ui/Form';
import { Select } from '@/components/ui/Select';
import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { formatScore, getErrorMessage } from '@/lib/utils';
import { BadgeTone, UserRole } from '@/types/enums';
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
  Grid,
  LoadingSkeleton,
  Modal,
  PageHeader,
} from '@/components/ui';
import type { EmployeeProfile, PeerFeedbackInvitationDto, PeerNominationDto } from '@/types/api';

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

const FEEDBACK_SCORES = [1, 2, 3, 4, 5] as const;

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

  const handleOpenPreviewNominateModal = () => {
    setNominateOpen(true);
  };

  const handleClosePreviewNominateModal = () => {
    setNominateOpen(false);
  };

  const handlePreviewPeerNameChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setNewName(event.target.value);
  };

  const handlePreviewPeerTeamChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setNewTeam(event.target.value);
  };

  const handleNominatePreviewPeer = () => {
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
    <PageShell data-testid="feedback-360-page">
      <PageHeader
        title="360° Feedback"
        subtitle={`${currentUser?.fullName ?? 'Aarav Mehta'} · ${activeCycle?.fiscalYear ?? 'FY 2026-27'} · Hard 3-response anonymity guard`}
        actions={
          <Button onClick={handleOpenPreviewNominateModal}>
            <Plus className="h-4 w-4" />
            <span>Nominate Peer</span>
          </Button>
        }
      />

      {/* Anonymity Shield Header Card */}
      <Card>
        <CardContent>
          <Flex direction="col-sm-row" align="start" justify="between" gap="3" className="md:items-center">
            <Flex direction="row" align="start" gap="3">
              <Flex
                align="center"
                justify="center"
                className="h-10 w-10 shrink-0 rounded-xl bg-emerald-50 text-emerald-700"
              >
                <ShieldCheck className="h-5 w-5" />
              </Flex>
              <Flex direction="col">
                <Flex className="text-sm font-bold text-foreground">
                  Anonymity Shield · {thresholdMet ? 'Threshold Met' : 'Sealed (< 3 responses)'}
                </Flex>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Minimum 3 submitted peer responses required before aggregated theme scores and quotes
                  unseal.
                </p>
              </Flex>
            </Flex>

            <Flex direction="row" align="center" wrap="wrap" gap="2">
              <Badge tone={BadgeTone.Emerald}>Unsealed · {completedCount}/3 peer responses</Badge>
              <Badge tone={BadgeTone.Slate}>L1 Approved by Kavita Rao</Badge>
            </Flex>
          </Flex>
        </CardContent>
      </Card>

      <Grid cols="1" gap="6" className="lg:grid-cols-12">
        {/* Left: Peer Rater Nominations */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Peer Rater Nominations ({raters.length})</CardTitle>
            <Flex>
              <Badge tone={BadgeTone.Emerald}>100% Threshold Met</Badge>
            </Flex>
          </CardHeader>
          <CardContent className="gap-3">
            {raters.map((r) => (
              <Flex
                direction="row"
                key={r.id}
                align="center"
                justify="between"
                gap="2"
                className="rounded-xl border border-border bg-muted/60 px-3.5 py-2.5"
              >
                <Flex direction="col" className="min-w-0">
                  <Flex className="text-xs font-bold text-foreground">{r.name}</Flex>
                  <Flex className="text-[11px] text-muted-foreground">{r.team}</Flex>
                </Flex>
                <Badge tone={r.status === 'Completed' ? BadgeTone.Emerald : BadgeTone.Amber}>
                  {r.status === 'Completed' && <CheckCircle2 className="h-3 w-3" />}
                  <span>{r.status}</span>
                </Badge>
              </Flex>
            ))}
          </CardContent>
        </Card>

        {/* Right: Aggregated Theme Feedback */}
        <Flex className="gap-5 lg:col-span-8" direction="col">
          <Card>
            <CardHeader>
              <CardTitle>Aggregated Theme Scores (Anonymized)</CardTitle>
              <CardDescription>Synthesized from {completedCount} peer responses</CardDescription>
            </CardHeader>
            <CardContent className="gap-4">
              {THEMES.map((t) => (
                <Flex key={t.name} className="gap-1.5" direction="col">
                  <Flex direction="row" align="center" justify="between" className="text-xs">
                    <span className="font-semibold text-foreground">{t.name}</span>
                    <span className="font-mono font-bold text-primary">{t.score.toFixed(1)} / 5.0</span>
                  </Flex>
                  <Flex className="h-2.5 w-full overflow-hidden rounded-full bg-accent">
                    <Flex className="h-full rounded-full bg-primary" style={{ width: `${t.pct}%` }} />
                  </Flex>
                </Flex>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Anonymized Peer Quotes</CardTitle>
              <CardDescription>Individual attribution is stripped before display</CardDescription>
            </CardHeader>
            <CardContent>
              <Grid cols="1-md-2" gap="4">
                <Flex
                  direction="col"
                  className="rounded-xl border border-l-4 border-border border-l-emerald-600 bg-muted/50 p-4"
                >
                  <Flex className="text-[11px] font-bold tracking-wider text-emerald-700 uppercase">
                    Strengths
                  </Flex>
                  <p className="mt-1.5 text-xs leading-relaxed text-foreground">
                    Consistently diagnoses distributed retry bottlenecks calmly during incidents and leaves
                    constructive architectural review notes.
                  </p>
                </Flex>
                <Flex
                  direction="col"
                  className="rounded-xl border border-l-4 border-border border-l-secondary bg-muted/50 p-4"
                >
                  <Flex className="text-[11px] font-bold tracking-wider text-secondary uppercase">
                    Growth Opportunities
                  </Flex>
                  <p className="mt-1.5 text-xs leading-relaxed text-foreground">
                    Share architecture RFC summaries earlier with downstream product teams before finalizing
                    API contract milestones.
                  </p>
                </Flex>
              </Grid>
            </CardContent>
          </Card>
        </Flex>
      </Grid>

      <Modal
        open={nominateOpen}
        onClose={handleClosePreviewNominateModal}
        title="Nominate Peer Rater"
        description="Peers receive an anonymous invite once approved by your L1 manager."
      >
        <Flex className="gap-3" direction="col">
          <Flex direction="col">
            <Label htmlFor="peer-name">Peer Full Name</Label>
            <Input
              id="peer-name"
              value={newName}
              onChange={handlePreviewPeerNameChange}
              placeholder="e.g., Arjun Patel"
            />
          </Flex>
          <Flex direction="col">
            <Label htmlFor="peer-team">Role &amp; Squad</Label>
            <Input
              id="peer-team"
              value={newTeam}
              onChange={handlePreviewPeerTeamChange}
              placeholder="e.g., DevOps Engineer · Infra"
            />
          </Flex>
          <Flex direction="row" justify="end" gap="2" className="pt-2">
            <Button variant="secondary" onClick={handleClosePreviewNominateModal}>
              Cancel
            </Button>
            <Button onClick={handleNominatePreviewPeer}>Send Nomination</Button>
          </Flex>
        </Flex>
      </Modal>
    </PageShell>
  );
}

function FeedbackInvitationCard({
  invitation,
  employeeName,
  response,
  isPending,
  onUpdateResponse,
  onSubmitFeedback,
}: {
  invitation: PeerFeedbackInvitationDto;
  employeeName: string;
  response: { score: number; quote: string };
  isPending: boolean;
  onUpdateResponse: (invitationId: string, patch: Partial<{ score: number; quote: string }>) => void;
  onSubmitFeedback: (invitationId: string, payload: { score: number; quote: string }) => void;
}) {
  const handleFeedbackScoreChange = (value: string) => {
    onUpdateResponse(invitation.id, { score: Number(value) });
  };

  const handleFeedbackQuoteChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    onUpdateResponse(invitation.id, { quote: event.target.value });
  };

  const handleSubmitInvitationResponse = () => {
    onSubmitFeedback(invitation.id, response);
  };

  return (
    <Flex className="gap-3 rounded-xl border border-zinc-200 p-3" direction="col">
      <Flex direction="row" align="center" justify="between" gap="2">
        <span className="text-sm font-semibold">Feedback requested for {employeeName}</span>
        <Badge tone={invitation.hasSubmitted ? BadgeTone.Emerald : BadgeTone.Amber}>
          {invitation.hasSubmitted ? 'Submitted' : 'Awaiting your response'}
        </Badge>
      </Flex>
      {!invitation.hasSubmitted && (
        <Grid className="grid gap-2 md:grid-cols-[auto_1fr_auto] md:items-end">
          <Label className="flex flex-col gap-1.5">
            Score
            <Select
              value={String(response.score)}
              onValueChange={handleFeedbackScoreChange}
              aria-label={`Feedback score for ${employeeName}`}
              data-testid="feedback-score-change-select"
              className="w-auto"
              options={[...FEEDBACK_SCORES.map((score) => ({ value: String(score), label: `${score} / 5` }))]}
            />
          </Label>
          <Label className="flex flex-col gap-1.5">
            Constructive feedback
            <Textarea
              aria-label={`Feedback comment for ${employeeName}`}
              maxLength={2000}
              value={response.quote}
              onChange={handleFeedbackQuoteChange}
            />
          </Label>
          <Button
            size="sm"
            disabled={!response.quote.trim() || isPending}
            onClick={handleSubmitInvitationResponse}
          >
            Submit Feedback
          </Button>
        </Grid>
      )}
    </Flex>
  );
}

function NominationApprovalRow({
  nomination,
  nomineeName,
  onDecide,
}: {
  nomination: PeerNominationDto;
  nomineeName: string;
  onDecide: (nominationId: string, approve: boolean) => void;
}) {
  const handleApprovePeerNomination = () => {
    onDecide(nomination.id, true);
  };

  const handleRejectPeerNomination = () => {
    onDecide(nomination.id, false);
  };

  return (
    <Flex
      direction="row"
      align="center"
      justify="between"
      wrap="wrap"
      gap="2"
      className="rounded-xl border border-zinc-200 p-3"
    >
      <span className="text-xs">Peer nominee · {nomineeName}</span>
      <Flex align="center" gap="2">
        <Badge tone={nomination.status === 'PendingL1' ? BadgeTone.Amber : BadgeTone.Emerald}>
          {nomination.status}
        </Badge>
        {nomination.status === 'PendingL1' && (
          <>
            <Button size="sm" onClick={handleApprovePeerNomination}>
              Approve
            </Button>
            <Button size="sm" variant="secondary" onClick={handleRejectPeerNomination}>
              Reject
            </Button>
          </>
        )}
      </Flex>
    </Flex>
  );
}

function PeerSelectionCheckbox({
  peer,
  checked,
  onToggle,
}: {
  peer: EmployeeProfile;
  checked: boolean;
  onToggle: (peerId: string, nextChecked: boolean) => void;
}) {
  const handleTogglePeerSelection = (event: React.ChangeEvent<HTMLInputElement>) => {
    onToggle(peer.id, event.target.checked);
  };

  return (
    <Label className="flex items-center gap-2 rounded-lg border border-zinc-200 p-2">
      <Checkbox checked={checked} onChange={handleTogglePeerSelection} />
      <span>
        {peer.fullName} · {peer.designation} ({peer.departmentName})
      </span>
    </Label>
  );
}

function LiveFeedback360Page() {
  const { currentUser, activeCycle, devUsers, selectedUserId } = useAuth();
  const queryClient = useQueryClient();
  const cycleId = activeCycle?.id ?? '';
  const canUseFeedback = currentUser?.role === UserRole.Employee || currentUser?.role === UserRole.Manager;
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
    enabled: Boolean(cycleId && currentUser?.role === UserRole.Manager),
  });
  const [selectedPeers, setSelectedPeers] = useState<string[]>([]);
  const [nominateOpen, setNominateOpen] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [responses, setResponses] = useState<Record<string, { score: number; quote: string }>>({});
  const peers = devUsers.filter(
    (user) =>
      user.id !== currentUser?.id &&
      user.role !== UserRole.Admin &&
      user.id !== currentUser?.l1ManagerId &&
      user.id !== currentUser?.l2ManagerId,
  );
  const directReports = teamQuery.data?.filter((person) => person.relationship.startsWith('Direct')) ?? [];
  const effectiveEmployeeId = selectedEmployeeId || directReports[0]?.employeeId || '';
  const approvalQuery = useQuery({
    queryKey: ['peer-nominations-for-approval', cycleId, effectiveEmployeeId],
    queryFn: () => api.getPeerNominationsForEmployee(cycleId, effectiveEmployeeId),
    enabled: Boolean(cycleId && effectiveEmployeeId && currentUser?.role === UserRole.Manager),
  });
  const nominationMutation = useMutation({
    mutationFn: () => api.nominatePeers(cycleId, selectedPeers),
    onSuccess: async () => {
      setSelectedPeers([]);
      setNominateOpen(false);
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['my-peer-nominations', cycleId] });
    },
    onError: (error) => setActionError(getErrorMessage(error, 'Unable to nominate peers.')),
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
    onError: (error) => setActionError(getErrorMessage(error, 'Unable to update nomination.')),
  });
  const responseMutation = useMutation({
    mutationFn: ({ nominationId, score, quote }: { nominationId: string; score: number; quote: string }) =>
      api.submitPeerFeedback(cycleId, nominationId, { score, quote }),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['my-peer-feedback-invitations', cycleId] });
    },
    onError: (error) => setActionError(getErrorMessage(error, 'Unable to submit peer feedback.')),
  });

  const handleOpenNominateModal = () => {
    setNominateOpen(true);
  };

  const handleCloseNominateModal = () => {
    setNominateOpen(false);
  };

  const handleUpdateInvitationResponse = (
    invitationId: string,
    patch: Partial<{ score: number; quote: string }>,
  ) => {
    setResponses((previous) => {
      const current = previous[invitationId] ?? { score: 3, quote: '' };
      return {
        ...previous,
        [invitationId]: { ...current, ...patch },
      };
    });
  };

  const handleSubmitPeerFeedbackResponse = (
    nominationId: string,
    payload: { score: number; quote: string },
  ) => {
    responseMutation.mutate({ nominationId, ...payload });
  };

  const handleSelectEmployeeForNominations = (value: string) => {
    setSelectedEmployeeId(value);
  };

  const handleDecidePeerNomination = (nominationId: string, approve: boolean) => {
    decisionMutation.mutate({ nominationId, approve });
  };

  const handleTogglePeerCheckbox = (peerId: string, nextChecked: boolean) => {
    setSelectedPeers((previous) =>
      nextChecked ? [...previous, peerId] : previous.filter((id) => id !== peerId),
    );
  };

  const handleSubmitPeerNominations = () => {
    nominationMutation.mutate();
  };

  if (
    nominationsQuery.isLoading ||
    aggregateQuery.isLoading ||
    invitationsQuery.isLoading ||
    (currentUser?.role === UserRole.Manager && teamQuery.isLoading)
  ) {
    return <LoadingSkeleton className="h-72" />;
  }
  if (!canUseFeedback) {
    return <AlertBanner>360° feedback is available to employees and managers.</AlertBanner>;
  }
  if (
    nominationsQuery.isError ||
    aggregateQuery.isError ||
    invitationsQuery.isError ||
    (currentUser?.role === UserRole.Manager && teamQuery.isError)
  ) {
    return <AlertBanner tone="error">Unable to load 360° feedback data.</AlertBanner>;
  }

  const aggregate = aggregateQuery.data;

  return (
    <PageShell data-testid="feedback-360-page">
      <PageHeader
        title="360° Feedback"
        subtitle={`${currentUser?.fullName ?? ''} · ${activeCycle?.fiscalYear ?? ''} · persisted anonymous feedback`}
        actions={
          currentUser?.role !== UserRole.Admin ? (
            <Button onClick={handleOpenNominateModal} disabled={peers.length === 0}>
              <Plus className="h-4 w-4" />
              <span>Nominate Peers</span>
            </Button>
          ) : undefined
        }
      />

      <Card>
        <CardContent>
          <Flex direction="row" align="center" justify="between" wrap="wrap" gap="4">
            <Flex direction="row" align="start" gap="3">
              <Flex
                align="center"
                justify="center"
                className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700"
              >
                <ShieldCheck className="h-5 w-5" />
              </Flex>
              <Flex direction="col">
                <Flex className="font-bold">
                  {aggregate?.available ? 'Anonymity Threshold Met' : 'Feedback Sealed'}
                </Flex>
                <p className="text-xs text-muted-foreground">
                  Scores remain hidden until at least three approved peer responses are submitted. Free-text
                  quotes are not shown.
                </p>
              </Flex>
            </Flex>
            <Badge tone={aggregate?.available ? BadgeTone.Emerald : BadgeTone.Amber}>
              {aggregate?.responseCount ?? 0}/3 responses
            </Badge>
          </Flex>
        </CardContent>
      </Card>

      {aggregate?.available && (
        <Card>
          <CardHeader>
            <CardTitle>Anonymous Feedback Aggregate</CardTitle>
            <CardDescription>Individual responses and free-text content are withheld.</CardDescription>
          </CardHeader>
          <CardContent className="flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-primary">
              {formatScore(aggregate.averageScore)}
            </span>
            <span className="text-sm text-muted-foreground">
              / 5.00 · {aggregate.responseCount} responses
            </span>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>My Peer Nominations</CardTitle>
          <CardDescription>Nominee identities are not included in this employee-facing list.</CardDescription>
        </CardHeader>
        <CardContent className="gap-2">
          {(nominationsQuery.data ?? []).length === 0 && (
            <p className="text-sm text-subtle-foreground">No peer nominations yet.</p>
          )}
          {(nominationsQuery.data ?? []).map((nomination, index) => (
            <Flex
              direction="row"
              key={nomination.id}
              align="center"
              justify="between"
              className="rounded-xl border border-border p-3 text-sm"
            >
              <span>Peer nomination {index + 1}</span>
              <Badge
                tone={
                  nomination.status === 'Approved'
                    ? BadgeTone.Emerald
                    : nomination.status === 'Rejected'
                      ? BadgeTone.Slate
                      : BadgeTone.Amber
                }
              >
                {nomination.status}
              </Badge>
            </Flex>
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
        <CardContent className="gap-3">
          {(invitationsQuery.data ?? []).length === 0 && (
            <p className="text-sm text-subtle-foreground">No approved peer-feedback invitations.</p>
          )}
          {(invitationsQuery.data ?? []).map((invitation) => (
            <FeedbackInvitationCard
              key={invitation.id}
              invitation={invitation}
              employeeName={
                devUsers.find((user) => user.id === invitation.employeeId)?.fullName ?? 'A colleague'
              }
              response={responses[invitation.id] ?? { score: 3, quote: '' }}
              isPending={responseMutation.isPending}
              onUpdateResponse={handleUpdateInvitationResponse}
              onSubmitFeedback={handleSubmitPeerFeedbackResponse}
            />
          ))}
        </CardContent>
      </Card>

      {currentUser?.role === UserRole.Manager && directReports.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Approve Direct-Report Nominations</CardTitle>
          </CardHeader>
          <CardContent className="gap-3">
            <Select
              value={effectiveEmployeeId}
              onValueChange={handleSelectEmployeeForNominations}
              aria-label="Select employee for peer nomination approval"
              data-testid="employee-for-nominations-select"
              className="w-auto"
              options={[
                ...directReports.map((person) => ({ value: person.employeeId, label: person.fullName })),
              ]}
            />
            {approvalQuery.isLoading && <LoadingSkeleton className="h-16 rounded-xl bg-zinc-100" />}
            {approvalQuery.isError && (
              <AlertBanner tone="error" className="text-sm">
                Unable to load nominations for approval.
              </AlertBanner>
            )}
            {(approvalQuery.data ?? []).map((nomination) => (
              <NominationApprovalRow
                key={nomination.id}
                nomination={nomination}
                nomineeName={
                  devUsers.find((user) => user.id === nomination.reviewerId)?.fullName ??
                  nomination.reviewerId
                }
                onDecide={handleDecidePeerNomination}
              />
            ))}
          </CardContent>
        </Card>
      )}

      {actionError && <AlertBanner tone="error">{actionError}</AlertBanner>}

      <Modal
        open={nominateOpen}
        onClose={handleCloseNominateModal}
        title="Nominate Peer Raters"
        description="Nominate peers across teams. Anonymous scores stay sealed until at least 3 approved responses are submitted."
      >
        <Flex className="max-h-72 gap-2 overflow-y-auto" direction="col">
          {peers.map((peer) => (
            <PeerSelectionCheckbox
              key={peer.id}
              peer={peer}
              checked={selectedPeers.includes(peer.id)}
              onToggle={handleTogglePeerCheckbox}
            />
          ))}
        </Flex>
        <Flex direction="row" justify="end" gap="2" className="mt-4">
          <Button variant="secondary" onClick={handleCloseNominateModal}>
            Cancel
          </Button>
          <Button
            disabled={selectedPeers.length === 0 || nominationMutation.isPending}
            onClick={handleSubmitPeerNominations}
          >
            {nominationMutation.isPending
              ? 'Submitting…'
              : `Submit ${selectedPeers.length} Nomination${selectedPeers.length === 1 ? '' : 's'}`}
          </Button>
        </Flex>
      </Modal>
    </PageShell>
  );
}
