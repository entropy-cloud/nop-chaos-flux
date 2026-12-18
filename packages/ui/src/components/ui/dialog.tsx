'use client';

// vendored upstream: ref-as-prop migration applied locally (React 19).

import * as React from 'react';
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { t } from '../../lib/i18n.js';

import { cn } from '../../lib/utils.js';
import { Button } from './button.js';
import { XIcon } from 'lucide-react';
import { useDialogDrag } from './use-dialog-drag.js';
import { createOverlayZIndex } from './overlay-z-index.js';
import { useGlobalZIndex } from '../../hooks/use-global-z-index.js';
import { useSurfaceFocusWrap } from './use-surface-focus-wrap.js';
import { usePortalContainer } from './theme-scope.js';

interface DialogContextValue {
  draggable: boolean;
  noOverlay: boolean;
  noCenter: boolean;
  closeOnOutsideClick: boolean;
  containerElement: HTMLElement | null;
}

interface DialogDragContextValue {
  enabled: boolean;
  descriptionId?: string;
  moveBy: (deltaX: number, deltaY: number) => void;
  resetPosition: () => void;
}

const DialogContext = React.createContext<DialogContextValue>({
  draggable: false,
  noOverlay: false,
  noCenter: false,
  closeOnOutsideClick: true,
  containerElement: null,
});

const { ZIndexContext: DialogZIndexContext, useOverlayZIndex: useDialogOverlayZIndex } =
  createOverlayZIndex();

const DialogDragContext = React.createContext<DialogDragContextValue>({
  enabled: false,
  moveBy: () => {},
  resetPosition: () => {},
});

