import { cn } from '@nop-chaos/ui';

/**
 * `TextShimmer` (M2-WI3, design.md §5 — upstream recipe): a running-state text
 * label with one shared highlight sweeping across it.
 *
 * Shape (upstream `TextShimmer.module.css`): the REAL text stays in place and
 * is what assistive tech reads; an `aria-hidden inert` decorative copy is
 * drawn in an overflow-clipped overlay. Inside the overlay a mask band
 * (`105deg`, `translateX -100%..100%`) and the copy (`translateX +100%..-100%`)
 * counter-translate, so every glyph stays aligned while the band sweeps across
 * it — `1.5s / steps(48, end)`, travel finishing at 66.6667% (the band is
 * off-screen for the last third of the cycle). `prefers-reduced-motion` hides
 * the decoration and stops both animations (styles.css). `active` is a plain
 * boolean: `false` renders static text and mounts no overlay at all.
 *
 * Marker purity: mask/animation values live in `styles.css`, keyed off
 * `[data-slot]` / `[data-shimmer]`; this component only emits markers + text.
 * Copies are string-only — the decorative layer must stay presentational (no
 * effects, no element ids).
 */
interface TextShimmerProps {
  children: string;
  /** Draws the sweeping overlay. `false` renders plain static text. */
  active?: boolean;
  className?: string;
}

export function TextShimmer({ children, active = false, className }: TextShimmerProps): React.ReactElement {
  return (
    <span
      data-slot="ai-text-shimmer"
      data-shimmer={active ? '' : undefined}
      className={cn(className)}
    >
      <span data-slot="ai-text-shimmer-base">{children}</span>
      {active ? (
        // `inert` is passed as a string for parity with upstream (React 18
        // forwards strings only; React 19 treats '' as false) — the copy must
        // never be focusable, selectable or announced.
        <span data-slot="ai-text-shimmer-overlay" aria-hidden="true" inert={'inert' as unknown as boolean}>
          <span data-slot="ai-text-shimmer-copy">
            <span data-slot="ai-text-shimmer-copy-text">{children}</span>
          </span>
        </span>
      ) : null}
    </span>
  );
}
