import { useState, type ReactNode } from 'react';
import { Button, Flex } from '@/components/ui';

/** On phones a list row stays short until opened; from `md` up its details are always shown. */
export function RowDetails({ name, children }: { name: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const handleToggleDetails = () => setOpen((value) => !value);

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        className="md:hidden"
        aria-expanded={open}
        aria-label={`${open ? 'Hide' : 'Show'} details for ${name}`}
        onClick={handleToggleDetails}
      >
        {open ? 'Hide details' : 'Show details'}
      </Button>
      <Flex className={open ? 'contents' : 'pp-row-details'}>{children}</Flex>
    </>
  );
}
