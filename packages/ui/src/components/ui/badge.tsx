import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '../../lib/utils.js';

const badgeVariants = cva('nop-ui-badge group/badge', {
  variants: {
    variant: {
      default: 'nop-ui-badge-variant-default',
      secondary: 'nop-ui-badge-variant-secondary',
      destructive: 'nop-ui-badge-variant-destructive',
      outline: 'nop-ui-badge-variant-outline',
      ghost: 'nop-ui-badge-variant-ghost',
      link: 'nop-ui-badge-variant-link',
      success: 'nop-ui-badge-variant-success',
      warning: 'nop-ui-badge-variant-warning',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

function Badge({
  className,
  variant = 'default',
  render,
  ...props
}: useRender.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: 'span',
    props: mergeProps<'span'>(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props,
    ),
    render,
    state: {
      slot: 'badge',
      variant,
    },
  });
}

export { Badge, badgeVariants };
