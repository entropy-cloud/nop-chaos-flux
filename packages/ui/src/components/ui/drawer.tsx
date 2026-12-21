'use client';

import * as React from 'react';
import { Drawer as DrawerPrimitive } from '@base-ui/react/drawer';
import { XIcon } from 'lucide-react';

import { cn } from '../../lib/utils.js';
import { Button } from './button.js';
import { t } from '../../lib/i18n.js';
import { createOverlayZIndex } from './overlay-z-index.js';
import { useGlobalZIndex } from '../../hooks/use-global-z-index.js';
import { useSurfaceFocusWrap } from './use-surface-focus-wrap.js';
import { usePortalContainer } from './theme-scope.js';

type DrawerDirection = 'top' | 'bottom' | 'left' | 'right';

function toSwipeDirection(direction: DrawerDirection): 'up' | 'down' | 'left' | 'right' {
  if (direction === 'top') {
    return 'up';
  }

  if (direction === 'bottom') {
    return 'down';
  }

  return direction;
}

interface DrawerContextValue {
  direction: DrawerDirection;
  containerElement: HTMLElement | null;
}

const DrawerContext = React.createContext<DrawerContextValue>({
  direction: 'bottom',
  containerElement: null,
});

const { ZIndexContext: DrawerZIndexContext, useOverlayZIndex: useDrawerOverlayZIndex } =
  createOverlayZIndex();

// plan 490: side drawers take their initial width from the shared overlay
// size ladder — `w-3/4` stays the narrow-viewport fallback, the tier cap is
// the sm+-viewport max-width. Static literals so Tailwind sees every tier;
// user resize keeps overriding via inline width/maxWidth (mechanism below).
type DrawerSize = 'xs' | 'sm' | 'base' | 'md' | 'lg' | 'xl';

function Drawer({
  direction = 'bottom',
  containerElement,
  handleOnly: _handleOnly,
  onOpenChange,
  ...props
}: Omit<React.ComponentProps<typeof DrawerPrimitive.Root>, 'swipeDirection' | 'onOpenChange'> & {
  direction?: DrawerDirection;
  containerElement?: HTMLElement | null;
  handleOnly?: boolean;
  onOpenChange?: (open: boolean, eventDetails: unknown) => void;
}) {
  const contextValue = React.useMemo(
    () => ({ direction, containerElement: containerElement ?? null }),
    [containerElement, direction],
  );

  return (
    <DrawerContext value={contextValue}>
      <DrawerPrimitive.Root
        data-slot="drawer"
        swipeDirection={toSwipeDirection(direction)}
        onOpenChange={
          onOpenChange
            ? (open: boolean, eventDetails: unknown) => onOpenChange(open, eventDetails)
            : undefined
        }
        {...props}
      />
    </DrawerContext>
  );
}

function DrawerTrigger({ ...props }: React.ComponentProps<typeof DrawerPrimitive.Trigger>) {
  return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} />;
}

function DrawerPortal({
  container,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Portal>) {
  const { containerElement } = React.useContext(DrawerContext);
  const scopeContainer = usePortalContainer();

  return (
    <DrawerPrimitive.Portal
      data-slot="drawer-portal"
      container={container !== undefined ? container : (containerElement ?? scopeContainer)}
      {...props}
    />
  );
}

function DrawerClose({ ...props }: React.ComponentProps<typeof DrawerPrimitive.Close>) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}


// A backdrop whose surface has closed (data-closed) must never intercept
// pointer input: base-ui keeps the closed element mounted until transition
// events arrive, and in render-throttled/frozen-timeline environments they
// never do — leaving an invisible full-screen mask that blocks every later
// interaction. Keep closed backdrops pointer-transparent (open backdrops
// unchanged).
function useClosedBackdropPointerGuard(slot: string) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof MutationObserver === 'undefined') return undefined;
    const apply = (): void => {
      if (el.hasAttribute('data-closed')) {
        el.style.pointerEvents = 'none';
      } else if (el.hasAttribute('data-open')) {
        el.style.pointerEvents = '';
      }
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(el, { attributeFilter: ['data-closed', 'data-open'] });
    return () => observer.disconnect();
  }, [slot]);
  return ref;
}

function DrawerOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Backdrop>) {
  const { containerElement } = React.useContext(DrawerContext);
  const zIndex = useDrawerOverlayZIndex();
  const isContained = containerElement != null;

  return (
    <DrawerPrimitive.Backdrop
      data-slot="drawer-overlay"
      data-contained={isContained ? '' : undefined}
      className={cn('nop-ui-drawer-overlay', className)}
      // Same frozen-exit-unmount hazard as DialogOverlay: the backdrop must
      // not linger past its surface's lifetime in render-throttled
      // environments. Skip the fade (settled visuals identical).
      ref={useClosedBackdropPointerGuard('drawer-overlay')}
      style={{ animationDuration: '0s', ...(zIndex === undefined ? {} : { zIndex }) }}
      {...props}
    />
  );
}

function DrawerContent({
  className,
  children,
  showMask = true,
  showCloseButton = true,
  resizable = false,
  size = 'sm',
  style,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Content> & {
  showMask?: boolean;
  showCloseButton?: boolean;
  resizable?: boolean;
  size?: DrawerSize;
}) {
  const { direction, containerElement } = React.useContext(DrawerContext);
  const isContained = containerElement != null;
  const resizeController = useDrawerResize(direction, resizable);
  const zIndex = useGlobalZIndex();
  // plan 587 M1 (declared increment): the drawer joins the initial-focus
  // fallback layer — the wrap layer alone was wired before.
  const popupRef = React.useRef<HTMLDivElement | null>(null);
  const { handleSurfaceKeyDown, setSurfacePopup } = useSurfaceFocusWrap(popupRef);

  // [G6-视角3-03] keyboard-reachable separator: visible focus state rides on
  // the same handle element that carries the pointer + arrow-key resize.
  const handleClassName = 'nop-ui-drawer-resize-handle';

  // R3-U25: Base UI resolves function-style className/style against component
  // state on Content — forward those forms verbatim instead of dropping them.
  const resolvedClassName =
    typeof className === 'function'
      ? className
      : cn('group/drawer-content flex h-full flex-col', className);
  // [G6-R3-视角6-01] the resize handle wrote `--drawer-resize-size` onto Content
  // while the width/height classes live on Popup — the variable had zero
  // consumers, so dragging changed nothing. Consume it directly on the Popup
  // geometry (inline width/height + the CSS var as a stable consumer marker).
  const isHorizontalResize = direction === 'left' || direction === 'right';
  const popupResizeStyle: React.CSSProperties | undefined = resizeController.sizeVar
    ? {
        ['--drawer-resize-size' as string]: resizeController.sizeVar,
        ...(isHorizontalResize
          ? { width: resizeController.sizeVar, maxWidth: resizeController.sizeVar }
          : { height: resizeController.sizeVar, maxHeight: resizeController.sizeVar }),
      }
    : undefined;

  const layers = (
    <DrawerZIndexContext value={zIndex}>
      {showMask && <DrawerOverlay />}
      <DrawerPrimitive.Viewport
        data-contained={isContained ? '' : undefined}
        className="nop-ui-drawer-viewport"
        style={{ zIndex }}
      >
        <DrawerPrimitive.Popup
          ref={setSurfacePopup}
          data-slot="drawer-popup"
          data-size={size}
          onKeyDown={handleSurfaceKeyDown}
          data-contained={isContained ? '' : undefined}
          className="nop-ui-drawer-popup"
          style={{ ['--drawer-direction' as string]: direction, ...popupResizeStyle }}
        >
          <DrawerPrimitive.Content
            data-slot="drawer-content"
            data-direction={direction}
            data-resizable={resizable ? 'true' : undefined}
            className={resolvedClassName}
            style={style}
            {...props}
          >
            <div className="nop-ui-drawer-handle" />
            {resizable && (
              <div
                data-slot="drawer-resize-handle"
                data-direction={direction}
                className={handleClassName}
                onPointerDown={resizeController.onPointerDown}
                onKeyDown={resizeController.onKeyDown}
                role="separator"
                tabIndex={0}
                aria-orientation={
                  direction === 'left' || direction === 'right' ? 'vertical' : 'horizontal'
                }
                aria-label={t('flux.drawer.resize')}
              />
            )}
            {children}
            {showCloseButton && (
              <DrawerPrimitive.Close
                data-slot="drawer-close"
                render={
                  <Button variant="ghost" size="icon-sm" className="nop-ui-drawer-close" />
                }
              >
                <XIcon />
                <span className="sr-only">{t('flux.drawer.close')}</span>
              </DrawerPrimitive.Close>
            )}
          </DrawerPrimitive.Content>
        </DrawerPrimitive.Popup>
      </DrawerPrimitive.Viewport>
    </DrawerZIndexContext>
  );

  return (
    <DrawerPortal>
      {isContained ? (
        <div data-slot="drawer-contained-root" className="relative block size-full">
          {layers}
        </div>
      ) : (
        layers
      )}
    </DrawerPortal>
  );
}

interface DrawerResizeController {
  sizeVar: string | null;
  onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
  /** [G6-视角3-03] keyboard parity for the resize handle. */
  onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
}

const DRAWER_RESIZE_GROW_KEY: Record<DrawerDirection, string> = {
  left: 'ArrowRight',
  right: 'ArrowLeft',
  top: 'ArrowDown',
  bottom: 'ArrowUp',
};

const DRAWER_RESIZE_SHRINK_KEY: Record<DrawerDirection, string> = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  top: 'ArrowUp',
  bottom: 'ArrowDown',
};

