import { Toggle as TogglePrimitive } from '@base-ui/react/toggle';

import { cn } from '../../lib/utils.js';

type ToggleVariant = 'default' | 'outline';
type ToggleSize = 'default' | 'sm' | 'lg';

interface ToggleVariantsOptions {
  variant?: ToggleVariant | null;
  size?: ToggleSize | null;
  className?: string;
}

// Semantic marker helper (M1-WI7): default skins live in
// packages/ui/src/styles/components.css. The returned string carries stable
// selectors only — never default Tailwind utilities.
function toggleVariants({ variant = 'default', size = 'default', className }: ToggleVariantsOptions = {}) {
  return cn(
    'group/toggle nop-toggle',
    `nop-toggle-variant-${variant ?? 'default'}`,
    `nop-toggle-size-${size ?? 'default'}`,
    className,
  );
}

function Toggle({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: TogglePrimitive.Props & {
  variant?: ToggleVariant | null;
  size?: ToggleSize | null;
}) {
  const resolvedVariant = variant ?? 'default';
  const resolvedSize = size ?? 'default';
  return (
    <TogglePrimitive
      data-slot="toggle"
      className={cn(toggleVariants({ variant: resolvedVariant, size: resolvedSize }), className)}
      {...props}
      data-variant={resolvedVariant}
      data-size={resolvedSize}
    />
  );
}

export { Toggle, toggleVariants, type ToggleSize, type ToggleVariant };
