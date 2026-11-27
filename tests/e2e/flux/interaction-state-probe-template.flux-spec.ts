import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * plan 543 Phase 2 (IS-0): living template for interaction-sequence specs.
 * Pattern for every IS-track batch spec: capture readings → drive a real
 * interaction → recapture → diff → assert on the invariant the sequence must
 * preserve (V1–V6, docs/skills/interaction-state-audit-prompt.md). All
 * convictions cite programmatic readings; screenshots are corroboration only.
 *
 * Migrated from tests/e2e/interaction-state-probe-template.spec.ts
 * (E3 batch 5). The probe helpers (captureInteractionReadings /
 * measureControlAnchor / readEntityStyles / diffReadings from
 * tests/e2e/helpers/interaction-state-probes.ts) are inlined here as
 * ft.evaluate expressions because the flux spec bundler ships the spec as a
 * single self-contained file.
 * Strength upgrades: expect.poll(...) loops are replaced by explicit
 * stability-gated retry loops with the same budgets, waitForTimeout(300) is
 * replaced by kernel stability gates, the V6 style assertions use exact
 * startsWith/endsWith checks, and each page-backed case ends with a kernel
 * expectNoPageErrors check.
 *
 * E5 T4 Wave 5 semantic rewrite adjudication: zero converted sites in this
 * spec. This is a canvas-page template — the gantt arrival gates are role /
 * data-slot targets (.first() on the repeated gantt-bar family) and the flow
 * targets are .react-flow internals (no kernel cid anchor, registered gap ③ /
 * never-convert class). The substance of the spec is the in-page capture
 * probes (scroll containers, viewport transform, node rects, computed styles)
 * with exact-equality diffs — registered irreplaceable debt with no kernel
 * semantic equivalent. Phase 3 terminal adjudication.
 */

