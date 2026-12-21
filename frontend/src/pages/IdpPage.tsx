import { NavTab } from '@/types/enums';
import { useOpenPerson } from '@/lib/openPerson';
import { CompetencyRatingsTable } from '@/pages/idp/CompetencyRatingsTable';
import { MySkillsPanel } from '@/pages/SkillsPage';
import { Stars } from '@/components/ui/StarRating';
import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Printer, Save } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { usePermissions } from '@/context/usePermissions';
import { formatShortDate, getErrorMessage } from '@/lib/utils';
import type { IdpDto, IdpFields } from '@/types/api';
import { BadgeTone } from '@/types/enums';
import { Button } from '@/components/ui/Button';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Toast } from '@/components/ui/Toast';
import {
  AlertBanner,
  Badge,
  Flex,
  Grid,
  LoadingSkeleton,
  PageHeader,
  Select,
  Textarea,
} from '@/components/ui';
import { PageShell, Section } from '@/components/ui/Shell';

type SectionKey = keyof IdpFields;

const SECTIONS: Array<{ title: string; fields: Array<{ key: SectionKey; label: string; hint: string }> }> = [
  {
    title: '1. Career Goals',
    fields: [
      {
        key: 'shortTermGoals',
        label: 'Short term goals',
        hint: 'What you want to reach in the next year. One goal per line.',
      },
      {
        key: 'longTermGoals',
        label: 'Long term goals',
        hint: 'Where you want to be in a few years. One goal per line.',
      },
    ],
  },
  {
    title: '2. Skills Assessment',
    fields: [
      { key: 'strengths', label: 'Strengths', hint: 'What you do well. One point per line.' },
      {
        key: 'areasForImprovement',
        label: 'Areas for improvement',
        hint: 'What you want to get better at. One point per line.',
      },
    ],
  },
  {
    title: '3. Development Activities',
    fields: [
      {
        key: 'developmentActivities',
        label: 'Development activities',
        hint: 'Courses, projects or practice that will help. One per line.',
      },
    ],
  },
  {
    title: '4. Support Needed',
    fields: [
      {
        key: 'supportNeeded',
        label: 'Support needed',
        hint: 'Help you need from your manager or the company. One per line.',
      },
    ],
  },
  {
    title: '5. Review & Progress Tracking',
    fields: [
      {
        key: 'progressTracking',
        label: 'How progress will be checked',
        hint: 'For example quarterly or monthly check-ins. One per line.',
      },
    ],
  },
];

const pick = (plan: IdpDto): IdpFields => ({
  shortTermGoals: plan.shortTermGoals,
  longTermGoals: plan.longTermGoals,
  strengths: plan.strengths,
  areasForImprovement: plan.areasForImprovement,
  developmentActivities: plan.developmentActivities,
  supportNeeded: plan.supportNeeded,
  progressTracking: plan.progressTracking,
});

function IdpField({
  fieldKey,
  label,
  hint,
  value,
  readOnly,
  handleChange,
}: {
  fieldKey: SectionKey;
  label: string;
  hint: string;
  value: string;
  readOnly: boolean;
  handleChange: (key: SectionKey, value: string) => void;
}) {
  const handleTextInput = (event: React.ChangeEvent<HTMLTextAreaElement>) =>
    handleChange(fieldKey, event.target.value);
  const points = value
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <Flex direction="col" gap="1">
      <span className="pp-strong">{label}</span>
      {readOnly ? (
        points.length === 0 ? (
          <span className="pp-muted-xs">Not filled in.</span>
        ) : (
          <ul className="pp-idp-list">
            {points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )
      ) : (
        <>
          <Textarea aria-label={label} rows={4} maxLength={4000} value={value} onChange={handleTextInput} />
          <span className="pp-muted-xs">{hint}</span>
        </>
      )}
    </Flex>
  );
}

