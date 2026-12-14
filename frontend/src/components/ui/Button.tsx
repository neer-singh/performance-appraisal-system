import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva('pp-btn', {
  variants: {
    variant: {
      primary: 'pp-btn-primary',
      secondary: 'pp-btn-secondary',
      cobalt: 'pp-btn-cobalt',
      amber: 'pp-btn-warning',
      success: 'pp-btn-success',
      'success-soft': 'pp-btn-success-soft',
      warning: 'pp-btn-amber',
      danger: 'pp-btn-danger',
      'danger-ghost': 'pp-btn-danger-ghost',
      link: 'pp-btn-link',
      ghost: 'pp-btn-ghost',
      inverse: 'pp-btn-ghost-dark',
    },
    size: {
      default: 'pp-btn-md',
      sm: 'pp-btn-sm',
      lg: 'pp-btn-lg',
      icon: 'pp-btn-icon',
    },
  },
  compoundVariants: [{ variant: 'link', className: 'pp-btn-bare' }],
  defaultVariants: {
    variant: 'primary',
    size: 'default',
  },
});

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
