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

const selectTriggerVariants = cva('pp-select', {
  variants: {
    size: {
      default: 'pp-control-md',
      sm: 'pp-select-sm',
    },
    tone: {
      default: 'pp-select-outline',
      ghost: 'pp-select-ghost',
    },
  },
  defaultVariants: { size: 'default', tone: 'default' },
});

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
            <ChevronDown className="pp-select-chevron" aria-hidden />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content position="popper" sideOffset={4} className="pp-select-menu">
            <SelectPrimitive.Viewport className="p-1">
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={toRadixValue(option.value)}
                  disabled={option.disabled}
                  className="pp-select-item"
                >
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className="pp-select-check">
                    <Check className="pp-icon-primary" aria-hidden />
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
