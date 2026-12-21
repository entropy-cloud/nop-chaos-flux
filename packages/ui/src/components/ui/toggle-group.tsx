'use client';

import * as React from 'react';
import { Toggle as TogglePrimitive } from '@base-ui/react/toggle';
import { ToggleGroup as ToggleGroupPrimitive } from '@base-ui/react/toggle-group';

import { cn } from '../../lib/utils.js';
import { toggleVariants, type ToggleSize, type ToggleVariant } from './toggle.js';

const ToggleGroupContext = React.createContext<{
  size?: ToggleSize | null;
  variant?: ToggleVariant | null;
  spacing?: number;
  orientation?: 'horizontal' | 'vertical';
}>({
  size: 'default',
  variant: 'default',
  spacing: 0,
  orientation: 'horizontal',
});

function ToggleGroup({
  className,
  variant,
  size,
  spacing = 0,
  orientation = 'horizontal',
  children,
  ...props
}: ToggleGroupPrimitive.Props & {
  variant?: ToggleVariant | null;
  size?: ToggleSize | null;
  spacing?: number;
  orientation?: 'horizontal' | 'vertical';
}) {
  const contextValue = React.useMemo(
    () => ({ variant, size, spacing, orientation }),
    [variant, size, spacing, orientation],
  );

  return (
    <ToggleGroupPrimitive
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      data-orientation={orientation}
      // [G6-R5-视角6-01] forward orientation — it was destructured and dropped,
      // making `orientation="vertical"` a dead parameter.
      orientation={orientation}
      style={{ '--gap': spacing } as React.CSSProperties}
      className={cn('nop-toggle-group group/toggle-group', className)}
      {...props}
    >
      <ToggleGroupContext value={contextValue}>{children}</ToggleGroupContext>
    </ToggleGroupPrimitive>
  );
}

function ToggleGroupItem({
  className,
  children,
  variant = 'default',
  size = 'default',
  ...props
}: TogglePrimitive.Props & {
  variant?: ToggleVariant | null;
  size?: ToggleSize | null;
}) {
  const context = React.useContext(ToggleGroupContext);
  const resolvedVariant = context.variant || variant || 'default';
  const resolvedSize = context.size || size || 'default';

  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      data-variant={resolvedVariant}
      data-size={resolvedSize}
      data-spacing={context.spacing}
      className={cn(
        'nop-toggle-group-item',
        toggleVariants({ variant: resolvedVariant, size: resolvedSize }),
        className,
      )}
      {...props}
    >
      {children}
    </TogglePrimitive>
  );
}

export { ToggleGroup, ToggleGroupItem };
