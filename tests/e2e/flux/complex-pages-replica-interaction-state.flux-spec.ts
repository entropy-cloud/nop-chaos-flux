import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * IS-7b (plan 551) P1 red→green specs for the complex-pages replica batch.
 * Each case reproduces a finding from the plan-551 dual-review live audit;
 * convictions cite programmatic readings, never screenshots.
 *
 * Migrated from tests/e2e/complex-pages-replica-interaction-state.spec.ts
 * (E3 Wave 9, engine swap to the flux-test driver).
 *
 * Origin cases (all four kept):
 * - antdpro-list: dead 密度/批量导出 toolbar controls are gone, refresh survives.
 * - antdpro-form-grouped: empty submit is gated by required validation; the
 *   merged form keeps all fields; reset covers the whole merged form.
 * - antdpro-form-dialog: the created order persists to the list (findable via
 *   same-session search), not just a toast.
 * - linear-inbox: bulk mark-all-read works from a center click (no topbar
 *   occlusion) and surfaces the success toast.
 *
 * Adaptations:
 * - page.goto + waitForTimeout → '/#/' bounce + stability gate + settle sleep
 *   (reload is disabled in the flux runner; per-case hash-route isolation).
 * - page.evaluate(...) with args → whole-page ft.evaluate string probes with
 *   interpolated arguments (TODO(migrate-debt): no driver evaluate-with-arg).
 * - raw expect(...) → if/throw with the same message content.
 * - locator.getByRole scoped to a subtree → ft.evaluate probe that resolves
 *   the button and returns its center coordinates; the click is dispatched at
 *   those real coordinates via the driver mouse (TODO(migrate-debt): driver
 *   locators have no subtree role filter).
 * - the `搜索` click `.catch(() => {})` tolerance → try/catch around the
 *   subtree click (the search may auto-fire; the body-text probe is the verdict).
 *
 * Upgrades (strength above the old spec):
 * - linear-inbox: the pre-click unread count is asserted non-null AND non-zero
 *   — the old spec only asserted the post-click value, so a page that rendered
 *   zero unread rows from the start would have passed vacuously.
 *
 * E5 T4 Wave 9 semantic rewrite: the antdpro-list-crud arrival gate travels
 * the kernel semantic face (`ft.expect.cid(...).visible()` retry — live probe
 * 2026-11-27, selfCid 14). Adjudicated residuals with no kernel semantic
 * equivalent (Phase 3 terminal adjudication): the dead-control count probes
 * (in-page evaluate), the form validation / toast / persistence faces
 * (content reads and real input), and the coordinate-based center clicks stay
 * locator- or probe-based.
 */

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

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

async function clickSubtreeButton(ft: FtGlobal, rootSelector: string, names: string[]): Promise<boolean> {
  // Resolve a button inside the subtree by text, click at its real center
  // coordinates through the driver mouse (the probe returns the coordinates).
  const hit = await ft.evaluate<{ x: number; y: number } | null>(`(function () {
    const root = document.querySelector(${JSON.stringify(rootSelector)});
    if (!root) return null;
    const names = ${JSON.stringify(names)};
    const buttons = Array.from(root.querySelectorAll('button'));
    const btn = buttons.find(function (b) { return names.some(function (n) { return (b.textContent || '').includes(n); }); });
    if (!btn) return null;
    const r = btn.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  })()`);
  if (hit === null) return false;
  await ft.mouse.click(hit.x, hit.y);
  return true;
}

