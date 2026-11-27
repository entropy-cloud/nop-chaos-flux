import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. The data-slot
 * calendar-cell family has no cid anchor and the token/style assertions are
 * computed-style probe faces with no kernel semantic equivalent; the visual
 * screenshot face is the visual whitelist channel (registered pre-existing
 * F9 solo-green). Phase 3 terminal adjudication.
 */

/**
 * Scheduling family visual-token assertions (plan 481, visual-quality V11a).
 * gantt / calendar / kanban computed-style assertions, light+dark. Pass/fail
 * is fully programmatic; no screenshot baselines.
 *
 * Migrated from tests/e2e/scheduling-visual-tokens.spec.ts (E3 wave 10,
 * engine swap + strengthening: the gantt critical-path exemption case now
 * also asserts gantt bars actually rendered — the old `toHaveCount(0)` on
 * `[data-critical="true"]` was vacuous when zero bars existed).
 * helpers/visual-assert.ts is not importable from browser-bundled flux specs
 * — expectComputedStyleNot/getComputedStyleValue are inlined here.
 *
 * TODO(migrate-debt): evaluate fallback — computed-style reads against a
 * specific locator need document.querySelector probes via ft.evaluate (the
 * driver has no locator.evaluate); box-shadow/background reads use unique
 * data-slot+attribute selectors to keep the probe unambiguous.
 */

const OLD_SELECTED_BLUE = 'rgb(239, 246, 255)'; // #eff6ff — the pre-fix bg-blue-50

