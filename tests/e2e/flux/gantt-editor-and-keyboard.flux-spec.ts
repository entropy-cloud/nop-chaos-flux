import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. The data-slot gantt family
 * and data-bar-type milestone handles have no cid anchor (Wave 6 gantt-family
 * adjudication); the aria-label button gates are a11y semantic faces; the
 * keyboard interactions are the real-input channel; the evaluate sites are
 * geometry probe faces. Phase 3 terminal adjudication.
 */

/**
 * Gantt — editor dialog open/save/cancel, keyboard nav, scale/weekend/NaN
 * render checks, tree collapse.
 *
 * Migrated from tests/e2e/gantt-editor-and-keyboard.spec.ts (E3 Wave 8,
 * engine swap). Run with an extended runner budget: `--timeout 300000`
 * (12 remounting cases; the flux runner defaults to 30s per spec).
 *
 * Adaptations (Wave 1–8 playbook):
 * - Fresh-page isolation → '/#/' bounce + gantt-bar-unmounted gate + route
 *   re-goto per case (same resetRoute pattern as the gantt-editor-fields
 *   sibling; ft.reload() destroys the CDP context mid-spec).
 * - dispatchEvent('dblclick') → locator.dblclick() (trusted CDP double click).
 * - locator.focus() has no driver equivalent (TODO(migrate-debt)) — focus is
 *   set via ft.evaluate on the selector.
 * - locator.evaluate DOM probes → whole-page ft.evaluate string probes
 *   (TODO(migrate-debt): no driver locator.evaluate equivalent).
 * - expect.poll → inline poll helpers.
 * - Raw non-locator expect() → if/throw guards with ft.evaluate/count reads.
 * - bar.locator('.nop-gantt-bar-text').textContent() → bar.text() on the
 *   composed selector (driver locator composition).
 *
 * Strength upgrades:
 * - editor-save: the edited bar text is asserted EXACTLY equal to the new
 *   name on the specific bar (the old spec only checked `.some(includes)`).
 * - editor-fields: the dialog title is asserted (编辑任务) alongside the
 *   input-count contract.
 */

const ROUTE = '/#/gantt';
const HEADING = 'Gantt Chart Demo';

async function resetRoute(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"]').first()).not.toBeVisible({ timeoutMs: 15_000 });
}

async function openGantt(ft: FtGlobal): Promise<void> {
  await resetRoute(ft);
  await ft.goto(ROUTE);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 20_000 });
  await ft.expectWeb(ft.locator('h1, h2, h3').first()).toContainText(HEADING, { timeoutMs: 60_000 });
  await ft.expectWeb(ft.locator('[data-slot="gantt-bar"]').first()).toBeVisible({ timeoutMs: 30_000 });
}

async function openEditor(ft: FtGlobal): Promise<ReturnType<FtGlobal['locator']>> {
  await openGantt(ft);
  const bar = ft.locator('[data-slot="gantt-bar"]').first();
  await bar.dblclick();
  const dialog = ft.locator('[role="dialog"]');
  await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
  return dialog;
}

async function focusSelector(ft: FtGlobal, selector: string): Promise<void> {
  // TODO(migrate-debt): driver has no locator.focus() — page-level focus call
  await ft.evaluate(`(function () {
    var el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error('focus target not found: ' + ${JSON.stringify(selector)});
    el.focus();
  })()`);
}

