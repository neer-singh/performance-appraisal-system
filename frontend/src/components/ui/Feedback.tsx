import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Flex } from '@/components/ui/Layout';

const alertVariants = cva('rounded-xl border px-4 py-3 text-sm', {
  variants: {
    tone: {
      error: 'border-red-200 bg-red-50 text-red-800',
      warning: 'border-amber-200 bg-amber-50 text-amber-900',
      success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
      info: 'border-blue-200 bg-blue-50 text-blue-800',
      neutral: 'border-border bg-white text-muted-foreground',
    },
  },
  defaultVariants: {
    tone: 'neutral',
  },
});

export interface AlertBannerProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof alertVariants> {}

export function AlertBanner({ className, tone, role, ...props }: AlertBannerProps) {
  const defaultRole = tone === 'error' ? 'alert' : 'status';
  return <Flex role={role ?? defaultRole} className={cn(alertVariants({ tone }), className)} {...props} />;
}

export function LoadingSkeleton({ className }: { className?: string }) {
  return <Flex className={cn('h-80 animate-pulse rounded-2xl bg-zinc-200/70', className)} />;
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-[11px] font-normal text-red-600">{message}</p>;
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <Flex align="start" justify="between" wrap="wrap" gap="3">
      <Flex direction="col">
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
      </Flex>
      {actions && (
        <Flex align="center" wrap="wrap" gap="2">
          {actions}
        </Flex>
      )}
    </Flex>
  );
}