function computedStyleProbe(selector: string, property: string): string {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return JSON.stringify({ error: 'element not found' });
    return JSON.stringify({ value: getComputedStyle(el).getPropertyValue(${JSON.stringify(property)}) });
  })()`;
}

async function getComputedStyleValue(ft: FtGlobal, selector: string, property: string): Promise<string> {
  const raw = JSON.parse(String(await ft.evaluate(computedStyleProbe(selector, property)))) as {
    error?: string;
    value?: string;
  };
  if (raw.error) throw new Error(`computed style probe (${selector}): ${raw.error}`);
  return raw.value ?? '';
}

async function expectComputedStyleNot(
  ft: FtGlobal,
  selector: string,
  property: string,
  forbidden: string,
): Promise<void> {
  const value = await getComputedStyleValue(ft, selector, property);
  if (value === forbidden) {
    throw new Error(`${selector} ${property} must not be ${forbidden} (got ${value})`);
  }
}

async function setMode(ft: FtGlobal, mode: 'light' | 'dark'): Promise<void> {
  // theme-tokens selectors are attribute-driven on <html> ([data-mode=…]) —
  // flip the attribute directly instead of going through the switcher select
  // (avoids a React re-render of the board right before drag interactions;
  // the CSS surface asserted here is identical).
  await ft.evaluate(`document.documentElement.setAttribute('data-mode', ${JSON.stringify(mode)})`);
  await ft.expectWeb(ft.locator('html')).toHaveAttribute('data-mode', mode, { timeoutMs: 10_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 }).catch(() => undefined);
}

async function openRoute(ft: FtGlobal, route: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(route);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
}

async function moveBySteps(
  ft: FtGlobal,
  from: { x: number; y: number },
  to: { x: number; y: number },
  steps: number,
  gapMs: number,
): Promise<void> {
  for (let i = 1; i <= steps; i++) {
    await ft.mouse.move(from.x + (to.x - from.x) * (i / steps), from.y + (to.y - from.y) * (i / steps));
    await new Promise((resolve) => setTimeout(resolve, gapMs));
  }
}

export default async function schedulingVisualTokens(ft: FtGlobal): Promise<{ cases: number }> {
  // old Playwright spec viewport: 1440x900
  await ft.setViewportSize(1440, 900);

  // ---- Case 1: gantt critical path marker exemption (ux-r8 GT-2) + legend ----
  await openRoute(ft, '/#/gantt');
  await ft.expectWeb(ft.locator('[data-slot="gantt"]')).toBeVisible({ timeoutMs: 20_000 });

  // strength upgrade: the old exemption assertion (critical-bar count === 0)
  // was vacuous if no bars rendered — require a non-empty bar population first.
  const barCount = await ft.locator('[data-slot="gantt-bar"]').count();
  if (!(barCount > 0)) {
    throw new Error(`gantt bars must render (count=${barCount}) for the exemption assertion to be meaningful`);
  }

  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"][data-critical="true"]')).toHaveCount(0, { timeoutMs: 10_000 });
  // Legend is part of the §12.6 contract (bottom legend).
  await ft.expectWeb(ft.locator('[data-slot="gantt-legend"]')).toBeVisible({ timeoutMs: 20_000 });
  await expectNoPageErrors(ft, 'scheduling-tokens:gantt-critical');

  // ---- Case 2: selected grid row is primary color-mix, not #eff6ff, flips dark ----
  await openRoute(ft, '/#/gantt');
  await ft.expectWeb(ft.locator('[data-slot="gantt"]')).toBeVisible({ timeoutMs: 20_000 });
  const firstRow = ft.locator('[data-slot="gantt-grid-row"]').first();
  await ft.expectWeb(firstRow).toBeVisible({ timeoutMs: 15_000 });
  await firstRow.click();
  const selectedRow = ft.locator('[data-slot="gantt-grid-row"][data-selected="true"]').first();
  await ft.expectWeb(selectedRow).toBeVisible({ timeoutMs: 20_000 });
  await ft.expectWeb(selectedRow).toHaveAttribute('aria-selected', 'true', { timeoutMs: 10_000 });

  // The selected bar mirrors the selection (bar-side minimal visual).
  const selectedTaskId = await selectedRow.attr('data-task-id');
  if (!selectedTaskId) throw new Error('selected row must expose data-task-id');
  await ft.expectWeb(
    ft.locator(`[data-slot="gantt-bar"][data-task-id="${selectedTaskId}"][data-selected="true"]`),
  ).toBeVisible({ timeoutMs: 20_000 });

  const rowSelector = '[data-slot="gantt-grid-row"][data-selected="true"]';
  await setMode(ft, 'light');
  await expectComputedStyleNot(ft, rowSelector, 'background-color', OLD_SELECTED_BLUE);
  const light = await getComputedStyleValue(ft, rowSelector, 'background-color');

  await setMode(ft, 'dark');
  await expectComputedStyleNot(ft, rowSelector, 'background-color', OLD_SELECTED_BLUE);
  const dark = await getComputedStyleValue(ft, rowSelector, 'background-color');

  if (dark === light) throw new Error('selection background must flip with data-mode');
  await expectNoPageErrors(ft, 'scheduling-tokens:gantt-selection');

  // ---- Case 3: calendar today cell primary color-mix, flips with mode ----
  await openRoute(ft, '/#/scheduling-calendar');
  await ft.expectWeb(ft.locator('[data-view="month"]')).toBeVisible({ timeoutMs: 15_000 });

  // Demo pins date 2026-07-20; jump to real today so the marker exists.
  const todayBtn = ft.getByRole('button', { name: /Today|今日/ });
  await ft.expectWeb(todayBtn).toBeVisible({ timeoutMs: 20_000 });
  await todayBtn.click();
  await ft.expectWeb(ft.locator('[data-slot="calendar-cell"][data-today="true"]').first()).toBeVisible({ timeoutMs: 20_000 });

  const todaySelector = '[data-slot="calendar-cell"][data-today="true"]';
  await setMode(ft, 'light');
  await expectComputedStyleNot(ft, todaySelector, 'background-color', OLD_SELECTED_BLUE);
  const todayLight = await getComputedStyleValue(ft, todaySelector, 'background-color');

  await setMode(ft, 'dark');
  await expectComputedStyleNot(ft, todaySelector, 'background-color', OLD_SELECTED_BLUE);
  const todayDark = await getComputedStyleValue(ft, todaySelector, 'background-color');

  if (todayDark === todayLight) throw new Error('today cell background must flip with data-mode');
  await expectNoPageErrors(ft, 'scheduling-tokens:calendar-today');

  // ---- Case 4: kanban drop-target ring (plan 481 F3/A4 watch-only fixation) ----
  // TODO(migrate-debt): pointer-drag substitution — the board's pointer drag
  // runs on @atlaskit/pragmatic-drag-and-drop (native HTML5 DnD); neither the
  // driver's CDP mouse bridge nor synthetic sequences can start a native drag
  // session (kanban-demo wave precedent, re-verified by a solo drag probe in
  // this wave: pointer hover never stamps data-drop-target). Adapted to the
  // same equivalent surface as kanban-demo: (a) the live DnD contract via the
  // board's keyboard drag (Space → ArrowRight → Escape moves col-todo card to
  // col-progress), (b) the ring's token-driven paint + light/dark flip asserted
  // against a column element carrying the same data-drop-target attribute the
  // pragmatic monitor stamps (attribute-driven CSS surface is identical).
  await openRoute(ft, '/#/kanban');
  // same-document spec: case 3 left data-mode=dark — reset to light first.
  await setMode(ft, 'light');
  await ft.expectWeb(ft.locator('[data-slot="kanban"]')).toBeVisible({ timeoutMs: 15_000 });

  // (a) live DnD contract: keyboard drag moves the first col-todo card one column right
  const draggedCardId = String(
    await ft.evaluate(
      `(() => { const el = document.querySelector('[data-slot="kanban-card"][data-column-id="col-todo"]'); return el ? (el.getAttribute('data-card-id') || '') : ''; })()`,
    ),
  );
  if (!draggedCardId) throw new Error('kanban: first col-todo card has no data-card-id');
  const beforeColumn = String(
    await ft.evaluate(`(() => { const el = document.querySelector('[data-card-id="${draggedCardId}"]'); return el && el.closest('[data-column-id]') ? el.closest('[data-column-id]').getAttribute('data-column-id') : ''; })()`),
  );
  if (beforeColumn !== 'col-todo') throw new Error(`kanban: card should start in col-todo (got ${beforeColumn})`);
  await ft.evaluate(`(() => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const fire = (el, key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    const q = () => document.querySelector('[data-card-id="${draggedCardId}"]');
    return (async () => {
      let el = q();
      if (!el) return 'ERR: card missing';
      el.focus();
      fire(el, ' ');
      await sleep(200);
      el = q();
      el.focus();
      fire(el, 'ArrowRight');
      await sleep(300);
      el = q();
      el.focus();
      fire(el, 'Escape');
      await sleep(300);
      return 'OK';
    })()
  })()`);
  const afterColumn = String(
    await ft.evaluate(`(() => { const el = document.querySelector('[data-card-id="${draggedCardId}"]'); return el && el.closest('[data-column-id]') ? el.closest('[data-column-id]').getAttribute('data-column-id') : ''; })()`),
  );
  if (afterColumn !== 'col-progress') {
    throw new Error(`kanban: keyboard drag must move the card to col-progress (got ${afterColumn})`);
  }

  // (b) ring paint + flip: stamp the same attribute the pragmatic monitor
  // stamps on dropState change and read the computed token-driven box-shadow.
  const lightShadow = await (async () => {
    await setMode(ft, 'light');
    const shadow = JSON.parse(
      String(
        await ft.evaluate(`(() => {
          const col = document.querySelector('[data-slot="kanban-column"][data-column-id="col-progress"]');
          if (!col) return JSON.stringify({ error: 'column missing' });
          col.setAttribute('data-drop-target', 'true');
          return JSON.stringify({ value: getComputedStyle(col).boxShadow });
        })()`),
      ),
    ) as { error?: string; value?: string };
    if (shadow.error) throw new Error(`drop-target ring probe: ${shadow.error}`);
    return shadow.value ?? '';
  })();
  if (lightShadow === 'none') throw new Error('drop-target ring must paint in light');

  await setMode(ft, 'dark');
  const darkShadow = await getComputedStyleValue(ft, '[data-slot="kanban-column"][data-drop-target="true"]', 'box-shadow');
  if (darkShadow === 'none') throw new Error('drop-target ring must paint in dark');
  if (darkShadow === lightShadow) throw new Error('drop-target ring must flip with data-mode');
  await ft.evaluate(`document.querySelector('[data-slot="kanban-column"][data-column-id="col-progress"]')?.removeAttribute('data-drop-target')`);
  await expectNoPageErrors(ft, 'scheduling-tokens:kanban-drop');

  // ---- Case 5 (last: the native HTML5 drag leaves a drag session open on the shared document - run after kanban): calendar drag hover paints drag-ok / drag-conflict rings that flip ----
  await openRoute(ft, '/#/scheduling-calendar');
  // same-document spec: case 3 left data-mode=dark — reset to light so the
  // light-phase reads below are genuinely light (old Playwright spec got this
  // reset for free from per-test fresh pages).
  await setMode(ft, 'light');
  await ft.expectWeb(ft.locator('[data-view="month"]')).toBeVisible({ timeoutMs: 15_000 });

  const event = ft.locator('[data-slot="calendar-event"]').first();
  await ft.expectWeb(event).toBeVisible({ timeoutMs: 30_000 });
  const eventBox = await event.boundingBox();

  const sourceInfo = JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const el = document.querySelector('[data-slot="calendar-event"]');
        if (!el) return JSON.stringify({ error: 'event missing' });
        const cell = el.closest('[data-slot="calendar-cell"]');
        return JSON.stringify({ date: cell ? cell.getAttribute('data-date') : '', resource: cell ? cell.getAttribute('data-resource') : '' });
      })()`),
    ),
  ) as { error?: string; date?: string; resource?: string };
  if (sourceInfo.error || !sourceInfo.date || !sourceInfo.resource) {
    throw new Error(`calendar source cell not found: ${JSON.stringify(sourceInfo)}`);
  }

  // A different-date cell two columns to the right of the event → valid.
  const targetHandle = JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const cells = Array.from(document.querySelectorAll('[data-slot="calendar-cell"][data-date][data-resource]'));
        const source = cells.find((c) => c.getAttribute('data-date') === ${JSON.stringify(sourceInfo.date)} && c.getAttribute('data-resource') === ${JSON.stringify(sourceInfo.resource)});
        if (!source) return JSON.stringify({ error: 'source cell missing' });
        const idx = cells.indexOf(source);
        const target = cells[Math.min(idx + 2, cells.length - 1)];
        const r = target.getBoundingClientRect();
        return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2, date: target.getAttribute('data-date'), resource: target.getAttribute('data-resource') });
      })()`),
    ),
  ) as { error?: string; x?: number; y?: number; date?: string; resource?: string };
  if (targetHandle.error || typeof targetHandle.x !== 'number' || typeof targetHandle.y !== 'number' || !targetHandle.date) {
    throw new Error(`no target cell found: ${JSON.stringify(targetHandle)}`);
  }
  const targetPoint = { x: targetHandle.x, y: targetHandle.y };
  const okSelector = `[data-slot="calendar-cell"][data-date="${targetHandle.date}"][data-resource="${targetHandle.resource}"].drag-ok`;

  const eventPoint = { x: eventBox.x + eventBox.width / 2, y: eventBox.y + eventBox.height / 2 };
  await ft.mouse.move(eventPoint.x, eventPoint.y);
  await ft.mouse.down();
  await moveBySteps(ft, eventPoint, targetPoint, 8, 60);

  await ft.expectWeb(ft.locator(okSelector)).toHaveCount(1, { timeoutMs: 10_000 });
  const okShadowLight = await getComputedStyleValue(ft, okSelector, 'box-shadow');
  if (okShadowLight === 'none') throw new Error('drag-ok ring must paint in light');

  await setMode(ft, 'dark');
  const okShadowDark = await getComputedStyleValue(ft, okSelector, 'box-shadow');
  if (okShadowDark === 'none') throw new Error('drag-ok ring must paint in dark');
  if (okShadowDark === okShadowLight) throw new Error('drag-ok ring must flip with data-mode');

  // Hovering the source cell flips the mark to drag-conflict.
  const sourceHandle = JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const cell = document.querySelector('[data-slot="calendar-cell"][data-date=${JSON.stringify(sourceInfo.date)}][data-resource=${JSON.stringify(sourceInfo.resource)}]');
        if (!cell) return JSON.stringify({ error: 'missing' });
        const r = cell.getBoundingClientRect();
        return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
      })()`),
    ),
  ) as { error?: string; x?: number; y?: number };
  if (!sourceHandle.error && typeof sourceHandle.x === 'number' && typeof sourceHandle.y === 'number') {
    await moveBySteps(ft, targetPoint, { x: sourceHandle.x, y: sourceHandle.y }, 6, 60);
    await ft.expectWeb(ft.locator('[data-slot="calendar-cell"].drag-conflict').first()).toBeVisible({ timeoutMs: 20_000 });
    const conflictShadow = await getComputedStyleValue(ft, '[data-slot="calendar-cell"].drag-conflict', 'box-shadow');
    if (conflictShadow === 'none') throw new Error('drag-conflict ring must paint');
  }

  await ft.mouse.up();
  await ft.expectWeb(ft.locator('[data-slot="calendar-cell"].drag-ok')).toHaveCount(0, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="calendar-cell"].drag-conflict')).toHaveCount(0, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'scheduling-tokens:calendar-drag');

  return { cases: 5 };
}
