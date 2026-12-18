import { Button as ButtonPrimitive } from '@base-ui/react/button';

import { cn } from '../../lib/utils.js';
import { Spinner } from './spinner.js';

type ButtonVariant =
  | 'default'
  | 'primary'
  | 'outline'
  | 'secondary'
  | 'ghost'
  | 'destructive'
  | 'link'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'light'
  | 'dark';

type ButtonSize = 'default' | 'xs' | 'sm' | 'lg' | 'icon' | 'icon-xs' | 'icon-sm' | 'icon-lg';

interface ButtonVariantsOptions {
  variant?: ButtonVariant | null;
  size?: ButtonSize | null;
  className?: string;
}

// Semantic marker helper (M1-WI7): default skins live in
// packages/ui/src/styles/components.css. The returned string carries stable
// selectors only — never default Tailwind utilities.
function buttonVariants({ variant = 'default', size = 'default', className }: ButtonVariantsOptions = {}) {
  return cn(
    'nop-haptic group/button nop-button',
    `nop-button-variant-${variant ?? 'default'}`,
    `nop-button-size-${size ?? 'default'}`,
    className,
  );
}

interface ButtonLoadingProps {
  /** Busy state: shows a leading Spinner, disables interaction, sets aria-busy. */
  loading?: boolean;
}

function Button({
  className,
  variant = 'default',
  size = 'default',
  type = 'button',
  loading = false,
  disabled,
  children,
  ...props
}: ButtonPrimitive.Props & {
  variant?: ButtonVariant | null;
  size?: ButtonSize | null;
} & ButtonLoadingProps) {
  const resolvedVariant = variant ?? 'default';
  const resolvedSize = size ?? 'default';
  return (
    <ButtonPrimitive
      data-slot="button"
      data-loading={loading || undefined}
      type={type}
      disabled={disabled || loading || undefined}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant: resolvedVariant, size: resolvedSize }), className)}
      {...props}
      data-variant={resolvedVariant}
      data-size={resolvedSize}
    >
      {loading ? <Spinner /> : null}
      {children}
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants, type ButtonSize, type ButtonVariant };
