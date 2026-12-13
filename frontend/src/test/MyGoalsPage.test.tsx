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
  totalWeightage: 80,
  kras: [
    {
      id: 'k1',
      title: 'API Reliability',
      description: 'Maintain SLA',
      weightage: 80,
      sortOrder: 1,
      kpis: [
        {
          id: 'kpi1',
          metricName: 'Uptime SLA',
          targetValue: '99.95',
          unit: '%',
          measurementMethod: 'Prometheus',
          sortOrder: 1,
        },
      ],
    },
  ],
  reviews: [],
};

describe('MyGoalsEditor', () => {
  it('adds and removes KRA/KPI rows while saving a valid 100% draft', async () => {
    const user = userEvent.setup();
    const onSaveDraft = jest.fn<(kras: GoalPlanDto['kras']) => Promise<void>>().mockResolvedValue(undefined);
    const onSubmitPlan = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);

    renderWithQuery(
      <MyGoalsEditor
        cycleId="cycle-1"
        cycleName="FY 2026-27 Annual Appraisal"
        employeeId="emp-1"
        initialPlan={basePlan}
        handleSaveDraft={onSaveDraft}
        handleSubmitPlan={onSubmitPlan}
        isSaving={false}
        isSubmitting={false}
        actionError={null}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Add KRA/i }));
    expect(screen.getByLabelText('KRA 2 weightage')).toHaveValue(20);
    await user.click(screen.getAllByRole('button', { name: /Add KPI/i })[1]);
    expect(screen.getByLabelText('KRA 2 KPI 2 metric name')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Remove KPI' })[1]);

    await user.type(screen.getByLabelText('KRA 2 title'), 'Customer Outcomes');
    await user.type(screen.getByLabelText('KRA 2 KPI 1 metric name'), 'Resolution time');
    await user.type(screen.getByLabelText('KRA 2 KPI 1 target'), '24');
    await user.type(screen.getByLabelText('KRA 2 KPI 1 unit'), 'hours');
    await user.click(screen.getByRole('button', { name: 'Save Draft' }));
    await waitFor(() => {
      expect(onSaveDraft).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Draft saved successfully.')).toBeInTheDocument();
    });
    expect(onSaveDraft.mock.calls[0][0]).toHaveLength(2);
    expect(onSaveDraft.mock.calls[0][0][1].weightage).toBe(20);

    await user.click(screen.getByRole('button', { name: 'Delete KRA 2' }));
    expect(screen.queryByLabelText('KRA 2 title')).not.toBeInTheDocument();
    expect(screen.getByText('80.00% / 100.00%')).toBeInTheDocument();
  });

  it('disables Submit button when total weightage is 80% and enables when adjusted to 100%', async () => {
    const user = userEvent.setup();
    const onSaveDraft = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const onSubmitPlan = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);

    renderWithQuery(
      <MyGoalsEditor
        cycleId="cycle-1"
        cycleName="FY 2026-27 Annual Appraisal"
        employeeId="emp-1"
        initialPlan={basePlan}
        handleSaveDraft={onSaveDraft}
        handleSubmitPlan={onSubmitPlan}
        isSaving={false}
        isSubmitting={false}
        actionError={null}
      />,
    );

    expect(screen.getByText('80.00% / 100.00%')).toBeInTheDocument();
    const submitBtn = screen.getByRole('button', { name: /Submit for Approval/i });
    expect(submitBtn).toBeDisabled();

    const weightInput = screen.getByLabelText('KRA 1 weightage');
    await user.clear(weightInput);
    await user.type(weightInput, '100');

    await waitFor(() => {
      expect(screen.getByText('100.00% / 100.00%')).toBeInTheDocument();
      expect(submitBtn).toBeEnabled();
    });

    await user.click(submitBtn);
    const confirmBtn = await screen.findByRole('button', { name: /Confirm & Submit/i });
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(onSubmitPlan).toHaveBeenCalledTimes(1);
    });
  });

  it('shows Zod validation error when trying to save a KRA with an empty title', async () => {
    const user = userEvent.setup();
    const onSaveDraft = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const onSubmitPlan = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);

    const emptyDraft: GoalPlanDto = {
      ...basePlan,
      totalWeightage: 0,
      kras: [],
    };

    renderWithQuery(
      <MyGoalsEditor
        cycleId="cycle-1"
        cycleName="FY 2026-27 Annual Appraisal"
        employeeId="emp-1"
        initialPlan={emptyDraft}
        handleSaveDraft={onSaveDraft}
        handleSubmitPlan={onSubmitPlan}
        isSaving={false}
        isSubmitting={false}
        actionError={null}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Add First KRA/i }));
    await user.click(screen.getByRole('button', { name: /Save Draft/i }));

    expect(await screen.findByText(/KRA title is required/i)).toBeInTheDocument();
    expect(onSaveDraft).not.toHaveBeenCalled();
  });
});
