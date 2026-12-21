import React, { useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { Flex } from '@/components/ui/Layout';

/** Scrollable bordered wrapper so wide tables never break the page layout. */
export function TableContainer({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <Flex direction="col" className={cn('pp-table-scroll', className)} {...props} />;
}

export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  const ref = useRef<HTMLTableElement>(null);
  // On phones each row is shown as a card, so every cell needs its column name.
  useLayoutEffect(() => {
    const table = ref.current;
    if (!table) return;
    const names = Array.from(table.querySelectorAll('thead th'), (th) => th.textContent ?? '');
    table.querySelectorAll('tbody tr').forEach((row) => {
      Array.from(row.children).forEach((cell, index) => {
        const single = (cell as HTMLTableCellElement).colSpan === 1;
        cell.setAttribute('data-label', single ? (names[index] ?? '') : '');
      });
    });
  });
  return <table ref={ref} className={cn('pp-table', className)} {...props} />;
}

export function TableHeader({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn('bg-muted/70', className)} {...props} />;
}

export function TableBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn('pp-table-body', className)} {...props} />;
}

export function TableRow({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn('pp-table-row', className)} {...props} />;
}

export function TableHead({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return <th className={cn('pp-table-head', className)} {...props} />;
}

export function TableCell({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('pp-table-cell-base', className)} {...props} />;
}
