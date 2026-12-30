'use client';

import * as React from 'react';

// A backdrop or popup whose surface has closed (data-closed) must never
// intercept pointer input: base-ui keeps the closed element mounted until
// transition events arrive, and in render-throttled/frozen-timeline
// environments they never do — leaving an invisible mask/content band that
// blocks every later interaction. Keep closed surfaces pointer-transparent
// (open surfaces unchanged). Node-tracking: the popup/backdrop element
// remounts on every open/close cycle, so the guard re-arms per node.
// Shared by dialog overlay/content and the select/combobox popup surfaces
// (e2e23-p3: a closing combobox popup band swallowed the next mouse click,
// e.g. cal-replica confirm radio right after an item select).
export function useClosedPointerGuard(): (node: HTMLDivElement | null) => void {
  const [node, setNode] = React.useState<HTMLDivElement | null>(null);
  React.useEffect(() => {
    if (!node || typeof MutationObserver === 'undefined') return undefined;
    const el = node;
    const apply = (): void => {
      if (el.hasAttribute('data-closed')) {
        el.style.setProperty('pointer-events', 'none');
        // A descendant with an explicit `pointer-events: auto` (e.g. the
        // gantt bars layer inside a closed dialog remnant) re-enables
        // hit-testing even under a pe:none ancestor — CSS hit-testing walks
        // up from the hit node, so the ancestor's none does not mask it.
        // Suppress explicit-auto descendants while closed and restore them
        // when the surface reopens (e2e23-p5: renderer-lab gantt / dashboard
        // editor remnants swallowed trusted clicks at the page button).
        el.querySelectorAll<HTMLElement>('*').forEach((d) => {
          const own = d.style.getPropertyValue('pointer-events');
          if (own === 'auto') {
            d.dataset.closedPeWasAuto = 'true';
            d.style.setProperty('pointer-events', 'none');
          }
        });
      } else if (el.hasAttribute('data-open')) {
        el.style.setProperty('pointer-events', '');
        el.querySelectorAll<HTMLElement>('[data-closed-pe-was-auto]').forEach((d) => {
          delete d.dataset.closedPeWasAuto;
          d.style.setProperty('pointer-events', 'auto');
        });
      }
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(el, { attributeFilter: ['data-closed', 'data-open'] });
    return () => observer.disconnect();
  }, [node]);
  return setNode;
}
