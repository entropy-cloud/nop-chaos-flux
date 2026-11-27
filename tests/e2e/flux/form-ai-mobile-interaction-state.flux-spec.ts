import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * IS-6 (plan 549) P1 red→green specs for the form/AI/mobile batch.
 * Each case reproduces a finding from the plan-549 three-group live audit;
 * convictions cite programmatic readings, never screenshots.
 *
 * Migrated from tests/e2e/form-ai-mobile-interaction-state.spec.ts (E3 batch 5,
 * group B, engine swap; old assertTrackedPageErrors upgraded to kernel
 * white-box expectNoPageErrors per case). Strength upgrades: the old
 * waitForTimeout(2500) route settles and post-click sleeps become
 * stability-gated ft.waitFor / retry loops, and the reset/restoration case
 * asserts the restored value with an exact toHaveValue (equal strength,
 * auto-retrying). TODO(migrate-debt): hasText-filter button lookup is emulated
 * via the driver Locator predicate option (case 1 date trigger); expect.poll
 * becomes explicit retry loops (cases 6). Per-case isolation: each case
 * bounces through '/#/' with a stability gate so the route remounts
 * (ft.reload() is unusable mid-spec).
 *
 * E5 T4 Wave 5 semantic rewrite: the one bare `[data-testid]` root arrival
 * gate (demo-infinite-scroll): HONEST ROLLBACK — solo live-kernel failure (kernel-not-attached, cid unresolvable on this page); DOM gate restored per Wave 1/3 precedent. Adjudicated residuals: the
 * (`ft.expect.cid(...).visible()` retry). Adjudicated residuals with no
 * kernel semantic equivalent (Phase 3 terminal adjudication): the
 * role/predicate-based locators (date day button, View Type select, Clear /
 * Reset / add-to-cart buttons), the data-slot child locators
 * (ai-conversations-create / -list internals) and their child-count retry,
 * the in-page evaluate probe for the host select mount, the data-status /
 * bounding-box reads, the toHaveText / toHaveValue / toContainText content
 * assertions, the real click / fill / selectOption / mouse interactions, and
 * the compound `[data-testid] > div` descendant count read stay locator- or
 * probe-based.
 */

async function gotoPage(ft: FtGlobal, route: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(route);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
}

