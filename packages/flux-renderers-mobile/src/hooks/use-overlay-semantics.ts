import React, { useEffect, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

interface OverlaySemanticsOptions {
  open: boolean;
  onClose: () => void;
  /** Set false when the host owns window-level Esc handling (e.g. image-viewer arrows) or the schema suppresses cancel (closeOnMask: false). */
  escape?: boolean;
}

interface OverlaySemantics {
  overlayRef: RefObject<HTMLDivElement | null>;
  /** Spread onto the fullscreen overlay root: `role="dialog" aria-modal="true" tabIndex={-1}`. */
  overlayProps: {
    ref: RefObject<HTMLDivElement | null>;
    role: 'dialog';
    'aria-modal': true;
    tabIndex: -1;
  };
}

/**
 * Shared overlay semantics for the mobile popup family (P1-MA2.2-001,
 * fixing the same dead-keyboard mask idiom adjudicated for image-viewer in
 * P1-MA3.4-002): dialog role + aria-modal, initial focus into the overlay,
 * Tab wrap (focus trap), window-level Escape to close, and focus restore on
 * close. Replaces the unreachable `tabIndex={-1}` + onKeyDown mask template.
 */
export function useOverlaySemantics(options: OverlaySemanticsOptions): OverlaySemantics {
  const { open, onClose, escape = true } = options;
  const overlayRef = React.useRef<HTMLDivElement | null>(null);
  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const container = overlayRef.current;
    if (!container) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const firstFocusable = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    (firstFocusable ?? container).focus();

    function handleTab(event: KeyboardEvent) {
      if (event.key !== 'Tab') return;
      const focusable = container?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onCloseRef.current();
    }

    container.addEventListener('keydown', handleTab);
    if (escape) window.addEventListener('keydown', handleEscape);
    return () => {
      container.removeEventListener('keydown', handleTab);
      if (escape) window.removeEventListener('keydown', handleEscape);
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [open, escape]);

  return { overlayRef, overlayProps: { ref: overlayRef, role: 'dialog', 'aria-modal': true, tabIndex: -1 } };
}
