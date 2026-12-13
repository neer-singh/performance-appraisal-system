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
      <TabsPrimitive.List
        className={cn(
          'inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-border bg-accent p-1',
          className,
        )}
      >
        {options.map((opt) => (
          <TabsPrimitive.Trigger
            key={opt.id}
            value={opt.id}
            className="min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-muted-foreground transition-all hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-[0_2px_6px_rgba(15,23,42,0.08)]"
          >
            {opt.label}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
    </TabsPrimitive.Root>
  );
}
