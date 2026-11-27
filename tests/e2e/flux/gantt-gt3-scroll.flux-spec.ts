import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * plan 639 UR-12 GT-3: single-horizontal-scrollbar principle — the left grid
 * never scrolls horizontally (percentage column widths + overflow-x-hidden);
 * the timeline is the only horizontal scrollbar. Bars carry a native tooltip.
 *
 * Migrated from tests/e2e/gantt-gt3-scroll.spec.ts (E3 Wave 8, engine swap).
 * Old raw page.evaluate measures became ft.evaluate JS strings with
 * if/throw assertions (no assertion strength downgrade: the scrollWidth <=
 * clientWidth checks and title-truthiness checks are preserved verbatim).
 * waitForTimeout settles became waitFor stability gating.
 *
 * E5 T4 Wave 4 semantic rewrite: adjudicated zero-rewrite. No bare-testid
 * element-arrival gate exists to convert to the semantic visible-gate
 * helper. Residuals (Phase 3 terminal adjudication): the arrival gates target
 * data-slot internals (gantt-grid toHaveCount 0/not-0, gantt-bar first,
 * data-bar-type milestone count) — internal targets with no cid anchor and
 * count assertions are never convertible; the scrollWidth/clientWidth,
 * scrollLeft walk-up, and title-attribute reads are in-page string-eval
 * geometry probes with no kernel semantic equivalent
 * (migrate-debt-registered).
 */

async function openGantt(ft: FtGlobal): Promise<void> {
  // goto to the same hash url is a no-op — bounce through '/#/' so the route
  // remounts per case (ft.reload() destroys the CDP evaluation context)
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-grid"]')).toHaveCount(0, { timeoutMs: 15_000 });
  await ft.goto('/#/gantt');
  await ft.expectWeb(ft.locator('[data-slot="gantt-grid"]')).not.toHaveCount(0, { timeoutMs: 60_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
}

const MEASURE_GRID_JS = `
  (function () {
    var g = document.querySelector('[data-slot="gantt-grid"]');
    if (!g) throw new Error('gt3: gantt-grid not found');
    return { scrollWidth: g.scrollWidth, clientWidth: g.clientWidth };
  })()
`;


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are `[data-slot="gantt-grid"]` count flips and `[data-bar-type]` count reads — data-slot handles with no kernel semantic equivalent.
 */
export default async function ganttGt3Scroll(ft: FtGlobal): Promise<{ cases: number }> {
  // Case 1: grid has no horizontal overflow at full and narrow pane width
  await ft.setViewportSize(1440, 900);
  await openGantt(ft);

  const full = (await ft.evaluate(MEASURE_GRID_JS)) as { scrollWidth: number; clientWidth: number };
  if (full.scrollWidth > full.clientWidth) {
    throw new Error(`gt3: grid must not overflow horizontally at full width (scrollWidth=${full.scrollWidth} > clientWidth=${full.clientWidth})`);
  }

  // Narrow pane (deterministic): shrink the viewport so the grid pane goes
  // well below its natural column width — still no horizontal overflow.
  await ft.setViewportSize(900, 900);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  const narrow = (await ft.evaluate(MEASURE_GRID_JS)) as { scrollWidth: number; clientWidth: number };
  if (narrow.scrollWidth > narrow.clientWidth) {
    throw new Error(`gt3: grid must not overflow horizontally at narrow pane width (scrollWidth=${narrow.scrollWidth} > clientWidth=${narrow.clientWidth})`);
  }

  await expectNoPageErrors(ft, 'gantt-gt3-scroll:grid-overflow');

  // Case 2: the overflowing timeline stays the sole horizontal scroller and
  // bars carry tooltips
  await ft.setViewportSize(1440, 900);
  await openGantt(ft);

  // Timeline: walk up from the time scale to the actual horizontal scroll
  // container (computed overflowX != visible + content overflow). When the
  // time range overflows the viewport it must be scrollable; a fully-fitting
  // range trivially has nothing to scroll.
  const scrollInfo = (await ft.evaluate(`
    (function () {
      var el = document.querySelector('[data-slot="gantt-scale"]');
      var scroller = null;
      while (el) {
        var overflowX = getComputedStyle(el).overflowX;
        if (overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) {
          scroller = el;
          break;
        }
        el = el.parentElement;
      }
      if (!scroller) return { overflow: false, after: 0 };
      scroller.style.scrollBehavior = 'auto';
      scroller.scrollLeft = scroller.scrollWidth;
      return { overflow: true, after: scroller.scrollLeft };
    })()
  `)) as { overflow: boolean; after: number };
  if (scrollInfo.overflow && !(scrollInfo.after > 0)) {
    throw new Error(`gt3: overflowing timeline must be horizontally scrollable (scrollLeft=${scrollInfo.after})`);
  }

  const milestoneCount = await ft.locator('[data-bar-type="milestone"]').count();
  if (milestoneCount > 0) {
    const milestoneTitle = (await ft.evaluate(`
      (function () {
        var el = document.querySelector('[data-bar-type="milestone"]');
        return el ? el.getAttribute('title') : null;
      })()
    `)) as string | null;
    if (!milestoneTitle) {
      throw new Error('gt3: milestone bar must carry a native tooltip title');
    }
  }

  const bar = ft.locator('[data-slot="gantt-bar"]').first();
  await ft.expectWeb(bar).toBeVisible({ timeoutMs: 15_000 });
  const barTitle = (await ft.evaluate(`
    (function () {
      var el = document.querySelector('[data-slot="gantt-bar"]');
      return el ? el.getAttribute('title') : null;
    })()
  `)) as string | null;
  if (!barTitle) {
    throw new Error('gt3: gantt bar must carry a native tooltip title');
  }

  await expectNoPageErrors(ft, 'gantt-gt3-scroll:timeline-scroller');

  return { cases: 2 };
}
