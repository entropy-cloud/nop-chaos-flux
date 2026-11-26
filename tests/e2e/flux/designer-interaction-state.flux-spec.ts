import type { FtGlobal } from '@nop-chaos/flux-test-driver';

/**
 * IS-4 (plan 547) P1 red→green specs for the designer/editor domain.
 * Each case reproduces a finding from the plan-547 dual-review live audit;
 * convictions cite programmatic readings (toast observers, DOM counts,
 * disabled states), never screenshots.
 *
 * Migrated from tests/e2e/designer-interaction-state.spec.ts (E3 Wave 8,
 * engine swap + assertTrackedPageErrors upgraded to kernel white-box
 * expectNoPageErrors).
 *
 * Adaptations:
 * - Fresh-page isolation → '/#/' bounce + stability gate before each route.
 * - page.locator('.react-flow__pane').click({ button: 'right', position }) —
 *   the driver mouse/locator has no right-click → synthetic contextmenu
 *   MouseEvent dispatched at the same pane-relative offset via ft.evaluate
 *   (TODO(migrate-debt): no driver right-click primitive).
 * - waitForTimeout → sleep helper; toasts read via whole-page ft.evaluate
 *   (locator.evaluate gap).
 * - mouse.move(..., { steps }) → interpolated CDP moves (buttons=1 pressed
 *   while down — the spreadsheet range drag works with real input).
 *
 * Upgrades (strength above the old spec):
 * - save case: the toast must appear from a silent channel — the success toast
 *   is asserted ABSENT before Save (absent→present transition is the causal
 *   face of the notify wiring).
 * - every case ends with a kernel-tracked error check scoped to errors raised
 *   after the previous case (session-persisting entries: the failing-paste
 *   notify feedback is expected and allow-listed in case 1).
 *
 * E5 T4 Wave 4 semantic rewrite adjudication: zero converted sites in this
 * spec. The canvas gates target react-flow internals (.react-flow__pane,
 * .react-flow__node) and designer/spreadsheet wrapper DOM
 * (.react-flow__node[data-id], data-slot spreadsheet-cell/grid, role
 * tab/button/menuitem/gridcell) — no kernel cid anchors (registered gap ③
 * class; react-flow internals are the registered never-convert class). The
 * remaining checks are toHaveCount(0), toBeDisabled/toBeEnabled state gates,
 * bounding-box geometry for the drag path, toast text via the whole-page
 * in-page evaluate probe, and the synthetic contextmenu dispatch (real-input
 * gap, in-page evaluate probe). Phase 3 terminal adjudication.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openRoute(ft: FtGlobal, route: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(route);
  await sleep(2000);
}

async function toastTexts(ft: FtGlobal): Promise<string[]> {
  return ft.evaluate<string[]>(
    `Array.from(document.querySelectorAll('[data-sonner-toast]')).map(function (el) { return el.textContent || ''; })`,
  );
}

type TrackedError = { id?: number; kind?: string; level?: string; summary?: string };

async function trackedErrors(ft: FtGlobal): Promise<TrackedError[]> {
  return ft.evaluate<TrackedError[]>(
    'window.__NOP_DEBUGGER_API__ && window.__NOP_DEBUGGER_API__.getLatestErrors ? window.__NOP_DEBUGGER_API__.getLatestErrors() : []',
  );
}

async function errorBaseline(ft: FtGlobal): Promise<number> {
  const errors = await trackedErrors(ft);
  return errors.reduce((max, e) => Math.max(max, typeof e.id === 'number' ? e.id : 0), 0);
}

/**
 * Kernel-tracked error check restricted to entries raised AFTER baselineId —
 * getLatestErrors spans the whole session, and this spec's earlier cases
 * intentionally raise notify-level entries (the failing-paste feedback).
 */
