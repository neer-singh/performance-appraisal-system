import { Flex, type FlexProps } from '@/components/ui/Layout';
import React from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, direction = 'col', ...props }: FlexProps) {
  return (
    <Flex
      direction={direction}
      className={cn(
        'rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(16,24,40,0.04),0_8px_24px_-6px_rgba(16,24,40,0.05)]',
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <Flex direction="col" className={cn('gap-1 border-b border-divider px-5 py-4', className)} {...props} />
  );
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn('font-display text-base font-semibold text-foreground', className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-xs text-muted-foreground', className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <Flex direction="col" className={cn('p-5', className)} {...props} />;
}

export function BentoStatCard({
  label,
  value,
  subtext,
  accent = 'default',
}: {
  label: string;
  value: string | number;
  subtext?: string;
  accent?: 'default' | 'crimson' | 'emerald' | 'cobalt';
}) {
  const accentText =
    accent === 'crimson'
      ? 'text-primary'
      : accent === 'emerald'
        ? 'text-emerald-600'
        : accent === 'cobalt'
          ? 'text-secondary'
          : 'text-foreground';

  return (
    <Card className="p-4 sm:p-5">
      <Flex className="text-[11px] font-semibold tracking-wider text-subtle-foreground uppercase">
        {label}
      </Flex>
      <Flex className={cn('mt-1.5 font-mono text-2xl font-bold tabular-nums', accentText)}>{value}</Flex>
      {subtext && <Flex className="mt-1 text-xs font-medium text-muted-foreground">{subtext}</Flex>}
    </Card>
  );
}
