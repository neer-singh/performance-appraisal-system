import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import {
  CheckboxField,
  FormActions,
  FormField,
  FormGrid,
  FormSelect,
  Input,
  PageShell,
  Section,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '@/components/ui';
import { chooseOption } from '@/test/selectHelpers';

const OPTIONS = [
  { value: '', label: 'All roles' },
  { value: 'Manager', label: 'Manager' },
  { value: 'Admin', label: 'Admin', disabled: true },
];

function BoundSelect({ onSide }: { onSide: (value: string) => void }) {
  const form = useForm<{ role: string }>({ defaultValues: { role: 'Manager' } });
  const role = form.watch('role');
  const handleBoundRoleChange = (value: string) => onSide(value);
  return (
    <>
      <FormSelect
        control={form.control}
        name="role"
        options={OPTIONS}
        aria-label="Bound role"
        onValueChange={handleBoundRoleChange}
      />
      <output data-testid="bound-value">{role === '' ? 'EMPTY' : role}</output>
    </>
  );
}

describe('shared UI primitives', () => {
  it('maps empty-string options through the Select and reports plain values', async () => {
    const user = userEvent.setup();
    const handleRoleChange = jest.fn();
    render(<Select aria-label="Role" value="missing" onValueChange={handleRoleChange} options={OPTIONS} />);

    const trigger = screen.getByRole('combobox', { name: 'Role' });
    expect(trigger).toHaveTextContent('Select…');
    await chooseOption(user, trigger, 'All roles');
    expect(handleRoleChange).toHaveBeenCalledWith('');
  });

  it('binds FormSelect to react-hook-form and runs side effects', async () => {
    const user = userEvent.setup();
    const handleSide = jest.fn();
    render(<BoundSelect onSide={handleSide} />);

    expect(screen.getByRole('combobox', { name: 'Bound role' })).toHaveTextContent('Manager');
    await chooseOption(user, screen.getByRole('combobox', { name: 'Bound role' }), 'All roles');
    expect(screen.getByTestId('bound-value')).toHaveTextContent('EMPTY');
    expect(handleSide).toHaveBeenCalledWith('');
  });

  it('renders form fields with labels, hints, errors, and layout shells', () => {
    render(
      <PageShell data-testid="shell">
        <Section title="Profile" description="Basics" actions={<span>act</span>}>
          <FormGrid cols={3}>
            <FormField label="Name" htmlFor="name" hint="Full legal name">
              <Input id="name" size="sm" />
            </FormField>
            <FormField label="Bio" htmlFor="bio" error="Too short">
              <Textarea id="bio" />
            </FormField>
          </FormGrid>
          <CheckboxField label="Active" defaultChecked />
          <FormActions>
            <span>actions</span>
          </FormActions>
        </Section>
        <Section flush>
          <Stack gap="2">
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Head</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell>Cell</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          </Stack>
        </Section>
        <FormGrid cols={1} />
        <FormGrid />
      </PageShell>,
    );

    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByText('Full legal name')).toBeInTheDocument();
    expect(screen.getByText('Too short')).toBeInTheDocument();
    expect(screen.getByLabelText('Active')).toBeChecked();
    expect(screen.getByRole('columnheader', { name: 'Head' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument();
  });
});
