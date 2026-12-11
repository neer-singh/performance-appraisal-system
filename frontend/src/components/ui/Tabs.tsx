import { Flex } from '@/components/ui/Layout';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

function SegmentedTabButton<T extends string>({
  option,
  active,
  onSelect,
}: {
  option: SegmentedOption<T>;
  active: boolean;
  onSelect: (value: T) => void;
}) {
  const handleSelectSegmentTab = () => {
    onSelect(option.id);
  };

  return (
    <Button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={handleSelectSegmentTab}
      className={cn(
        'min-h-[34px] whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
        active
          ? 'bg-white text-[#09090B] shadow-[0_2px_6px_rgba(15,23,42,0.08)]'
          : 'text-[#52525B] hover:text-[#09090B]',
      )}
      variant="ghost"
    >
      {option.label}
    </Button>
  );
}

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
  const handleSelectSegmentedTab = onChange;

  return (
    <Flex
      role="tablist"
      className={cn(
        'inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-[#E4E4E7] bg-[#ECEEF2] p-1',
        className,
      )}
    >
      {options.map((opt) => (
        <SegmentedTabButton
          key={opt.id}
          option={opt}
          active={opt.id === value}
          onSelect={handleSelectSegmentedTab}
        />
      ))}
    </Flex>
  );
}
