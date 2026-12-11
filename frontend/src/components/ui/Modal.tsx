import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { Flex } from '@/components/ui/Layout';
import { Button } from '@/components/ui/Button';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-lg',
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleModalEscapeKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleModalEscapeKeyDown);
    return () => window.removeEventListener('keydown', handleModalEscapeKeyDown);
  }, [open, onClose]);

  const handleCloseModal = () => {
    onClose();
  };

  if (!open) return null;

  return (
    <Flex
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <Flex
        direction="col"
        className={`w-full ${maxWidthClass} rounded-xl border border-slate-200 bg-white shadow-xl`}
      >
        <Flex direction="row" align="start" justify="between" className="border-b border-slate-200 px-6 py-4">
          <Flex direction="col">
            <h2 id="modal-title" className="text-base font-semibold text-slate-900">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
          </Flex>
          <Button
            type="button"
            onClick={handleCloseModal}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            variant="ghost"
          >
            <X className="h-5 w-5" />
          </Button>
        </Flex>
        <Flex direction="col" className="px-6 py-5">
          {children}
        </Flex>
      </Flex>
    </Flex>
  );
}
