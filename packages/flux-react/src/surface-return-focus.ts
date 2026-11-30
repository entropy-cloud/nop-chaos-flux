import type { SurfaceEntry } from '@nop-chaos/flux-core';

const TRIGGER_FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function resolveFocusableTriggerElement(candidate: unknown): HTMLElement | null {
  if (!candidate || typeof candidate !== 'object') {
    return null;
  }
  const element =
    candidate instanceof Element
      ? candidate
      : candidate instanceof Node
        ? candidate.parentElement
        : null;
  if (!element || !element.isConnected) {
    return null;
  }
  const match = element.closest(TRIGGER_FOCUSABLE_SELECTOR);
  if (match instanceof HTMLElement && match.isConnected) {
    return match;
  }
  return null;
}

/**
 * Capture the return-focus target when a surface opens:
 * 1. Prefer the interactive trigger from `ownerActionCtx.event` so clicks that
 *    leave `document.activeElement === BODY` (macOS WebKit/IAB, programmatic
 *    `.click()`, or row/toolbar buttons) still restore focus to the trigger.
 * 2. Fall back to `document.activeElement` (declarative `<Dialog open>` or
 *    keyboard-opened surfaces without a DOM event) when it is a connected
 *    non-body element.
 * 3. Otherwise return `null` — closing intentionally leaves focus on
 *    `document.body` instead of jumping to a stale entry in Base UI's
 *    module-global focus history.
 */
export function resolveSurfaceReturnFocusTarget(surface: SurfaceEntry): HTMLElement | null {
  const event = surface.ownerActionCtx?.event as
    | { currentTarget?: unknown; target?: unknown }
    | undefined;
  const fromEvent =
    resolveFocusableTriggerElement(event?.currentTarget) ??
    resolveFocusableTriggerElement(event?.target);
  if (fromEvent) {
    return fromEvent;
  }
  if (typeof document !== 'undefined') {
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active.isConnected &&
      active !== document.body &&
      active !== document.documentElement
    ) {
      return active;
    }
  }
  return null;
}
