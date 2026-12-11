import { describe, expect, it } from '@jest/globals';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SelfReviewPage } from '@/pages/SelfReviewPage';
import { ManagerReviewsPage } from '@/pages/ManagerReviewsPage';
import { Feedback360Page } from '@/pages/Feedback360Page';
import { CompensationPage } from '@/pages/CompensationPage';
import { GrowthPipPage } from '@/pages/GrowthPipPage';
import { AuthProvider } from '@/context/AuthContext';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>{ui}</AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AndorTech PeoplePulse Commercial SaaS Screens', () => {
  it('renders SelfReviewPage and updates weighted score live when rating changes', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SelfReviewPage />);

    expect(await screen.findByTestId('self-review-page')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('4.07 / 5.00')).toBeInTheDocument());
    const fiveButtons = screen.getAllByRole('button', { name: '5' });
    await user.click(fiveButtons[0]);
    expect(screen.getByText('4.36 / 5.00')).toBeInTheDocument();
  });

  it('renders ManagerReviewsPage with L1/L2 cards and tab switching', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ManagerReviewsPage />);

    expect(await screen.findByTestId('manager-reviews-page')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Kavita Rao')).toBeInTheDocument());
    expect(screen.getByText('Niraj Singh')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'KRA Ratings' }));
    expect(screen.getByText(/Platform Reliability & API Latency/i)).toBeInTheDocument();
  });

  it('renders Feedback360Page with >= 3 anonymity threshold met', async () => {
    renderWithProviders(<Feedback360Page />);
    expect(await screen.findByTestId('feedback-360-page')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/Unsealed · 4\/3 peer responses/i)).toBeInTheDocument());
  });

  it('renders CompensationPage with % cap guard and batch approval', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CompensationPage />);

    expect(await screen.findByTestId('compensation-page')).toBeInTheDocument();
    const approveBtn = await screen.findByRole('button', { name: /Approve Selected \(2\)/i });
    await user.click(approveBtn);
    expect(screen.getByRole('button', { name: /Approve Selected \(0\)/i })).toBeDisabled();
  });

  it('renders GrowthPipPage with single Log Check-In modal workflow', async () => {
    const user = userEvent.setup();
    renderWithProviders(<GrowthPipPage />);

    expect(await screen.findByTestId('growth-pip-page')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: /Log Check-In/i }));
    expect(screen.getByText(/Log Coaching 1:1 Check-In/i)).toBeInTheDocument();
  });
});
