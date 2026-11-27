import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 11 adjudication: zero converted sites. Live probe 2026-11-28:
 * theme-switcher has no cid anchor (closestCid null on a page with 30
 * data-cids) and its visible gate stays unconverted; the crud roots are
 * compound descendant chains (combobox / tbody tr) where bare-cid conversion
 * would be a strength downgrade; the picker-dialog data-slot faces have no
 * cid anchors. Phase 3 terminal adjudication.
 */

/**
 * IS-7a (plan 550) P1 red→green specs for the complex-pages batch.
 * Each case reproduces a finding from the plan-550 two-group live audit;
 * convictions cite programmatic readings, never screenshots.
 *
 * Migrated from tests/e2e/complex-pages-interaction-state.spec.ts (E3 Wave 9,
 * engine swap to the flux-test driver). All nine origin cases kept:
 * master-detail delete, advanced-query dict/range filters, business-document
 * submit reachability past the theme switcher, form-wizard real-click picker,
 * standard-crud add-dialog picker, approval-tasks reject confirmText,
 * combo-editor false-required, business-document valid submit, approval-tasks
 * status filter re-query.
 *
 * Adaptations:
 * - page.goto + waitForTimeout → '/#/' bounce + stability gate + settle sleep
 *   (reload is disabled in the flux runner; per-case hash-route isolation).
 * - page.getByText('NO-...', {exact:false}).first().click() → in-page probe
 *   that finds the first element carrying the text and returns its center;
 *   the click is dispatched at those real coordinates via the driver mouse.
 * - getByRole('option', ...) → ft.getByRole('option', ...) ([role="option"]).
 * - getByPlaceholder → attribute selector ([placeholder="..."]).
 * - toHaveCount/toHaveValue(RegExp) → expectWeb toHaveCount / inputValue +
 *   RegExp .match (the driver does not accept RegExp in toHaveValue).
 * - alertdialog confirm click → clickSubtreeButton text probe over
 *   [role="alertdialog"] (the driver getByRole stays document-scoped).
 * - locator.getByRole('button', ...) → clickSubtreeButton text probe over the
 *   containing subtree (drivers expose getByRole at ft level only).
 * - The business-document reachability probe's allowConsoleErrors(4) is NOT
 *   carried: the demo's `[showcase] action error` lines are page console
 *   output, not kernel-tracked page errors; expectNoPageErrors (white-box
 *   tracked diagnostics) is the engine's channel and must stay clean.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openComplexPage(ft: FtGlobal, route: string): Promise<void> {
  // goto to the same hash url is a no-op — bounce through '/#/' so the demo remounts
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(route);
  await sleep(2_500);
}

async function clickFirstText(ft: FtGlobal, text: string): Promise<boolean> {
  const hit = await ft.evaluate<{ x: number; y: number } | null>(`(function () {
    const target = ${JSON.stringify(text)};
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if ((node.textContent || '').includes(target)) {
        const el = node.parentElement;
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
      }
    }
    return null;
  })()`);
  if (hit === null) return false;
  await ft.mouse.click(hit.x, hit.y);
  return true;
}

async function clickSubtreeButton(ft: FtGlobal, rootSelector: string, names: string[]): Promise<boolean> {
  const hit = await ft.evaluate<{ x: number; y: number } | null>(`(function () {
    const root = document.querySelector(${JSON.stringify(rootSelector)});
    if (!root) return null;
    const names = ${JSON.stringify(names)};
    const buttons = Array.from(root.querySelectorAll('button'));
    const btn = buttons.find(function (b) { return names.some(function (n) { return (b.textContent || '').trim() === n; }); });
    if (!btn) return null;
    const r = btn.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  })()`);
  if (hit === null) return false;
  await ft.mouse.click(hit.x, hit.y);
  return true;
}

async function toastTexts(ft: FtGlobal): Promise<string[]> {
  return ft.evaluate<string[]>(
    `Array.from(document.querySelectorAll('[data-sonner-toast]')).map(function (el) { return el.textContent || ''; })`,
  );
}

export default async function complexPagesInteractionState(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1 (IS-master-detail-001): item row delete renders and deletes ──
  await openComplexPage(ft, '/#/complex-pages/master-detail');
  const table = ft.locator('[data-testid="md-items-table"]');
  await ft.expectWeb(table).toBeVisible({ timeoutMs: 20_000 });
  if (!(await clickFirstText(ft, 'NO-20240702'))) throw new Error('order NO-20240702 must be listed');
  await sleep(1_500);

  const rowsBefore = await table.locator('tbody tr').count();
  if (rowsBefore !== 2) throw new Error(`order 20240702 seeds two item rows, got ${rowsBefore}`);
  await ft.expectWeb(table.locator('[data-testid="btn-delete-item"]').first()).toBeVisible({ timeoutMs: 10_000 });

  await table.locator('[data-testid="btn-delete-item"]').first().click();
  await sleep(600);
  if (!(await clickSubtreeButton(ft, '[role="alertdialog"]', ['确认']))) {
    throw new Error('confirmText gate must open the confirm alert');
  }
  await ft.expectWeb(ft.locator('[role="alertdialog"]')).toBeHidden({ timeoutMs: 3_000 });
  await ft.expectWeb(table.locator('tbody tr')).toHaveCount(1, { timeoutMs: 4_000 });
  await ft.expectWeb(table.locator('tbody tr').first()).toContainText('SKU-B01', { timeoutMs: 4_000 });

  // Force a dependsOn reload (switch order away and back): the deletion
  // must be real (mock DB), not a client-side-only row removal.
  if (!(await clickFirstText(ft, 'NO-20240701'))) throw new Error('order NO-20240701 must be listed');
  await sleep(1_000);
  if (!(await clickFirstText(ft, 'NO-20240702'))) throw new Error('order NO-20240702 must be listed again');
  await sleep(1_500);
  await ft.expectWeb(table.locator('tbody tr')).toHaveCount(1, { timeoutMs: 4_000 });
  await expectNoPageErrors(ft, 'complex-pages:master-detail');

  // ── Case 2 (IS-advanced-query-001): role and ID-range filters return real results ──
  await openComplexPage(ft, '/#/complex-pages/advanced-query');
  const crud = ft.locator('[data-testid="adv-query-crud"]');
  await ft.expectWeb(crud).toBeVisible({ timeoutMs: 20_000 });
  const query = crud.locator('[data-slot="crud-query"]');

  // Control: status=禁用 still filters (8 seeded rows).
  await query.locator('[role="combobox"]').first().click();
  await sleep(400);
  await ft.getByRole('option', { name: '禁用' }).first().click();
  if (!(await clickSubtreeButton(ft, '[data-testid="adv-query-crud"] [data-slot="crud-query"]', ['搜索']))) {
    throw new Error('the query bar must expose a 搜索 button');
  }
  await sleep(900);
  let rowCount = await crud.locator('tbody tr').count();
  if (rowCount !== 8) throw new Error(`status=禁用 filters to 8 rows, got ${rowCount}`);
  if (!(await clickSubtreeButton(ft, '[data-testid="adv-query-crud"] [data-slot="crud-query"]', ['重置']))) {
    throw new Error('the query bar must expose a 重置 button');
  }
  await sleep(700);

  // role=管理员 — 11 seeded matches.
  await query.locator('[role="combobox"]').nth(1).click();
  await sleep(400);
  await ft.getByRole('option', { name: '管理员' }).first().click();
  if (!(await clickSubtreeButton(ft, '[data-testid="adv-query-crud"] [data-slot="crud-query"]', ['搜索']))) throw new Error('the query bar must expose a 搜索 button');
  await sleep(900);
  const roleCells = await ft.evaluate<string[]>(
    `Array.from(document.querySelectorAll('[data-testid="adv-query-crud"] tbody tr td:nth-child(4)')).map(function (td) { return (td.textContent || '').trim(); })`,
  );
  rowCount = await crud.locator('tbody tr').count();
  if (rowCount !== 10) throw new Error(`role=管理员 must not collapse to the empty state, got ${rowCount} rows`);
  for (const cell of roleCells) {
    if (cell !== '管理员') throw new Error(`every result row must carry the 管理员 role, got "${cell}"`);
  }
  const totalText = await ft.evaluate<string>(
    `(document.querySelector('[data-testid="adv-query-crud"]') || {}).textContent || ''`,
  );
  if (!totalText.includes('共 11 条')) throw new Error('the total count must report 11 seeded matches');
  if (!(await clickSubtreeButton(ft, '[data-testid="adv-query-crud"] [data-slot="crud-query"]', ['重置']))) throw new Error('the query bar must expose a 重置 button');
  await sleep(700);

  // minId=5 — range convention; first visible id must be 5.
  await query.locator('[placeholder="ID ≥"]').fill('5');
  if (!(await clickSubtreeButton(ft, '[data-testid="adv-query-crud"] [data-slot="crud-query"]', ['搜索']))) throw new Error('the query bar must expose a 搜索 button');
  await sleep(900);
  const minIdState = await ft.evaluate<{ emptyCell: string; firstId: string }>(`(function () {
    const crud = document.querySelector('[data-testid="adv-query-crud"]');
    const td = crud && crud.querySelector('tbody td');
    return { emptyCell: td ? (td.textContent || '').trim() : '', firstId: td ? (td.textContent || '').trim() : '' };
  })()`);
  if (minIdState.emptyCell === '暂无数据') throw new Error('minId=5 must not produce the empty state');
  if (minIdState.firstId !== '5') throw new Error(`first row id must honor minId=5, got "${minIdState.firstId}"`);
  if (!(await clickSubtreeButton(ft, '[data-testid="adv-query-crud"] [data-slot="crud-query"]', ['重置']))) throw new Error('the query bar must expose a 重置 button');
  await sleep(700);

  // maxId=3 — upper bound convention.
  await query.locator('[placeholder="ID ≤"]').fill('3');
  if (!(await clickSubtreeButton(ft, '[data-testid="adv-query-crud"] [data-slot="crud-query"]', ['搜索']))) throw new Error('the query bar must expose a 搜索 button');
  await sleep(900);
  rowCount = await crud.locator('tbody tr').count();
  if (rowCount !== 3) throw new Error(`maxId=3 must yield exactly ids 1..3, got ${rowCount}`);
  if (!(await clickSubtreeButton(ft, '[data-testid="adv-query-crud"] [data-slot="crud-query"]', ['重置']))) throw new Error('the query bar must expose a 重置 button');
  await sleep(700);
  rowCount = await crud.locator('tbody tr').count();
  if (rowCount !== 10) throw new Error(`reset restores the unfiltered page, got ${rowCount}`);
  await expectNoPageErrors(ft, 'complex-pages:advanced-query');

  // ── Case 3 (IS-business-document-001): order-submit reachable past the theme switcher ──
  // The reachability probe deliberately submits the EMPTY form (the click
  // landing is the point); the demo backend logs each rejected submit as
  // `[showcase] action error` — page console output, not a kernel-tracked
  // page error (registered probe noise in the plan-550 audit). The success
  // path is covered by case 8.
  await ft.setViewportSize(1280, 720);
  await openComplexPage(ft, '/#/complex-pages/business-document');
  const submitBtn = ft.getByTestId('order-submit');
  await ft.expectWeb(submitBtn).toBeVisible({ timeoutMs: 20_000 });

  const overlapProbe = `(function () {
    const btn = document.querySelector('[data-testid="order-submit"]');
    const sw = document.querySelector('[data-testid="theme-switcher"]');
    if (!btn || !sw) return null;
    const b = btn.getBoundingClientRect();
    const s = sw.getBoundingClientRect();
    return { overlap: !(b.right < s.left || b.left > s.right || b.bottom < s.top || b.top > s.bottom) };
  })()`;

  // The empty-form submit is blocked by validation (expected toast) — what
  // matters here is that the CLICK lands on the button, not the switcher.
  await submitBtn.click({ timeoutMs: 5_000 });
  await sleep(600);
  let overlap = (await ft.evaluate<{ overlap: boolean } | null>(overlapProbe))?.overlap;
  if (overlap !== false) throw new Error(`no overlap after scrollIntoView click, got ${overlap}`);
  let toasts = await toastTexts(ft);
  if (!toasts.join('').includes('不能为空')) throw new Error('empty submit must be blocked by validation');

  // Scroll the page frame to the very bottom and click again.
  await ft.evaluate(
    `(function () { const frame = document.querySelector('[data-testid="business-document-frame"]'); if (frame) frame.scrollTop = frame.scrollHeight; })()`,
  );
  await sleep(400);
  overlap = (await ft.evaluate<{ overlap: boolean } | null>(overlapProbe))?.overlap;
  if (overlap !== false) throw new Error(`no overlap at max scroll, got ${overlap}`);
  await submitBtn.click({ timeoutMs: 5_000 });

  // Shell sanity: the switcher stays visible and operable on other routes.
  await openComplexPage(ft, '/#/');
  const sw = ft.getByTestId('theme-switcher');
  await ft.expectWeb(sw).toBeVisible({ timeoutMs: 10_000 });
  await sw.locator('[role="combobox"], select').first().selectOption('glass');
  await sw.locator('[role="combobox"], select').first().selectOption('classic');
  await openComplexPage(ft, '/#/complex-pages/standard-crud');
  await ft.expectWeb(ft.getByTestId('theme-switcher')).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'complex-pages:business-document-reachability');

  // ── Case 4 (IS-form-wizard-002): picker opens on a real pointer click ──
  await openComplexPage(ft, '/#/complex-pages/form-wizard');
  await ft.locator('input').first().fill('王小明');
  await ft.locator('input').nth(1).fill('wxm@example.com');
  await ft.getByTestId('wizard-next').click();
  await sleep(2_000);

  const trigger = ft.locator('[data-slot="picker-trigger"]');
  await ft.expectWeb(trigger).toBeVisible({ timeoutMs: 10_000 });
  // The driver locator click is trusted real input (CDP press/release at the
  // resolved center). The role-blur error may insert — the picker must still
  // open (the plan-550 engagement-gate fix).
  await trigger.click({ timeoutMs: 5_000 });

  await ft.expectWeb(trigger).toHaveAttribute('aria-expanded', 'true', { timeoutMs: 3_000 });
  const popup = ft.locator('[data-slot="picker-dialog-content"][data-open]');
  await ft.expectWeb(popup).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(
    popup.locator('tbody tr').first(),
  ).toBeVisible({ timeoutMs: 5_000 });
  const roleError = await ft.evaluate<boolean>(
    `Array.from(document.querySelectorAll('.field-error, [data-slot="field-error"]')).some(function (el) { return (el.textContent || '').includes('角色不能为空'); })`,
  );
  if (roleError) throw new Error('no spurious role required error may appear');

  await popup.locator('tbody tr').first().locator('[role="radio"]').click();
  await popup.locator('[data-slot="picker-confirm"]').click();
  await ft.expectWeb(popup).toBeHidden({ timeoutMs: 5_000 });
  const triggerText = await trigger.text({ timeoutMs: 5_000 });
  if (triggerText.includes('未选择')) throw new Error('the picker trigger must reflect the picked value');
  const pickerValue = await ft.locator('[data-testid="picker-value"]').first().inputValue({ timeoutMs: 5_000 });
  if (!/d\d/.test(pickerValue)) throw new Error(`the form field must receive the picked dept value, got "${pickerValue}"`);
  await expectNoPageErrors(ft, 'complex-pages:form-wizard-picker');

  // ── Case 5 (docs/testing/2026/10-10.md #40): add-dialog picker renders rows and commits ──
  await openComplexPage(ft, '/#/complex-pages/standard-crud');
  await ft.getByTestId('btn-add').click();
  await sleep(600);
  const dialog = ft.locator('[data-testid="user-add-dialog"]');
  await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });

  const addTrigger = dialog.locator('[data-slot="picker-trigger"]').first();
  await addTrigger.click({ timeoutMs: 5_000 });

  const addPopup = ft.locator('[data-slot="picker-dialog-content"][data-open]');
  await ft.expectWeb(addPopup).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(addPopup.locator('tbody tr').first()).toBeVisible({ timeoutMs: 5_000 });

  await addPopup.locator('tbody tr').first().locator('[role="radio"]').click();
  await addPopup.locator('[data-slot="picker-confirm"]').click();
  await ft.expectWeb(addPopup).toBeHidden({ timeoutMs: 5_000 });
  const addTriggerText = await addTrigger.text({ timeoutMs: 5_000 });
  if (addTriggerText.includes('未选择')) throw new Error('the add-dialog picker trigger must reflect the picked value');
  const addPickerValue = await dialog.locator('[data-testid="picker-value"]').first().inputValue({ timeoutMs: 5_000 });
  if (!/d\d/.test(addPickerValue)) throw new Error(`the form field must receive the picked value, got "${addPickerValue}"`);
  // The flux runner reuses the page across cases — close the dialog before
  // navigating on (shared-page overlay survival; the old engine reloaded).
  await ft.keyboard.press('Escape');
  await ft.expectWeb(dialog).toBeHidden({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'complex-pages:standard-crud-picker');

  // ── Case 6 (IS-approval-tasks-001): reject confirmText inside the task dialog commits ──
  await openComplexPage(ft, '/#/complex-pages/approval-tasks');
  const approvalCrud = ft.locator('[data-testid="approval-crud"]');
  await ft.expectWeb(approvalCrud).toBeVisible({ timeoutMs: 20_000 });
  const firstRowBefore = await approvalCrud.locator('tbody tr').first().text({ timeoutMs: 10_000 });
  if (!firstRowBefore.includes('待审批')) throw new Error(`the first seeded row must be 待审批, got "${firstRowBefore}"`);

  await approvalCrud.locator('[data-testid="btn-handle"]').first().click();
  await sleep(1_200);
  await ft.getByTestId('btn-reject').click();
  await sleep(600);
  if (!(await clickSubtreeButton(ft, '[role="alertdialog"]', ['确认']))) {
    throw new Error('confirmText gate opens');
  }
  await ft.expectWeb(ft.locator('[role="alertdialog"]')).toBeHidden({ timeoutMs: 3_000 });

  // The reject toast is short-lived under load — poll instead of a fixed
  // settle sleep (old engine: fixed waitForTimeout before the read).
  let rejectedToast = false;
  for (let i = 0; i < 12 && !rejectedToast; i += 1) {
    toasts = await toastTexts(ft);
    rejectedToast = toasts.join('').includes('已驳回');
    if (!rejectedToast) await sleep(250);
  }
  if (!rejectedToast) throw new Error('reject must surface its success message');
  const firstRowAfter = await approvalCrud.locator('tbody tr').first().text({ timeoutMs: 10_000 });
  if (!firstRowAfter.includes('已驳回')) throw new Error(`row status must flip to 已驳回, got "${firstRowAfter}"`);
  const dialogStillOpen = await ft.evaluate<boolean>(
    `!!document.querySelector('[data-slot="dialog-surface"]')`,
  );
  if (dialogStillOpen) throw new Error('task dialog closes after the commit');
  await expectNoPageErrors(ft, 'complex-pages:approval-reject');

  // ── Case 7 (IS-combo-editor-001): seeded valid rows save without false required errors ──
  await openComplexPage(ft, '/#/complex-pages/combo-editor');
  await ft.getByTestId('contacts-submit').click();
  await sleep(2_000);

  toasts = await toastTexts(ft);
  if (toasts.join('').includes('不能为空')) throw new Error('no false required toast may appear');
  if (!toasts.join('').includes('联系人已保存')) throw new Error('save must succeed');
  await ft.expectWeb(ft.getByTestId('contacts-save-report')).toContainText('已保存 ✓', { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'complex-pages:combo-editor');

  // ── Case 8 (IS-business-document-002): valid form submits without false required errors ──
  await openComplexPage(ft, '/#/complex-pages/business-document');
  await ft.locator('input').first().fill('华东供应链有限公司');
  await ft.getByTestId('order-submit').click();
  await sleep(2_200);

  toasts = await toastTexts(ft);
  if (toasts.join('').includes('不能为空')) throw new Error('no false name-required toast may appear');
  if (!toasts.join('').includes('采购单已提交')) throw new Error('submit must succeed');
  await expectNoPageErrors(ft, 'complex-pages:business-document-submit');

  // ── Case 9 (IS-approval-tasks-002): status filter re-queries the visible row set ──
  await openComplexPage(ft, '/#/complex-pages/approval-tasks');
  const rows = ft.locator('[data-testid="approval-crud"] tbody tr');
  await ft.expectWeb(rows.first()).toBeVisible({ timeoutMs: 20_000 });
  const before = await rows.count();
  const combo = ft.locator('[data-testid="approval-crud"] [role="combobox"]').first();
  await combo.click();
  await sleep(400);
  await ft.getByRole('option', { name: '已通过' }).first().click();
  // the crud query contract is search-button driven (same as standard-crud)
  if (!(await clickSubtreeButton(ft, '[data-testid="approval-crud"]', ['搜索']))) throw new Error('the crud must expose a 搜索 button');
  await sleep(1_200);
  const after = await rows.count();
  const passedCount = await ft.evaluate<number>(
    `Array.from(document.querySelectorAll('[data-testid="approval-crud"] tbody td')).map(function (td) { return td.textContent || ''; }).filter(function (t) { return t === '已通过'; }).length`,
  );
  if (!(after < before)) {
    throw new Error(`status filter must change the visible row set (before ${before}, after ${after})`);
  }
  if (passedCount !== after) {
    throw new Error(`every visible status cell is 已通过 after filtering (passed ${passedCount}, rows ${after})`);
  }
  await expectNoPageErrors(ft, 'complex-pages:approval-filter');

  return { cases: 9 };
}