function clampDrawerResizeSize(size: number, viewportMax: number): number {
  return Math.min(Math.max(160, size), viewportMax);
}

function useDrawerResize(direction: DrawerDirection, enabled: boolean): DrawerResizeController {
  const [size, setSize] = React.useState<number | null>(null);
  const dragStateRef = React.useRef<{
    startX: number;
    startY: number;
    startSize: number;
    target: HTMLElement | null;
  } | null>(null);
  // 06-01: the active drag's teardown, so an unmount mid-drag can detach the
  // window listeners (same leak guard as use-dialog-drag's cleanup effect).
  const teardownRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    return () => {
      teardownRef.current?.();
    };
  }, []);

  const onPointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!enabled) {
        return;
      }
      const popup = event.currentTarget.closest('[data-slot="drawer-popup"]') as HTMLElement | null;
      if (!popup) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const rect = popup.getBoundingClientRect();
      const startSize = direction === 'left' || direction === 'right' ? rect.width : rect.height;
      dragStateRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        startSize,
        target: popup,
      };
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // ignore — pointer capture is best-effort
      }

      const releaseCapture = (pointerEvent: PointerEvent) => {
        try {
          const target = pointerEvent.target as Element | null;
          target?.releasePointerCapture?.(pointerEvent.pointerId);
        } catch {
          // ignore
        }
      };

      // 06-01: single teardown shared by pointerup / pointercancel /
      // lostpointercapture (use-dialog-drag hygiene) — a cancelled drag must
      // not leave a ghost-resize window where stray pointermove events keep
      // driving the size.
      const teardown = () => {
        dragStateRef.current = null;
        teardownRef.current = null;
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleEnd);
        window.removeEventListener('pointercancel', handleEnd);
        window.removeEventListener('lostpointercapture', handleEnd);
      };

      const handleMove = (moveEvent: PointerEvent) => {
        const state = dragStateRef.current;
        if (!state || !state.target) {
          return;
        }
        // Button-press validation (use-dialog-drag hygiene): a pointermove
        // with no pressed button means the press was lost — stop resizing
        // instead of ghost-following the pointer.
        if (moveEvent.buttons === 0) {
          releaseCapture(moveEvent);
          teardown();
          return;
        }
        const delta =
          direction === 'left'
            ? moveEvent.clientX - state.startX
            : direction === 'right'
              ? state.startX - moveEvent.clientX
              : direction === 'top'
                ? moveEvent.clientY - state.startY
                : state.startY - moveEvent.clientY;
        // Min/Max clamp (G6-R3-视角6-01): keep the drawer usable on both ends —
        // never smaller than 160px, never larger than 90% of the viewport axis.
        const viewportMax =
          (direction === 'left' || direction === 'right' ? window.innerWidth : window.innerHeight) *
          0.9;
        const next = Math.min(Math.max(160, state.startSize + delta), viewportMax);
        setSize(next);
      };

      const handleEnd = (pointerEvent: PointerEvent) => {
        releaseCapture(pointerEvent);
        teardown();
      };

      teardownRef.current = teardown;
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleEnd);
      window.addEventListener('pointercancel', handleEnd);
      window.addEventListener('lostpointercapture', handleEnd);
    },
    [direction, enabled],
  );

  const sizeVar = React.useMemo(() => {
    if (size === null) {
      return null;
    }
    return `${size}px`;
  }, [size]);

  // [G6-视角3-03] the resize handle previously answered pointers only; a
  // keyboard user could focus nothing and resize never. Arrow keys grow/shrink
  // along the same clamped path as the pointer drag (Shift = larger step).
  const onKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (!enabled) {
        return;
      }
      if (event.key !== DRAWER_RESIZE_GROW_KEY[direction] && event.key !== DRAWER_RESIZE_SHRINK_KEY[direction]) {
        return;
      }
      const popup = event.currentTarget.closest('[data-slot="drawer-popup"]') as HTMLElement | null;
      if (!popup) {
        return;
      }
      event.preventDefault();
      const rect = popup.getBoundingClientRect();
      const horizontal = direction === 'left' || direction === 'right';
      const current = horizontal ? rect.width : rect.height;
      const step = event.shiftKey ? 48 : 16;
      const delta = event.key === DRAWER_RESIZE_GROW_KEY[direction] ? step : -step;
      const viewportMax =
        (horizontal ? window.innerWidth : window.innerHeight) * 0.9;
      setSize(clampDrawerResizeSize(current + delta, viewportMax));
    },
    [direction, enabled],
  );

  return { sizeVar, onPointerDown, onKeyDown };
}

