import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Flex } from '@/components/ui/Layout';
import { getToastHost } from '@/components/ui/toastHost';

const AUTO_CLOSE_MS = 5000;

/** A notification in the corner of the screen. Errors stay until closed; other tones close themselves. */
export function Toast({ tone, children }: { tone: 'success' | 'error' | 'warning'; children: ReactNode }) {
  const [closed, setClosed] = useState(false);
  const handleDismissToast = () => setClosed(true);

  useEffect(() => {
    if (tone !== 'success') return undefined;
    const timer = window.setTimeout(() => setClosed(true), AUTO_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [tone]);

  if (closed) return null;

  return createPortal(
    <Flex
      direction="row"
      align="center"
      role={tone === 'error' ? 'alert' : 'status'}
      className={`pp-flash pp-flash-${tone}`}
    >
      <Flex direction="col" className="pp-flash-text">
        {children}
      </Flex>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={handleDismissToast}
        aria-label="Close notification"
      >
        <X className="pp-icon-sm" />
      </Button>
    </Flex>,
    getToastHost(),
  );
}
