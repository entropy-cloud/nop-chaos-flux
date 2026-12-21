import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';

import { cn } from '../../lib/utils.js';
import { Separator } from './separator.js';

type ButtonGroupOrientation = 'horizontal' | 'vertical';

interface ButtonGroupVariantsOptions {
  orientation?: ButtonGroupOrientation | null;
  className?: string;
}

// Semantic marker helper (M1-WI7): default skins live in
// packages/ui/src/styles/components.css. Orientation is also carried by
// data-orientation on the rendered group; the marker keeps standalone helper
// output (and useRender consumers) selectable without data attributes.
function buttonGroupVariants({ orientation = 'horizontal', className }: ButtonGroupVariantsOptions = {}) {
  const resolvedOrientation = orientation ?? 'horizontal';
  return cn(
    'nop-button-group',
    `nop-button-group-orientation-${resolvedOrientation}`,
    className,
  );
}

function ButtonGroup({
  className,
  orientation,
  ...props
}: React.ComponentProps<'div'> & { orientation?: ButtonGroupOrientation | null }) {
  const resolvedOrientation = orientation ?? 'horizontal';
  return (
    <div
      role="group"
      data-slot="button-group"
      data-orientation={resolvedOrientation}
      className={cn(buttonGroupVariants({ orientation: resolvedOrientation }), className)}
      {...props}
    />
  );
}

function ButtonGroupText({ className, render, ...props }: useRender.ComponentProps<'div'>) {
  return useRender({
    defaultTagName: 'div',
    props: mergeProps<'div'>(
      {
        className: cn('nop-button-group-text', className),
      },
      props,
    ),
    render,
    state: {
      slot: 'button-group-text',
    },
  });
}

function ButtonGroupSeparator({
  className,
  orientation = 'vertical',
  ...props
}: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-slot="button-group-separator"
      orientation={orientation}
      className={cn('nop-button-group-separator', className)}
      {...props}
    />
  );
}

export {
  ButtonGroup,
  ButtonGroupSeparator,
  ButtonGroupText,
  buttonGroupVariants,
  type ButtonGroupOrientation,
};
