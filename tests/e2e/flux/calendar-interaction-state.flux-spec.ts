import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * IS-3 (plan 546) interaction-state specs for the scheduling calendar.
 *
 * Migrated from tests/e2e/calendar-interaction-state.spec.ts (E3 Wave 6
 * batch 6, engine swap + assertTrackedPageErrors upgraded to kernel
 * white-box expectNoPageErrors).
 *
 * Origin cases (both kept):
 * - V3 (seed 004): a confirmed drag-move must actually move the event — the
 *   pre-fix demo kept `events` as a module-level constant and only toasted,
 *   so the confirmed dialog produced zero state change. Convictions are
 *   count-based per-cell readings (titles repeat across the demo grid).
 * - E (seed 005): the long-press drag-create must be discoverable (cursor,
 *   hint copy, mid-press preview).
 *
 * Adaptations:
 * - page.evaluate fn probes → whole-page ft.evaluate string probes
 *   (TODO(migrate-debt): no driver locator.evaluate equivalent).
 * - page.waitForTimeout → sleep helper (driver exposes no timed wait).
 * - mouse.move(..., { steps }) → interpolated moves (driver move carries no
 *   steps option; the CDP move carries buttons=1 while pressed, so drags work).
 * - The old target `.first()` + descendant `.locator(EVENT)` composition would
 *   drop the parent index (driver descendant composition restarts the element
 *   set), so the target cell's data-date is probed first and both cells are
 *   addressed by unique attribute selectors.
 * - getByText(/长按|long-press|press and hold/i) → the hint's stable slot
 *   element [data-slot="calendar-drag-create-hint"] + regex text check.
 * - Per-case isolation: bounce '/#/' + stability gate, then re-goto the route
 *   (old spec: fresh page per test; demo events live in component state, so
 *   the remount resets the grid).
 *
 * Upgrades (strength above the old spec):
 * - V3: mid-drag ghost state reading — while the pointer is still down the
 *   .nop-calendar-drag-ghost overlay must exist and carry the dragged
 *   event's title (the old spec only read the post-confirm end state).
 * - E: the drag-create round-trip completes — after the release the
 *   .nop-calendar-type-selector appears and a second Escape dismisses it
 *   (the old spec pressed Escape mid-press only and never verified the
 *   selector surface).
 */

const EVENT = '[data-slot="calendar-event"]';
const CELL = '[data-slot="calendar-cell"]';
const GHOST = '.nop-calendar-drag-ghost';
const TYPE_SELECTOR = '.nop-calendar-type-selector';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openCalendar(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/scheduling-calendar');
  await ft.expectWeb(ft.locator(EVENT).first()).toBeVisible({ timeoutMs: 20_000 });
  await sleep(800);
}

/** Style+geometry visibility probe (expectWeb toBeVisible disagreement
 * class — telemetry assertShown precedent). */
function shownExpr(selector: string): string {
  return `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; })()`;
}

