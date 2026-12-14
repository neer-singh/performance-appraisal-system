import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Modal } from '@/components/ui/Modal';
import { formatStatus } from '@/lib/utils';

describe('guards against losing work', () => {
  it('asks before closing a dialog that holds typed input', async () => {
    const user = userEvent.setup();
    const handleDialogClose = jest.fn();
    render(
      <Modal open dirty title="Add" onClose={handleDialogClose}>
        form
      </Modal>,
    );

    await user.keyboard('{Escape}');
    expect(handleDialogClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByText('Discard what you typed?')).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(handleDialogClose).toHaveBeenCalledTimes(1);
  });

  it('runs an irreversible action only after it is confirmed', async () => {
    const user = userEvent.setup();
    const handleFinalConfirm = jest.fn();
    render(
      <ConfirmButton question="Submit?" detail="No way back." onConfirm={handleFinalConfirm}>
        Submit
      </ConfirmButton>,
    );

    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(handleFinalConfirm).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(handleFinalConfirm).toHaveBeenCalledTimes(1);
  });

  it('writes statuses as words', () => {
    expect(formatStatus('SelfSubmitted')).toBe('Self submitted');
    expect(formatStatus('PendingAdmin')).toBe('Pending admin');
  });
});
