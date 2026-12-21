import { describe, expect, it, jest } from '@jest/globals';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReasonAction } from '@/pages/review/ReasonAction';
import { teamReviewLabel } from '@/pages/review/teamReviewStatus';
import type { TeamGoalRowDto } from '@/types/api';

const person = (relationship: string, status = 'Approved') =>
  ({ employeeId: 'e1', relationship, status }) as TeamGoalRowDto;
const review = (status: string) => ({ employeeId: 'e1', status, selfSkipped: false });

describe('manager review flow', () => {
  it('says where each review stands for the direct and the senior manager', () => {
    const direct = (status?: string) =>
      teamReviewLabel(person('Direct'), status ? review(status) : undefined).text;
    const senior = (status: string) => teamReviewLabel(person('Skip-Level'), review(status)).text;
    expect(teamReviewLabel(person('Direct', 'Submitted')).text).toBe('Goals not approved yet');
    expect(direct()).toBe('Self-appraisal not submitted');
    expect(direct('SelfSubmitted')).toBe('Waiting for you');
    expect(direct('L1Submitted')).toBe('With the senior manager');
    expect(direct('Calibrated')).toBe('Done');
    expect(senior('SelfSubmitted')).toBe('With the direct manager');
    expect(senior('L1Submitted')).toBe('Waiting for you');
  });

  it('needs a reason before it sends', async () => {
    const user = userEvent.setup();
    const send = jest.fn<(reason: string) => Promise<void>>().mockRejectedValue(new Error('nope'));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ReasonAction title="Send back" placeholder="Why" buttonText="Send it" handleSend={send} />
      </QueryClientProvider>,
    );
    const button = screen.getByRole('button', { name: 'Send it' });
    expect(button).toHaveProperty('disabled', true);
    await user.type(screen.getByRole('textbox'), 'Check goal two');
    await user.click(button);
    await waitFor(() => expect(send).toHaveBeenCalledWith('Check goal two'));
  });
});