async function pollCountAtLeast(
  count: () => Promise<number>,
  min: number,
  label: string,
  timeoutMs = 5_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await count();
    if (value >= min) return;
    if (Date.now() >= deadline) throw new Error(`${label}: expected >= ${min}, last actual ${value}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function pollCountLessThan(
  count: () => Promise<number>,
  max: number,
  label: string,
  timeoutMs = 5_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await count();
    if (value < max) return;
    if (Date.now() >= deadline) throw new Error(`${label}: expected < ${max}, last actual ${value}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function dismissOverlayAndResetFocus(ft: FtGlobal): Promise<void> {
  // shared-page overlay survival: make sure no dialog layer and no stray focus
  // survives before the next route remount
  await ft.keyboard.press('Escape');
  await ft.evaluate<boolean>(`(document.activeElement instanceof HTMLElement) && document.activeElement.blur(), true`);
}

export default async function ganttEditorAndKeyboard(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: editor dialog opens with correct title ──
  {
    const dialog = await openEditor(ft);
    // strength upgrade: the title contract is pinned, not just dialog presence
    await ft.expectWeb(dialog.locator('[data-slot="dialog-title"]')).toHaveText('编辑任务', { timeoutMs: 5_000 });
    await dismissOverlayAndResetFocus(ft);
    await expectNoPageErrors(ft, 'gantt-editor-and-keyboard:dialog-title');
  }

  // ── Case 2: editor has name, start, end, duration, progress fields ──
  {
    const dialog = await openEditor(ft);
    const inputCount = await dialog.locator('input').count();
    if (inputCount < 4) throw new Error(`editor dialog must expose >= 4 inputs, got ${inputCount}`);
    await dismissOverlayAndResetFocus(ft);
    await expectNoPageErrors(ft, 'gantt-editor-and-keyboard:dialog-fields');
  }

  // ── Case 3: editor save updates task name ──
  {
    const dialog = await openEditor(ft);
    const nameInput = dialog.locator('input').first();
    await nameInput.fill('Edited Name');
    const saveBtn = dialog.locator('[data-slot="dialog-footer"] button').last();
    const saveVisible = await saveBtn.isVisible({ timeoutMs: 1_000 });
    if (saveVisible) {
      await saveBtn.click();
    } else {
      await nameInput.press('Enter');
    }
    await ft.expectWeb(dialog).not.toBeVisible({ timeoutMs: 3_000 });
    // strength upgrade: exact text on the edited bar (old: .some(includes))
    const firstBarText = await ft.locator('[data-slot="gantt-bar"]').first().locator('.nop-gantt-bar-text').text();
    if ((firstBarText ?? '').trim() !== 'Edited Name') {
      throw new Error(`save must update the edited bar text to "Edited Name", got ${JSON.stringify(firstBarText)}`);
    }
    await expectNoPageErrors(ft, 'gantt-editor-and-keyboard:dialog-save');
  }

  // ── Case 4: editor cancel does not change task name ──
  {
    await openGantt(ft);
    const originalText = (await ft.locator('[data-slot="gantt-bar"]').first().locator('.nop-gantt-bar-text').text()) ?? '';
    await ft.locator('[data-slot="gantt-bar"]').first().dblclick();
    const dialog = ft.locator('[role="dialog"]');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
    const cancelBtn = dialog.locator('[data-slot="dialog-footer"] button').first();
    const cancelVisible = await cancelBtn.isVisible({ timeoutMs: 1_000 });
    if (cancelVisible) {
      await cancelBtn.click();
    } else {
      await ft.keyboard.press('Escape');
    }
    await ft.expectWeb(dialog).not.toBeVisible({ timeoutMs: 3_000 });
    const barText = (await ft.locator('[data-slot="gantt-bar"]').first().locator('.nop-gantt-bar-text').text()) ?? '';
    if (barText !== originalText) {
      throw new Error(`cancel must preserve the task name, before ${JSON.stringify(originalText)} after ${JSON.stringify(barText)}`);
    }
    await expectNoPageErrors(ft, 'gantt-editor-and-keyboard:dialog-cancel');
  }

  // ── Case 5: keyboard ArrowDown moves selection to next task ──
  {
    await openGantt(ft);
    await focusSelector(ft, '[role="grid"]');
    await ft.keyboard.press('ArrowDown');
    const active1 = (await ft.evaluate(
      `document.activeElement ? (document.activeElement.getAttribute('data-task-id') ?? null) : null`,
    )) as string | null;
    if (active1 !== '1') throw new Error(`first ArrowDown must focus task 1, got ${JSON.stringify(active1)}`);
    await ft.keyboard.press('ArrowDown');
    const active2 = (await ft.evaluate(
      `document.activeElement ? (document.activeElement.getAttribute('data-task-id') ?? null) : null`,
    )) as string | null;
    if (active2 !== '2') throw new Error(`second ArrowDown must focus task 2, got ${JSON.stringify(active2)}`);
    await expectNoPageErrors(ft, 'gantt-editor-and-keyboard:arrow-down');
  }

  // ── Case 6: keyboard ArrowUp moves selection to previous task ──
  {
    await openGantt(ft);
    await focusSelector(ft, '[role="grid"]');
    await ft.keyboard.press('ArrowDown');
    await ft.keyboard.press('ArrowDown');
    await ft.keyboard.press('ArrowDown');
    await ft.keyboard.press('ArrowUp');
    const active = (await ft.evaluate(
      `document.activeElement ? (document.activeElement.getAttribute('data-task-id') ?? null) : null`,
    )) as string | null;
    if (active !== '2') throw new Error(`ArrowUp must move back to task 2, got ${JSON.stringify(active)}`);
    await expectNoPageErrors(ft, 'gantt-editor-and-keyboard:arrow-up');
  }

  // ── Case 7: keyboard Enter opens editor dialog, Escape closes it ──
  {
    await openGantt(ft);
    await focusSelector(ft, '[role="grid"]');
    await ft.keyboard.press('ArrowDown');
    await ft.keyboard.press('Enter');
    const dialog = ft.locator('[role="dialog"]');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 3_000 });
    await ft.keyboard.press('Escape');
    await ft.expectWeb(dialog).not.toBeVisible({ timeoutMs: 3_000 });
    await dismissOverlayAndResetFocus(ft);
    await expectNoPageErrors(ft, 'gantt-editor-and-keyboard:enter-opens-editor');
  }

  // ── Case 8: time scale cells render correctly ──
  {
    await openGantt(ft);
    await ft.expectWeb(ft.locator('[data-slot="gantt-scale"]')).toBeVisible({ timeoutMs: 5_000 });
    const cellCount = await ft.locator('[data-slot="gantt-scale-cell"]').count();
    if (!(cellCount > 0)) throw new Error('gantt scale must render cells');
    await expectNoPageErrors(ft, 'gantt-editor-and-keyboard:scale-cells');
  }

  // ── Case 9: cell grid renders weekend columns ──
  {
    await openGantt(ft);
    const zoomOutBtn = ft.locator('[data-slot="gantt"] button[aria-label="缩小"]').first();
    if (await zoomOutBtn.isVisible({ timeoutMs: 1_000 })) {
      await zoomOutBtn.click();
      await pollCountAtLeast(() => ft.locator('[data-weekend="true"]').count(), 2, 'weekend columns after zoom-out');
    }
    await ft.expectWeb(ft.locator('[data-weekend="true"]').first()).toBeVisible({ timeoutMs: 5_000 });
    const weekendCount = await ft.locator('[data-weekend="true"]').count();
    if (weekendCount < 2) throw new Error(`weekend columns must render >= 2, got ${weekendCount}`);
    // TODO(migrate-debt): locator.evaluate gap — the background check runs as a
    // whole-page eval on the first weekend column
    const hasBg = await ft.evaluate<boolean>(
      `(function () {
        var el = document.querySelector('[data-weekend="true"]');
        if (!el) return false;
        return el.classList.contains('bg-gray-50/50') || getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)';
      })()`,
    );
    if (hasBg !== true) throw new Error('weekend column must carry a visible background treatment');
    await expectNoPageErrors(ft, 'gantt-editor-and-keyboard:weekend-columns');
  }

  // ── Case 10: visible tasks count matches expected total ──
  {
    await openGantt(ft);
    const barCount = await ft.locator('[data-slot="gantt-bar"]').count();
    const milestoneCount = await ft.locator('[data-bar-type="milestone"]').count();
    if (barCount + milestoneCount !== 14) {
      throw new Error(`bars + milestones must be 14, got ${barCount} + ${milestoneCount}`);
    }
    await expectNoPageErrors(ft, 'gantt-editor-and-keyboard:task-total');
  }

  // ── Case 11: no NaN or infinite values in timeline SVG ──
  {
    await openGantt(ft);
    const hasInvalid = await ft.evaluate<boolean>(
      `(function () {
        var timeline = document.querySelector('[data-slot="gantt-scale"]');
        timeline = timeline ? timeline.parentElement : null;
        if (!timeline) return 'no timeline';
        var allEls = timeline.querySelectorAll('[style]');
        return Array.prototype.slice.call(allEls).some(function (el) {
          var s = el.style;
          for (var key in s) {
            var val = s[key];
            if (typeof val === 'string' && (val.indexOf('NaN') >= 0 || val.indexOf('Infinity') >= 0)) return true;
          }
          return false;
        });
      })()`,
    );
    if (hasInvalid !== false) throw new Error(`timeline styles must carry no NaN/Infinity values, got ${JSON.stringify(hasInvalid)}`);
    await expectNoPageErrors(ft, 'gantt-editor-and-keyboard:no-nan-timeline');
  }

  // ── Case 12: tree expand/collapse does not cause blank page ──
  {
    await openGantt(ft);
    await ft.evaluate(`(function () {
      var btn = document.querySelector('[aria-expanded="true"]');
      if (btn) btn.click();
    })()`);
    const rowCount = () => ft.locator('[data-slot="gantt-grid-row"]').count();
    await pollCountLessThan(rowCount, 14, 'collapsed row count');
    await ft.expectWeb(ft.locator('[data-slot="gantt"]')).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.locator('[data-slot="gantt-bar"]').first()).toBeVisible({ timeoutMs: 5_000 });
    await expectNoPageErrors(ft, 'gantt-editor-and-keyboard:tree-collapse');
  }

  return { cases: 12 };
}
