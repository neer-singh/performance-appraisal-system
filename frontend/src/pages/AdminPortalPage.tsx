import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { AccessRequestStatus } from '@/types/enums';
import { PageHeader, SegmentedTabs } from '@/components/ui';
import { PageShell } from '@/components/ui/Shell';
import { PeopleTab } from '@/pages/people/PeopleTab';
import { CyclesTab } from '@/pages/people/CyclesTab';
import { GoalPlansTab } from '@/pages/people/GoalPlansTab';
import { CompetenciesTab } from '@/pages/people/CompetenciesTab';
import { AccessRequestsTab } from '@/pages/people/AccessRequestsTab';

enum Section {
  People = 'people',
  Cycles = 'cycles',
  GoalPlans = 'goal-plans',
  Competencies = 'competencies',
  Access = 'access',
}

/** People & Cycles: who works here, and the review cycles they are part of. */
export function AdminPortalPage() {
  const [section, setSection] = useState<Section>(Section.People);
  const requestsQuery = useQuery({
    queryKey: ['admin-access-requests'],
    queryFn: api.getAdminAccessRequests,
  });
  const handleSelectSection = (next: Section) => setSection(next);
  const waiting = (requestsQuery.data ?? []).filter((r) => r.status === AccessRequestStatus.Pending).length;

  return (
    <PageShell data-testid="admin-portal-page">
      <PageHeader
        title="People & Cycles"
        subtitle="Keep each person’s details, and set up the review cycles, once. Review forms fill themselves from here."
      />
      <SegmentedTabs
        value={section}
        onChange={handleSelectSection}
        options={[
          { id: Section.People, label: 'People' },
          { id: Section.Cycles, label: 'Review cycles' },
          { id: Section.GoalPlans, label: 'Goal plans' },
          { id: Section.Competencies, label: 'Competencies' },
          ...(waiting > 0 ? [{ id: Section.Access, label: `Access requests (${waiting})` }] : []),
        ]}
      />
      {section === Section.People && <PeopleTab />}
      {section === Section.Cycles && <CyclesTab />}
      {section === Section.GoalPlans && <GoalPlansTab />}
      {section === Section.Competencies && <CompetenciesTab />}
      {section === Section.Access && <AccessRequestsTab />}
    </PageShell>
  );
}
