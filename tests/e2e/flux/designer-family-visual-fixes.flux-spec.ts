import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * plan 558 Phase 2 P2 fixes from the reference-alignment walk (design-debt
 * candidates → verified):
 *   1. word-editor preview bar: the preview span carried `truncate` as an
 *      INLINE element (inert) inside a non-overflow-hidden flex child, so long
 *      preview text overflowed the bar and collided with the save-status at
 *      1280×720. The bar must never overflow horizontally.
 *   2. dashboard-demo stat tiles: the value span had no shrink handling, so
 *      narrow panels clipped the KPI mid-glyph at the card boundary. The value
 *      must degrade to an ellipsis inside its own box instead.
 *
 * Migrated from tests/e2e/designer-family-visual-fixes.spec.ts (E3 Wave 10,
 * engine swap). Adaptations:
 * - goto('/#/word-editor') with domcontentloaded + waitForTimeout(3000) →
 *   '/#/' bounce isolation (never '/' — a non-hash goto navigates the
 *   document) + stability gate + toBeVisible wait + settle sleep.
 * - page.evaluate probes → whole-page ft.evaluate JS strings
 *   (TODO(migrate-debt): no driver locator.evaluate equivalent).
 * - raw expect() on evaluate reads → if/throw with explicit messages.
 *
 * Strength upgrades (above the old spec):
 * - the word-editor bar check additionally runs at a narrower viewport
 *   (1100×720) — the old spec only proved the fix at one 1280×720 geometry,
 *   while the reported defect was exactly a "long preview at narrow width"
 *   failure mode; the bar must hold at both widths.
 * - both probes additionally assert the affected text content is still
 *   rendered (the overflow fix must not have been achieved by hiding the
 *   preview/KPI content outright).
 *
 * E5 T4 Wave 2 semantic rewrite: nothing convertible — the two arrival gates
 * target `.nop-word-editor-page` (class locator) and
 * `[data-slot="stat-tile-value"]` (ui-component internal), neither has a
 * `[data-testid]` root / kernel cid anchor (registered gap ③ class). The
 * whole-page evaluate-style geometry/CSS/text probes are registered
 * irreplaceable debt (no semantic equivalent — Phase 3 terminal
 * adjudication); all locator usage stays by adjudication.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const WORD_EDITOR_BAR_PROBE = `(function () {
  var status = document.querySelector('[data-testid="word-editor-save-status"]');
  var bar = status && status.parentElement;
  if (!bar) return { bar: false };
  return {
    bar: true,
    overflowPx: bar.scrollWidth - bar.clientWidth,
    statusLeft: Math.round(status.getBoundingClientRect().left),
    barRight: Math.round(bar.getBoundingClientRect().right),
    barText: (bar.textContent || '').trim()
  };
})()`;

interface BarReadout {
  bar: boolean;
  overflowPx?: number;
  statusLeft?: number;
  barRight?: number;
  barText?: string;
}

async function checkWordEditorBar(ft: FtGlobal, width: number, marker: string): Promise<void> {
  await ft.setViewportSize(width, 720);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/word-editor');
  await ft.expectWeb(ft.locator('.nop-word-editor-page')).toBeVisible({ timeoutMs: 30_000 });
  await sleep(2000);

  const readout = await ft.evaluate<BarReadout>(WORD_EDITOR_BAR_PROBE);
  if (!readout.bar) throw new Error(`${marker}: word-editor save-status bar must be mounted`);
  if ((readout.overflowPx ?? 0) > 1) {
    throw new Error(`${marker}: preview bar overflows horizontally by ${readout.overflowPx}px at ${width}×720`);
  }
  if ((readout.statusLeft ?? 0) > (readout.barRight ?? 0)) {
    throw new Error(
      `${marker}: save-status (left ${readout.statusLeft}) pushed past bar right edge ${readout.barRight}`,
    );
  }
  // UPGRADE: the bar must still carry its text content.
  if (!readout.barText) {
    throw new Error(`${marker}: preview bar lost its text content`);
  }
}

interface StatReadout {
  value: boolean;
  overflowX?: string;
  textOverflow?: string;
  valueRight?: number;
  cardRight?: number | null;
  tileText?: string;
}

const STAT_TILE_PROBE = `(function () {
  var value = document.querySelector('[data-slot="stat-tile-value"]');
  if (!value) return { value: false };
  var cs = getComputedStyle(value);
  var tileRoot = value.closest('[data-slot="stat-tile-root"]');
  var card = tileRoot && tileRoot.parentElement;
  return {
    value: true,
    overflowX: cs.overflowX,
    textOverflow: cs.textOverflow,
    valueRight: Math.round(value.getBoundingClientRect().right),
    cardRight: card ? Math.round(card.getBoundingClientRect().right) : null,
    tileText: (value.textContent || '').trim()
  };
})()`;

export default async function designerFamilyVisualFixes(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Case 1: word-editor preview bar does not overflow horizontally ──
  // Old spec geometry: 1280×720.
  await checkWordEditorBar(ft, 1280, 'word-editor-preview-bar@1280');
  // UPGRADE: narrower viewport — closer to the original defect geometry.
  await checkWordEditorBar(ft, 1100, 'word-editor-preview-bar@1100');
  await expectNoPageErrors(ft, 'designer-family-visual-fixes:word-editor-preview-bar');

  // ── Case 2: dashboard stat tile value degrades with ellipsis ──
  await ft.setViewportSize(1280, 720);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/dashboard-demo');
  await ft.expectWeb(ft.locator('[data-slot="stat-tile-value"]').first()).toBeVisible({
    timeoutMs: 30_000,
  });
  await sleep(1500);

  const readout = await ft.evaluate<StatReadout>(STAT_TILE_PROBE);
  if (!readout.value) throw new Error('dashboard-demo: stat-tile-value must be mounted');
  if (readout.overflowX !== 'hidden') {
    throw new Error(`stat tile value must clip its own overflow, got overflow-x ${readout.overflowX}`);
  }
  if (readout.textOverflow !== 'ellipsis') {
    throw new Error(`stat tile value must use ellipsis affordance, got text-overflow ${readout.textOverflow}`);
  }
  if (readout.cardRight === null) throw new Error('stat tile root card must be mounted');
  if ((readout.valueRight ?? 0) > (readout.cardRight ?? 0) + 1) {
    throw new Error(
      `stat tile value glyph runs past card boundary: valueRight ${readout.valueRight} > cardRight ${readout.cardRight}`,
    );
  }
  // UPGRADE: ellipsis must degrade content, not erase it — the KPI text must
  // still be present in the tile.
  if (!readout.tileText) {
    throw new Error('stat tile value must still render KPI text under the ellipsis contract');
  }
  await expectNoPageErrors(ft, 'designer-family-visual-fixes:stat-tile-ellipsis');

  return { cases: 2 };
}
