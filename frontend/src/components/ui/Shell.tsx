import React from 'react';
import { cn } from '@/lib/utils';
import { Flex } from '@/components/ui/Layout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';

/**
 * Spacing contract (4px grid):
 * - PageShell: sections separated by gap-6
 * - Section: card header px-5 py-4, body p-5, body children gap-4
 * - Stack: generic vertical rhythm, gap-4 by default
 */
export function PageShell({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <Flex direction="col" gap="6" className={cn('w-full min-w-0', className)} {...props} />;
}

interface SectionProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Remove body padding, e.g. for edge-to-edge tables. */
  flush?: boolean;
  bodyClassName?: string;
}

export function Section({
  title,
  description,
  actions,
  flush = false,
  className,
  bodyClassName,
  children,
  ...props
}: SectionProps) {
  return (
    <Card className={className} {...props}>
      {(title || actions) && (
        <CardHeader className="flex-row items-start justify-between gap-3">
          <Flex direction="col" gap="1" className="min-w-0">
            {title && <CardTitle>{title}</CardTitle>}
            {description && <CardDescription>{description}</CardDescription>}
          </Flex>
          {actions && (
            <Flex align="center" wrap="wrap" gap="2" className="shrink-0">
              {actions}
            </Flex>
          )}
        </CardHeader>
      )}
      <CardContent className={cn('gap-4', flush && 'p-0', bodyClassName)}>{children}</CardContent>
    </Card>
  );
}

export function Stack({
  gap = '4',
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { gap?: '2' | '3' | '4' | '6' }) {
  return <Flex direction="col" gap={gap} className={cn('min-w-0', className)} {...props} />;
}
