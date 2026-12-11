import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const flexVariants = cva('flex', {
  variants: {
    direction: {
      row: 'flex-row',
      col: 'flex-col',
      'row-reverse': 'flex-row-reverse',
      'col-reverse': 'flex-col-reverse',
      'col-sm-row': 'flex-col sm:flex-row',
      'col-lg-row': 'flex-col lg:flex-row',
    },
    align: {
      start: 'items-start',
      center: 'items-center',
      end: 'items-end',
      stretch: 'items-stretch',
      baseline: 'items-baseline',
    },
    justify: {
      start: 'justify-start',
      center: 'justify-center',
      end: 'justify-end',
      between: 'justify-between',
      around: 'justify-around',
    },
    wrap: {
      nowrap: 'flex-nowrap',
      wrap: 'flex-wrap',
    },
    gap: {
      '0': 'gap-0',
      '1': 'gap-1',
      '1.5': 'gap-1.5',
      '2': 'gap-2',
      '2.5': 'gap-2.5',
      '3': 'gap-3',
      '4': 'gap-4',
      '5': 'gap-5',
      '6': 'gap-6',
    },
  },
  defaultVariants: {
    direction: 'row',
    align: 'stretch',
    justify: 'start',
    wrap: 'nowrap',
    gap: '3',
  },
});

export interface FlexProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof flexVariants> {}

export const Flex = React.forwardRef<HTMLDivElement, FlexProps>(
  ({ className, direction, align, justify, wrap, gap, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(flexVariants({ direction, align, justify, wrap, gap }), className)}
      {...props}
    />
  ),
);
Flex.displayName = 'Flex';

const gridVariants = cva('grid', {
  variants: {
    cols: {
      '1': 'grid-cols-1',
      '2': 'grid-cols-2',
      '3': 'grid-cols-3',
      '4': 'grid-cols-4',
      '1-sm-2': 'grid-cols-1 sm:grid-cols-2',
      '1-sm-3': 'grid-cols-1 sm:grid-cols-3',
      '1-md-2': 'grid-cols-1 md:grid-cols-2',
      '1-md-3': 'grid-cols-1 md:grid-cols-3',
      '1-md-4': 'grid-cols-1 md:grid-cols-4',
      '2-lg-4': 'grid-cols-2 lg:grid-cols-4',
      '1-xl-2': 'grid-cols-1 xl:grid-cols-2',
    },
    align: {
      start: 'items-start',
      center: 'items-center',
      end: 'items-end',
      stretch: 'items-stretch',
    },
    gap: {
      '1': 'gap-1',
      '2': 'gap-2',
      '2.5': 'gap-2.5',
      '3': 'gap-3',
      '4': 'gap-4',
      '5': 'gap-5',
      '6': 'gap-6',
    },
  },
  defaultVariants: {
    cols: '1',
    align: 'stretch',
    gap: '4',
  },
});

export interface GridProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof gridVariants> {}

export const Grid = React.forwardRef<HTMLDivElement, GridProps>(
  ({ className, cols, align, gap, ...props }, ref) => (
    <div ref={ref} className={cn(gridVariants({ cols, align, gap }), className)} {...props} />
  ),
);
Grid.displayName = 'Grid';
