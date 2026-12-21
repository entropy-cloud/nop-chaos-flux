'use client';

import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox';

import { cn } from '../../lib/utils.js';
import { CheckIcon, MinusIcon } from 'lucide-react';

type CheckboxProps = CheckboxPrimitive.Root.Props & {
  shape?: 'square' | 'circle';
};

function Checkbox({ className, shape = 'square', ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      data-shape={shape}
      className={cn('nop-checkbox nop-ui-checkbox peer', className)}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="nop-ui-checkbox-indicator"
      >
        {shape === 'circle' ? (
          <span className="nop-ui-checkbox-dot" />
        ) : (
          <>
            <CheckIcon data-check-icon />
            <MinusIcon data-indeterminate-icon />
          </>
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
export type { CheckboxProps };
