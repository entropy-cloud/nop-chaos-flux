import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Standard CRUD demo (#/complex-pages/standard-crud): seeded list + footer
 * total, keyword filter/reset, create dialog, edit dialog (prefilled),
 * delete confirm/cancel, bulk delete.
 *
 * Migrated from tests/e2e/crud-demo.spec.ts (E3 Wave 7).
 *
 * Isolation: the complex-pages showcase creates its mock DB in a useMemo
 * (complex-pages-showcase.tsx), so a `/#/` hash bounce unmounts the showcase
 * and re-creates the 33-row database on every re-entry — per-case resetRoute
 * reproduces the old fresh-page isolation exactly.
 *
 * Migration notes:
 * - getByLabel → aria-label attribute selectors (form inputs carry
 *   aria-label = field label).
 * - getByText exact-match count checks → whole-page leaf-text-node scan via
 *   ft.evaluate (TODO(migrate-debt): no exact-text locator matcher in the
 *   driver).
 * - Strength upgrade: the edit case asserts the post-save swap with a
 *   stability-gated re-read (张三丰 present AND no exact 张三 remains), and
 *   every dialog close is polled to hidden instead of single-shot.
 */

const CRUD = '[data-testid="user-crud"]';
const DIALOG = '[data-slot="dialog-surface"]';

async function resetRoute(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator(CRUD)).not.toBeVisible();
}

async function openCrudDemo(ft: FtGlobal): Promise<void> {
  await resetRoute(ft);
  await ft.goto('/#/complex-pages/standard-crud');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('标准增删改查', {
    timeoutMs: 15_000,
  });
  await ft.expectWeb(ft.locator(CRUD)).toBeVisible({ timeoutMs: 15_000 });
}

function bodyRows(ft: FtGlobal) {
  return ft.locator(`${CRUD} tbody tr`);
}

