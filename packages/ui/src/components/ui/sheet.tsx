import * as React from 'react';
import { Dialog as SheetPrimitive } from '@base-ui/react/dialog';
import { t } from '../../lib/i18n.js';

import { cn } from '../../lib/utils.js';
import { Button } from './button.js';
import { XIcon } from 'lucide-react';
import { createOverlayZIndex } from './overlay-z-index.js';
import { useGlobalZIndex } from '../../hooks/use-global-z-index.js';
import { useSurfaceFocusWrap } from './use-surface-focus-wrap.js';
import { useSheetGestureClose } from './sheet-gesture-close.js';
import { usePortalContainer } from './theme-scope.js';

const { ZIndexContext: SheetZIndexContext, useOverlayZIndex: useSheetOverlayZIndex } =
  createOverlayZIndex();

// plan 490: Sheet joins the shared overlay size ladder. The cap classes are
// static literals (Tailwind must see them) keyed by tier; `sm:` below keeps
// the 75%-width fallback as the narrow-viewport behavior.
type SheetSize = 'xs' | 'sm' | 'base' | 'md' | 'lg' | 'xl';

const SheetGestureCloseContext = React.createContext<{
  onGestureClose: () => void;
} | null>(null);

function Sheet({
  gestureClose,
  onGestureClose,
  ...props
}: SheetPrimitive.Root.Props & {
  /** Opt-in mobile pull-down-to-close on side=bottom sheets (plan 666 M8c). Default off. */
  gestureClose?: boolean;
  /** App-owned close callback invoked when the gesture release decides to close. */
  onGestureClose?: () => void;
}) {
  const gestureContext = React.useMemo(
    () => (gestureClose && onGestureClose ? { onGestureClose } : null),
    [gestureClose, onGestureClose],
  );
  return (
    <SheetGestureCloseContext value={gestureContext}>
      <SheetPrimitive.Root data-slot="sheet" {...props} />
    </SheetGestureCloseContext>
  );
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal({ container, ...props }: SheetPrimitive.Portal.Props) {
  const scopeContainer = usePortalContainer();
  return (
    <SheetPrimitive.Portal
      data-slot="sheet-portal"
      container={container !== undefined ? container : scopeContainer}
      {...props}
    />
  );
}

function SheetOverlay({ className, ...props }: SheetPrimitive.Backdrop.Props) {
  const zIndex = useSheetOverlayZIndex();
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      className={cn('nop-ui-sheet-overlay', className)}
      style={zIndex === undefined ? undefined : { zIndex }}
      {...props}
    />
  );
}

function SheetContent({
  className,
  children,
  side = 'right',
  size = 'sm',
  showCloseButton = true,
  onKeyDown: consumerOnKeyDown,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: 'top' | 'right' | 'bottom' | 'left';
  size?: SheetSize;
  showCloseButton?: boolean;
}) {
  const zIndex = useGlobalZIndex();
  // plan 587 M1 (declared increment): the sheet joins the shared surface focus
  // compensation (wrap + initial-focus fallback) — neither layer was wired
  // before.
  const popupRef = React.useRef<HTMLDivElement | null>(null);
  const { handleSurfaceKeyDown, setSurfacePopup } = useSurfaceFocusWrap(popupRef);
  // plan 666 M8c: opt-in mobile pull-down-to-close (bottom side only).
  const gestureContext = React.useContext(SheetGestureCloseContext);
  useSheetGestureClose({
    enabled: side === 'bottom' && gestureContext != null,
    onClose: gestureContext?.onGestureClose ?? (() => {}),
  });
  return (
    <SheetPortal>
      <SheetZIndexContext value={zIndex}>
        <SheetOverlay />
        <SheetPrimitive.Popup
          ref={setSurfacePopup}
          data-slot="sheet-content"
          data-side={side}
          data-size={size}
          className={cn('nop-ui-sheet-content', className)}
          style={{ zIndex }}
          {...props}
          onKeyDown={(event) => {
            handleSurfaceKeyDown(event);
            consumerOnKeyDown?.(event);
          }}
        >
          {children}
          {showCloseButton && (
            <SheetPrimitive.Close
              data-slot="sheet-close"
              render={<Button variant="ghost" className="nop-ui-sheet-close" size="icon-sm" />}
            >
              <XIcon />
              <span className="sr-only">{t('flux.sheet.close')}</span>
            </SheetPrimitive.Close>
          )}
        </SheetPrimitive.Popup>
      </SheetZIndexContext>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-header"
      className={cn('nop-ui-sheet-header', className)}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn('nop-ui-sheet-footer', className)}
      {...props}
    />
  );
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn('nop-ui-sheet-title font-heading', className)}
      {...props}
    />
  );
}

function SheetDescription({ className, ...props }: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn('nop-ui-sheet-description', className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetOverlay,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
};