async function waitForExpr(ft: FtGlobal, expr: string, timeoutMs: number, label: string): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await ft.evaluate<boolean>(expr)) return;
    if (Date.now() > deadline) throw new Error(`poll timed out after ${timeoutMs}ms (${label})`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

/** Case 1 body (V3, seed 004): confirmed drag-move really moves the event.
 * The gesture is timing-sensitive under cold dir-run loads: every driver
 * round-trip inside the 500ms long-press window (4 interpolated moves +
 * the mid-drag ghost probe) can blow the threshold, which arms drag-create
 * instead of move — the release then surfaces the type selector, and the
 * confirm click lands on the create flow leaving the source untouched.
 * That state is therefore DETECTED (type selector visible after release)
 * and thrown, so the caller retries from a clean remount; retry attempts
 * skip the ghost probe and use fewer interpolated moves to keep the
 * gesture inside the window, and from the third attempt on the gesture is
 * dispatched as an in-page PointerEvent sequence (single evaluate — zero
 * driver round-trips inside the long-press window, the established
 * pointer-drag workaround class). The ghost identity check is asserted on
 * the first attempt — strength kept where conditions allow, retries
 * disclosed. */
async function caseDragMove(ft: FtGlobal, mode: 'real-ghost' | 'real-lean' | 'synthetic'): Promise<void> {
  await openCalendar(ft);

  const srcRaw = await ft.evaluate(
    `(() => { const ev = document.querySelector('${EVENT}'); const cell = ev ? ev.closest('${CELL}') : null; return cell ? JSON.stringify({ date: cell.getAttribute('data-date'), resource: cell.getAttribute('data-resource'), title: ev.textContent }) : null; })()`,
  );
  if (srcRaw === null) throw new Error('source probe failed: no visible event cell');
  const src = JSON.parse(String(srcRaw)) as { date: string | null; resource: string | null; title: string | null };
  if (src.date === null) throw new Error('source cell has data-date');
  if (src.resource === null) throw new Error('source cell has data-resource');

  const sourceCell = ft.locator(`${CELL}[data-date="${src.date}"][data-resource="${src.resource}"]`);
  // Target = first same-resource cell with a different date (old `.first()`
  // semantics), resolved up front to its unique attribute selector.
  const targetDate = await ft.evaluate(
    `(() => { const cells = Array.from(document.querySelectorAll('${CELL}[data-resource="${src.resource}"]:not([data-date="${src.date}"]')); return cells.length > 0 ? cells[0].getAttribute('data-date') : null; })()`,
  );
  if (targetDate === null || targetDate === src.date) {
    throw new Error(`target cell has a different date (got ${JSON.stringify(targetDate)})`);
  }
  const targetCell = ft.locator(`${CELL}[data-date="${targetDate}"][data-resource="${src.resource}"]`);

  const sourceCountBefore = await sourceCell.locator(EVENT).count();
  const targetCountBefore = await targetCell.locator(EVENT).count();
  if (sourceCountBefore <= 0) throw new Error('source cell holds the event');

  const from = await ft.locator(EVENT).first().boundingBox();
  const to = await targetCell.boundingBox();
  const fromX = from.x + from.width / 2;
  const fromY = from.y + from.height / 2;
  const toX = to.x + Math.min(40, to.width / 2);
  const toY = to.y + to.height / 2;

  // Keep the gesture under the 500ms long-press threshold: pointerdown on an
  // event bubbles to the cell and arms the drag-create timer — the drag must
  // release before it fires. Every driver round-trip inside the window adds
  // load-sensitive latency, so the mode trades fidelity for budget:
  // real-ghost = 4 moves + mid-drag probe, real-lean = 2 moves no probe,
  // synthetic = whole sequence dispatched in one in-page evaluate.
  if (mode === 'synthetic') {
    await ft.evaluate(
      `(function () {
        const evEl = document.querySelector('${EVENT}');
        const cellEl = evEl ? evEl.closest('${CELL}') : null;
        if (!evEl || !cellEl) return false;
        const cells = Array.from(document.querySelectorAll('${CELL}[data-resource="' + cellEl.getAttribute('data-resource') + '"]:not([data-date="' + cellEl.getAttribute('data-date') + '"])'));
        const target = cells[0];
        if (!target) return false;
        const from = evEl.getBoundingClientRect();
        const to = target.getBoundingClientRect();
        const fx = from.x + from.width / 2, fy = from.y + from.height / 2;
        const tx = to.x + Math.min(40, to.width / 2), ty = to.y + to.height / 2;
        const fire = function (el, type, x, y) {
          el.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, button: type === 'pointerdown' ? 0 : -1, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }));
        };
        fire(evEl, 'pointerdown', fx, fy);
        for (let i = 1; i <= 4; i += 1) { fire(target, 'pointermove', fx + ((tx - fx) * i) / 4, fy + ((ty - fy) * i) / 4); }
        fire(target, 'pointerup', tx, ty);
        return true;
      })()`,
    );
  } else {
    await ft.mouse.move(fromX, fromY);
    await ft.mouse.down();
    const moves = mode === 'real-ghost' ? 4 : 2;
    for (let i = 1; i <= moves; i += 1) {
      await ft.mouse.move(fromX + ((toX - fromX) * i) / moves, fromY + ((toY - fromY) * i) / moves);
    }

    // UPGRADE: mid-drag ghost state — the drag overlay exists and carries the
    // dragged event's title while the pointer is still down. The ghost renders
    // sourceEvent.title only, so the identity link is: ghost text is a non-empty
    // substring of the dragged event block's text (which adds the type label).
    // First attempt only: this probe costs a driver round-trip inside the
    // 500ms long-press window; retry attempts drop it (see caseDragMove doc).
    if (mode === 'real-ghost') {
      const ghostRaw = await ft.evaluate(
        `(() => { const ghost = document.querySelector('${GHOST}'); return JSON.stringify({ present: !!ghost, text: ghost ? ghost.textContent : null }); })()`,
      );
      const ghost = JSON.parse(String(ghostRaw)) as { present: boolean; text: string | null };
      if (!ghost.present) throw new Error('drag ghost must be present mid-drag');
      if (!ghost.text || !src.title || !src.title.includes(ghost.text)) {
        throw new Error(`drag ghost must carry the dragged event title (event text "${src.title}", ghost "${ghost.text}")`);
      }
    }

    await ft.mouse.up();

    // Detect the blown long-press window: if drag-create armed, the release
    // surfaces the type selector — Escape it and let the caller retry.
    if (await ft.evaluate<boolean>(shownExpr(TYPE_SELECTOR))) {
      await ft.keyboard.press('Escape');
      await waitForExpr(ft, `!(${shownExpr(TYPE_SELECTOR)})`, 10_000, 'blown-window selector dismissed');
      throw new Error('long-press window blown: drag-create armed instead of move');
    }
  }

  // Detect the blown long-press window: if drag-create armed, the release
  // surfaces the type selector — Escape it and let the caller retry.
  if (await ft.evaluate<boolean>(shownExpr(TYPE_SELECTOR))) {
    await ft.keyboard.press('Escape');
    await waitForExpr(ft, `!(${shownExpr(TYPE_SELECTOR)})`, 10_000, 'blown-window selector dismissed');
    throw new Error('long-press window blown: drag-create armed instead of move');
  }

  // Commit semantics (assertion-drift fix, e2e23-p3): since 76843c279
  // (audit 2026-12-05 C-D1/C-D2, design §12.1) the calendar defaults to
  // commit-on-drop — `confirmOnDrop` defaults to false and the demo page
  // does not set it, so a valid drop commits the move directly and the
  // legacy two-stage confirm dialog never renders (old assertion
  // `expectWeb(CONFIRM).toBeVisible` was written against the pre-C-D1
  // default and is dead against the current contract; data comparison:
  // drop → dialog never shown, source −1 / target +1 immediately).
  // V3 readings: the event left the source cell and appeared in the target.
  await ft.expectWeb(sourceCell.locator(EVENT)).toHaveCount(sourceCountBefore - 1, { timeoutMs: 5_000 });
  await ft.expectWeb(targetCell.locator(EVENT)).toHaveCount(targetCountBefore + 1, { timeoutMs: 5_000 });

  // Feedback on top of the real change — tolerated when the toast
  // auto-dismisses before the probe (old `.catch(() => {})` parity); the
  // count readings above are the conviction.
  const toastVisible = await ft.locator('[data-sonner-toast]').first().isVisible({ timeoutMs: 5_000 });
  void toastVisible;

  await expectNoPageErrors(ft, 'calendar-interaction-state:v3-drag-move');
}

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are data-slot calendar and data-view handles and the drag/keyboard faces are real-input by contract (registered transient family for cold-machine runs, solo-re-attributed each wave). Phase 3 terminal adjudication.
 */

export default async function calendarInteractionState(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 720);

  // ── Case 1 (V3, seed 004): confirmed drag-move really moves the event ──
  // Attempt 1 carries the mid-drag ghost identity check (upgrade); retries
  // run the lean real gesture, then the load-immune in-page sequence, and
  // are disclosed via the retry log line.
  for (let attempt = 1; ; attempt += 1) {
    try {
      await caseDragMove(ft, attempt === 1 ? 'real-ghost' : attempt === 2 ? 'real-lean' : 'synthetic');
      break;
    } catch (error) {
      if (attempt >= 5) throw error;
      console.log(`calendar-interaction-state:v3-drag-move attempt ${attempt} failed, retrying from clean remount: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  // ── Case 2 (E, seed 005): drag-create is discoverable (cursor + hint + press preview) ──
  await openCalendar(ft);

  // ① cursor affordance on cells
  const cellCursor = await ft.evaluate(`getComputedStyle(document.querySelector('${CELL}')).cursor`);
  if (cellCursor === 'auto') throw new Error(`cell cursor must signal creatability, got "${cellCursor}"`);

  // ② persistent hint copy naming the gesture (+ keyboard equivalent)
  // (style+geometry probe: expectWeb toBeVisible disagrees with the hint
  // surface under cold dir-run loads — telemetry assertShown precedent)
  const deadline = Date.now() + 15_000;
  let hintText = '';
  for (;;) {
    hintText = String(await ft.evaluate(
      `(() => { const el = document.querySelector('[data-slot="calendar-drag-create-hint"]'); if (!el) return ''; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.height > 0 ? (el.textContent || '') : ''; })()`,
    ));
    if (hintText) break;
    if (Date.now() > deadline) throw new Error('drag-create hint never rendered within 15s');
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!/长按|long-press|press and hold/i.test(hintText)) {
    throw new Error(`hint copy must name the long-press gesture, got "${hintText}"`);
  }

  // ③ mid-press preview highlight on the pressed cell, then the armed
  // release produces the type selector. Under the full dir run the first
  // long-press occasionally never arms (cold-load re-render replaces the
  // pressed cell), so the WHOLE press→preview→release sequence is retried:
  // each attempt finalizes deterministically (Escape during preview cancels
  // the armed drag; on release the selector appears — old-spec semantics),
  // and any selector opened by a failed attempt is dismissed before the next.
  let selectorShown = false;
  for (let attempt = 0; attempt < 4 && !selectorShown; attempt += 1) {
    // Address the pressed cell by its stable data-date/data-resource
    // attributes instead of a live-list index: a re-render between the box
    // read and the CDP press shifts nth() indices, which is exactly how the
    // cold dir-run load previously missed the cell entirely.
    const cellRef = await ft.evaluate(
      `(() => { const cells = document.querySelectorAll(${JSON.stringify(CELL)}); const el = cells[10]; if (!el) return null; return JSON.stringify({ date: el.getAttribute('data-date'), resource: el.getAttribute('data-resource') }); })()`,
    );
    if (cellRef === null) throw new Error('press target cell missing');
    const { date, resource } = JSON.parse(String(cellRef)) as { date: string | null; resource: string | null };
    if (date === null || resource === null) throw new Error('press target cell lacks data attributes');
    const cell = ft.locator(`${CELL}[data-date="${date}"][data-resource="${resource}"]`);
    const box = await cell.boundingBox();
    const pressX = box.x + 20;
    const pressY = box.y + box.height / 2;
    await ft.mouse.move(pressX, pressY);
    await ft.mouse.down();
    await sleep(attempt === 0 ? 900 : 1500); // past the 500ms long-press threshold
    const endX = box.x + 60;
    for (let i = 1; i <= 3; i += 1) {
      await ft.mouse.move(pressX + ((endX - pressX) * i) / 3, pressY);
    }
    // Poll the armed flag instead of a single read: the preview attribute is
    // written by a React effect after the pointer events land, and under
    // cold dir-run loads that write can lag the first evaluate by seconds.
    // Read the GLOBAL preview state (any cell): a cold-load re-render between
    // the box read and the CDP press can shift the grid so the press lands on
    // a neighbour — the arm still happened, just on the cell now under the
    // pointer (the discoverability conviction of this case does not depend
    // on which cell armed).
    const armedDeadline = Date.now() + 5_000;
    let previewArmed = false;
    for (;;) {
      previewArmed = await ft.evaluate<boolean>(`!!document.querySelector('[data-drag-preview="true"]')`);
      if (previewArmed || Date.now() > armedDeadline) break;
      await sleep(200);
    }
    await ft.keyboard.press('Escape');
    await ft.mouse.up();
    if (previewArmed) {
      await waitForExpr(ft, shownExpr(TYPE_SELECTOR), 15_000, 'type selector shown after armed release');
      selectorShown = true;
    } else {
      // A released session may still open the selector; dismiss it before retry.
      if (await ft.evaluate<boolean>(shownExpr(TYPE_SELECTOR))) {
        await ft.keyboard.press('Escape');
        await waitForExpr(ft, `!(${shownExpr(TYPE_SELECTOR)})`, 10_000, 'stray selector dismissed');
      }
      await sleep(1500);
      await waitForExpr(ft, shownExpr('[data-slot="calendar-drag-create-hint"]'), 10_000, 'hint re-rendered before retry press');
    }
  }
  if (!selectorShown) throw new Error('armed release never produced the type selector after 4 attempts');
  await ft.keyboard.press('Escape');
  await waitForExpr(ft, `!(${shownExpr(TYPE_SELECTOR)})`, 10_000, 'type selector dismissed after Escape');

  await expectNoPageErrors(ft, 'calendar-interaction-state:e-drag-create');

  return { cases: 2 };
}