function Dialog({
  draggable = true,
  noOverlay = false,
  noCenter = false,
  closeOnOutsideClick = true,
  containerElement,
  ...props
}: DialogPrimitive.Root.Props & {
  draggable?: boolean;
  noOverlay?: boolean;
  noCenter?: boolean;
  closeOnOutsideClick?: boolean;
  containerElement?: HTMLElement | null;
}) {
  const contextValue = React.useMemo(
    () => ({
      draggable,
      noOverlay,
      noCenter,
      closeOnOutsideClick,
      containerElement: containerElement ?? null,
    }),
    [draggable, noOverlay, noCenter, closeOnOutsideClick, containerElement],
  );

  return (
    <DialogContext value={contextValue}>
      <DialogPrimitive.Root data-slot="dialog" {...props} />
    </DialogContext>
  );
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ container, ...props }: DialogPrimitive.Portal.Props) {
  const scopeContainer = usePortalContainer();
  return (
    <DialogPrimitive.Portal
      data-slot="dialog-portal"
      container={container !== undefined ? container : scopeContainer}
      {...props}
    />
  );
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props) {
  const { containerElement } = React.useContext(DialogContext);
  const zIndex = useDialogOverlayZIndex();
  const isContained = containerElement != null;

  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        'nop-dialog ',
        // [G6-视角7-02] single overlay token track: Sheet/Drawer/AlertDialog all
        // consume --surface-overlay; Dialog now does too (was the lone
        // --dialog-overlay-bg consumer with a 70% black mask).
        'isolate bg-surface-overlay duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
        isContained ? 'absolute inset-0' : 'fixed inset-0',
        className,
      )}
      style={zIndex === undefined ? undefined : { zIndex }}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  offsetRef,
  baseTransform,
  size = 'default',
  topAnchored = false,
  ref,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean;
  offsetRef?: React.MutableRefObject<{ x: number; y: number }>;
  baseTransform?: string;
  size?: 'xs' | 'sm' | 'base' | 'md' | 'lg' | 'xl' | 'full' | 'default';
  topAnchored?: boolean;
  ref?: React.Ref<HTMLDivElement>;
}) {
  const { draggable, noOverlay, noCenter, containerElement } = React.useContext(DialogContext);
  const descriptionId = React.useId();
  const isContained = containerElement != null;
  const zIndex = useGlobalZIndex();
  const effectiveBaseTransform = noCenter
    ? ''
    : topAnchored
      ? 'translate(-50%, 0)'
      : isContained
        ? 'translate(-50%, -50%)'
        : (baseTransform ?? 'translate(-50%, -50%)');
  const sizeVar =
    size === 'xs'
      ? 'var(--overlay-size-xs)'
      : size === 'sm'
        ? 'var(--overlay-size-sm)'
        : size === 'base' || size === 'default'
          ? 'var(--overlay-size-base)'
          : size === 'md'
            ? 'var(--overlay-size-md)'
            : size === 'lg'
              ? 'var(--overlay-size-lg)'
              : size === 'xl'
                ? 'var(--overlay-size-xl)'
                : undefined;
  const { contentRef, handlePointerDown, moveBy, resetPosition } = useDialogDrag(
    { enabled: draggable, offsetRef, baseTransform: effectiveBaseTransform },
    ref,
  );
  const popupElementRef = React.useRef<HTMLDivElement | null>(null);
  const { handleSurfaceKeyDown, setSurfacePopup } = useSurfaceFocusWrap(popupElementRef);
  const setPopupElement = React.useCallback(
    (node: HTMLDivElement | null) => {
      popupElementRef.current = node;
      setSurfacePopup(node);
      contentRef(node);
    },
    [contentRef, setSurfacePopup],
  );
  const dragContextValue = React.useMemo(
    () => ({
      enabled: draggable,
      descriptionId,
      moveBy,
      resetPosition,
    }),
    [descriptionId, draggable, moveBy, resetPosition],
  );

  return (
    <DialogPortal data-slot="dialog-portal" container={containerElement ?? undefined}>
      <DialogZIndexContext value={zIndex}>
        {!noOverlay && <DialogOverlay />}
        <DialogPrimitive.Popup
          ref={setPopupElement}
          data-slot="dialog-content"
          data-size={size}
          className={cn(
            'nop-dialog ',
            // Plan 552 / IS-lab-dialog-001: `full` is a full-bleed size (the
            // host sets width/height 100vw/100vh inline); the shared 1rem-edge
            // max-width clamp must not shrink it back to 100%-2rem.
            size === 'full'
              ? 'flex w-full max-w-none flex-col'
              : 'flex w-full max-w-[calc(100%-2rem)] flex-col',
            'rounded-[var(--overlay-anatomy-content-border-radius)] bg-popover text-sm text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
            size === 'full' ? 'max-h-none' : 'max-h-[calc(100dvh-2rem)]',
            isContained ? 'absolute' : 'fixed',
            noCenter
              ? ''
              : topAnchored
                ? 'top-[var(--dialog-top-offset)] left-[50%]'
                : 'top-[50%] left-[50%]',
            !draggable &&
              !noCenter &&
              (topAnchored
                ? '-translate-x-1/2 data-open:zoom-in-95 data-closed:zoom-out-95'
                : '-translate-x-1/2 -translate-y-1/2 data-open:zoom-in-95 data-closed:zoom-out-95'),
            className,
          )}
          {...props}
          style={
            draggable
              ? {
                  transform: noCenter ? undefined : effectiveBaseTransform,
                  zIndex,
                  width: sizeVar,
                  ...props.style,
                }
              : { zIndex, width: sizeVar, ...props.style }
          }
          onPointerDown={draggable ? handlePointerDown : props.onPointerDown}
          onKeyDown={(event) => {
            handleSurfaceKeyDown(event);
            props.onKeyDown?.(event);
          }}
        >
          <DialogDragContext value={dragContextValue}>
            {children}
            {draggable ? (
              <p id={descriptionId} className="sr-only">
                {t('flux.dialog.moveDialogInstructions')}
              </p>
            ) : null}
          </DialogDragContext>
          {showCloseButton && (
            <DialogPrimitive.Close
              data-slot="dialog-close"
              render={<Button variant="ghost" className="absolute top-2 right-2" size="icon-sm" />}
            >
              <XIcon />
              <span className="sr-only">{t('flux.dialog.close')}</span>
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Popup>
      </DialogZIndexContext>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  const { draggable } = React.useContext(DialogContext);
  const dragContext = React.useContext(DialogDragContext);
  const { onKeyDown, ...restProps } = props;
  const forwardedOnKeyDown = onKeyDown as
    | ((event: React.KeyboardEvent<HTMLElement>) => void)
    | undefined;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    forwardedOnKeyDown?.(event);
    if (event.defaultPrevented || !dragContext.enabled) {
      return;
    }

    const step = event.shiftKey ? 48 : 16;
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        dragContext.moveBy(-step, 0);
        break;
      case 'ArrowRight':
        event.preventDefault();
        dragContext.moveBy(step, 0);
        break;
      case 'ArrowUp':
        event.preventDefault();
        dragContext.moveBy(0, -step);
        break;
      case 'ArrowDown':
        event.preventDefault();
        dragContext.moveBy(0, step);
        break;
      case 'Home':
        event.preventDefault();
        dragContext.resetPosition();
        break;
      default:
        break;
    }
  };

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- the header doubles as the drag surface (AMIS parity: handle=`.Modal-header` on a plain div); it is not a button — clicks pass through to children, only focus+arrows reposition.
    <div
      data-slot="dialog-header"
      className={cn(
        'relative flex shrink-0 flex-col gap-2 p-4 pb-0',
        // AMIS parity: the whole header is the drag surface (no dedicated
        // grip icon — a floating icon collides with the title in narrow
        // dialogs); `cursor-grab` is the only drag affordance. Keyboard moves
        // (arrows/Home) stay available when the header itself is focused.
        // [G6-R2-视角3-01] a focusable (tabIndex=0) surface must show focus.
        draggable && 'cursor-grab select-none focus-visible:outline-1 focus-visible:outline-ring',
        className,
      )}
      role={dragContext.enabled ? 'toolbar' : undefined}
      aria-orientation={dragContext.enabled ? 'horizontal' : undefined}
      tabIndex={dragContext.enabled ? 0 : undefined}
      onKeyDown={handleKeyDown}
      {...restProps}
    >
      {dragContext.enabled ? (
        <p id={dragContext.descriptionId} className="sr-only">
          {t('flux.dialog.moveDialog')}
        </p>
      ) : null}
      {props.children}
    </div>
  );
}

