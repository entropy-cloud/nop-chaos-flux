'use client';

import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '../../lib/utils.js';

function Tabs({ className, orientation = 'horizontal', ...props }: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn('nop-ui-tabs group/tabs', className)}
      {...props}
    />
  );
}

const tabsListVariants = cva(
  // `group/tabs-list` stays in TSX: the carrier rules key off the list
  // `data-variant` attribute plus the tabs root orientation group.
  'nop-ui-tabs-list group/tabs-list',
  {
    variants: {
      variant: {
        default: 'nop-ui-tabs-list-variant-default',
        line: 'nop-ui-tabs-list-variant-line',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

function TabsList({
  className,
  variant = 'default',
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn('nop-ui-tabs-trigger', className)}
      {...props}
    />
  );
}

function TabsContent({ className, keepMounted = true, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn('nop-ui-tabs-content', className)}
      keepMounted={keepMounted}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants };
