import * as React from 'react';
import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog';

import { cn } from '../../lib/utils.js';
import { Button } from './button.js';
import { createOverlayZIndex } from './overlay-z-index.js';
import { useGlobalZIndex } from '../../hooks/use-global-z-index.js';
import { useSurfaceFocusWrap } from './use-surface-focus-wrap.js';
import { usePortalContainer } from './theme-scope.js';

const { ZIndexContext: AlertDialogZIndexContext, useOverlayZIndex: useAlertDialogOverlayZIndex } =
  createOverlayZIndex();

function AlertDialog({ ...props }: AlertDialogPrimitive.Root.Props) {
  return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />;
}

function AlertDialogTrigger({ ...props }: AlertDialogPrimitive.Trigger.Props) {
  return <AlertDialogPrimitive.Trigger data-slot="alert-dialog-trigger" {...props} />;
}

function AlertDialogPortal({ container, ...props }: AlertDialogPrimitive.Portal.Props) {
  const scopeContainer = usePortalContainer();
  return (
    <AlertDialogPrimitive.Portal
      data-slot="alert-dialog-portal"
      container={container !== undefined ? container : scopeContainer}
      {...props}
    />
  );
}

function AlertDialogOverlay({ className, ...props }: AlertDialogPrimitive.Backdrop.Props) {
  const zIndex = useAlertDialogOverlayZIndex();

  return (
    <AlertDialogPrimitive.Backdrop
      data-slot="alert-dialog-overlay"
      className={cn('nop-ui-alert-dialog-overlay', className)}
      style={zIndex === undefined ? undefined : { zIndex }}
      {...props}
    />
  );
}

// plan 490 ladder remap: the historical prop names stay ('default' | 'sm',
// zero live consumer passes one), but they map onto the shared overlay
// ladder — default→sm tier (480px), sm→xs tier (360px) — so "sm is narrower"
// stays intuitive and the width source is the --overlay-size-* token.
const ALERT_DIALOG_TIER: Record<'default' | 'sm', 'sm' | 'xs'> = {
  default: 'sm',
  sm: 'xs',
};

function AlertDialogContent({
  className,
  size = 'default',
  onKeyDown: consumerOnKeyDown,
  ...props
}: AlertDialogPrimitive.Popup.Props & {
  size?: 'default' | 'sm';
}) {
  const zIndex = useGlobalZIndex();
  // plan 587 M1 (declared increment): the alert dialog joins the shared
  // surface focus compensation (wrap + initial-focus fallback) — neither layer
  // was wired before.
  const popupRef = React.useRef<HTMLDivElement | null>(null);
  const { handleSurfaceKeyDown, setSurfacePopup } = useSurfaceFocusWrap(popupRef);
  const tier = ALERT_DIALOG_TIER[size];
  // C4 (plan 593): explicit data-slot override — Base UI types don't declare
  // data-* keys so we read it off props at runtime.
  const dataSlot = (props as Record<string, unknown>)['data-slot'] as string | undefined;
  return (
    <AlertDialogPortal>
      <AlertDialogZIndexContext value={zIndex}>
        <AlertDialogOverlay />
        <AlertDialogPrimitive.Popup
          ref={setSurfacePopup}
          data-slot={dataSlot ?? 'alert-dialog-content'}
          data-size={tier}
          className={cn('group/alert-dialog-content nop-ui-alert-dialog-content', className)}
          style={{ zIndex }}
          {...props}
          onKeyDown={(event) => {
            handleSurfaceKeyDown(event);
            consumerOnKeyDown?.(event);
          }}
        />
      </AlertDialogZIndexContext>
    </AlertDialogPortal>
  );
}

function AlertDialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn('nop-ui-alert-dialog-header', className)}
      {...props}
    />
  );
}

function AlertDialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn('nop-ui-alert-dialog-footer', className)}
      {...props}
    />
  );
}

function AlertDialogMedia({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-dialog-media"
      className={cn('nop-ui-alert-dialog-media', className)}
      {...props}
    />
  );
}

function AlertDialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Title>) {
  return (
    <AlertDialogPrimitive.Title
      data-slot="alert-dialog-title"
      className={cn('nop-ui-alert-dialog-title font-heading', className)}
      {...props}
    />
  );
}

function AlertDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Description>) {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      className={cn('nop-ui-alert-dialog-description', className)}
      {...props}
    />
  );
}

function AlertDialogAction({
  className,
  variant = 'default',
  size = 'default',
  loading,
  ...props
}: AlertDialogPrimitive.Close.Props &
  Pick<React.ComponentProps<typeof Button>, 'variant' | 'size' | 'loading'>) {
  // [G6-视角6-01] the action closes the dialog via the Close primitive —
  // symmetric with AlertDialogCancel; consumer onClick still runs.
  // C5 (plan 593): `loading` forwards to the inner Button so async confirms
  // can disable the action and expose data-loading/aria-busy — the Button
  // disabled state also blocks the Close primitive from firing on click.
  return (
    <AlertDialogPrimitive.Close
      data-slot="alert-dialog-action"
      className={cn(className)}
      render={<Button variant={variant} size={size} loading={loading} />}
      {...props}
    />
  );
}

function AlertDialogCancel({
  className,
  variant = 'outline',
  size = 'default',
  ...props
}: AlertDialogPrimitive.Close.Props &
  Pick<React.ComponentProps<typeof Button>, 'variant' | 'size'>) {
  return (
    <AlertDialogPrimitive.Close
      data-slot="alert-dialog-cancel"
      className={cn(className)}
      render={<Button variant={variant} size={size} />}
      {...props}
    />
  );
}

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
};
