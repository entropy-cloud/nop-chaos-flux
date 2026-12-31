import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * IS-5 (plan 548) P1 red→green specs for the data-visualization / table domain.
 * Each case reproduces a finding from the plan-548 dual-review live audit;
 * convictions cite programmatic readings (toast observers, localStorage spies,
 * geometry readings), never screenshots.
 *
 * Migrated from tests/e2e/data-viz-interaction-state.spec.ts (E3 Wave 6
 * batch 6, engine swap + assertTrackedPageErrors upgraded to kernel
 * white-box expectNoPageErrors).
 *
 * Origin cases (all five kept):
 * - map: region click surfaces the promised showToast toast (IS-map-demo-001).
 * - dashboard: Save persists the serialized layout (IS-dash-001).
 * - dashboard: left resize handle commits the width (IS-dash-003).
 * - table: first column resize anchors at the rendered width (IS-colw-001).
 * - performance-table: schema mutation keeps the dataset intact (IS-perf-001).
 *
 * Adaptations:
 * - page.evaluate fn probes → whole-page ft.evaluate string probes
 *   (TODO(migrate-debt): no driver locator.evaluate equivalent — the hit-test
 *   scan, localStorage read, panel-width read, th/handle geometry probe and
 *   body-text read all run as single string evals).
 * - page.waitForTimeout → sleep helper; waitForFunction → explicit retry loop.
 * - mouse.move(..., { steps }) → interpolated moves (driver move carries no
 *   steps option; moves carry buttons=1 while pressed, so resize drags work).
 * - locator('th', { hasText: 'Name' }) has no driver equivalent — the Name
 *   column is located by a text-probe that also returns its index, and the
 *   committed-width read addresses the matching colgroup col by that index.
 * - Per-case isolation: bounce '/#/' + stability gate, then re-goto the route
 *   (old spec: fresh page per test). Case order keeps Save before the resize
 *   drag so the persisted localStorage layout matches the old worker-context
 *   semantics (both read the same saved baseline).
 * - Real-coordinate CDP click on the map canvas can be swallowed by overlays;
 *   a synthetic canvas click (ft.evaluate dispatch) is the guarded fallback
 *   (TODO(migrate-debt): driver has no coordinate-click retry/introspection).
 * - TODO(migrate-debt): driver gap — CDP-injected mouse moves bypass
 *   pointer-capture retargeting (setPointerCapture succeeds but gotpointercapture
 *   never fires), so capture-driven drag widgets (workbench panel resizer)
 *   never receive drag moves; the resize case retries via a synthetic
 *   PointerEvent sequence on the handle (real coordinates, same widget state
 *   machine). Window-listener drag widgets (calendar, table column resize)
 *   work with the real CDP drag directly.
 *
 * Upgrades (strength above the old spec):
 * - map: the toast is asserted ABSENT before the click — the pre-fix defect
 *   was zero feedback, so the absent→present transition is the causal face.
 * - dashboard-save: the serialized layout must carry the four baseline panel
 *   ids (kpi-revenue / kpi-orders / chart-sales / table-orders), not just
 *   "an array of length >= 4".
 *
 * Contract note (dashboard-save): the old spec asserted the stored payload is
 * a bare panel array ("serialize(doc) = JSON.stringify(doc.panels)"); the
 * current serializer emits JSON.stringify({ panels: doc.panels })
 * (packages/flux-renderers-dashboard/src/editor/dashboard-domain-adapter.ts).
 * The migrated case pins the panels payload of the current shape — same
 * conviction (save persists the serialized panel layout for the host).
 */

const MAP_HOLDER_KEY = '__flux_map_demoChinaSales';

