import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Flex, Grid } from '@/components/ui/Layout';
import { FieldError } from '@/components/ui/Feedback';

const controlBase = 'pp-control';

const inputVariants = cva(controlBase, {
  variants: {
    size: {
      default: 'pp-control-md',
      sm: 'pp-control-sm',
    },
  },
  defaultVariants: { size: 'default' },
});

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'>, VariantProps<typeof inputVariants> {
  /** Unit shown inside the right edge of the field (e.g. "%"); not part of the value. */
  suffix?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, size, suffix, ...props }, ref) => {
    const input = (
      <input ref={ref} className={cn(inputVariants({ size }), suffix && 'pr-8', className)} {...props} />
    );
    if (!suffix) return input;
    return (
      <span className="pp-control-wrap">
        {input}
        <span aria-hidden="true" className="pp-control-suffix">
          {suffix}
        </span>
      </span>
    );
  },
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, rows = 3, ...props }, ref) => (
  <textarea ref={ref} rows={rows} className={cn(controlBase, 'pp-control-area', className)} {...props} />
));
Textarea.displayName = 'Textarea';

export const Checkbox = React.forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    type="checkbox"
    className={cn(
      'h-4 w-4 shrink-0 cursor-pointer rounded border-border-strong accent-primary focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed',
      className,
    )}
    {...props}
  />
));
Checkbox.displayName = 'Checkbox';

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('pp-field-label', className)} {...props} />;
}

interface FormFieldProps {
  label: React.ReactNode;
  htmlFor: string;
  error?: string;
  hint?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
  'data-testid'?: string;
}

/** Label + control + hint/error with the standard vertical rhythm. */
export function FormField({ label, htmlFor, error, hint, className, children, ...rest }: FormFieldProps) {
  return (
    <Flex direction="col" gap="1.5" className={cn('min-w-0', className)} data-testid={rest['data-testid']}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error && <p className="pp-field-hint">{hint}</p>}
      <FieldError message={error} />
    </Flex>
  );
}

/** Inline checkbox + label row. */
export function CheckboxField({
  label,
  className,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: React.ReactNode }) {
  return (
    <label className={cn('pp-check-label', className)}>
      <Checkbox {...props} />
      {label}
    </label>
  );
}

/** Responsive field grid: 1 column on mobile, `cols` from md up. */
export function FormGrid({
  cols = 2,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { cols?: 1 | 2 | 3 }) {
  const map = { 1: '1', 2: '1-md-2', 3: '1-md-3' } as const;
  return <Grid cols={map[cols]} gap="4" className={className} {...props} />;
}

/** Right-aligned action row at the end of a form or modal. */
export function FormActions({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <Flex justify="end" align="center" wrap="wrap" gap="2" className={cn('pt-2', className)} {...props} />
  );
}
