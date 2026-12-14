import { Flex, type FlexProps } from '@/components/ui/Layout';
import React from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, direction = 'col', ...props }: FlexProps) {
  return <Flex direction={direction} className={cn('pp-card', className)} {...props} />;
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <Flex direction="col" className={cn('pp-card-head', className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn('pp-card-title', className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('pp-hint-xs', className)} {...props} />;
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
    <Card className="pp-card-body">
      <Flex className="pp-stat-label">{label}</Flex>
      <Flex className={cn('pp-stat-value', accentText)}>{value}</Flex>
      {subtext && <Flex className="pp-stat-hint">{subtext}</Flex>}
    </Card>
  );
}
