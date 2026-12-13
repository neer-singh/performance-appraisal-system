import React from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { cn } from '@/lib/utils';

/** Radix forbids empty-string item values; map "" to a private sentinel so "All"/"None" options still work. */
const EMPTY_VALUE = '__empty__';
const toRadixValue = (value: string) => (value === '' ? EMPTY_VALUE : value);
const fromRadixValue = (value: string) => (value === EMPTY_VALUE ? '' : value);

export interface SelectOption {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

const selectTriggerVariants = cva(
  'inline-flex w-full items-center justify-between gap-2 rounded-xl border bg-white text-left text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50 data-[placeholder]:text-subtle-foreground aria-[invalid=true]:border-red-400',
  {
    variants: {
      size: {
        default: 'min-h-10 px-3 text-sm',
        sm: 'min-h-[34px] px-2.5 text-xs font-semibold',
      },
      tone: {
        default: 'border-border hover:border-border-strong',
        ghost: 'border-transparent bg-transparent px-1 hover:bg-accent',
      },
    },
    defaultVariants: { size: 'default', tone: 'default' },
  },
);

export interface SelectProps extends VariantProps<typeof selectTriggerVariants> {
  options: SelectOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  className?: string;
  onBlur?: () => void;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
  'data-testid'?: string;
}

export const Select = React.forwardRef<HTMLButtonElement, SelectProps>(
  (
    {
      options,
      value,
      onValueChange,
      placeholder,
      id,
      name,
      disabled,
      className,
      size,
      tone,
      onBlur,
      ...aria
    },
    ref,
  ) => {
    const handleSelectValueChange = (next: string) => onValueChange(fromRadixValue(next));
    const handleSelectTriggerBlur = () => onBlur?.();
    const hasValue = options.some((o) => o.value === value);

    return (
      <SelectPrimitive.Root
        value={hasValue ? toRadixValue(value) : undefined}
        onValueChange={handleSelectValueChange}
        disabled={disabled}
        name={name}
      >
        <SelectPrimitive.Trigger
          ref={ref}
          id={id}
          onBlur={handleSelectTriggerBlur}
          className={cn(selectTriggerVariants({ size, tone }), className)}
          {...aria}
        >
          <SelectPrimitive.Value placeholder={placeholder ?? 'Select…'} />
          <SelectPrimitive.Icon asChild>
            <ChevronDown className="h-4 w-4 shrink-0 text-subtle-foreground" aria-hidden />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={4}
            className="z-[60] max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-border bg-white shadow-lg"
          >
            <SelectPrimitive.Viewport className="p-1">
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={toRadixValue(option.value)}
                  disabled={option.disabled}
                  className="relative flex cursor-pointer items-center rounded-lg py-2 pr-8 pl-2.5 text-sm text-foreground outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-muted"
                >
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className="absolute right-2 inline-flex items-center">
                    <Check className="h-4 w-4 text-primary" aria-hidden />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    );
  },
);
Select.displayName = 'Select';

export interface FormSelectProps<TFieldValues extends FieldValues> extends Omit<
  SelectProps,
  'value' | 'onValueChange' | 'name' | 'onBlur'
> {
  control: Control<TFieldValues>;
  name: FieldPath<TFieldValues>;
  /** Extra side effect after the form value changes (e.g. reset dependent fields). */
  onValueChange?: (value: string) => void;
}

/** react-hook-form bound Select; use instead of `register` on a native select. */
export function FormSelect<TFieldValues extends FieldValues>({
  control,
  name,
  onValueChange,
  ...props
}: FormSelectProps<TFieldValues>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const handleFormSelectChange = (next: string) => {
          field.onChange(next);
          onValueChange?.(next);
        };
        return (
          <Select
            {...props}
            ref={field.ref}
            name={field.name}
            value={(field.value as string | null | undefined) ?? ''}
            onBlur={field.onBlur}
            onValueChange={handleFormSelectChange}
            aria-invalid={props['aria-invalid'] ?? Boolean(fieldState.error)}
          />
        );
      }}
    />
  );
}
