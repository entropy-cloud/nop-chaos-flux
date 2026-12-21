import * as React from 'react';

import { cn } from '../../lib/utils.js';

function Textarea({ className, ref, ...props }: React.ComponentPropsWithRef<'textarea'>) {
  return (
    <textarea
      ref={ref}
      data-slot="textarea"
      className={cn('nop-textarea', className)}
      {...props}
    />
  );
}

export { Textarea };
