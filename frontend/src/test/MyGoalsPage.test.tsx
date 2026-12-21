import { describe, expect, it, jest } from '@jest/globals';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MyGoalsEditor } from '@/pages/MyGoalsPage';
import { GoalStatus, type GoalPlanDto } from '@/types/api';

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const basePlan: GoalPlanDto = {
  id: 'plan-1',
  cycleId: 'cycle-1',
  employeeId: 'emp-1',
  status: GoalStatus.Draft,
  totalWeightage: 100,
  kras: [
    {
      id: 'k1',
      title: 'API Reliability',
      description: 'Maintain SLA',
      weightage: 100,
      sortOrder: 1,
      kpis: [],
      category: 'Objective',
      performanceMeasure: '',
      status: 'NotStarted',
      startDate: '2026-04-01',
      endDate: '2026-09-30',
    },
  ],
  reviews: [],
};

type Save = (kras: { title: string; description: string; category: string }[]) => Promise<void>;

function renderEditor(plan: GoalPlanDto, extra: Partial<React.ComponentProps<typeof MyGoalsEditor>> = {}) {
  const onSaveDraft = jest.fn<Save>().mockResolvedValue(undefined);
  const onSubmitPlan = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
  renderWithQuery(
    <MyGoalsEditor
      cycleName="FY 2026-27 Annual Appraisal"
      initialPlan={plan}
      handleSaveDraft={onSaveDraft}
      handleSubmitPlan={onSubmitPlan}
      isSaving={false}
      isSubmitting={false}
      actionError={null}
      {...extra}
    />,
  );
  return { onSaveDraft, onSubmitPlan };
}

describe('MyGoalsEditor', () => {
  it('adds a goal with title, category and description, saves it, then deletes it', async () => {
    const user = userEvent.setup();
    const { onSaveDraft } = renderEditor(basePlan);

    await user.click(screen.getByRole('button', { name: /Add Goal/i }));
    await user.type(screen.getByLabelText('Goal 2 title'), 'Mentor two juniors');
    await user.click(screen.getByLabelText('Goal 2 focus area'));
    await user.click(await screen.findByRole('option', { name: 'Personal development' }));
    await user.type(screen.getByLabelText('Goal 2 description'), 'Weekly mentoring sessions');
    await user.type(screen.getByLabelText('Goal 2 performance measure'), 'Two sessions a month');
    await user.type(screen.getByLabelText('Goal 2 start date'), '2026-05-01');
    await user.type(screen.getByLabelText('Goal 2 end date'), '2026-12-31');
    await user.click(screen.getByRole('button', { name: 'Save Draft' }));

    await waitFor(() => {
      expect(onSaveDraft).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Draft saved successfully.')).toBeInTheDocument();
    });
    expect(onSaveDraft.mock.calls[0][0]).toEqual([
      {
        title: 'API Reliability',
        description: 'Maintain SLA',
        category: 'Objective',
        performanceMeasure: '',
        startDate: '2026-04-01',
        endDate: '2026-09-30',
      },
      {
        title: 'Mentor two juniors',
        description: 'Weekly mentoring sessions',
        category: 'PersonalDevelopment',
        performanceMeasure: 'Two sessions a month',
        startDate: '2026-05-01',
        endDate: '2026-12-31',
      },
    ]);

    await user.click(screen.getByRole('button', { name: 'Delete Goal 2' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.queryByLabelText('Goal 2 title')).not.toBeInTheDocument();
    await waitFor(() => expect(onSaveDraft).toHaveBeenCalledTimes(2));
    expect(onSaveDraft.mock.calls[1][0]).toHaveLength(1);
  });

  it('submits for approval after confirmation', async () => {
    const user = userEvent.setup();
    const { onSubmitPlan } = renderEditor(basePlan);

    await user.click(screen.getByRole('button', { name: /Submit for Approval/i }));
    await user.click(await screen.findByRole('button', { name: /Confirm & Submit/i }));
    await waitFor(() => expect(onSubmitPlan).toHaveBeenCalledTimes(1));
  });

  it('shows validation errors when saving a goal with no title or description', async () => {
    const user = userEvent.setup();
    const { onSaveDraft } = renderEditor({ ...basePlan, kras: [] });

    await user.click(screen.getByRole('button', { name: /Add First Goal/i }));
    await user.click(screen.getByRole('button', { name: /Save Draft/i }));

    expect(await screen.findByText(/Goal title is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Description is required/i)).toBeInTheDocument();
    expect(onSaveDraft).not.toHaveBeenCalled();
  });

  it('lists approved goals under Results and lets the employee move progress forward only', async () => {
    const user = userEvent.setup();
    const handleChangeStatus = jest
      .fn<(id: string, s: string) => Promise<void>>()
      .mockResolvedValue(undefined);
    const approved: GoalPlanDto = {
      ...basePlan,
      status: GoalStatus.Approved,
      kras: [
        { ...basePlan.kras[0], id: 'a', title: 'Fresh goal', status: 'NotStarted' },
        { ...basePlan.kras[0], id: 'b', title: 'Half done', status: 'InProgress' },
        { ...basePlan.kras[0], id: 'c', title: 'Finished goal', status: 'Completed' },
      ],
    };
    renderEditor(approved, { handleChangeStatus });

    expect(screen.getByTestId('goal-results')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Move to In progress' }));
    expect(handleChangeStatus).toHaveBeenCalledWith('a', 'InProgress');
    await user.click(screen.getByRole('button', { name: 'Move to Completed' }));
    expect(handleChangeStatus).toHaveBeenCalledWith('b', 'Completed');
    expect(screen.getAllByText('Done')).toHaveLength(1);
  });

  it('hides Results until the manager approves the goals', () => {
    renderEditor(basePlan);
    expect(screen.queryByTestId('goal-results')).not.toBeInTheDocument();
  });
});
