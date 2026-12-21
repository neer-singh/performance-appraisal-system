import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { handleOutsideInteraction } from '@/components/ui/toastHost';
import { Flex } from '@/components/ui/Layout';

const sheetVariants = cva('pp-drawer', {
  variants: {
    side: {
      right: 'pp-drawer-right',
      left: 'pp-drawer-left',
    },
    tone: {
      default: 'pp-drawer-light',
      sidebar: 'pp-drawer-dark',
    },
  },
  defaultVariants: { side: 'right', tone: 'default' },
});

export interface SheetProps extends VariantProps<typeof sheetVariants> {
  open: boolean;
  onClose: () => void;
  /** Accessible name; rendered visually hidden when `hideTitle` is set. */
  title: string;
  hideTitle?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Side panel (shadcn Sheet on Radix Dialog): focus trap, focus return, scroll lock, Escape and overlay close.
 * Use `Drawer` for the standard titled panel; use `Sheet` directly for custom chrome (e.g. mobile navigation).
 */
export function Sheet({
  open,
  onClose,
  title,
  hideTitle = false,
  side,
  tone,
  className,
  children,
}: SheetProps) {
  const handleSheetOpenChange = (next: boolean) => {
    if (!next) onClose();
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleSheetOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="pp-drawer-overlay" />
        <DialogPrimitive.Content
          onInteractOutside={handleOutsideInteraction}
          className={cn(sheetVariants({ side, tone }), className)}
          aria-describedby={undefined}
        >
          {hideTitle && <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>}
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export const SheetClose = DialogPrimitive.Close;
export const SheetTitle = DialogPrimitive.Title;

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function Drawer({ open, onClose, title, subtitle, children }: DrawerProps) {
  const handleCloseDrawer = () => onClose();

  return (
    <Sheet open={open} onClose={handleCloseDrawer} title={title}>
      <Flex direction="row" align="start" justify="between" gap="4" className="pp-panel-head">
        <Flex direction="col" gap="1">
          <SheetTitle className="pp-card-title">{title}</SheetTitle>
          {subtitle && <p className="pp-hint-xs">{subtitle}</p>}
        </Flex>
        <SheetClose aria-label="Close drawer" className="pp-panel-close">
          <X className="pp-icon-lg" />
        </SheetClose>
      </Flex>
      <Flex direction="col" className="pp-drawer-body">
        {children}
      </Flex>
    </Sheet>
  );
}
