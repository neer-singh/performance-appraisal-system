import { useState } from 'react';
import { PageHeader, SegmentedTabs } from '@/components/ui';
import { PageShell } from '@/components/ui/Shell';
import { PeopleTab } from '@/pages/people/PeopleTab';
import { CyclesTab } from '@/pages/people/CyclesTab';
import { GoalPlansTab } from '@/pages/people/GoalPlansTab';
import { DeleteRestoreTab } from '@/pages/people/DeleteRestoreTab';
import { CompetenciesTab } from '@/pages/people/CompetenciesTab';

enum Section {
  People = 'people',
  Cycles = 'cycles',
  GoalPlans = 'goal-plans',
  Competencies = 'competencies',
  DeleteRestore = 'delete-restore',
}

/** People & Cycles: who works here, and the review cycles they are part of. */
export function AdminPortalPage() {
  const [section, setSection] = useState<Section>(Section.People);
  const handleSelectSection = (next: Section) => setSection(next);

  return (
    <PageShell data-testid="admin-portal-page">
      <PageHeader title="Admin" subtitle="People, review cycles and competencies." />
      <SegmentedTabs
        value={section}
        onChange={handleSelectSection}
        options={[
          { id: Section.People, label: 'People' },
          { id: Section.Cycles, label: 'Review cycles' },
          { id: Section.GoalPlans, label: 'Goal plans' },
          { id: Section.Competencies, label: 'Competencies' },
          { id: Section.DeleteRestore, label: 'Delete and restore' },
        ]}
      />
      {section === Section.People && <PeopleTab />}
      {section === Section.Cycles && <CyclesTab />}
      {section === Section.GoalPlans && <GoalPlansTab />}
      {section === Section.Competencies && <CompetenciesTab />}
      {section === Section.DeleteRestore && <DeleteRestoreTab />}
    </PageShell>
  );
}
