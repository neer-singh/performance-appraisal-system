import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Checkbox, Input, Label } from '@/components/ui/Form';
import { Flex, Grid, Section } from '@/components/ui';

export interface RecommendInput {
  employeeId: string;
  incrementPercent: number;
  promotionRecommended: boolean;
  newJobTitle: string | null;
  reason: string;
}

export interface Candidate {
  employeeId: string;
  fullName: string;
}

const MAX_MATCHES = 8;

function CandidateButton({ person, handlePick }: { person: Candidate; handlePick: (p: Candidate) => void }) {
  const handlePickCandidate = () => handlePick(person);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="pp-person-option"
      onClick={handlePickCandidate}
    >
      {person.fullName}
    </Button>
  );
}

/** One recommendation at a time: pick a person with a final rating, then give the increment and why. */
export function RecommendCard({
  candidates,
  picked,
  disabled,
  handlePick,
  handleSave,
}: {
  candidates: Candidate[];
  picked: Candidate | null;
  disabled: boolean;
  handlePick: (person: Candidate | null) => void;
  handleSave: (input: RecommendInput) => void;
}) {
  const [search, setSearch] = useState('');
  const [increment, setIncrement] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [promotion, setPromotion] = useState(false);
  const [reason, setReason] = useState('');
  const needle = search.trim().toLowerCase();
  const matches = candidates.filter((p) => p.fullName.toLowerCase().includes(needle)).slice(0, MAX_MATCHES);
  const percent = Number(increment);
  const complete = Boolean(picked) && increment !== '' && percent >= 0 && reason.trim() !== '';

  const handleSearch = (event: React.ChangeEvent<HTMLInputElement>) => {
    handlePick(null);
    setSearch(event.target.value);
  };
  const handleChoose = (person: Candidate) => {
    setSearch('');
    handlePick(person);
  };
  const handleIncrement = (event: React.ChangeEvent<HTMLInputElement>) => setIncrement(event.target.value);
  const handleJobTitle = (event: React.ChangeEvent<HTMLInputElement>) => setJobTitle(event.target.value);
  const handlePromotion = (event: React.ChangeEvent<HTMLInputElement>) => setPromotion(event.target.checked);
  const handleReason = (event: React.ChangeEvent<HTMLInputElement>) => setReason(event.target.value);
  const handleSaveRecommendation = () =>
    handleSave({
      employeeId: picked!.employeeId,
      incrementPercent: percent,
      promotionRecommended: promotion,
      newJobTitle: promotion && jobTitle.trim() ? jobTitle.trim() : null,
      reason: reason.trim(),
    });

  return (
    <Section title="Recommend increment">
      <span className="pp-field-label">Employee</span>
      <Input
        value={picked ? picked.fullName : search}
        onChange={handleSearch}
        placeholder="Type to search..."
        aria-label="Employee to recommend"
      />
      {!picked && needle && (
        <Flex direction="col" gap="1">
          {matches.map((person) => (
            <CandidateButton key={person.employeeId} person={person} handlePick={handleChoose} />
          ))}
          {matches.length === 0 && <p className="pp-hint-sm">Nobody matches.</p>}
        </Flex>
      )}
      <p className="pp-hint-xs">Only people with a calibrated (final) rating can be picked.</p>
      <Grid cols="1-sm-2" gap="4">
        <Flex direction="col" gap="1">
          <span className="pp-field-label">Increment %</span>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={increment}
            onChange={handleIncrement}
            placeholder="e.g., 10"
            aria-label="Increment %"
          />
        </Flex>
        <Flex direction="col" gap="1">
          <span className="pp-field-label">New job title (only for promotion)</span>
          <Input
            value={jobTitle}
            onChange={handleJobTitle}
            maxLength={200}
            disabled={!promotion}
            placeholder="Optional"
            aria-label="New job title"
          />
        </Flex>
      </Grid>
      <Label className="pp-inline-row">
        <Checkbox checked={promotion} onChange={handlePromotion} />
        Recommend promotion
      </Label>
      <span className="pp-field-label">Reason</span>
      <Input
        value={reason}
        onChange={handleReason}
        maxLength={1000}
        placeholder="Why this increment?"
        aria-label="Recommendation reason"
      />
      <Flex direction="row">
        <Button type="button" disabled={!complete || disabled} onClick={handleSaveRecommendation}>
          Save recommendation
        </Button>
      </Flex>
    </Section>
  );
}
