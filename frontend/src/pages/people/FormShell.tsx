import React from 'react';
import { Flex, Modal, Section } from '@/components/ui';

/** A form that sits on the page when adding, and in a dialog when editing. */
export function FormShell({
  inline,
  id,
  title,
  description,
  handleCloseShell,
  maxWidthClass,
  children,
}: {
  inline: boolean;
  id: string;
  title: string;
  description: string;
  handleCloseShell: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}) {
  if (inline) {
    return (
      <Flex id={id} direction="col">
        <Section title={title} description={description}>
          {children}
        </Section>
      </Flex>
    );
  }
  return (
    <Modal
      open
      onClose={handleCloseShell}
      title={title}
      description={description}
      maxWidthClass={maxWidthClass}
    >
      {children}
    </Modal>
  );
}
