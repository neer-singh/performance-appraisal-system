import React, { useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Flex } from '@/components/ui/Layout';
import { handleOutsideInteraction } from '@/components/ui/toastHost';
import { Button } from '@/components/ui/Button';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
  /** Set while the dialog holds typed input, so closing it asks first. */
  dirty?: boolean;
}

/**
 * Centered dialog (shadcn Dialog on Radix): focus is trapped inside, returned to the opener on close,
 * page scroll is locked, and Escape / overlay click close it.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-lg',
  dirty = false,
}: ModalProps) {
  const [asking, setAsking] = useState(false);
  const handleModalOpenChange = (next: boolean) => {
    if (next) return;
    if (dirty && !asking) setAsking(true);
    else {
      setAsking(false);
      onClose();
    }
  };
  const handleKeepEditing = () => setAsking(false);
  const handleDiscardInput = () => {
    setAsking(false);
    onClose();
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleModalOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="pp-modal-overlay" />
        <DialogPrimitive.Content
          onInteractOutside={handleOutsideInteraction}
          className={cn('pp-modal', maxWidthClass)}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <Flex direction="row" align="start" justify="between" gap="3" className="pp-panel-head">
            <Flex direction="col" gap="1">
              <DialogPrimitive.Title className="pp-card-title">{title}</DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="pp-hint-sm">
                  {description}
                </DialogPrimitive.Description>
              )}
            </Flex>
            <DialogPrimitive.Close aria-label="Close modal" className="pp-panel-close">
              <X className="pp-icon-lg" />
            </DialogPrimitive.Close>
          </Flex>
          {asking && open && (
            <Flex
              role="alert"
              direction="row"
              wrap="wrap"
              align="center"
              justify="between"
              gap="2"
              className="pp-modal-warning"
            >
              Discard what you typed?
              <Flex direction="row" gap="2">
                <Button type="button" size="sm" variant="secondary" onClick={handleKeepEditing}>
                  Keep editing
                </Button>
                <Button type="button" size="sm" onClick={handleDiscardInput}>
                  Discard
                </Button>
              </Flex>
            </Flex>
          )}
          <Flex direction="col" className="pp-modal-body">
            {children}
          </Flex>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
