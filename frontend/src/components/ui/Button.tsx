import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex min-h-[38px] items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E9292D] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-[#E9292D] text-white hover:bg-[#DC2626] shadow-sm',
        secondary: 'border border-[#E4E4E7] bg-white text-[#09090B] hover:bg-[#F4F5F7]',
        cobalt: 'bg-[#4338CA] text-white hover:bg-[#3730A3] shadow-sm',
        amber: 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100',
        ghost: 'text-[#52525B] hover:bg-[#ECEEF2] hover:text-[#09090B]',
      },
      size: {
        default: 'min-h-[38px] px-4 py-2 text-xs',
        sm: 'min-h-[34px] px-3 py-1.5 text-xs',
        lg: 'min-h-[42px] px-5 py-2.5 text-sm',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
