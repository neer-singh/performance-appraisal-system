import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Flex } from '@/components/ui/Layout';
import { Modal } from '@/components/ui/Modal';

/** A button for actions that cannot be undone: it asks once before running them. */
export function ConfirmButton({
  question,
  detail,
  onConfirm,
  children,
  ...buttonProps
}: Omit<React.ComponentProps<typeof Button>, 'onClick'> & {
  question: string;
  detail: string;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  const handleAsk = () => setOpen(true);
  const handleDismiss = () => setOpen(false);
  const handleAccept = () => {
    setOpen(false);
    onConfirm();
  };

  return (
    <>
      <Button type="button" {...buttonProps} onClick={handleAsk}>
        {children}
      </Button>
      <Modal open={open} onClose={handleDismiss} title={question} description={detail}>
        <Flex direction="row" justify="end" gap="2">
          <Button type="button" variant="secondary" onClick={handleDismiss}>
            Cancel
          </Button>
          <Button type="button" onClick={handleAccept}>
            Confirm
          </Button>
        </Flex>
      </Modal>
    </>
  );
}