interface RectJson {
  x: number;
  y: number;
  width: number;
  height: number;
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface ScrollReading {
  label: string;
  scrollLeft: number;
  scrollTop: number;
}

interface InteractionReadings {
  url: string;
  scrollContainers: ScrollReading[];
  viewportTransform: string | null;
  firstNodeRect: RectJson | null;
  nodeCount: number;
  eventCount: number;
  toasts: string[];
}

const CAPTURE_EXPRESSION = `((eventSelector) => {
  const scrollables = [];
  const seen = new Set();
  const collect = (el) => {
    if (seen.has(el)) return;
    seen.add(el);
    const style = getComputedStyle(el);
    const overflowableX = style.overflowX === 'auto' || style.overflowX === 'scroll';
    const overflowableY = style.overflowY === 'auto' || style.overflowY === 'scroll';
    if ((overflowableX || overflowableY) && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) {
      const slot = el.getAttribute('data-slot') ?? '';
      const cls = (el.getAttribute('class') ?? '').split(/\\s+/).filter(Boolean)[0] ?? '';
      scrollables.push({ label: slot + '|' + cls + '|' + el.clientWidth + 'x' + el.clientHeight, scrollLeft: el.scrollLeft, scrollTop: el.scrollTop });
    }
  };
  for (const el of Array.from(document.querySelectorAll('html *'))) {
    if (scrollables.length >= 24) break;
    collect(el);
  }
  const viewport = document.querySelector('.react-flow__viewport');
  const nodes = document.querySelectorAll('.react-flow__node');
  const firstNode = nodes[0] instanceof HTMLElement ? nodes[0] : null;
  const events = document.querySelectorAll(eventSelector || '[data-slot^="calendar-event"]');
  return {
    scrollContainers: scrollables,
    viewportTransform: viewport?.getAttribute('style') ?? null,
    firstNodeRect: firstNode ? firstNode.getBoundingClientRect().toJSON() : null,
    nodeCount: nodes.length,
    eventCount: events.length,
    toasts: Array.from(document.querySelectorAll('[data-sonner-toast]')).map((el) => el.textContent ?? ''),
    url: location.hash,
  };
})`;

async function captureReadings(ft: FtGlobal, eventSelector?: string): Promise<InteractionReadings> {
  const expr = `${CAPTURE_EXPRESSION}(${eventSelector ? `'${eventSelector}'` : 'null'})`;
  return (await ft.evaluate(expr)) as InteractionReadings;
}

/** Field-level diff of two captures; empty array = no drift (V1/V2/V5 pass evidence). */
function diffReadings(before: InteractionReadings, after: InteractionReadings): string[] {
  const diffs: string[] = [];
  if (before.url !== after.url) diffs.push(`url: ${before.url} → ${after.url}`);
  if (before.scrollContainers.length !== after.scrollContainers.length) {
    diffs.push(`scrollContainer count: ${before.scrollContainers.length} → ${after.scrollContainers.length}`);
  }
  const paired = Math.min(before.scrollContainers.length, after.scrollContainers.length);
  for (let i = 0; i < paired; i += 1) {
    const b = before.scrollContainers[i];
    const a = after.scrollContainers[i];
    if (b.label !== a.label) continue; // container set changed shape; count diff already reported
    if (b.scrollLeft !== a.scrollLeft) diffs.push(`scrollLeft[${b.label}]: ${b.scrollLeft} → ${a.scrollLeft}`);
    if (b.scrollTop !== a.scrollTop) diffs.push(`scrollTop[${b.label}]: ${b.scrollTop} → ${a.scrollTop}`);
  }
  if (before.viewportTransform !== after.viewportTransform) {
    diffs.push(`viewportTransform: ${before.viewportTransform} → ${after.viewportTransform}`);
  }
  const bRect = before.firstNodeRect;
  const aRect = after.firstNodeRect;
  if ((bRect === null) !== (aRect === null)) {
    diffs.push(`firstNodeRect presence: ${bRect ? 'rect' : 'null'} → ${aRect ? 'rect' : 'null'}`);
  } else if (bRect && aRect) {
    for (const field of ['x', 'y', 'width', 'height', 'top', 'right', 'bottom', 'left'] as const) {
      if (bRect[field] !== aRect[field]) {
        diffs.push(`firstNodeRect.${field}: ${bRect[field]} → ${aRect[field]}`);
      }
    }
  }
  if (before.nodeCount !== after.nodeCount) diffs.push(`nodeCount: ${before.nodeCount} → ${after.nodeCount}`);
  if (before.eventCount !== after.eventCount) diffs.push(`eventCount: ${before.eventCount} → ${after.eventCount}`);
  if (before.toasts.length !== after.toasts.length || before.toasts.some((t, i) => t !== after.toasts[i])) {
    diffs.push(`toasts: ${before.toasts.join(' | ')} → ${after.toasts.join(' | ')}`);
  }
  return diffs;
}

async function openGantt(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/gantt');
  await ft.expectWeb(ft.getByRole('heading', { name: /Gantt Chart Demo/i })).toBeVisible({ timeoutMs: 25_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"]').first()).toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

async function openFlowDesigner(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow')).toBeVisible({ timeoutMs: 45_000 });
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 45_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

export default async function interactionStateProbeTemplate(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1 (V1): the probe reads live gantt scroll offsets and they survive a
  // no-op window — the baseline pattern for every scroll-preservation
  // assertion in IS-1..IS-9. The gantt scroll-sync rewrites scrollLeft
  // asynchronously, so poll to a settled value before capturing (batches must
  // do the same before diffing).
  await openGantt(ft);

  // TODO(migrate-debt): evaluate fallback — the driver has no locator.evaluate
  // and no scroll API, so scrollLeft manipulation + settle polling run as a
  // whole-page expression against the gantt-scale parent container.
  await ft.evaluate(`(() => {
    const scale = document.querySelector('[data-slot="gantt-scale"]');
    const timeline = scale?.parentElement;
    if (timeline) timeline.scrollLeft = timeline.scrollWidth / 2;
  })()`);
  let prev = -1;
  let settledValue = -1;
  for (let i = 0; i < 50; i++) {
    const current = Number(
      await ft.evaluate(`(() => {
        const scale = document.querySelector('[data-slot="gantt-scale"]');
        const timeline = scale?.parentElement;
        return timeline ? timeline.scrollLeft : -1;
      })()`),
    );
    if (current > 0 && current === prev) {
      settledValue = current;
      break;
    }
    prev = current;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (settledValue <= 0) {
    throw new Error(`is-probe: gantt timeline scrollLeft never settled, last value ${prev}`);
  }

  // `eventSelector` retargets the domain-entity counter (V3 readings): on
  // gantt the draggable bars are the domain entities, not calendar events.
  const before = await captureReadings(ft, '[data-slot="gantt-bar"]');
  if (!(before.eventCount > 0)) {
    throw new Error(`is-probe: domain entity counter should follow eventSelector, got ${before.eventCount}`);
  }
  if (!before.scrollContainers.some((c) => c.scrollLeft === settledValue)) {
    throw new Error(`is-probe: generic scan missed the settled scrolled container (settled=${settledValue}): ${JSON.stringify(before.scrollContainers)}`);
  }

  // stability gate replaces the old waitForTimeout(300) no-op window
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  const after = await captureReadings(ft, '[data-slot="gantt-bar"]');
  const diffs = diffReadings(before, after);
  if (diffs.length !== 0) throw new Error(`is-probe V1: no-op window drifted readings: ${JSON.stringify(diffs)}`);
  if (!after.scrollContainers.some((c) => c.scrollLeft === settledValue)) {
    throw new Error('is-probe V1: settled scroll offset lost across the no-op window');
  }
  await expectNoPageErrors(ft, 'is-probe:v1-gantt-scroll');

  // Case 2 (V2): a non-viewport-intent interaction (pane click) must not move
  // the canvas — capture → interact → recapture → diff must be empty.
  await openFlowDesigner(ft);
  const beforePane = await captureReadings(ft);
  if (!beforePane.viewportTransform) throw new Error('is-probe V2: flow viewport transform missing');
  if (beforePane.nodeCount !== 6) throw new Error(`is-probe V2: expected 6 canvas nodes, got ${beforePane.nodeCount}`);
  if (!beforePane.firstNodeRect) throw new Error('is-probe V2: first node rect missing');

  const paneBox = await ft.locator('.react-flow__pane').boundingBox();
  if (!paneBox) throw new Error('is-probe V2: react-flow pane bounding box missing');
  await ft.mouse.click(paneBox.x + 40, paneBox.y + 300);
  // stability gate replaces the old waitForTimeout(200)
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

  const afterPane = await captureReadings(ft);
  const paneDiffs = diffReadings(beforePane, afterPane);
  if (paneDiffs.length !== 0) {
    throw new Error(`is-probe V2: neutral pane click drifted readings: ${JSON.stringify(paneDiffs)}`);
  }
  await expectNoPageErrors(ft, 'is-probe:v2-pane-click');

  // Case 3 (V4): control/anchor geometry reads real rects with derived center
  // offsets (a canvas node measured against the pane anchor).
  await openFlowDesigner(ft);
  const anchor = (await ft.evaluate(`(() => {
    const control = document.querySelector('.react-flow__node');
    const anchor = document.querySelector('.react-flow__pane');
    if (!(control instanceof HTMLElement) || !(anchor instanceof HTMLElement)) return null;
    const c = control.getBoundingClientRect();
    const a = anchor.getBoundingClientRect();
    let clipped = false;
    let parent = control.parentElement;
    while (parent) {
      const style = getComputedStyle(parent);
      if (/(auto|scroll|hidden|clip)/.test(style.overflow + style.overflowX + style.overflowY)) {
        const p = parent.getBoundingClientRect();
        if (c.left < p.left - 1 || c.right > p.right + 1 || c.top < p.top - 1 || c.bottom > p.bottom + 1) {
          clipped = true;
          break;
        }
      }
      parent = parent.parentElement;
    }
    return {
      controlRect: c.toJSON(),
      anchorRect: a.toJSON(),
      centerOffsetX: c.left + c.width / 2 - (a.left + a.width / 2),
      centerOffsetY: c.top + c.height / 2 - (a.top + a.height / 2),
      clipped,
    };
  })()`)) as {
    controlRect: RectJson | null;
    anchorRect: RectJson | null;
    centerOffsetX: number | null;
    centerOffsetY: number | null;
    clipped: boolean | null;
  } | null;
  if (!anchor || !anchor.controlRect || !anchor.anchorRect) {
    throw new Error(`is-probe V4: control/anchor rects missing: ${JSON.stringify(anchor)}`);
  }
  if (!(anchor.controlRect.width > 0)) throw new Error('is-probe V4: control rect width should be > 0');
  if (typeof anchor.centerOffsetX !== 'number') throw new Error('is-probe V4: centerOffsetX should be a number');
  if (anchor.clipped !== false) throw new Error(`is-probe V4: control should not be clipped, got ${anchor.clipped}`);
  await expectNoPageErrors(ft, 'is-probe:v4-anchor-geometry');

  // Case 4 (V6): computed-style readings are real values usable for
  // state-distinguishability comparisons in batch audits.
  await openFlowDesigner(ft);
  const resting = (await ft.evaluate(`(() => {
    const el = document.querySelector('.react-flow__node');
    if (!(el instanceof HTMLElement)) return null;
    const style = getComputedStyle(el);
    return {
      borderWidth: style.borderWidth,
      borderColor: style.borderColor,
      backgroundColor: style.backgroundColor,
      color: style.color,
      opacity: style.opacity,
    };
  })()`)) as {
    borderWidth: string;
    borderColor: string;
    backgroundColor: string;
    color: string;
    opacity: string;
  } | null;
  if (!resting) throw new Error('is-probe V6: entity style reading missing');
  // exact checks replace the old RegExp toMatch assertions
  if (!resting.borderWidth.endsWith('px')) {
    throw new Error(`is-probe V6: borderWidth should end with px, got "${resting.borderWidth}"`);
  }
  if (!resting.backgroundColor.startsWith('rgb(') && !resting.backgroundColor.startsWith('rgba(')) {
    throw new Error(`is-probe V6: backgroundColor should be an rgb/rgba color, got "${resting.backgroundColor}"`);
  }
  await expectNoPageErrors(ft, 'is-probe:v6-entity-styles');

  // Case 5: diff utility contract — identical captures → empty; any field
  // drift → named diff entry (the conviction format for V1/V2/V5 findings).
  const base = {
    url: '#/demo',
    scrollContainers: [{ label: 'a|b|10x10', scrollLeft: 0, scrollTop: 0 }] as ScrollReading[],
    viewportTransform: 'translate(0px, 0px) scale(1)',
    firstNodeRect: {
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      top: 0,
      right: 10,
      bottom: 10,
      left: 0,
    } as RectJson,
    nodeCount: 1,
    eventCount: 0,
    toasts: [] as string[],
  };
  const identical = diffReadings(base, base);
  if (identical.length !== 0) throw new Error(`is-probe: identical captures must diff empty, got ${JSON.stringify(identical)}`);

  const drifted: InteractionReadings = {
    ...base,
    scrollContainers: [{ label: 'a|b|10x10', scrollLeft: 120, scrollTop: 0 }],
    viewportTransform: 'translate(10px, 0px) scale(1)',
    toasts: ['已保存'],
  };
  const driftDiffs = diffReadings(base, drifted);
  if (driftDiffs.length !== 3) {
    throw new Error(`is-probe: drifted captures must produce exactly 3 diff entries, got ${driftDiffs.length}: ${JSON.stringify(driftDiffs)}`);
  }
  if (!driftDiffs[0].includes('scrollLeft')) throw new Error(`is-probe: diff[0] should name scrollLeft: ${driftDiffs[0]}`);
  if (!driftDiffs[1].includes('viewportTransform')) throw new Error(`is-probe: diff[1] should name viewportTransform: ${driftDiffs[1]}`);
  if (!driftDiffs[2].includes('toasts')) throw new Error(`is-probe: diff[2] should name toasts: ${driftDiffs[2]}`);

  return { cases: 5 };
}