function DrawerHeader({ className, ...props }: React.ComponentProps<'div'>) {
  const { direction } = React.useContext(DrawerContext);

  return (
    <div
      data-slot="drawer-header"
      data-direction={direction}
      className={cn('nop-ui-drawer-header', className)}
      {...props}
    />
  );
}

function DrawerFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="drawer-footer"
      className={cn('nop-ui-drawer-footer', className)}
      {...props}
    />
  );
}

function DrawerBody({ className, ...props }: React.ComponentProps<'div'>) {
  // [G6-R2-视角6-01] body scroll contract — same shape as DialogBody: flex-1 +
  // min-h-0 + overflow-y-auto so long content scrolls inside the drawer instead
  // of overflowing past max-h-[80vh]/h-full.
  return (
    <div
      data-slot="drawer-body"
      className={cn('nop-ui-drawer-body', className)}
      {...props}
    />
  );
}

function DrawerTitle({ className, ...props }: React.ComponentProps<typeof DrawerPrimitive.Title>) {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      className={cn('nop-ui-drawer-title font-heading', className)}
      {...props}
    />
  );
}

function DrawerDescription({
  className,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Description>) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn('nop-ui-drawer-description', className)}
      {...props}
    />
  );
}

export {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerTrigger,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerBody,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription,
};