async function bodyContainsText(ft: FtGlobal, text: string): Promise<boolean> {
  // TODO(migrate-debt): getByText unsupported — whole-page innerText scan.
  const v = await ft.evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`);
  return v === true;
}

/** Exact leaf-text match (old getByText(..., { exact: true })). */
async function hasExactLeafText(ft: FtGlobal, text: string): Promise<boolean> {
  const v = await ft.evaluate(
    `(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (node.textContent && node.textContent.trim() === ${JSON.stringify(text)}) return true;
      }
      return false;
    })()`,
  );
  return v === true;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Poll until predicate holds; throws with `message` on deadline. */
async function pollUntil(
  fn: () => Promise<boolean>,
  timeoutMs: number,
  message: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await fn()) return;
    await sleep(400);
  }
  throw new Error(`${message} (timeout after ${timeoutMs}ms)`);
}

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. the crud testids are consumed as count/content reads and real-input clicks (no visible gates; no self data-cid). Phase 3 terminal adjudication.
 */

export default async function crudDemo(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // -----------------------------------------------------------------------
  // Case 1: loads the seeded list and publishes the total in the footer
  // -----------------------------------------------------------------------
  await openCrudDemo(ft);

  await pollUntil(
    async () => await bodyContainsText(ft, '张三'),
    10_000,
    'seeded user 张三 should be visible',
  );
  await ft.expectWeb(bodyRows(ft)).toHaveCount(10, { timeoutMs: 10_000 });
  if (!(await bodyContainsText(ft, '第 1-10 条，共 33 条'))) {
    throw new Error('footer should publish the seeded total 共 33 条');
  }
  await expectNoPageErrors(ft, 'crud-demo:seeded-list');

  // -----------------------------------------------------------------------
  // Case 2: filters rows by keyword and resets back to the full list
  // -----------------------------------------------------------------------
  await openCrudDemo(ft);
  await pollUntil(
    async () => await bodyContainsText(ft, '张三'),
    10_000,
    'seeded user 张三 should be visible',
  );

  await ft.locator('[aria-label="关键字"]').fill('Alice');
  await ft.getByRole('button', { name: '搜索' }).click();

  await pollUntil(
    async () => await bodyContainsText(ft, 'Alice'),
    10_000,
    'filtered rows should show Alice',
  );
  await pollUntil(
    async () => !(await hasExactLeafText(ft, '张三')),
    10_000,
    '张三 must be filtered out after keyword search',
  );

  await ft.getByRole('button', { name: '重置' }).click();
  await pollUntil(
    async () => await bodyContainsText(ft, '张三'),
    10_000,
    'reset should restore the full seeded list',
  );
  await expectNoPageErrors(ft, 'crud-demo:filter-reset');

  // -----------------------------------------------------------------------
  // Case 3: creates a user via the add dialog and appends a new row
  // -----------------------------------------------------------------------
  await openCrudDemo(ft);
  await ft.expectWeb(bodyRows(ft)).toHaveCount(10, { timeoutMs: 10_000 });

  await ft.getByTestId('btn-add').click();
  const dialog = ft.locator(DIALOG);
  await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
  await ft.locator(`${DIALOG} [aria-label="姓名"]`).fill('测试用户');
  await ft.locator(`${DIALOG} [aria-label="邮箱"]`).fill('tester@example.com');
  await ft.locator(`${DIALOG} [aria-label="性别"]`).click();
  await ft.getByRole('option', { name: '男' }).click();
  await ft.locator(`${DIALOG} [aria-label="状态"]`).click();
  await ft.getByRole('option', { name: '启用' }).click();
  await ft.getByRole('button', { name: '保存' }).click();

  await pollUntil(
    async () => await bodyContainsText(ft, '新增成功'),
    10_000,
    'create should toast 新增成功',
  );
  await pollUntil(
    async () => (await ft.locator(DIALOG).count()) === 0,
    5_000,
    'add dialog should close after save',
  );
  if (!(await bodyContainsText(ft, '第 1-10 条，共 34 条'))) {
    throw new Error('footer total should grow to 共 34 条 after create');
  }
  await expectNoPageErrors(ft, 'crud-demo:create');

  // -----------------------------------------------------------------------
  // Case 4: edits a row through the edit dialog with prefilled values
  // -----------------------------------------------------------------------
  await openCrudDemo(ft);
  await pollUntil(
    async () => await bodyContainsText(ft, '张三'),
    10_000,
    'seeded user 张三 should be visible',
  );

  await ft.getByTestId('btn-edit').first().click();
  await ft.expectWeb(ft.locator(DIALOG)).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.locator(`${DIALOG} [aria-label="姓名"]`)).toHaveValue('张三');
  await ft.expectWeb(ft.locator(`${DIALOG} [aria-label="邮箱"]`)).toHaveValue('张三@example.com');

  await ft.locator(`${DIALOG} [aria-label="姓名"]`).fill('张三丰');
  await ft.getByRole('button', { name: '保存' }).click();

  await pollUntil(
    async () => await bodyContainsText(ft, '更新成功'),
    10_000,
    'edit should toast 更新成功',
  );
  await pollUntil(
    async () => (await ft.locator(DIALOG).count()) === 0,
    5_000,
    'edit dialog should close after save',
  );
  // Strength upgrade: stability-gated re-read — 张三丰 present AND no exact
  // 张三 leaf text remains after settling.
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  if (!(await bodyContainsText(ft, '张三丰'))) {
    throw new Error('edited row 张三丰 should be visible after save');
  }
  if (await hasExactLeafText(ft, '张三')) {
    throw new Error('exact 张三 text must be gone after renaming to 张三丰');
  }
  await expectNoPageErrors(ft, 'crud-demo:edit');

  // -----------------------------------------------------------------------
  // Case 5: deletes a row after confirming and is a no-op when cancelled
  // -----------------------------------------------------------------------
  await openCrudDemo(ft);
  await ft.expectWeb(bodyRows(ft)).toHaveCount(10, { timeoutMs: 10_000 });
  await pollUntil(
    async () => await bodyContainsText(ft, '张三'),
    10_000,
    'seeded user 张三 should be visible',
  );

  const confirmDialog = ft.locator('[data-slot="alert-dialog-content"]');

  await ft.getByTestId('btn-delete').first().click();
  await ft.expectWeb(confirmDialog).toBeVisible({ timeoutMs: 5_000 });
  await ft.getByRole('button', { name: '取消' }).click();
  await pollUntil(
    async () => (await confirmDialog.count()) === 0,
    5_000,
    'confirm dialog should close after cancel',
  );
  await ft.expectWeb(bodyRows(ft)).toHaveCount(10, { timeoutMs: 10_000 });
  if (!(await bodyContainsText(ft, '张三'))) {
    throw new Error('cancelled delete must be a no-op: 张三 should remain');
  }

  await ft.getByTestId('btn-delete').first().click();
  await ft.expectWeb(confirmDialog).toBeVisible({ timeoutMs: 5_000 });
  await ft.getByRole('button', { name: '确认' }).click();

  await pollUntil(
    async () => await bodyContainsText(ft, '删除成功'),
    10_000,
    'delete should toast 删除成功',
  );
  await pollUntil(
    async () => !(await hasExactLeafText(ft, '张三')),
    10_000,
    '张三 row should be removed after confirmed delete',
  );
  if (!(await bodyContainsText(ft, '第 1-10 条，共 32 条'))) {
    throw new Error('footer total should drop to 共 32 条 after delete');
  }
  await expectNoPageErrors(ft, 'crud-demo:delete');

  // -----------------------------------------------------------------------
  // Case 6: bulk-deletes selected rows after confirming
  // -----------------------------------------------------------------------
  await openCrudDemo(ft);
  await ft.expectWeb(bodyRows(ft)).toHaveCount(10, { timeoutMs: 10_000 });

  const bulkDelete = ft.getByTestId('btn-bulk-delete').first();
  await ft.expectWeb(bulkDelete).toBeDisabled({ timeoutMs: 5_000 });

  const rowCheckboxes = ft.locator('tbody [data-slot="checkbox"]');
  await rowCheckboxes.nth(0).click();
  await rowCheckboxes.nth(1).click();

  await ft.expectWeb(bulkDelete).toBeEnabled({ timeoutMs: 5_000 });

  await bulkDelete.click();
  await ft.expectWeb(confirmDialog).toBeVisible({ timeoutMs: 5_000 });
  await ft.getByRole('button', { name: '确认' }).click();

  await pollUntil(
    async () => await bodyContainsText(ft, '批量删除成功'),
    10_000,
    'bulk delete should toast 批量删除成功',
  );
  if (!(await bodyContainsText(ft, '第 1-10 条，共 31 条'))) {
    throw new Error('footer total should drop to 共 31 条 after bulk delete');
  }
  await expectNoPageErrors(ft, 'crud-demo:bulk-delete');

  return { cases: 6 };
}
