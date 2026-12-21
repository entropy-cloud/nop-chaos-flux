'use client';

import { PreviewCard as PreviewCardPrimitive } from '@base-ui/react/preview-card';

import { cn } from '../../lib/utils.js';
import { useGlobalZIndex } from '../../hooks/use-global-z-index.js';
import { usePortalContainer } from './theme-scope.js';

function HoverCard({ ...props }: PreviewCardPrimitive.Root.Props) {
  return <PreviewCardPrimitive.Root data-slot="hover-card" {...props} />;
}

function HoverCardTrigger({ ...props }: PreviewCardPrimitive.Trigger.Props) {
  return <PreviewCardPrimitive.Trigger data-slot="hover-card-trigger" {...props} />;
}

function HoverCardContent({
  className,
  side = 'bottom',
  sideOffset = 4,
  align = 'center',
  alignOffset = 4,
  style,
  container,
  ...props
}: PreviewCardPrimitive.Popup.Props &
  Pick<PreviewCardPrimitive.Positioner.Props, 'align' | 'alignOffset' | 'side' | 'sideOffset'> & {
    container?: PreviewCardPrimitive.Portal.Props['container'];
  }) {
  const zIndex = useGlobalZIndex();
  const scopeContainer = usePortalContainer();
  return (
    <PreviewCardPrimitive.Portal
      data-slot="hover-card-portal"
      container={container !== undefined ? container : scopeContainer}
    >
      <PreviewCardPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        className="nop-ui-hover-card-positioner"
        style={{ zIndex, ...style }}
      >
        <PreviewCardPrimitive.Popup
          data-slot="hover-card-content"
          className={cn('nop-hover-card nop-ui-hover-card-content', className)}
          {...props}
        />
      </PreviewCardPrimitive.Positioner>
    </PreviewCardPrimitive.Portal>
  );
}

export { HoverCard, HoverCardTrigger, HoverCardContent };
