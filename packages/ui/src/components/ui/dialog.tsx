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
import { useClosedPointerGuard } from './use-closed-pointer-guard.js';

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


// A backdrop or popup whose surface has closed (data-closed) must never
// intercept pointer input: base-ui keeps the closed element mounted until
// transition events arrive, and in render-throttled/frozen-timeline
// environments they never do — leaving an invisible mask/content band that
// blocks every later interaction. Keep closed surfaces pointer-transparent
// (open surfaces unchanged). Node-tracking: the popup/backdrop element
// remounts on every open/close cycle, so the guard re-arms per node.
function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props) {
  const { containerElement } = React.useContext(DialogContext);
  const zIndex = useDialogOverlayZIndex();
  const isContained = containerElement != null;
  const closedGuardRef = useClosedPointerGuard();

  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      data-contained={isContained ? '' : undefined}
      className={cn(
        // [G6-视角7-02] single overlay token track: Sheet/Drawer/AlertDialog all
        // consume --surface-overlay; Dialog now does too (was the lone
        // --dialog-overlay-bg consumer with a 70% black mask).
        'nop-dialog nop-ui-dialog-overlay',
        className,
      )}
      // The overlay unmount depends on its exit animation completing; in
      // render-throttled environments the frozen timeline leaves the closed
      // dialog's full-screen mask mounted forever, blocking every later
      // pointer interaction. Skip the fade (settled visuals identical).
      ref={closedGuardRef}
      style={{ animationDuration: '0s', ...(zIndex === undefined ? {} : { zIndex }) }}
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
  // The shared enter/exit keyframes animate `transform` (translate3d+scale3d),
  // which overrides the centering transform for the animation's whole life.
  // When the animation timeline is frozen mid-flight (headless/render-throttled
  // environments freeze `enter` at currentTime 0 forever), a dialog positioned
  // via `left: 50%` + percentage transform would stay displaced — off the
  // clipped container, unreachable by coordinate clicks. Pin the keyframe
  // transform to the base transform so the animation only ever fades opacity
  // and the settled/frozen geometry is identical either way.
  const popupElementRef = React.useRef<HTMLDivElement | null>(null);
  const { handleSurfaceKeyDown, setSurfacePopup } = useSurfaceFocusWrap(popupElementRef);
  // Same frozen-exit hazard as the backdrop guard above, one layer inward:
  // base-ui keeps the closed popup content mounted until its exit transition
  // resolves, and under render throttling that window stretches long enough
  // for the invisible remnant to swallow trusted coordinate clicks aimed at
  // the page underneath (e2e23-f1b: picker dialog footer band covering the
  // tab bar right after confirm). Keep closed popup content pointer-transparent.
  const closedContentGuardRef = useClosedPointerGuard();
  // Pin the animation transform vars in measured pixels: Chrome resolves
  // percentage translates in keyframes against a possibly stale border box
  // while the animation timeline is frozen (headless/render-throttled), which
  // leaves the dialog displaced off its clip container. Pixel vars are exact.
  const [baseSize, setBaseSize] = React.useState<{ w: number; h: number } | null>(null);
  React.useLayoutEffect(() => {
    if (noCenter) return undefined;
    const node = popupElementRef.current;
    if (!node) return undefined;
    const update = () => {
      // Fractional border-box dims (the enter/exit keyframes are opacity-only
      // after the transform pin, so no transform scale distorts the rect);
      // offsetWidth/offsetHeight round to integers and would shift the
      // centered dialog by up to half a pixel vs the -50% baseline geometry.
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) setBaseSize({ w: rect.width, h: rect.height });
    };
    update();
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(update);
      observer.observe(node);
    }
    return () => observer?.disconnect();
  }, [noCenter]);
  const centeringTransformVars = noCenter
    ? undefined
    : ({
        '--tw-enter-scale': '1',
        '--tw-exit-scale': '1',
        '--tw-enter-translate-x': baseSize && baseSize.w > 0 ? `${-baseSize.w / 2}px` : '-50%',
        '--tw-exit-translate-x': baseSize && baseSize.w > 0 ? `${-baseSize.w / 2}px` : '-50%',
        '--tw-enter-translate-y': topAnchored ? '0px' : baseSize && baseSize.h > 0 ? `${-baseSize.h / 2}px` : '-50%',
        '--tw-exit-translate-y': topAnchored ? '0px' : baseSize && baseSize.h > 0 ? `${-baseSize.h / 2}px` : '-50%',
      } as React.CSSProperties);
  const setPopupElement = React.useCallback(
    (node: HTMLDivElement | null) => {
      popupElementRef.current = node;
      setSurfacePopup(node);
      contentRef(node);
      closedContentGuardRef(node);
    },
    [contentRef, setSurfacePopup, closedContentGuardRef],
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
          data-contained={isContained ? '' : undefined}
          data-top-anchored={topAnchored ? '' : undefined}
          data-no-center={noCenter ? '' : undefined}
          data-draggable={draggable ? '' : undefined}
          data-full={size === 'full' ? '' : undefined}
          className={cn(
            // Plan 552 / IS-lab-dialog-001: `full` is a full-bleed size (the
            // host sets width/height 100vw/100vh inline); the shared 1rem-edge
            // max-width clamp must not shrink it back to 100%-2rem.
            'nop-dialog nop-ui-dialog-content',
            className,
          )}
          {...props}
          style={{
            ...centeringTransformVars,
            ...(draggable
              ? {
                  transform: noCenter ? undefined : effectiveBaseTransform,
                  zIndex,
                  width: sizeVar,
                  ...props.style,
                }
              : { zIndex, width: sizeVar, ...props.style }),
          }}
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
              render={<Button variant="ghost" className="nop-ui-dialog-close" size="icon-sm" />}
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
      data-draggable={draggable ? '' : undefined}
      className={cn(
        'nop-ui-dialog-header',
        // AMIS parity: the whole header is the drag surface (no dedicated
        // grip icon — a floating icon collides with the title in narrow
        // dialogs); `cursor-grab` is the only drag affordance. Keyboard moves
        // (arrows/Home) stay available when the header itself is focused.
        // [G6-R2-视角3-01] a focusable (tabIndex=0) surface must show focus.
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
  const bodyRef = React.useRef<HTMLDivElement | null>(null);
  // The sticky form-actions footer overlays the visible bottom band of the
  // scrollable body. When the content actually scrolls, the last rows can
  // never scroll clear of that band (the sticky footer does not take scroll
  // clearance) — bottom controls become occluded and unreachable. Reserve
  // footer-height bottom padding so the content scrolls fully above the
  // footer. Non-scrolling bodies are untouched (layout identical).
  React.useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return undefined;
    const apply = () => {
      if (body.scrollHeight <= body.clientHeight) return;
      const actions = body.querySelector('[data-slot="form-actions"]');
      if (!actions) return;
      const needed = Math.ceil(actions.getBoundingClientRect().height);
      const current = parseFloat(body.style.paddingBottom || '0');
      if (needed > current) {
        body.style.paddingBottom = `${needed}px`;
      }
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(body);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={bodyRef}
      data-slot="dialog-body"
      className={cn(
        'nop-ui-dialog-body',
        // Form actions inside a scrollable dialog body stick to the visible
        // bottom edge (plan 490 anatomy language, audit 2026-12-16 andon-H5-01):
        // long forms keep the primary action reachable without scrolling.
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
        'nop-ui-dialog-footer',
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
        'nop-ui-dialog-title font-heading',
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
        'nop-ui-dialog-description',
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
