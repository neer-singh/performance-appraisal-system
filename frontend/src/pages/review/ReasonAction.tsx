import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getErrorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Form';
import { Toast } from '@/components/ui/Toast';
import { Flex, Section } from '@/components/ui';

const MIN_REASON = 5;

/** A step that always needs a written reason: send a review back, or start it without a self-appraisal. */
export function ReasonAction({
  title,
  fieldLabel = 'Reason',
  placeholder,
  buttonText,
  handleSend,
}: {
  title: string;
  fieldLabel?: string;
  placeholder: string;
  buttonText: string;
  handleSend: (reason: string) => Promise<unknown>;
}) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const mutation = useMutation({
    mutationFn: () => handleSend(reason.trim()),
    onSuccess: async () => {
      setReason('');
      await queryClient.invalidateQueries();
    },
  });
  const handleChangeReason = (event: React.ChangeEvent<HTMLTextAreaElement>) => setReason(event.target.value);
  const handleSubmitReason = () => mutation.mutate();

  return (
    <Section title={title}>
      <span className="pp-field-label">{fieldLabel}</span>
      <Textarea
        value={reason}
        onChange={handleChangeReason}
        maxLength={500}
        placeholder={placeholder}
        aria-label={`${fieldLabel}: ${title}`}
      />
      {mutation.isError && (
        <Toast tone="error">{getErrorMessage(mutation.error, 'That did not work.')}</Toast>
      )}
      <Flex direction="row">
        <Button
          type="button"
          variant="secondary"
          disabled={reason.trim().length < MIN_REASON || mutation.isPending}
          onClick={handleSubmitReason}
        >
          {buttonText}
        </Button>
      </Flex>
    </Section>
  );
}