export default async function complexPagesReplicaInteractionState(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1 (IS-antdpro-list-001/002): dead toolbar controls gone, refresh survives ──
  await openComplexPage(ft, '/#/complex-pages/antdpro-list');
  await waitSemanticallyVisible(ft, 'antdpro-list-crud', 20_000);
  const dead = await ft.evaluate<{ density: number; export: number }>(
    `({ density: document.querySelectorAll('[data-testid="antdpro-toolbar-density"]').length, export: document.querySelectorAll('[data-testid="antdpro-list-export"]').length })`,
  );
  if (dead.density !== 0) throw new Error('dead 密度 control must not render');
  if (dead.export !== 0) throw new Error('dead 批量导出 control must not render');
  const refresh = ft.getByTestId('antdpro-toolbar-refresh');
  await ft.expectWeb(refresh).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'complex-pages-replica:antdpro-list');

  // ── Case 2 (IS-antdpro-form-grouped-001/002): empty submit gated by validation ──
  await openComplexPage(ft, '/#/complex-pages/antdpro-form-grouped');
  const submit = ft.getByTestId('antdpro-grouped-submit');
  await ft.expectWeb(submit).toBeVisible({ timeoutMs: 20_000 });
  await submit.click();
  await sleep(800);
  const state = await ft.evaluate<{ toasts: string[]; invalid: number }>(
    `({ toasts: Array.from(document.querySelectorAll('[data-sonner-toast]')).map(function (el) { return el.textContent || ''; }), invalid: document.querySelectorAll('[aria-invalid="true"], [data-invalid]').length })`,
  );
  if (state.toasts.join('').includes('入库登记已提交')) {
    throw new Error('empty submit must not succeed (the false 入库登记已提交 feedback)');
  }
  if (!state.toasts.join('').includes('不能为空')) {
    throw new Error('required fields must surface a validation toast');
  }
  if (!(state.invalid > 0)) throw new Error('required fields must be flagged invalid');
  // the merge must preserve all 10 fields across the three cards (R1 Blocker)
  const fieldInventory = await ft.evaluate<{
    count: number;
    hasRemark: boolean;
    hasNeedReview: boolean;
    hasOwnerDept: boolean;
    hasOwnerPerson: boolean;
  }>(`(function () {
    const form = document.querySelector('[data-testid="antdpro-grouped-form"]');
    const names = Array.from((form || {}).querySelectorAll ? form.querySelectorAll('input, textarea, select') : []).map(function (el) { return el.getAttribute('name'); });
    const labels = Array.from((form || {}).querySelectorAll ? form.querySelectorAll('label') : []).map(function (el) { return el.textContent || ''; });
    const text = (form && form.textContent) || '';
    return {
      count: names.length,
      hasRemark: names.includes('remark') || text.includes('货物备注'),
      hasNeedReview: labels.some(function (l) { return l.includes('入库后需质检复核'); }),
      hasOwnerDept: names.includes('ownerDept') || text.includes('责任部门'),
      hasOwnerPerson: names.includes('ownerPerson') || text.includes('责任人'),
    };
  })()`);
  if (!(fieldInventory.count >= 9)) {
    throw new Error(
      `all fields must render across the three cards (10 schema fields; 入库日期 renders as a popover trigger button, hence 9 form elements), got ${fieldInventory.count}`,
    );
  }
  if (!fieldInventory.hasRemark) throw new Error('the remark field must survive the merge');
  if (!fieldInventory.hasNeedReview) throw new Error('the needReview field must survive the merge');
  if (!fieldInventory.hasOwnerDept) throw new Error('the ownerDept field must survive the merge');
  if (!fieldInventory.hasOwnerPerson) throw new Error('the ownerPerson field must survive the merge');
  // reset covers the whole merged form (grouped-002): fill → reset → cleared
  const entryNo = ft.locator('[data-testid="antdpro-grouped-form"] input').first();
  await entryNo.fill('RK-AFTER-RESET');
  await ft.getByTestId('antdpro-grouped-reset').click();
  await sleep(500);
  await ft.expectWeb(entryNo).toHaveValue('', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'complex-pages-replica:antdpro-form-grouped');

  // ── Case 3 (IS-antdpro-form-dialog-001): created order persists to the list ──
  const customer = `IS7B验证${Date.now() % 100000}`;
  await openComplexPage(ft, '/#/complex-pages/antdpro-form-dialog');
  await ft.getByTestId('antdpro-dialog-open').click();
  await sleep(600);
  const firstInput = ft.locator('[data-testid="antdpro-dialog-form"] input').first();
  await firstInput.fill(customer);
  const submitClicked = await clickSubtreeButton(ft, '[data-testid="antdpro-dialog-form"]', ['提交', '保存', '确定']);
  if (!submitClicked) throw new Error('the dialog form must expose a 提交/保存/确定 button');
  await sleep(1200);
  const toast = await ft.evaluate<string[]>(
    `Array.from(document.querySelectorAll('[data-sonner-toast]')).map(function (el) { return el.textContent || ''; })`,
  );
  if (!toast.join('').includes('订单已创建')) throw new Error('the creation toast must appear');
  // same-session list search must find the persisted order
  await openComplexPage(ft, '/#/complex-pages/antdpro-list');
  const kw = ft.locator('[data-testid="antdpro-list-crud"] input').first();
  await kw.fill(customer);
  try {
    await clickSubtreeButton(ft, '[data-testid="antdpro-list-crud"]', ['搜索']);
  } catch {
    // tolerant like the old `.catch(() => {})`: the search may auto-fire on input
  }
  await sleep(1200);
  const found = await ft.evaluate<boolean>(
    `document.body.innerText.includes(${JSON.stringify(customer)})`,
  );
  if (!found) throw new Error('the created order must be findable in the list (persist, not just toast)');
  await expectNoPageErrors(ft, 'complex-pages-replica:antdpro-form-dialog');

  // ── Case 4 (IS-linear-inbox-001): bulk mark-all-read works from a center click ──
  await openComplexPage(ft, '/#/complex-pages/linear-inbox');
  const btn = ft.getByRole('button', { name: /全部标为已读/ }).first();
  await ft.expectWeb(btn).toBeVisible({ timeoutMs: 20_000 });
  const before = await ft.evaluate<string | null>(
    `(document.body.innerText.match(/\\d+ 条未读/) || [null])[0]`,
  );
  // UPGRADE: pre-click state must be a real non-zero unread count — the old
  // spec only asserted the post-click value (a page that rendered zero unread
  // rows from the start would have passed vacuously).
  if (before === null) throw new Error('the inbox must render an unread count');
  if (before === '0 条未读') throw new Error(`pre-click unread count must be non-zero, got "${before}"`);
  await btn.click();
  await sleep(1000);
  const after = await ft.evaluate<string | null>(
    `(document.body.innerText.match(/\\d+ 条未读/) || [null])[0]`,
  );
  const toasts = await ft.evaluate<string[]>(
    `Array.from(document.querySelectorAll('[data-sonner-toast]')).map(function (el) { return el.textContent || ''; })`,
  );
  if (after !== '0 条未读') {
    throw new Error(`center click must apply (before ${before}, after ${after}; unchanged = the occlusion defect)`);
  }
  if (!toasts.join('').includes('已全部标为已读')) throw new Error('the success toast must surface');
  await expectNoPageErrors(ft, 'complex-pages-replica:linear-inbox');

  return { cases: 4 };
}
