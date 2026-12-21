import React, { useState } from 'react';
import { openPersonPage } from '@/lib/openPerson';
import { NavTab } from '@/types/enums';
import type { EmployeeProfile } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Form';
import { Select } from '@/components/ui/Select';
import { Flex, Grid, Section } from '@/components/ui';

const PAGES = [
  { value: NavTab.TeamAlignment, label: 'Goals' },
  { value: NavTab.TeamReviewForm, label: 'Review form' },
  { value: NavTab.ManagerReviews, label: 'Manager review' },
  { value: NavTab.Calibration, label: 'Rating' },
  { value: NavTab.Idp, label: 'Development plan' },
  { value: NavTab.Compensation, label: 'Increment' },
  { value: NavTab.GrowthPip, label: 'Improvement plan' },
];
const MAX_MATCHES = 8;

function PersonChoice({
  person,
  handlePick,
}: {
  person: EmployeeProfile;
  handlePick: (p: EmployeeProfile) => void;
}) {
  const handlePickChoice = () => handlePick(person);
  return (
    <Button type="button" variant="ghost" size="sm" className="pp-person-option" onClick={handlePickChoice}>
      {person.fullName}
    </Button>
  );
}

export function AdminOpenCard({ people }: { people: EmployeeProfile[] }) {
  const [tab, setTab] = useState<string>(NavTab.TeamAlignment);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<EmployeeProfile | null>(null);
  const needle = search.trim().toLowerCase();
  const matches = people.filter((p) => p.fullName.toLowerCase().includes(needle)).slice(0, MAX_MATCHES);

  const handleSearch = (event: React.ChangeEvent<HTMLInputElement>) => {
    setPicked(null);
    setSearch(event.target.value);
  };
  const handlePickPageToOpen = (value: string) => setTab(value);
  const handleOpenPersonPage = () =>
    openPersonPage({ tab: tab as NavTab, id: picked!.id, name: picked!.fullName });

  return (
    <Section title="Admin: view and change anything">
      <p className="pp-hint-xs">
        Admin can see and change the records of every person, except their own. Changes are recorded.
      </p>
      <Grid cols="1-sm-2" gap="4">
        <Flex direction="col" gap="1">
          <span className="pp-field-label">What to open</span>
          <Select
            aria-label="What to open"
            value={tab}
            onValueChange={handlePickPageToOpen}
            options={PAGES}
          />
        </Flex>
        <Flex direction="col" gap="1">
          <span className="pp-field-label">Whose record</span>
          <Input
            value={picked ? picked.fullName : search}
            onChange={handleSearch}
            placeholder="Type to search..."
            aria-label="Whose record"
          />
          {!picked && needle && (
            <Flex direction="col" gap="1">
              {matches.map((person) => (
                <PersonChoice key={person.id} person={person} handlePick={setPicked} />
              ))}
              {matches.length === 0 && <p className="pp-hint-sm">Nobody matches.</p>}
            </Flex>
          )}
        </Flex>
      </Grid>
      <Flex direction="row">
        <Button type="button" disabled={!picked} onClick={handleOpenPersonPage}>
          Open
        </Button>
      </Flex>
    </Section>
  );
}
