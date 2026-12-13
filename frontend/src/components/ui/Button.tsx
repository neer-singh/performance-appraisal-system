import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex min-h-[38px] items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-white hover:bg-primary-hover shadow-sm',
        secondary: 'border border-border bg-white text-foreground hover:bg-muted',
        cobalt: 'bg-secondary text-white hover:bg-secondary-hover shadow-sm',
        amber: 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100',
        success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
        'success-soft': 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
        warning: 'bg-amber-600 text-white hover:bg-amber-700 shadow-sm',
        danger: 'border border-red-200 bg-white text-primary-strong hover:bg-red-50',
        'danger-ghost': 'text-subtle-foreground hover:bg-red-50 hover:text-primary',
        link: 'text-primary underline-offset-4 hover:underline',
        ghost: 'text-muted-foreground hover:bg-accent hover:text-foreground',
        inverse: 'text-zinc-400 hover:bg-sidebar-hover hover:text-white',
      },
      size: {
        default: 'min-h-[38px] px-4 py-2 text-xs',
        sm: 'min-h-[34px] px-3 py-1.5 text-xs',
        lg: 'min-h-[42px] px-5 py-2.5 text-sm',
        icon: 'min-h-0 p-1.5',
      },
    },
    compoundVariants: [{ variant: 'link', className: 'min-h-0 px-0 py-0' }],
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
