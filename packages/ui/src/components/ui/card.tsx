import * as React from 'react';

import { cn } from '../../lib/utils.js';

function Card({
  className,
  size = 'default',
  onClick,
  onKeyDown,
  ...props
}: React.ComponentProps<'div'> & { size?: 'default' | 'sm' }) {
  const isInteractive = typeof onClick === 'function';
  return (
    <div
      data-slot="card"
      data-size={size}
      data-interactive={isInteractive ? 'true' : undefined}
      className={cn('nop-card nop-ui-card group/card', isInteractive && 'nop-haptic', className)}
      {...props}
      {...(isInteractive
        ? {
            role: 'button',
            tabIndex: 0,
            onClick,
            onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                event.currentTarget.click();
              }
              onKeyDown?.(event);
            },
          }
        : null)}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        'nop-ui-card-header group/card-header @container/card-header',
        className,
      )}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="card-title" className={cn('nop-ui-card-title font-heading', className)} {...props} />
  );
}

function CardDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-description" className={cn('nop-ui-card-description', className)} {...props} />;
}

function CardAction({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-action" className={cn('nop-ui-card-action', className)} {...props} />;
}

function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('nop-ui-card-content', className)} {...props} />;
}

function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-footer" className={cn('nop-ui-card-footer', className)} {...props} />;
}

export { Card, CardHeader, CardFooter, CardTitle, CardAction, CardDescription, CardContent };
