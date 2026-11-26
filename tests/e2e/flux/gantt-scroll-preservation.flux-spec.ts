import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * IS-2 (plan 545) V1 scroll-preservation specs for #/gantt.
 * Root cause (live-proven, plan 545 Current Baseline): the mount-centering
 * effect re-ran on every drag commit (scaleRange identity change under the
 * React Compiler) and scrollToToday wrote
 * `max(0, todayX - clientWidth/2) = 0` with `scroll-behavior: smooth` — the
 * smooth decay to zero the user reported as "scroll resets after drag".
 * Convictions cite programmatic scrollLeft readings, never screenshots.
 *
 * Migrated from tests/e2e/gantt-scroll-preservation.spec.ts (E3 Wave 8,
 * engine swap). helpers/scroll-container-sequence.ts took a Playwright Page,
 * so readScrollState/scrollToSettled are inlined as ft.evaluate JS with the
 * same two-consecutive-agreeing-reads settle math.
 *
 * TODO(migrate-debt): whole-page evaluate fallbacks — the driver has no
 * locator.evaluate/nth-composition, so bar identity is read page-level
 * (data-task-id of the nth bar) and re-addressed via attribute selectors.
 *
 * E5 T4 Wave 4 semantic rewrite: adjudicated zero-rewrite. No bare-testid
 * element-arrival gate exists to convert to the semantic visible-gate
 * helper. Residuals (Phase 3 terminal adjudication): the remount gate is a
 * NOT-visible negation (never convertible) and the heading gate is a
 * toContainText content check; the post-remount arrival gate targets the
 * data-slot gantt-bar internal (no cid anchor); the scrollLeft read/write,
 * style.left geometry, and nth-bar data-task-id identity reads are in-page
 * string-eval probes with no kernel semantic equivalent
 * (migrate-debt-registered).
 */

const TIMELINE = '[data-slot="gantt-scale"]';

