import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
  {
    variants: {
      tone: {
        slate: 'border-zinc-200 bg-zinc-100 text-zinc-700',
        emerald: 'border-emerald-200 bg-emerald-50 text-emerald-700',
        crimson: 'border-red-200 bg-red-50 text-[#B91C1C]',
        cobalt: 'border-indigo-200 bg-indigo-50 text-[#4338CA]',
        amber: 'border-amber-200 bg-amber-50 text-amber-800',
        blue: 'border-blue-200 bg-blue-50 text-blue-700',
      },
    },
    defaultVariants: {
      tone: 'slate',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
