import { useContext } from 'react';
import { SectionTabsContext } from '@/components/ui/sectionTabsContext';
import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Flex } from '@/components/ui/Layout';

const alertVariants = cva('pp-alert', {
  variants: {
    tone: {
      error: 'pp-alert-error',
      warning: 'pp-alert-warning',
      success: 'pp-alert-success',
      info: 'pp-alert-info',
      neutral: 'pp-card-plain',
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
  return <Flex className={cn('animate-pulse pp-loading-block', className)} />;
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="pp-field-error">{message}</p>;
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
  const sectionTabs = useContext(SectionTabsContext);
  return (
    <>
      <Flex align="start" justify="between" wrap="wrap" gap="4">
        <Flex direction="col">
          <h1 className="pp-page-title">{title}</h1>
          {subtitle && <p className="pp-page-subtitle">{subtitle}</p>}
        </Flex>
        {actions && (
          <Flex align="center" wrap="wrap" gap="2">
            {actions}
          </Flex>
        )}
      </Flex>
      {sectionTabs}
    </>
  );
}
