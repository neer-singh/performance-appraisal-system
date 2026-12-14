import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

/**
 * Segmented control (shadcn Tabs list on Radix): roving focus with arrow keys, Home/End,
 * and correct tab/tablist semantics. Content panels are rendered by the caller.
 */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const handleSegmentedTabChange = (next: string) => {
    onChange(next as T);
  };

  return (
    <TabsPrimitive.Root value={value} onValueChange={handleSegmentedTabChange} activationMode="automatic">
      <TabsPrimitive.List className={cn('pp-tabs', className)}>
        {options.map((opt) => (
          <TabsPrimitive.Trigger key={opt.id} value={opt.id} className="pp-tab">
            {opt.label}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {/* Panels are drawn by the caller; these give each tab's aria-controls a real target. */}
      {options.map((opt) => (
        <TabsPrimitive.Content key={opt.id} value={opt.id} className="sr-only" tabIndex={-1} />
      ))}
    </TabsPrimitive.Root>
  );
}