function IdpForm({
  plan,
  employeeId,
  isSelf,
  cycleId,
  canSignOff,
}: {
  plan: IdpDto;
  employeeId: string;
  isSelf: boolean;
  cycleId: string;
  canSignOff: boolean;
}) {
  const queryClient = useQueryClient();
  const [fields, setFields] = useState<IdpFields>(() => pick(plan));
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const locked = Boolean(plan.employeeSignedAtUtc);
  const readOnly = !isSelf || locked;

  const skillsQuery = useQuery({
    queryKey: ['idp-skills', employeeId],
    queryFn: () => api.getEmployeeSkills(employeeId),
    enabled: !isSelf,
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['idp', cycleId, employeeId] });
  };
  const saveMutation = useMutation({
    mutationFn: () => api.saveMyIdp(cycleId, fields),
    onSuccess: async () => {
      setMessage({ tone: 'success', text: 'Development plan saved.' });
      await refresh();
    },
    onError: (err) => setMessage({ tone: 'error', text: getErrorMessage(err, 'Could not save the plan.') }),
  });
  const signMutation = useMutation({
    mutationFn: async () => {
      if (isSelf) await api.saveMyIdp(cycleId, fields);
      return api.signIdp(cycleId, employeeId, note);
    },
    onSuccess: async () => {
      setMessage({ tone: 'success', text: isSelf ? 'Signed and sent to your manager.' : 'Plan signed off.' });
      await refresh();
    },
    onError: (err) => setMessage({ tone: 'error', text: getErrorMessage(err, 'Could not sign the plan.') }),
  });

  const sendBackMutation = useMutation({
    mutationFn: () => api.sendBackIdp(cycleId, employeeId, note.trim()),
    onSuccess: async () => {
      setMessage({ tone: 'success', text: 'Sent back to the employee.' });
      setNote('');
      await refresh();
    },
    onError: (err) => setMessage({ tone: 'error', text: getErrorMessage(err, 'Could not send it back.') }),
  });
  const handleSendBack = () => sendBackMutation.mutate();

  const handleChangeField = (key: SectionKey, value: string) => {
    setMessage(null);
    setFields((current) => ({ ...current, [key]: value }));
  };
  const handleSaveDraft = () => saveMutation.mutate();
  const handleSign = () => signMutation.mutate();
  const handleNoteInput = (event: React.ChangeEvent<HTMLTextAreaElement>) => setNote(event.target.value);

  return (
    <Flex direction="col" gap="4">
      {plan.returnReason && !plan.employeeSignedAtUtc && (
        <AlertBanner tone="warning">
          Sent back{plan.returnedByName ? ` by ${plan.returnedByName}` : ''}: “{plan.returnReason}” Update the
          plan, then sign and send it again.
        </AlertBanner>
      )}
      {SECTIONS.map((section) => (
        <Section key={section.title} title={section.title}>
          {section.title.startsWith('2.') && isSelf && <MySkillsPanel />}
          {section.title.startsWith('2.') && !isSelf && (skillsQuery.data?.length ?? 0) > 0 && (
            <Flex direction="row" wrap="wrap" gap="2">
              {skillsQuery.data?.map((s) => (
                <Badge key={s.skillName} tone={BadgeTone.Slate}>
                  {s.skillName} · {s.years} {s.years === 1 ? 'year' : 'years'} ·{' '}
                  <Stars value={s.rating} label={s.skillName} />
                </Badge>
              ))}
            </Flex>
          )}
          <Grid cols={section.fields.length > 1 ? '1-md-2' : '1'} gap="4">
            {section.fields.map((f) => (
              <IdpField
                key={f.key}
                fieldKey={f.key}
                label={f.label}
                hint={f.hint}
                value={fields[f.key]}
                readOnly={readOnly}
                handleChange={handleChangeField}
              />
            ))}
          </Grid>
        </Section>
      ))}

      <Section title="6. Sign-Off">
        <Grid cols="1-sm-2" gap="4">
          <Flex direction="col" gap="1">
            <span className="pp-label-muted">Employee</span>
            {plan.employeeSignedAtUtc ? (
              <span className="pp-idp-box">Signed {formatShortDate(plan.employeeSignedAtUtc)}</span>
            ) : (
              <span className="pp-idp-box pp-muted-xs">Not signed yet.</span>
            )}
          </Flex>
          <Flex direction="col" gap="1">
            <span className="pp-label-muted">Manager</span>
            {plan.managerSignedAtUtc ? (
              <span className="pp-idp-box">Signed off {formatShortDate(plan.managerSignedAtUtc)}</span>
            ) : (
              <span className="pp-idp-box pp-muted-xs">Not signed off yet.</span>
            )}
            {plan.managerNote && <span className="pp-muted-xs">Note: {plan.managerNote}</span>}
          </Flex>
        </Grid>
        {canSignOff && !isSelf && !plan.managerSignedAtUtc && (
          <Flex direction="col" gap="2" className="pp-print-hide">
            <Textarea
              aria-label="Manager note"
              rows={2}
              value={note}
              onChange={handleNoteInput}
              placeholder="Note for the employee (needed to send it back)"
            />
          </Flex>
        )}
        {message && <Toast tone={message.tone}>{message.text}</Toast>}
        <Flex direction="row" gap="2" wrap="wrap" className="pp-print-hide">
          {isSelf && !locked && (
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={handleSaveDraft}
                disabled={saveMutation.isPending || signMutation.isPending}
              >
                <Save className="pp-icon-sm" /> Save draft
              </Button>
              <ConfirmButton
                question="Sign and send to your manager?"
                detail="After you sign, you cannot change the plan."
                onConfirm={handleSign}
                disabled={signMutation.isPending}
              >
                Sign and send to manager
              </ConfirmButton>
            </>
          )}
          {canSignOff && !isSelf && Boolean(plan.employeeSignedAtUtc) && !plan.managerSignedAtUtc && (
            <ConfirmButton
              question="Sign off this plan?"
              detail="This records that you have reviewed the plan."
              onConfirm={handleSign}
              disabled={signMutation.isPending}
            >
              Sign off as manager
            </ConfirmButton>
          )}
          {canSignOff && !isSelf && Boolean(plan.employeeSignedAtUtc) && !plan.managerSignedAtUtc && (
            <ConfirmButton
              question="Send this plan back?"
              detail="The employee changes it and signs again. Your note is shown to them."
              onConfirm={handleSendBack}
              disabled={!note.trim() || sendBackMutation.isPending}
              variant="secondary"
            >
              Send back
            </ConfirmButton>
          )}
        </Flex>
      </Section>
    </Flex>
  );
}

