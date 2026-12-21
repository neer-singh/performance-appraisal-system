import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { MySkillsPanel } from '@/pages/SkillsPage';
import { PickListField } from '@/components/ui/PickListField';
import { chooseOption } from '@/test/selectHelpers';

jest.mock('@/lib/api', () => ({
  api: { getMySkills: jest.fn(), saveMySkills: jest.fn(), getLookup: jest.fn(), addLookup: jest.fn() },
}));

const mockedApi = jest.mocked(api);

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('My Skills', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedApi.getMySkills.mockResolvedValue([{ id: 's1', skillName: 'SQL', years: 3, rating: 4 }]);
    mockedApi.saveMySkills.mockResolvedValue([
      { id: 's1', skillName: 'SQL', years: 3, rating: 4 },
      { id: 's2', skillName: 'React', years: 2.5, rating: 5 },
    ]);
  });

  it('adds a skill with years and a 1-5 rating and saves the whole list', async () => {
    const user = userEvent.setup();
    renderWithQuery(<MySkillsPanel />);
    expect(await screen.findByRole('img', { name: '4 out of 5 for SQL' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Skill name'), 'React');
    await user.type(screen.getByLabelText('Years used'), '2.5');
    await user.click(screen.getByRole('radio', { name: '5 out of 5 for this skill' }));
    await user.click(screen.getByRole('button', { name: 'Add skill' }));
    await waitFor(() =>
      expect(mockedApi.saveMySkills).toHaveBeenCalledWith([
        { skillName: 'SQL', years: 3, rating: 4 },
        { skillName: 'React', years: 2.5, rating: 5 },
      ]),
    );
    expect(await screen.findByText('Skills saved.')).toBeInTheDocument();
  });

  it('updates a skill added again and removes a skill after confirming', async () => {
    const user = userEvent.setup();
    renderWithQuery(<MySkillsPanel />);
    await screen.findByRole('img', { name: '4 out of 5 for SQL' });
    expect(screen.getByRole('button', { name: 'Add skill' })).toBeDisabled();
    await user.type(screen.getByLabelText('Skill name'), 'sql');
    await user.type(screen.getByLabelText('Years used'), '4');
    await user.click(screen.getByRole('radio', { name: '2 out of 5 for this skill' }));
    await user.click(screen.getByRole('button', { name: 'Add skill' }));
    await waitFor(() =>
      expect(mockedApi.saveMySkills).toHaveBeenLastCalledWith([{ skillName: 'sql', years: 4, rating: 2 }]),
    );
    await user.click(screen.getAllByRole('button', { name: /^Remove / })[0]);
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(mockedApi.saveMySkills).toHaveBeenLastCalledWith([
        { skillName: 'React', years: 2.5, rating: 5 },
      ]),
    );
  });
});

describe('PickListField', () => {
  it('lets the user add a new name to the shared list and selects it', async () => {
    const user = userEvent.setup();
    mockedApi.getLookup.mockResolvedValue(['Lead Engineer', 'Software Engineer']);
    mockedApi.addLookup.mockResolvedValue(['Lead Engineer', 'Software Engineer', 'Staff Engineer']);
    const handleSelectDesignation = jest.fn<(value: string) => void>();
    renderWithQuery(
      <PickListField
        kind="designations"
        value=""
        onChange={handleSelectDesignation}
        ariaLabel="Designation"
      />,
    );

    await chooseOption(user, await screen.findByLabelText('Designation'), '+ Add new...');
    await user.type(screen.getByLabelText('New name'), 'Staff Engineer');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(mockedApi.addLookup).toHaveBeenCalledWith('designations', 'Staff Engineer'));
    await waitFor(() => expect(handleSelectDesignation).toHaveBeenCalledWith('Staff Engineer'));
  });
});
