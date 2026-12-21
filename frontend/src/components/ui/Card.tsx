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
  return <Flex direction="col" className={cn('p-6', className)} {...props} />;
}

/** Stat cards side by side: two per row on phones, one row on wide screens. */
export function StatRow({
  stats,
}: {
  stats: { label: string; value: React.ReactNode; subtext?: React.ReactNode }[];
}) {
  return (
    <Flex direction="row" wrap="wrap" gap="4" className="pp-stat-row">
      {stats.map((stat) => (
        <BentoStatCard key={stat.label} {...stat} />
      ))}
    </Flex>
  );
}

export function BentoStatCard({
  label,
  value,
  subtext,
}: {
  label: string;
  value: React.ReactNode;
  subtext?: React.ReactNode;
}) {
  return (
    <Card className="pp-card-body">
      <Flex className="pp-stat-label">{label}</Flex>
      <Flex className="pp-stat-value">{value}</Flex>
      {subtext && <Flex className="pp-stat-hint">{subtext}</Flex>}
    </Card>
  );
}
