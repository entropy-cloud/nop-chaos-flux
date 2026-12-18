'use client';

import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import type { ComponentProps } from 'react';

import { cn } from '../../lib/utils.js';
import { useGlobalZIndex } from '../../hooks/use-global-z-index.js';
import { usePortalContainer } from './theme-scope.js';

// The tooltip provider part of base-ui is a plain component (not a React
// context); the local alias keeps the same component identity while replacing
// the member-access form (mmr-m4 Phase 3 provider-tag sweep).
const { Provider: TooltipProviderPrimitive } = TooltipPrimitive;

function TooltipProvider({ delay = 0, ...props }: ComponentProps<typeof TooltipProviderPrimitive>) {
  return <TooltipProviderPrimitive data-slot="tooltip-provider" delay={delay} {...props} />;
}

function Tooltip({ ...props }: TooltipPrimitive.Root.Props) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />;
}

function TooltipTrigger({ ...props }: TooltipPrimitive.Trigger.Props) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

function TooltipContent({
  className,
  side = 'top',
  sideOffset = 4,
  align = 'center',
  alignOffset = 0,
  children,
  style,
  container,
  ...props
}: TooltipPrimitive.Popup.Props &
  Pick<TooltipPrimitive.Positioner.Props, 'align' | 'alignOffset' | 'side' | 'sideOffset'> & {
    container?: TooltipPrimitive.Portal.Props['container'];
  }) {
  const zIndex = useGlobalZIndex();
  const scopeContainer = usePortalContainer();
  return (
    <TooltipPrimitive.Portal container={container !== undefined ? container : scopeContainer}>
      <TooltipPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        className="nop-ui-tooltip-positioner"
        style={{ zIndex, ...style }}
      >
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          className={cn('nop-tooltip nop-ui-tooltip-content', className)}
          {...props}
        >
          {children}
          <TooltipPrimitive.Arrow className="nop-ui-tooltip-arrow data-[side=inline-end]:top-1/2! data-[side=inline-start]:top-1/2! data-[side=left]:top-1/2! data-[side=right]:top-1/2!" />
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
