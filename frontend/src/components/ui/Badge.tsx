import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva('pp-badge', {
  variants: {
    tone: {
      slate: 'pp-badge-slate',
      emerald: 'pp-badge-emerald',
      crimson: 'pp-badge-red',
      cobalt: 'pp-badge-indigo',
      amber: 'pp-badge-amber',
      blue: 'pp-badge-blue',
    },
  },
  defaultVariants: {
    tone: 'slate',
  },
});

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