function DialogBody({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-body"
      className={cn(
        'flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-[var(--overlay-anatomy-body-padding-x)] py-4',
        // Form actions inside a scrollable dialog body stick to the visible
        // bottom edge (plan 490 anatomy language, audit 2026-12-16 andon-H5-01):
        // long forms keep the primary action reachable without scrolling.
        '[&_[data-slot=form-actions]]:sticky [&_[data-slot=form-actions]]:bottom-0 [&_[data-slot=form-actions]]:z-10 [&_[data-slot=form-actions]]:-mx-[var(--overlay-anatomy-body-padding-x)] [&_[data-slot=form-actions]]:-mb-4 [&_[data-slot=form-actions]]:px-[var(--overlay-anatomy-body-padding-x)] [&_[data-slot=form-actions]]:pt-3 [&_[data-slot=form-actions]]:pb-4 [&_[data-slot=form-actions]]:bg-background [&_[data-slot=form-actions]]:border-t',
        className,
      )}
      {...props}
    />
  );
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<'div'> & {
  showCloseButton?: boolean;
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        'mt-auto flex shrink-0 flex-col-reverse gap-[var(--overlay-anatomy-footer-gap)] p-4 [&_button]:min-w-[var(--overlay-anatomy-footer-button-min-width)] sm:flex-row sm:justify-end',
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          {t('flux.common.close')}
        </DialogPrimitive.Close>
      )}
    </div>
  );
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        'font-heading text-[length:var(--overlay-anatomy-title-font-size)] leading-none font-medium',
        className,
      )}
      {...props}
    />
  );
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        'text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground',
        className,
      )}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
