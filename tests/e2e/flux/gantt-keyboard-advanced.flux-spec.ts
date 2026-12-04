import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Gantt — keyboard: tree folding, delete, undo/redo, bar Space.
 *
 * Run with an extended runner budget: `--timeout 300000` (6 remounting cases;
 * the flux runner defaults to 30s per spec).
 *
 * Migrated from tests/e2e/gantt-keyboard-advanced.spec.ts (E3 Wave 8, engine
 * swap). expect.poll loops became inline poll helpers; locator.focus() has no
 * driver equivalent (TODO(migrate-debt)) so focus is set via ft.evaluate on
 * the element matching the locator. Key press semantics preserved: the driver
 * keyboard.press is single-insert (no double-insert compensation needed here).
 */

const ROW = '[data-slot="gantt-grid-row"]';

async function openGantt(ft: FtGlobal): Promise<void> {
  // goto to the same hash url is a no-op — bounce through '/#/' gated on the
  // gantt heading disappearing so the route remounts per case
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"]').first()).not.toBeVisible({ timeoutMs: 15_000 });
  await ft.goto('/#/gantt');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 20_000 });
  await ft.expectWeb(ft.locator('h1, h2, h3').first()).toContainText('Gantt Chart Demo', { timeoutMs: 60_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"]').first()).toBeVisible({ timeoutMs: 30_000 });
}

async function focusSelector(ft: FtGlobal, selector: string): Promise<void> {
  // TODO(migrate-debt): driver has no locator.focus() — page-level focus call
  await ft.evaluate(`(function () {
    var el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error('focus target not found: ' + ${JSON.stringify(selector)});
    el.focus();
  })()`);
}

async function pollEquals(poll: () => Promise<number>, expected: number, label: string, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = NaN;
  for (;;) {
    last = await poll();
    if (last === expected) return;
    if (Date.now() >= deadline) {
      throw new Error(`${label}: expected ${expected}, last actual ${last}`);
    }
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function selectTask(ft: FtGlobal, taskId: string): Promise<void> {
  await focusSelector(ft, '[role="grid"]');
  await ft.keyboard.press('ArrowDown');
  for (let i = 0; i < 20; i++) {
    const active = (await ft.evaluate(
      `document.activeElement ? (document.activeElement.getAttribute('data-task-id') ?? null) : null`,
    )) as string | null;
    if (active === taskId) return;
    await ft.keyboard.press('ArrowDown');
  }
  throw new Error(`task ${taskId} not reachable via ArrowDown`);
}

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are data-slot gantt-bar/grid handles and keyboard nav is real input (data-slot gantt family, Wave 6 precedent). Phase 3 terminal adjudication.
 */

export default async function ganttKeyboardAdvanced(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  const rowCount = () => ft.locator(ROW).count();

  // Case 1: ArrowLeft collapses the selected parent, ArrowRight expands it
  await openGantt(ft);
  await ft.expectWeb(ft.locator(ROW)).toHaveCount(14, { timeoutMs: 15_000 });

  await selectTask(ft, '1');
  // strength upgrade: the parent row must report expanded BEFORE folding
  await ft
    .expectWeb(ft.locator(`${ROW}[data-task-id="1"] button[aria-expanded]`))
    .toHaveAttribute('aria-expanded', 'true', { timeoutMs: 5_000 });

  await ft.keyboard.press('ArrowLeft');
  await pollEquals(rowCount, 6, 'collapse row count');
  await ft
    .expectWeb(ft.locator(`${ROW}[data-task-id="1"] button[aria-expanded]`))
    .toHaveAttribute('aria-expanded', 'false', { timeoutMs: 5_000 });

  await ft.keyboard.press('ArrowRight');
  await pollEquals(rowCount, 14, 'expand row count');
  await expectNoPageErrors(ft, 'gantt-keyboard-advanced:fold');

  // Case 2: Delete removes the selected task and its row
  await openGantt(ft);
  await selectTask(ft, '2');
  await ft.keyboard.press('Delete');
  await ft.expectWeb(ft.locator(`${ROW}[data-task-id="2"]`)).toHaveCount(0, { timeoutMs: 5_000 });
  await pollEquals(rowCount, 13, 'post-delete row count');
  await expectNoPageErrors(ft, 'gantt-keyboard-advanced:delete');

  // Case 3: Ctrl+Z restores a deleted task (undo)
  await openGantt(ft);
  await selectTask(ft, '3');
  await ft.keyboard.press('Delete');
  await ft.expectWeb(ft.locator(`${ROW}[data-task-id="3"]`)).toHaveCount(0, { timeoutMs: 5_000 });

  await ft.keyboard.press('Control+z');
  await ft.expectWeb(ft.locator(`${ROW}[data-task-id="3"]`)).toHaveCount(1, { timeoutMs: 5_000 });
  await pollEquals(rowCount, 14, 'post-undo row count');
  await expectNoPageErrors(ft, 'gantt-keyboard-advanced:undo');

  // Case 4: Ctrl+Shift+Z redoes the deletion after undo
  await openGantt(ft);
  await selectTask(ft, '3');
  await ft.keyboard.press('Delete');
  await ft.expectWeb(ft.locator(`${ROW}[data-task-id="3"]`)).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.keyboard.press('Control+z');
  await ft.expectWeb(ft.locator(`${ROW}[data-task-id="3"]`)).toHaveCount(1, { timeoutMs: 5_000 });

  await ft.keyboard.press('Control+Shift+z');
  await ft.expectWeb(ft.locator(`${ROW}[data-task-id="3"]`)).toHaveCount(0, { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'gantt-keyboard-advanced:redo');

  // Case 5: Space on a focused bar selects the task
  await openGantt(ft);
  const barSel = '[data-slot="gantt-bar"][data-task-id="6"]';
  await focusSelector(ft, barSel);
  await ft.keyboard.press('Space');
  await ft
    .expectWeb(ft.locator(`${ROW}[data-task-id="6"]`))
    .toHaveAttribute('aria-selected', 'true', { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'gantt-keyboard-advanced:bar-space');

  // Case 6: Space on a focused milestone selects the task
  await openGantt(ft);
  const milestoneSel = '[data-bar-type="milestone"]';
  await ft.expectWeb(ft.locator(milestoneSel).first()).toBeVisible({ timeoutMs: 15_000 });
  await focusSelector(ft, milestoneSel);
  const taskId = (await ft.evaluate(
    `document.querySelector('[data-bar-type="milestone"]').getAttribute('data-task-id')`,
  )) as string;
  await ft.keyboard.press('Space');
  await ft
    .expectWeb(ft.locator(`${ROW}[data-task-id="${taskId}"]`))
    .toHaveAttribute('aria-selected', 'true', { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'gantt-keyboard-advanced:milestone-space');

  return { cases: 6 };
}
