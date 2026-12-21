import * as React from 'react';

import { cn } from '../../lib/utils.js';

type InputProps = Omit<React.ComponentProps<'input'>, 'size'> & {
  size?: 'default' | 'sm';
};

function Input({ className, type, size = 'default', ...props }: InputProps) {
  return (
    <input
      type={type}
      data-slot="input"
      data-size={size}
      className={cn('nop-input', className)}
      {...props}
    />
  );
}

export { Input, type InputProps };
