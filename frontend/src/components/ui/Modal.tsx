import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Flex } from '@/components/ui/Layout';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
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
}: ModalProps) {
  const handleModalOpenChange = (next: boolean) => {
    if (!next) onClose();
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleModalOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay/40 backdrop-blur-[1px]" />
        <DialogPrimitive.Content
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-border bg-card shadow-xl focus:outline-none',
            maxWidthClass,
          )}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <Flex
            direction="row"
            align="start"
            justify="between"
            gap="3"
            className="border-b border-border px-6 py-4"
          >
            <Flex direction="col" gap="1">
              <DialogPrimitive.Title className="font-display text-base font-semibold text-foreground">
                {title}
              </DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="text-sm text-muted-foreground">
                  {description}
                </DialogPrimitive.Description>
              )}
            </Flex>
            <DialogPrimitive.Close
              aria-label="Close modal"
              className="rounded-lg p-1 text-subtle-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
            >
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </Flex>
          <Flex direction="col" className="overflow-y-auto px-6 py-5">
            {children}
          </Flex>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