async function retryUntil(
  probe: () => Promise<boolean>,
  timeoutMs: number,
  message: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await probe()) return;
    if (Date.now() > deadline) throw new Error(`timeout: ${message}`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

export default async function formAiMobileInteractionState(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 720);

  // Case 1: IS-w2b-date-family-001 — date day-cell click commits the selection
  // (ui Calendar no longer remounts the day tree mid-click)
  await gotoPage(ft, '/#/w2b-date-family');
  const trigger = ft
    .locator('button', {
      predicate: (el) => /^\d{2}\/\d{2}\/\d{4}$/.test((el.textContent ?? '').trim()),
    })
    .first();
  await trigger.click();
  const dayBtn = ft.locator('button[data-day="2024/6/15"]').first();
  // calendar must mount day buttons
  await ft.expectWeb(dayBtn).toBeVisible({ timeoutMs: 10_000 });
  const box = await dayBtn.boundingBox();
  if (!box) throw new Error('day cell has no bounding box');
  await ft.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  // day-cell click must commit (trigger shows DD/MM/YYYY display format)
  await ft.expectWeb(trigger).toHaveText('15/06/2024', { timeoutMs: 3_000 });
  await expectNoPageErrors(ft, 'form-ai-mobile-interaction-state:date-day-cell');

  // Case 2: IS-diff-view-001 — host View Type control reaches the renderer;
  // switching to unified rebuilds the diff as unified
  await gotoPage(ft, '/#/diff-view');
  // Route marker: the lazy DiffDemoPage may swap in after the stability gate
  // settles on the home page, so wait for the View Type select (split/unified
  // options) to actually be present — stronger than the old select-count probe.
  await retryUntil(
    async () =>
      Number(
        await ft.evaluate(
          `Array.from(document.querySelectorAll('select')).filter((s) => Array.from(s.options).some((o) => o.value === 'unified')).length`,
        ),
      ) > 0,
    15_000,
    'DiffDemoPage View Type select must mount',
  );
  const viewType = ft
    .locator('select', {
      predicate: (el) =>
        Array.from((el as HTMLSelectElement).options ?? []).some((o) => o.value === 'unified'),
    })
    .first();
  await ft.expectWeb(viewType).toBeVisible({ timeoutMs: 10_000 });
  await viewType.selectOption('unified');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await retryUntil(
    async () => (await ft.locator('.nop-diff-unified-view').count()) > 0,
    5_000,
    'unified view must mount after the host select change',
  );
  await expectNoPageErrors(ft, 'form-ai-mobile-interaction-state:diff-view');

  // Case 3: IS-component-handles-001 — component:clear unchecks every option
  await gotoPage(ft, '/#/component-handles');
  const clearBtn = ft.getByRole('button', { name: 'Clear Checkbox Group' });
  await ft.expectWeb(clearBtn).toBeVisible({ timeoutMs: 10_000 });
  const checkedSel =
    '[role="checkbox"][aria-checked="true"], [data-slot="checkbox"][data-checked="true"], input[type="checkbox"]:checked';
  const before = await ft.locator(checkedSel).count();
  if (!(before > 0)) throw new Error(`fixture starts with two checked options, found ${before}`);
  await clearBtn.click();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await retryUntil(
    async () => (await ft.locator(checkedSel).count()) === 0,
    5_000,
    'component:clear must uncheck the group',
  );
  await expectNoPageErrors(ft, 'form-ai-mobile-interaction-state:clear-checkbox-group');

  // Case 4: IS-component-handles-002 — form.reset() restores creation-time
  // data defaults (Alice), it does not wipe fields to ""
  await gotoPage(ft, '/#/component-handles');
  const nameInput = ft.locator('input').first();
  await ft.expectWeb(nameInput).toBeVisible({ timeoutMs: 10_000 });
  await nameInput.fill('Bob');
  const resetBtn = ft.getByRole('button', { name: 'Reset Form' });
  await resetBtn.click();
  // form-level reset must restore data defaults (exact value, auto-retrying)
  await ft.expectWeb(nameInput).toHaveValue('Alice', { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'form-ai-mobile-interaction-state:reset-form');

  // Case 5: IS-ai-conversations-001 — New Conversation creates a list entry
  // (bug-163 mitigation: xui:import overlay no longer blocks page-data writes)
  await gotoPage(ft, '/#/ai-conversations');
  const createBtn = ft.locator('[data-slot="ai-conversations-create"]');
  await ft.expectWeb(createBtn).toBeVisible({ timeoutMs: 10_000 });
  await createBtn.click();
  await retryUntil(
    async () => {
      const list = ft.locator('[data-slot="ai-conversations-list"]');
      const child = list.locator('> *');
      return (await child.count()) > 0;
    },
    5_000,
    'created conversation must appear in the list',
  );
  await expectNoPageErrors(ft, 'form-ai-mobile-interaction-state:ai-conversations');

  // Case 6: IS-mobile-components-001 — infinite scroll completes its first
  // load (StrictMode remount no longer cancels the in-flight fake fetch)
  await gotoPage(ft, '/#/mobile-components');
  const status = ft.locator('[data-testid="demo-infinite-scroll"]');
  await ft.expectWeb(status).toBeVisible({ timeoutMs: 10_000 });
  await retryUntil(
    async () => (await status.attr('data-status')) !== 'loading',
    6_000,
    'initial load-more must settle (stuck loading = the timer defect)',
  );
  const items = await ft.locator('[data-testid="infinite-scroll-body-text"] > div').count();
  if (!(items > 4)) {
    throw new Error(`first loaded page appends items: found ${items}, expected > 4`);
  }
  await expectNoPageErrors(ft, 'form-ai-mobile-interaction-state:infinite-scroll');

  // Case 7: IS-m5-showcase-001 — add-to-cart surfaces the success toast
  // (button ajax success consumes messages.success)
  await gotoPage(ft, '/#/m5-showcase');
  const addBtn = ft.getByRole('button', { name: '加入购物车' }).first();
  await ft.expectWeb(addBtn).toBeVisible({ timeoutMs: 10_000 });
  await addBtn.click();
  const toast = ft.locator('[data-sonner-toast]').first();
  // button ajax success must surface the promised feedback
  await ft.expectWeb(toast).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(toast).toContainText('已加入购物车');
  await expectNoPageErrors(ft, 'form-ai-mobile-interaction-state:add-to-cart-toast');

  return { cases: 7 };
}
