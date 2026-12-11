import { cn } from '../../lib/utils';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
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
  return (
    <div
      role="tablist"
      className={cn(
        'inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-[#E4E4E7] bg-[#ECEEF2] p-1',
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={cn(
              'min-h-[34px] whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
              active
                ? 'bg-white text-[#09090B] shadow-[0_2px_6px_rgba(15,23,42,0.08)]'
                : 'text-[#52525B] hover:text-[#09090B]',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