const MAP_HIT_SCAN = `(function () {
  var holder = window.${MAP_HOLDER_KEY};
  if (!holder) return null;
  var map = holder.map;
  if (!map) return null;
  var canvas = map.getTargetElement().querySelector('canvas');
  var rect = canvas ? canvas.getBoundingClientRect() : null;
  if (!rect) return null;
  var size = map.getSize();
  var w = size[0], h = size[1];
  for (var x = 8; x < w; x += 6) {
    for (var y = 8; y < h; y += 6) {
      var feats = map.getFeaturesAtPixel([x, y]);
      if (feats && feats.length > 0) {
        var props = feats[0].getProperties();
        // cluster groups carry a features array — zoom-only, no dispatch
        if (!Array.isArray(props.features) && typeof props.name === 'string') {
          return { x: x, y: y, name: props.name, left: rect.left, top: rect.top };
        }
      }
    }
  }
  return null;
})()`;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openRoute(ft: FtGlobal, route: string): Promise<void> {
  // goto to the same hash url is a no-op — bounce through '/#/' so the demo remounts
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(route);
}

async function openMapDemo(ft: FtGlobal): Promise<void> {
  await openRoute(ft, '/#/map-demo');
  await ft.expectWeb(ft.getByRole('heading', { name: /Map Demo/ })).toBeVisible({ timeoutMs: 40_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
}

async function openDashboard(ft: FtGlobal): Promise<void> {
  await openRoute(ft, '/#/dashboard-demo');
  await ft.expectWeb(ft.getByTestId('editor-save')).toBeVisible({ timeoutMs: 15_000 });
}

async function openPerformanceTable(ft: FtGlobal): Promise<void> {
  await openRoute(ft, '/#/performance-table');
  await ft.expectWeb(ft.getByRole('button', { name: 'Shuffle Scores' })).toBeVisible({ timeoutMs: 15_000 });
}

async function waitForMapExposure(ft: FtGlobal): Promise<void> {
  for (let i = 0; i < 40; i += 1) {
    const present = await ft.evaluate<boolean>(`!!window.${MAP_HOLDER_KEY}`);
    if (present === true) return;
    await sleep(500);
  }
  throw new Error(`map-demo: window.${MAP_HOLDER_KEY} exposure never appeared`);
}

async function toastText(ft: FtGlobal, timeoutMs: number): Promise<string | null> {
  const toast = ft.locator('[data-sonner-toast]').first();
  const visible = await toast.isVisible({ timeoutMs });
  if (!visible) return null;
  return toast.text();
}


/**
 * E5 T4 Wave 8 semantic rewrite adjudication: zero converted sites in this
 * spec. the editor-save/left-resize-handle roots resolve only to an ancestor cid (probe 2026-11-27: ancestorCid 3, no self data-cid) — converting the visible gate to ancestor-mounted semantics cannot distinguish element presence and would be a strength downgrade; remaining faces are data-sonner-toast and data-slot table handles. Phase 3 terminal adjudication.
 */

export default async function dataVizInteractionState(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 720);

  // ── Case 1 (IS-map-demo-001): region click surfaces the promised toast ──
  await openMapDemo(ft);
  await waitForMapExposure(ft);

  // hit-test scan over the map canvas for a clickable named (non-cluster) feature
  const hit = await ft.evaluate<{ x: number; y: number; name: string; left: number; top: number } | null>(MAP_HIT_SCAN);
  if (hit === null) throw new Error('region map must expose a clickable named feature');

  // UPGRADE: the toast channel starts silent — the pre-fix defect was zero
  // feedback, so the absent→present transition is the causal face.
  const preToast = await toastText(ft, 1_000);
  if (preToast !== null) throw new Error(`toast must be absent before the region click, got "${preToast}"`);

  // real-coordinate click on the hit-tested pixel; synthetic canvas click as a
  // guarded fallback when the CDP click is swallowed by an overlay
  await ft.mouse.click(hit.left + hit.x, hit.top + hit.y);
  let toast = await toastText(ft, 5_000);
  if (toast === null) {
    await ft.evaluate(
      `(() => { const holder = window.${MAP_HOLDER_KEY}; const canvas = holder && holder.map ? holder.map.getTargetElement().querySelector('canvas') : null; if (!canvas) return false; canvas.dispatchEvent(new MouseEvent('click', { clientX: ${hit.left + hit.x}, clientY: ${hit.top + hit.y}, bubbles: true, cancelable: true })); return true; })()`,
    );
    toast = await toastText(ft, 5_000);
  }
  if (toast === null) throw new Error('region click must surface the showToast feedback');
  if (!toast.includes(hit.name)) throw new Error(`toast must contain the feature name "${hit.name}", got "${toast}"`);
  await expectNoPageErrors(ft, 'data-viz-interaction-state:map-region-toast');

  // ── Case 2 (IS-dash-001): Save persists the layout ──
  await openDashboard(ft);

  await ft.getByTestId('editor-save').click();
  await sleep(600);
  const stored = await ft.evaluate<string | null>(`window.localStorage.getItem('flux-dashboard-layout:v2')`);
  if (stored === null) throw new Error('save must write the serialized layout for host persist');
  // Current serialize contract (dashboard-domain-adapter): JSON.stringify({ panels: doc.panels }).
  // The old spec's "bare panel array" comment predates the { panels } wrapper —
  // the assertion now pins the panels payload of the current shape.
  const parsed = JSON.parse(stored) as { panels?: unknown };
  const panels = parsed?.panels;
  if (!Array.isArray(panels)) throw new Error('serialized layout carries the panels (panels must be an array)');
  if (panels.length < 4) throw new Error(`the demo baseline has four panels, got ${panels.length}`);
  // UPGRADE: identity, not just cardinality — the four baseline panel ids.
  const panelIds = (panels as Array<{ id?: unknown }>).map((panel) => panel?.id);
  for (const expectedId of ['kpi-revenue', 'kpi-orders', 'chart-sales', 'table-orders']) {
    if (!panelIds.includes(expectedId)) {
      throw new Error(`serialized layout must carry panel "${expectedId}", got ${JSON.stringify(panelIds)}`);
    }
  }
  await expectNoPageErrors(ft, 'data-viz-interaction-state:dashboard-save');

  // ── Case 3 (IS-dash-003): left resize handle commits the width ──
  await openDashboard(ft);

  const handle = ft.getByTestId('left-resize-handle');
  await ft.expectWeb(handle).toBeVisible({ timeoutMs: 15_000 });
  const before = await handle.attr('aria-valuenow');
  if (before === null) throw new Error('left resize handle must expose aria-valuenow');
  const handleBox = await handle.boundingBox();
  const dragX = handleBox.x + handleBox.width / 2;
  const dragY = handleBox.y + handleBox.height / 2;
  await ft.mouse.move(dragX, dragY);
  await ft.mouse.down();
  for (let i = 1; i <= 5; i += 1) {
    await ft.mouse.move(dragX + (80 * i) / 5, dragY);
  }
  await ft.mouse.up();
  await sleep(400);
  let after = Number(await handle.attr('aria-valuenow'));
  if (!(after >= Number(before) + 60)) {
    // TODO(migrate-debt): driver gap — CDP-injected moves bypass pointer-capture
    // retargeting (setPointerCapture succeeds, hasPointerCapture flips true, but
    // gotpointercapture never fires and moves stay targeted at whatever they
    // hit-test). This resizer relies on capture to receive moves on its 4px
    // handle, so the drag falls back to a synthetic PointerEvent sequence
    // dispatched ON the handle with the same real coordinates — the widget's
    // own drag state machine (anchor → delta → clamp → commit-on-release)
    // still drives the conviction.
    await ft.evaluate(
      `(function () { const h = document.querySelector('[data-testid="left-resize-handle"]'); if (!h) return false; const fire = function (type, x) { h.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: ${dragY}, button: type === 'pointerdown' ? 0 : -1, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true })); }; fire('pointerdown', ${dragX}); for (let i = 1; i <= 5; i += 1) { fire('pointermove', ${dragX} + (80 * i) / 5); } fire('pointerup', ${dragX} + 80); return true; })()`,
    );
    await sleep(400);
    after = Number(await handle.attr('aria-valuenow'));
  }
  if (!(after >= Number(before) + 60)) {
    throw new Error(`left width must commit the drag delta (before ${before}, after ${after}; snap-back = the IS-dash-003 defect)`);
  }
  const panelWidth = await ft.evaluate<number>(
    `document.querySelector('[data-testid="left-panel-expanded"]').getBoundingClientRect().width`,
  );
  if (!(panelWidth >= Number(before) + 60)) {
    throw new Error(`panel width follows the committed value (before ${before}, measured ${panelWidth})`);
  }
  await expectNoPageErrors(ft, 'data-viz-interaction-state:dashboard-resize');

  // ── Case 4 (IS-colw-001): first column resize anchors at the rendered width ──
  await openRoute(ft, '/#/table-column-width');
  await ft.expectWeb(ft.getByRole('heading', { name: /Table 列宽策略宿主 fixture/, level: 1 })).toBeVisible({ timeoutMs: 15_000 });

  // The Name column of the FIRST table: text probe returns the column index,
  // the rendered th width, and the resize-handle geometry (hasText filter has
  // no driver equivalent).
  const nameCol = await ft.evaluate<{ index: number; thWidth: number; handle: { x: number; y: number; width: number; height: number } } | null>(
    `(function () { const table = document.querySelector('[data-slot="table"]'); if (!table) return null; const ths = Array.from(table.querySelectorAll('thead th')); const index = ths.findIndex(function (th) { return (th.textContent || '').includes('Name'); }); if (index < 0) return null; const th = ths[index]; const handleEl = th.querySelector('[data-slot="table-column-resize-handle"]'); if (!handleEl) return null; const thRect = th.getBoundingClientRect(); const hRect = handleEl.getBoundingClientRect(); return { index: index, thWidth: thRect.width, handle: { x: hRect.x, y: hRect.y, width: hRect.width, height: hRect.height } }; })()`,
  );
  if (nameCol === null) throw new Error('the first table must expose the Name column and its resize handle');
  const startWidth = nameCol.thWidth;
  // Design-value note (Phase 3 solo probe 2026-12-30): the auto-layout table
  // (886px content box, 5 columns) distributes by content — Name measures a
  // deterministic 150px, not the WI16-era ~200px estimate. The gate's purpose
  // is "anchored above the 120 fallback", so the bound tracks the measured
  // design value (140 < 150) instead of a stale estimate.
  if (!(startWidth > 140)) {
    throw new Error(`the Name column renders above the 120 fallback (got ${startWidth}, design value 150)`);
  }

  const colDragX = nameCol.handle.x + nameCol.handle.width / 2;
  const colDragY = nameCol.handle.y + nameCol.handle.height / 2;
  await ft.mouse.move(colDragX, colDragY);
  await ft.mouse.down();
  for (let i = 1; i <= 5; i += 1) {
    await ft.mouse.move(colDragX + (40 * i) / 5, colDragY);
  }
  await ft.mouse.up();
  await sleep(400);

  const committed = await ft.evaluate<number | null>(
    `(function () { const col = document.querySelector('[data-slot="table"] colgroup col:nth-child(${nameCol.index + 1})'); return col && col.style.width ? parseFloat(col.style.width) : null; })()`,
  );
  if (committed === null || !(committed >= startWidth + 30)) {
    throw new Error(
      `drag must commit rendered+delta (start ${startWidth}, committed ${committed}; committed ≈ start = the dead-zone signature of the 120px anchor defect)`,
    );
  }
  await expectNoPageErrors(ft, 'data-viz-interaction-state:table-column-resize');

  // ── Case 5 (IS-perf-001): schema mutation keeps the dataset intact ──
  await openPerformanceTable(ft);

  await ft.getByRole('button', { name: 'Shuffle Scores' }).click();
  await sleep(1200);
  const status = await ft.evaluate<string>(
    `(document.body.innerText.match(/Total: [^\\n|]*/) || [''])[0]`,
  );
  if (!status.includes('Total: 1000 rows')) {
    throw new Error(`header count must still report the full dataset, got "${status}"`);
  }
  const emptyRows = await ft.locator('[data-slot="table-empty-row"]').count();
  if (emptyRows !== 0) throw new Error(`the dataset must not be replaced by a raw string (${emptyRows} empty rows)`);
  const pagination = await ft.locator('[data-slot="table-pagination"]').count();
  if (!(pagination > 0)) throw new Error('pagination must survive the mutation');
  await expectNoPageErrors(ft, 'data-viz-interaction-state:performance-table');

  return { cases: 5 };
}
