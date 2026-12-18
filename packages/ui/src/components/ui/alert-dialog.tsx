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
      className={cn(
        'fixed inset-0 isolate bg-surface-overlay duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:pointer-events-none data-closed:animate-out data-closed:fade-out-0',
        className,
      )}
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
          className={cn(
            'group/alert-dialog-content fixed top-1/2 left-1/2 grid w-full -translate-x-1/2 -translate-y-1/2 gap-4 rounded-[var(--overlay-anatomy-content-border-radius)] bg-popover py-4 px-[var(--overlay-anatomy-body-padding-x)] text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none data-[size=sm]:max-w-[var(--overlay-size-sm)] data-[size=xs]:max-w-[var(--overlay-size-xs)] data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
            className,
          )}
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
      className={cn(
        'grid grid-rows-[auto_1fr] place-items-center gap-1.5 text-center has-data-[slot=alert-dialog-media]:grid-rows-[auto_auto_1fr] has-data-[slot=alert-dialog-media]:gap-x-4 sm:group-data-[size=sm]/alert-dialog-content:place-items-start sm:group-data-[size=sm]/alert-dialog-content:text-left sm:group-data-[size=sm]/alert-dialog-content:has-data-[slot=alert-dialog-media]:grid-rows-[auto_1fr]',
        className,
      )}
      {...props}
    />
  );
}

function AlertDialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn(
        '-mx-[var(--overlay-anatomy-body-padding-x)] -mb-4 flex flex-col-reverse gap-[var(--overlay-anatomy-footer-gap)] rounded-b-[var(--overlay-anatomy-content-border-radius)] border-t bg-muted/50 py-4 px-[var(--overlay-anatomy-body-padding-x)] [&_button]:min-w-[var(--overlay-anatomy-footer-button-min-width)] group-data-[size=xs]/alert-dialog-content:grid group-data-[size=xs]/alert-dialog-content:grid-cols-2 sm:flex-row sm:justify-end',
        className,
      )}
      {...props}
    />
  );
}

function AlertDialogMedia({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-dialog-media"
      className={cn(
        "mb-2 inline-flex size-10 items-center justify-center rounded-md bg-muted sm:group-data-[size=sm]/alert-dialog-content:row-span-2 *:[svg:not([class*='size-'])]:size-6",
        className,
      )}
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
      className={cn(
        'font-heading text-[length:var(--overlay-anatomy-title-font-size)] font-medium sm:group-data-[size=sm]/alert-dialog-content:group-has-data-[slot=alert-dialog-media]/alert-dialog-content:col-start-2',
        className,
      )}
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
      className={cn(
        'text-sm text-balance text-muted-foreground md:text-pretty *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground',
        className,
      )}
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