/** The Individual Development Plan: career goals, skills, activities, support and progress checks. */
export function IdpPage() {
  const { currentUser, activeCycle } = useAuth();
  const { can } = usePermissions();
  const cycleId = activeCycle?.id ?? '';
  const myId = currentUser?.id ?? '';
  const asked = useOpenPerson(NavTab.Idp);
  const [pickedId, setPickedId] = useState(asked?.id ?? '');
  const employeeId = pickedId || myId;
  const isSelf = employeeId === myId;
  const canSeeTeam = can('goals.review') || can('people.read.all');

  const teamQuery = useQuery({
    queryKey: ['team-goals', cycleId],
    queryFn: () => api.getTeamGoals(cycleId),
    enabled: Boolean(cycleId) && canSeeTeam,
    retry: false,
  });
  const personQuery = useQuery({
    queryKey: ['person', employeeId],
    queryFn: () => api.getPerson(employeeId),
    enabled: Boolean(employeeId),
  });
  const planQuery = useQuery({
    queryKey: ['idp', cycleId, employeeId],
    queryFn: (): Promise<IdpDto> =>
      isSelf ? api.getMyIdp(cycleId) : api.getEmployeeIdp(cycleId, employeeId),
    enabled: Boolean(cycleId && employeeId),
  });

  const handlePickPerson = (value: string) => setPickedId(value === myId ? '' : value);
  const handlePrint = () => window.print();

  if (!activeCycle || !currentUser) return <LoadingSkeleton className="h-48" />;
  if (planQuery.isError || personQuery.isError)
    return <AlertBanner tone="error">Unable to load this development plan.</AlertBanner>;
  const plan = planQuery.data;
  const person = personQuery.data;
  if (!plan || !person) return <LoadingSkeleton className="h-64" />;

  const people = [
    { value: myId, label: 'My development plan' },
    ...(teamQuery.data ?? []).map((r) => ({
      value: r.employeeId,
      label: `${r.fullName} (${r.employeeCode})`,
    })),
  ];

  const planDate = plan.employeeSignedAtUtc ?? plan.updatedAtUtc;
  return (
    <PageShell data-testid="idp-page">
      <PageHeader
        title="Competency Assessment & Development Plan"
        subtitle="Your career goals, skills and the help you need to grow. Write it, sign it, and your manager signs it off."
        actions={
          <Flex direction="row" gap="2" className="pp-print-hide">
            {people.length > 1 && (
              <Select
                options={people}
                value={employeeId}
                onValueChange={handlePickPerson}
                aria-label="Whose plan"
              />
            )}
            <Button type="button" variant="secondary" onClick={handlePrint}>
              <Printer className="pp-icon-sm" /> Print
            </Button>
          </Flex>
        }
      />
      <Flex direction="col" gap="4" className="pp-review-form">
        <Section
          title="Individual Development Plan (IDP)"
          actions={
            <Badge tone={plan.managerSignedAtUtc ? BadgeTone.Emerald : BadgeTone.Blue}>
              {plan.managerSignedAtUtc ? 'Signed off' : plan.employeeSignedAtUtc ? 'Submitted' : 'Draft'}
            </Badge>
          }
        >
          <Grid cols="1-md-4" gap="4">
            <Flex direction="col" gap="1">
              <span className="pp-label-muted">Name</span>
              <span className="pp-idp-box">{person.fullName}</span>
            </Flex>
            <Flex direction="col" gap="1">
              <span className="pp-label-muted">Role</span>
              <span className="pp-idp-box">{person.designation}</span>
            </Flex>
            <Flex direction="col" gap="1">
              <span className="pp-label-muted">Manager</span>
              <span className="pp-idp-box">{person.l1ManagerName ?? '—'}</span>
            </Flex>
            <Flex direction="col" gap="1">
              <span className="pp-label-muted">Date</span>
              <span className="pp-idp-box">{planDate ? formatShortDate(planDate) : '—'}</span>
            </Flex>
          </Grid>
        </Section>
        <CompetencyRatingsTable cycleId={cycleId} person={person} isSelf={isSelf} />
        <IdpForm
          key={`${employeeId}:${plan.updatedAtUtc ?? 'new'}`}
          plan={plan}
          employeeId={employeeId}
          isSelf={isSelf}
          cycleId={cycleId}
          canSignOff={canSeeTeam}
        />
      </Flex>
    </PageShell>
  );
}