async function openGantt(ft: FtGlobal): Promise<void> {
  // goto to the same hash url is a no-op — bounce through '/#/' gated on the
  // gantt bars disappearing so the route remounts per case
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"]').first()).not.toBeVisible({ timeoutMs: 15_000 });
  await ft.goto('/#/gantt');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 20_000 });
  await ft.expectWeb(ft.locator('h1, h2, h3').first()).toContainText('Gantt Chart Demo', { timeoutMs: 60_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"]').first()).toBeVisible({ timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

const READ_SCROLL_JS = `
  (function () {
    var base = document.querySelector('${TIMELINE}');
    var el = base ? base.parentElement : null;
    return el ? el.scrollLeft : 0;
  })()
`;

async function readScrollLeft(ft: FtGlobal): Promise<number> {
  return (await ft.evaluate(READ_SCROLL_JS)) as number;
}

// Sets the scroll position and polls until two consecutive reads agree (the
// mount centering scrolls with `scroll-behavior: smooth`; a single read
// mid-animation produces false drift). Returns the settled baseline value.
async function scrollTimelineSettled(ft: FtGlobal, value: number): Promise<number> {
  await ft.evaluate(`(function () {
    var base = document.querySelector('${TIMELINE}');
    var el = base ? base.parentElement : null;
    if (el) el.scrollLeft = ${value};
  })()`);
  const deadline = Date.now() + 10_000;
  let previous = -1;
  for (;;) {
    const current = await readScrollLeft(ft);
    if (current === previous && previous > -1) return previous;
    previous = current;
    if (Date.now() >= deadline) {
      throw new Error(`scroll-preservation: scroll position never settled (last ${current})`);
    }
    await new Promise((r) => setTimeout(r, 50));
  }
}

// nth-bar composition gap: read the nth bar's task id page-level, then
// re-address it with an attribute selector.
async function nthBarTaskId(ft: FtGlobal, index: number): Promise<string> {
  const taskId = (await ft.evaluate(
    `(function () {
      var el = document.querySelectorAll('[data-slot="gantt-bar"]')[${index}];
      if (!el) throw new Error('scroll-preservation: bar index ${index} not found');
      return el.getAttribute('data-task-id');
    })()`,
  )) as string;
  if (!taskId) throw new Error('scroll-preservation: bar must carry a data-task-id');
  return taskId;
}

async function pollUntil(read: () => Promise<boolean>, label: string, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await read()) return;
    if (Date.now() >= deadline) throw new Error(`${label}: condition not met within ${timeoutMs}ms`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

export default async function ganttScrollPreservation(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: V1 red gesture — resize-left on the 4th bar with the timeline
  // scrolled. Pre-fix this deterministically decayed 900 → 476 → 0.
  await openGantt(ft);
  const baseline = await scrollTimelineSettled(ft, 900);

  const resizeTaskId = await nthBarTaskId(ft, 3);
  const bar = ft.locator(`[data-slot="gantt-bar"][data-task-id="${resizeTaskId}"]`).first();
  const box = await bar.boundingBox();
  if (!box) throw new Error('scroll-preservation: cannot locate resize target bar');

  // grab at x+3 — inside the 6px resize-left threshold (gantt-bars.tsx)
  const grabY = box.y + box.height / 2;
  await ft.mouse.move(box.x + 3, grabY);
  await ft.mouse.down();
  // driver mouse.move has no {steps} — 2 fine-grained moves per 12px leg
  for (let i = 1; i <= 5; i++) {
    const targetX = box.x + 3 + i * 12;
    await ft.mouse.move(box.x + 3 + (targetX - box.x - 3) / 2, grabY);
    await ft.mouse.move(targetX, grabY);
  }
  await ft.mouse.up();

  // resize actually took effect (precondition: the gesture went through the
  // resize path, not move) — the bar's rendered left edge must grow past the
  // pre-drag viewport x.
  await pollUntil(async () => {
    const left = (await ft.evaluate(`(function () {
      var el = document.querySelector('[data-slot="gantt-bar"][data-task-id="${resizeTaskId}"]');
      return el ? parseFloat(el.style.left) : NaN;
    })()`)) as number;
    return left > box.x;
  }, 'resize-left commit must grow the bar left edge');

  // V1: the timeline scroll position must survive the commit (±10px, read
  // with the same ±20 tolerance band the old assertion used).
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 });
  const scrollAfter = await readScrollLeft(ft);
  if (Math.abs(scrollAfter - baseline) > 20) {
    throw new Error(`scroll-preservation: scroll not preserved across resize commit, got ${scrollAfter} (baseline ${baseline}; a decay to ~0 = the seed-6 defect)`);
  }
  await expectNoPageErrors(ft, 'gantt-scroll-preservation:resize');

  // Case 2: general gesture — whole-bar move keeps the scroll too.
  await openGantt(ft);
  const baseline2 = await scrollTimelineSettled(ft, 900);

  const moveTaskId = await nthBarTaskId(ft, 1);
  const bar2 = ft.locator(`[data-slot="gantt-bar"][data-task-id="${moveTaskId}"]`).first();
  const box2 = await bar2.boundingBox();
  if (!box2) throw new Error('scroll-preservation: cannot locate move target bar');

  const centerY = box2.y + box2.height / 2;
  const centerX = box2.x + box2.width / 2;
  await ft.mouse.move(centerX, centerY);
  await ft.mouse.down();
  for (let i = 1; i <= 8; i++) {
    const targetX = centerX + i * 15;
    await ft.mouse.move(centerX + (targetX - centerX) / 2, centerY);
    await ft.mouse.move(targetX, centerY);
  }
  await ft.mouse.up();

  await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 });
  const scrollAfter2 = await readScrollLeft(ft);
  if (Math.abs(scrollAfter2 - baseline2) > 20) {
    throw new Error(`scroll-preservation: scroll not preserved across move commit, got ${scrollAfter2} (baseline ${baseline2})`);
  }
  await expectNoPageErrors(ft, 'gantt-scroll-preservation:move');

  return { cases: 2 };
}