async function expectNoNewPageErrors(
  ft: FtGlobal,
  baselineId: number,
  marker: string,
  allowed: (e: TrackedError) => boolean = () => false,
): Promise<void> {
  const errors = await trackedErrors(ft);
  const fresh = errors.filter((e) => typeof e.id === 'number' && e.id > baselineId && !allowed(e));
  if (fresh.length > 0) {
    throw new Error(`page errors detected (${marker}): ${fresh.length} tracked; first: ${JSON.stringify(fresh[0]).slice(0, 300)}`);
  }
}

export default async function designerInteractionState(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  const pasteNotifyAllowed = (e: TrackedError) => {
    const s = e.summary ?? '';
    return s.includes('tree-host-epoch-required') || s.includes('pasteClipboard');
  };
  let baseline = await errorBaseline(ft);

  // ── Case 1 (taskflow-3): failing command surfaces a failure toast ──
  await openRoute(ft, '/#/taskflow-designer');
  // switch to Tree tab: paste is a graph-only command there → the command
  // adapter fails with 'unavailable' → notifyCommandFailure must surface.
  await ft.getByRole('tab', { name: /Tree/i }).first().click();
  await sleep(1200);
  // plan 557: tree cards are larger now — the canvas center can hit a node.
  // Right-click an explicitly empty pane spot (left margin, empty in any
  // layout). Driver gap: synthetic contextmenu at the pane-relative offset.
  await ft.evaluate<boolean>(`(function () {
    var pane = document.querySelector('.react-flow__pane');
    if (!pane) return false;
    var r = pane.getBoundingClientRect();
    pane.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true,
      clientX: r.left + 60, clientY: r.top + 300, button: 2, buttons: 0
    }));
    return true;
  })()`);
  const pasteVisible = await ft.getByRole('menuitem', { name: /粘贴|Paste/ }).first().isVisible({ timeoutMs: 5_000 });
  if (!pasteVisible) throw new Error('pane context menu must expose the 粘贴/Paste item on the Tree tab');
  await ft.getByRole('menuitem', { name: /粘贴|Paste/ }).first().click();
  await sleep(600);
  const toasts1 = await toastTexts(ft);
  if (!(toasts1.length > 0)) {
    throw new Error(`a failing command must surface feedback via notify, got toasts: ${JSON.stringify(toasts1)}`);
  }
  // The failing paste intentionally raises kernel-tracked env.notify entries
  // (that notify IS the product signal under test) — allow exactly that
  // rejection/warning and nothing else.
  await expectNoNewPageErrors(ft, baseline, 'designer-interaction-state:taskflow-paste-failure-toast', pasteNotifyAllowed);
  baseline = await errorBaseline(ft);

  // ── Case 2 (taskflow-1): Save toolbar action succeeds with feedback ──
  await openRoute(ft, '/#/taskflow-designer');
  const save = ft.getByRole('button', { name: /^Save$|^保存$/ }).first();
  await ft.expectWeb(save).toBeVisible({ timeoutMs: 10_000 });
  // UPGRADE: the toast channel must start silent — absent→present transition
  // proves the Save click is the cause of the feedback.
  const preToasts = await toastTexts(ft);
  if (preToasts.some((t) => /已保存|saved/i.test(t))) {
    throw new Error(`success toast must be absent before Save, got: ${JSON.stringify(preToasts)}`);
  }
  await save.click();
  await sleep(900);
  const toasts2 = await toastTexts(ft);
  if (!toasts2.some((t) => /已保存|saved/i.test(t))) {
    throw new Error(`Save must produce its success feedback (schema promises 已保存), got: ${JSON.stringify(toasts2)}`);
  }
  await expectNoNewPageErrors(ft, baseline, 'designer-interaction-state:taskflow-save-toast'); baseline = await errorBaseline(ft);

  // ── Case 3 (taskflow-2): Delete removes the selected branch node ──
  await openRoute(ft, '/#/taskflow-designer');
  await ft.getByRole('tab', { name: /Tree/i }).first().click();
  await sleep(1500);
  const node = ft.locator('.react-flow__node[data-id="script-2"]').first();
  await ft.expectWeb(node).toBeVisible({ timeoutMs: 20_000 });
  await node.click();
  await sleep(300);
  await ft.keyboard.press('Delete');
  await sleep(600);
  // deleting the sole child of a branch leaves an empty-branch placeholder
  // card (also a .react-flow__node), so the correct V3 reading is that the
  // script-2 node itself is gone — total count may stay flat.
  await ft.expectWeb(ft.locator('.react-flow__node[data-id="script-2"]')).toHaveCount(0, { timeoutMs: 5_000 });
  await expectNoNewPageErrors(ft, baseline, 'designer-interaction-state:taskflow-delete-node'); baseline = await errorBaseline(ft);

  // ── Case 4 (host-1): field insert writes the field binding into the cell ──
  await openRoute(ft, '/#/report-designer-host');
  // select a visible cell in the spreadsheet canvas
  const target = ft.locator('[data-slot="spreadsheet-cell"]').first();
  const fallback = ft.getByRole('gridcell').first();
  if (await target.isVisible({ timeoutMs: 10_000 })) {
    await target.click();
  } else {
    await ft.expectWeb(fallback).toBeVisible({ timeoutMs: 10_000 });
    await fallback.click();
  }
  await sleep(300);
  // click the first 插入 button in the field panel
  const insertBtn = ft.getByRole('button', { name: /插入|Insert/ }).first();
  await ft.expectWeb(insertBtn).toBeVisible({ timeoutMs: 5_000 });
  await insertBtn.click();
  await sleep(600);
  const bodyText = await ft.evaluate<string>('document.body.innerText');
  if (!bodyText.includes('${')) {
    throw new Error('field insert must write the `${fieldId}` binding into the selected cell (V3: the insert had zero visible result pre-fix)');
  }
  await expectNoNewPageErrors(ft, baseline, 'designer-interaction-state:report-host-field-insert'); baseline = await errorBaseline(ft);

  // ── Case 5 (SS-1): drag range selection enables the toolbar mutation group ──
  await openRoute(ft, '/#/spreadsheet');
  const grid = ft.locator('[data-slot="spreadsheet-grid"], [role="grid"]').first();
  await ft.expectWeb(grid).toBeVisible({ timeoutMs: 15_000 });
  await sleep(800);
  const cells = ft.getByRole('gridcell');
  const count = await cells.count();
  if (!(count > 4)) throw new Error(`grid cells present: got ${count}`);
  // fresh load (selection kind 'none') must keep the mutation group
  // disabled — guards against an over-enabling hasSelection that fakes an
  // affordance with nothing selected (closure audit R1)
  const freshCopyBtn = ft.getByRole('button', { name: /复制 Ctrl|Copy Ctrl/ }).first();
  await ft.expectWeb(freshCopyBtn).toBeDisabled({ timeoutMs: 5_000 });
  const a = await cells.nth(0).boundingBox();
  const b = await cells.nth(4).boundingBox();
  const fromX = a.x + a.width / 2;
  const fromY = a.y + a.height / 2;
  const toX = b.x + b.width / 2;
  const toY = b.y + b.height / 2;
  await ft.mouse.move(fromX, fromY);
  await ft.mouse.down();
  for (let i = 1; i <= 4; i += 1) {
    await ft.mouse.move(fromX + ((toX - fromX) * i) / 4, fromY + ((toY - fromY) * i) / 4);
  }
  await ft.mouse.up();
  await sleep(400);
  // toolbar mutation buttons must now be enabled (real `disabled` property)
  const copyBtn = ft.getByRole('button', { name: /复制 Ctrl|Copy Ctrl/ }).first();
  await ft.expectWeb(copyBtn).toBeEnabled({ timeoutMs: 3_000 });
  const insertRowBtn = ft.getByRole('button', { name: /插入行|Insert Row/ }).first();
  await ft.expectWeb(insertRowBtn).toBeEnabled({ timeoutMs: 3_000 });
  await expectNoNewPageErrors(ft, baseline, 'designer-interaction-state:spreadsheet-range-toolbar'); baseline = await errorBaseline(ft);

  return { cases: 5 };
}
