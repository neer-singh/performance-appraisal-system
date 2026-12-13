import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Flex } from '@/components/ui/Layout';

const sheetVariants = cva('fixed inset-y-0 z-50 flex h-full flex-col shadow-2xl focus:outline-none', {
  variants: {
    side: {
      right: 'right-0 w-full max-w-xl border-l',
      left: 'left-0 w-72 max-w-[85vw] border-r',
    },
    tone: {
      default: 'border-border bg-card text-foreground',
      sidebar: 'border-sidebar-hover bg-sidebar text-white',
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
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay/40" />
        <DialogPrimitive.Content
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
      <Flex
        direction="row"
        align="start"
        justify="between"
        gap="3"
        className="border-b border-border px-6 py-4"
      >
        <Flex direction="col" gap="1">
          <SheetTitle className="font-display text-base font-semibold text-foreground">{title}</SheetTitle>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </Flex>
        <SheetClose
          aria-label="Close drawer"
          className="rounded-lg p-1 text-subtle-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          <X className="h-5 w-5" />
        </SheetClose>
      </Flex>
      <Flex direction="col" className="flex-1 overflow-y-auto px-6 py-5">
        {children}
      </Flex>
    </Sheet>
  );
}
