import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { Flex } from '@/components/ui/Layout';
import { Button } from '@/components/ui/Button';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function Drawer({ open, onClose, title, subtitle, children }: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleDrawerEscapeKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleDrawerEscapeKeyDown);
    return () => window.removeEventListener('keydown', handleDrawerEscapeKeyDown);
  }, [open, onClose]);

  const handleCloseDrawer = () => {
    onClose();
  };

  if (!open) return null;

  return (
    <Flex className="fixed inset-0 z-50 flex justify-end bg-slate-900/35" role="dialog" aria-modal="true">
      <Flex
        direction="col"
        className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl"
      >
        <Flex direction="row" align="start" justify="between" className="border-b border-slate-200 px-6 py-4">
          <Flex>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </Flex>
          <Button
            type="button"
            onClick={handleCloseDrawer}
            aria-label="Close drawer"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            variant="ghost"
          >
            <X className="h-5 w-5" />
          </Button>
        </Flex>
        <Flex className="flex-1 overflow-y-auto px-6 py-5">{children}</Flex>
      </Flex>
    </Flex>
  );
}
