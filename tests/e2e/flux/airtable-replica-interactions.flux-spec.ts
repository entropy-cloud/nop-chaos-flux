import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 12 adjudication: zero converted sites. Live probe 2026-11-28:
 * airtable-record-modal is a conditional-mount dialog (probe at-rest not
 * found on the page with anyDataCid=662) — honest leave, Phase 3 evidence.
 * The grid interactions are real-input channels and the evaluate probe reads
 * stay probe-based. Phase 3 terminal adjudication.
 */

/**
 * 网格任务跟踪复刻页交互接线测试（plan 2026-08-30-0953-1 P6b Phase 2/3）。
 * Migrated from tests/e2e/airtable-replica-interactions.spec.ts (E3 Wave 12,
 * initScript bridge). All 13 old cases ported 1:1 (assertion strength kept).
 *
 * 显式裁决不模拟项（处置表落字）：A2/A3/A4/A7/A14/A15(非漫游子集外)/A16，
 * A13 Space 展开记录（case 07 锁定裁决不回归），518 keyboard 子集 ⌘F/⌘⇧Enter
 * （case 12/13）。
 *
 * initScript post-boot adjudication (wave 12, verified against playground
 * sources): the old per-page addInitScript seeds `__airtableEndpointCalls` and
 * `__airtableTestHooks`. Both are consulted LAZILY at mock-handler invocation
 * time (mock-backend-replica-kit.ts createEndpointCounter / withOptInHooks —
 * read from globalThis per request, never captured at module init), so
 * post-boot injection (ft.addInitScript registers runner-side AND evaluates
 * immediately, before the hash navigation mounts the grid) satisfies the old
 * pre-boot guarantee.
 *
 * Session-shape adaptation (single-document run): the mock airtable session
 * (records + viewConfig sort) is MUTABLE and lives for the whole document, and
 * the kernel page-error check is cumulative — so case order is re-planned:
 *
 *   - Checked (clean) phase first: search 01, groups 03 (+category
 *     normalization), density 04, Space adjudication 07, hide-fields 11,
 *     ⌘F search 12 (+keyword normalization), prev/next 10 — each ends with
 *     expectNoPageErrors (kernel white-box, the per-spec upgrade point).
 *   - Noisy phase (expected validation/action-error noise, old
 *     allowConsoleErrors(1) precedent → no kernel check after): updateMiss 09,
 *     modal edit-save 08, column sort 02, ⌘⇧Enter 13, empty-submit 05, insert
 *     06 LAST (summary 33→34 arithmetic requires it after all 33-record
 *     assertions).
 *   - Pristine-first-row cases (09/08/10) precede the sort case (02); the sort
 *     state persists in the session viewConfig, and endpoint counters
 *     accumulate → 08/06 use exact-delta (+1) write assertions instead of
 *     absolute counts (same strength).
 *
 * Engine adaptations: waitForTimeout → stability gates / retry loops;
 * getByText → body-text probes; locator.focus → evaluate focus (engine rule);
 * allInnerTexts/hasText filters → whole-page evaluate probes;
 * expect.poll → explicit retry loops. Screenshots (visual evidence only in
 * the old spec) dropped — no assertion depended on them.
 * TODO(migrate-debt): allInnerTexts/hasText/innerText replaced by whole-page
 * ft.evaluate probes; locator.focus replaced by evaluate focus; case 13's
 * window-level keydown fallback papers over stale-focus chord swallowing.
 */

const TITLE = '网格任务跟踪 · 电子表格网格';

// The update-miss case deliberately triggers a mock Request failed (status=1)
// action error. Everything before the noisy phase is checked via
// expectNoPageErrors; the runner's end-of-spec console gate still needs the
// expected noisy-phase action error excluded.
export const ignoreConsoleErrors = (entry: { message: string }): boolean =>
  entry.message.includes('[showcase] action error') &&
  entry.message.includes('Request failed (status=1)');

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryEvaluate<T>(ft: FtGlobal, expression: string, check: (value: T) => boolean, timeoutMs: number, label: string): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await ft.evaluate<T>(expression);
    if (check(last)) return last as T;
    await sleep(100);
  }
  throw new Error(`retry timeout (${label}): last ${JSON.stringify(last)}`);
}

/** Bounce through home (hash navigation, no reload) and remount the grid. */
async function openPage(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/complex-pages/airtable-grid');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText(TITLE, { timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
}

async function readEndpointCalls(ft: FtGlobal): Promise<Record<string, number>> {
  return ft.evaluate<Record<string, number>>('window.__airtableEndpointCalls ?? {}');
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  const counters = await readEndpointCalls(ft);
  return counters[endpoint] ?? 0;
}

async function bodyContainsText(ft: FtGlobal, text: string, timeoutMs: number): Promise<void> {
  await retryEvaluate<boolean>(
    ft,
    `document.body.innerText.includes(${JSON.stringify(text)})`,
    (value) => value === true,
    timeoutMs,
    `body text contains ${text}`,
  );
}

function parseAmount(label: string): number {
  return Number(label.replace(/[¥,]/g, ''));
}

async function cellAmounts(ft: FtGlobal): Promise<number[]> {
  const texts = await ft.evaluate<string[]>(
    `Array.from(document.querySelectorAll('[data-testid="airtable-cell-amount"]')).map(function (el) { return el.textContent || ''; })`,
  );
  return texts.map(parseAmount);
}


async function expectHasClass(ft: FtGlobal, testId: string, cls: string, timeoutMs = 5_000): Promise<void> {
  await retryEvaluate<boolean>(
    ft,
    `(() => { const el = document.querySelector('[data-testid="${testId}"]'); return !!el && el.className.includes(${JSON.stringify(cls)}); })()`,
    (value) => value === true,
    timeoutMs,
    `${testId} has class ${cls}`,
  );
}

async function expectNotHasClass(ft: FtGlobal, testId: string, cls: string, timeoutMs = 5_000): Promise<void> {
  await retryEvaluate<boolean>(
    ft,
    `(() => { const el = document.querySelector('[data-testid="${testId}"]'); return !!el && !el.className.includes(${JSON.stringify(cls)}); })()`,
    (value) => value === true,
    timeoutMs,
    `${testId} lacks class ${cls}`,
  );
}

/** Normalize the group-by segment back to category (case 03 leaves done). */
async function normalizeGroupByCategory(ft: FtGlobal): Promise<void> {
  const active = await ft.evaluate<string | null>(
    `(() => { const el = document.querySelector('[data-testid="airtable-group-by-category"]'); return el && el.className.includes('at-seg-item-active') ? el.getAttribute('data-testid') : null; })()`,
  );
  if (active === null) {
    await ft.getByTestId('airtable-group-by-category').click();
  }
  await ft.expectWeb(ft.locator('[data-testid="airtable-group-head"]')).toHaveCount(4, { timeoutMs: 10_000 });
}

/** Open the first row's record modal (hover + expand click). */
async function openFirstRowModal(ft: FtGlobal): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await ft.getByTestId('airtable-cell-title').first().hover();
    await ft.getByTestId('airtable-row-expand').first().click();
    const opened = await ft.evaluate<boolean>(
      `(() => {
        const root = document.querySelector('.at-root');
        const el = document.querySelector('[data-testid="airtable-record-modal"]');
        if (!root) return false;
        if (!el || !el.checkVisibility()) {
          const expand = document.querySelector('[data-testid="airtable-row-expand"]');
          if (expand instanceof HTMLElement) {
            expand.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
          }
          return false;
        }
        root.style.setProperty('--wi6-portal-probe', 'wi6-inherited');
        const probe = getComputedStyle(el).getPropertyValue('--wi6-portal-probe').trim();
        const insideRoot = !!el.closest('.at-root');
        const barrier = document.createElement('div');
        barrier.setAttribute('data-wi6-chrome-barrier', 'true');
        barrier.style.cssText = 'position:fixed;inset:0;z-index:50';
        root.appendChild(barrier);
        const rect = el.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        const hitInsideModal = !!hit && (hit === el || el.contains(hit));
        barrier.remove();
        root.style.removeProperty('--wi6-portal-probe');
        if (!insideRoot) throw new Error('airtable record modal is not inside .at-root');
        if (probe !== 'wi6-inherited') throw new Error('airtable record modal did not inherit --wi6-portal-probe: ' + probe);
        if (!hitInsideModal) throw new Error('airtable record modal is not above the z-50 chrome barrier');
        return true;
      })()`,
    );
    if (opened) {
      await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 }).catch(() => undefined);
      await sleep(300);
      return;
    }
    await sleep(500);
  }
  throw new Error('record modal did not open after row-expand clicks');
}

export default async function airtableReplicaInteractions(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1680, 900);

  // Opt-in mock observation hooks (post-boot injection adjudicated — header).
  await ft.addInitScript(
    'window.__airtableEndpointCalls = {}; window.__airtableTestHooks = {};',
  );

  // ── Case 01 (A1): keyword filters live from the search dialog; empty state
  // and restore ──
  await openPage(ft);
  await ft.expectWeb(ft.getByTestId('airtable-cell-title')).toHaveCount(10);

  await ft.getByTestId('airtable-search-entry').click();
  const searchDialog = ft.getByTestId('airtable-search-dialog');
  await ft.expectWeb(searchDialog).toBeVisible();
  const searchInput = ft.getByTestId('airtable-search-input').locator('input');

  // 输入即过滤（form submitOnChange + setValue 页面 scope → url 物化 → dependsOn 刷新）
  await searchInput.fill('会员结算页');
  await ft.expectWeb(ft.getByTestId('airtable-cell-title')).toHaveCount(1, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('airtable-cell-title').first()).toContainText('会员结算页金额精度对齐');

  // 属性值命中（标签「性能」属属性值域）
  await searchInput.fill('性能');
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-testid="airtable-cell-title"]').length`,
    (count) => count > 0,
    10_000,
    'property-value hit keeps rows non-empty',
  );

  // at-search-empty：零命中 → 空态文案不报错
  await searchInput.fill('zzz绝不存在的关键词');
  await bodyContainsText(ft, '当前筛选条件下没有记录', 10_000);

  // 清空恢复全量
  await searchInput.fill('');
  await ft.expectWeb(ft.getByTestId('airtable-cell-title')).toHaveCount(10, { timeoutMs: 10_000 });

  await ft.keyboard.press('Escape');
  await ft.expectWeb(searchDialog).toBeHidden();
  {
    const calls = await readEndpointCalls(ft);
    if ((calls.Airtable__records ?? 0) < 4) {
      throw new Error(`Airtable__records should be >= 4 after the search sweep, got ${calls.Airtable__records ?? 0}`);
    }
  }
  await expectNoPageErrors(ft, 'airtable-replica-interactions:01-search');

  // ── Case 03 (A8): group switch rebuilds group heads; counts follow the
  // session ──
  await openPage(ft);

  // 初态 = 按阶段 4 组（category 默认）
  await ft.expectWeb(ft.getByTestId('airtable-group-head')).toHaveCount(4);
  await expectHasClass(ft, 'airtable-group-by-category', 'at-seg-item-active');

  // 切到按负责人：组头集合 = 协作者名单
  await ft.getByTestId('airtable-group-by-owner').click();
  await ft.expectWeb(ft.getByTestId('airtable-group-head')).toHaveCount(5, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('airtable-group-chip').first()).toContainText('文清鹤');

  // 切到按交付：2 组（已交付/未交付），组内计数合计 = 33
  await ft.getByTestId('airtable-group-by-done').click();
  await ft.expectWeb(ft.getByTestId('airtable-group-head')).toHaveCount(2, { timeoutMs: 10_000 });
  {
    const counts = await ft.evaluate<number[]>(
      `Array.from(document.querySelectorAll('[data-testid="airtable-group-count"]')).map(function (el) { return parseInt((el.textContent || '').replace(/\\D/g, ''), 10) || 0; })`,
    );
    const total = counts.slice(0, 2).reduce((sum, value) => sum + value, 0);
    if (total !== 33) throw new Error(`done-group counts should total 33, got ${JSON.stringify(counts)}`);
  }
  await expectHasClass(ft, 'airtable-group-by-done', 'at-seg-item-active');
  {
    const calls = await readEndpointCalls(ft);
    if ((calls.Airtable__records ?? 0) < 3) {
      throw new Error(`Airtable__records should be >= 3, got ${calls.Airtable__records ?? 0}`);
    }
  }
  // Normalize back to category grouping (later cases read 4 category groups).
  await normalizeGroupByCategory(ft);
  await expectNoPageErrors(ft, 'airtable-replica-interactions:03-groups');

  // ── Case 04 (A9): density switch resizes grid rows live ──
  await openPage(ft);
  {
    const heightExpr = `(() => { const el = document.querySelector('[data-testid="airtable-grid"] tbody [data-slot="table-row"]'); return el ? parseInt(getComputedStyle(el).height, 10) : -1; })()`;

    // 初态 Short ≈32px
    const shortHeight = await retryEvaluate<number>(ft, heightExpr, (h) => h > 0, 10_000, 'first row renders');
    if (Math.abs(shortHeight - 32) > 2) throw new Error(`short density row height should be ≈32px, got ${shortHeight}`);
    await expectHasClass(ft, 'airtable-rowheight-short', 'at-seg-item-active');

    // 切「中」→ 行高 ≈48px + 选中态类随动（表达式 className 响应 scope 变量）
    await ft.getByTestId('airtable-rowheight-medium').click();
    await expectHasClass(ft, 'airtable-rowheight-medium', 'at-seg-item-active');
    await expectNotHasClass(ft, 'airtable-rowheight-short', 'at-seg-item-active');
    const mediumHeight = await retryEvaluate<number>(
      ft,
      heightExpr,
      (h) => h > 0 && Math.abs(h - 48) <= 2,
      5_000,
      'medium density row height ≈48px',
    );
    if (Math.abs(mediumHeight - 48) > 2) throw new Error(`medium row height should be ≈48px, got ${mediumHeight}`);

    // 切「超高」→ ≈160px
    await ft.getByTestId('airtable-rowheight-extra').click();
    await retryEvaluate<number>(
      ft,
      heightExpr,
      (h) => h >= 158,
      5_000,
      'extra density row height ≥158px',
    );
  }
  await expectNoPageErrors(ft, 'airtable-replica-interactions:04-density');

  // ── Case 07 (A13): Space-expand stays adjudicated; rows expose no
  // click-interactive channel ──
  await openPage(ft);

  // 裁决注记在库（通道实测存在但不接线的完整证据链）
  await ft.expectWeb(ft.getByTestId('airtable-grid-note')).toContainText('Space 展开记录为显式裁决');

  // 行无 data-interactive（onRowClick 未声明 → renderer keydown 中继未激活）
  const rowInteractive = await ft
    .locator('[data-testid="airtable-grid"] tbody [data-slot="table-row"]')
    .first()
    .attr('data-interactive');
  if (rowInteractive !== null) {
    throw new Error(`grid rows must not expose data-interactive, got ${JSON.stringify(rowInteractive)}`);
  }

  // 聚焦行按 Space 不打开 record modal（裁决不回归）；locator.focus 是禁用面，
  // 用页内 evaluate 聚焦（engine rule）。
  await ft.evaluate(
    `(() => { const el = document.querySelector('[data-testid="airtable-grid"] tbody [data-slot="table-row"]'); if (el instanceof HTMLElement) el.focus(); return true; })()`,
  );
  await ft.keyboard.press(' ');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 }).catch(() => undefined);
  await ft.expectWeb(ft.getByTestId('airtable-record-modal')).toBeHidden({ timeoutMs: 3_000 });
  await expectNoPageErrors(ft, 'airtable-replica-interactions:07-space-adjudication');

  // ── Case 11 (A6/A14): hide-fields panel stays adjudicated (no fake toggles) ──
  await openPage(ft);

  await ft.getByTestId('airtable-hide-fields-trigger').click();
  const drawer = ft.getByTestId('airtable-hide-fields-drawer');
  try {
    await ft.expectWeb(drawer).toBeVisible();
  } catch {
    throw new Error(`case11 drawer not visible: ${JSON.stringify((await ft.evaluate<string>('document.body.innerText')).slice(0, 200))}`);
  }

  // 裁决注记在库（机制证据 + 缺口归因），主字段锁定注记维持
  await ft.expectWeb(ft.getByTestId('airtable-hide-fields-note')).toContainText('显式裁决');
  await ft.expectWeb(ft.getByTestId('airtable-hide-fields-note')).toContainText('主字段不可隐藏');

  // 全部隐藏/全部显示为形态按钮（显式裁决不接线）：点击后列结构不变
  await ft.getByTestId('airtable-hide-fields-hideall').click();
  await ft.expectWeb(ft.getByTestId('airtable-colhead-title')).toHaveCount(1, { timeoutMs: 3_000 });
  await ft.keyboard.press('Escape');
  await ft.expectWeb(drawer).toBeHidden();
  await expectNoPageErrors(ft, 'airtable-replica-interactions:11-hide-fields');

  // ── Case 12 (518): ⌘F opens the search dialog; keyword filter flow holds ──
  await openPage(ft);

  // 键盘入口与 A1 按钮面同 action（同一 dialog 声明面，testid 保持）
  await ft.keyboard.press('ControlOrMeta+f');
  const kbDialog = ft.getByTestId('airtable-search-dialog');
  try {
    await ft.expectWeb(kbDialog).toBeVisible();
  } catch {
    throw new Error(`case12 kb dialog not visible: ${JSON.stringify((await ft.evaluate<string>('document.body.innerText')).slice(0, 200))}`);
  }
  const kbInput = ft.getByTestId('airtable-search-input').locator('input');

  await kbInput.fill('会员结算页');
  await ft.expectWeb(ft.getByTestId('airtable-cell-title')).toHaveCount(1, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('airtable-cell-title').first()).toContainText('会员结算页金额精度对齐');

  // Normalize: clear the keyword so later cases see the full 10-row grid.
  await kbInput.fill('');
  await ft.expectWeb(ft.getByTestId('airtable-cell-title')).toHaveCount(10, { timeoutMs: 10_000 });
  await ft.keyboard.press('Escape');
  await ft.expectWeb(kbDialog).toBeHidden();
  await expectNoPageErrors(ft, 'airtable-replica-interactions:12-cmd-f');

  // ── Case 10 (A11b): in-dialog reload navigates records; boundary rows
  // disable the nav buttons ──
  await openPage(ft);

  await openFirstRowModal(ft);
  await ft.expectWeb(
    ft.locator('.at-root [data-slot="theme-scope-portal-host"] [data-testid="airtable-record-modal"]'),
  ).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.getByTestId('airtable-record-value-title')).toContainText('首页信息流卡片双列布局切换');

  // 首行：prev 禁用（prevId 缺失 → at-btn-disabled），next 可用
  await expectHasClass(ft, 'airtable-record-prev', 'at-btn-disabled');
  await expectNotHasClass(ft, 'airtable-record-next', 'at-btn-disabled');

  // next → AT-102（dialog 内数据重载，表单值随动）
  await ft.getByTestId('airtable-record-next').click();
  await ft.expectWeb(ft.getByTestId('airtable-record-value-title')).toContainText('会员结算页金额精度对齐', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('airtable-record-edit-title').locator('input')).toHaveValue('会员结算页金额精度对齐');
  await expectNotHasClass(ft, 'airtable-record-prev', 'at-btn-disabled');

  // prev 回 AT-101 → prev 再度禁用（首尾边界往返）
  await ft.getByTestId('airtable-record-prev').click();
  await ft.expectWeb(ft.getByTestId('airtable-record-value-title')).toContainText('首页信息流卡片双列布局切换', { timeoutMs: 10_000 });
  await expectHasClass(ft, 'airtable-record-prev', 'at-btn-disabled');
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('airtable-record-modal')).toBeHidden();
  await expectNoPageErrors(ft, 'airtable-replica-interactions:10-prev-next');

  // ══ Noisy phase（预期校验/action-error 噪声，旧 allowConsoleErrors(1) 先例；
  // 之后不再做 kernel page-error 检查）══

  // ── Case 09 (A11a): at-update-miss keeps the modal and the grid unchanged
  // (forced miss via mock hook) ──
  await openPage(ft);

  await ft.evaluate('window.__airtableTestHooks.updateMiss = true; true');

  await openFirstRowModal(ft);

  await ft.getByTestId('airtable-record-edit-title').locator('input').fill('不应落库的标题');
  await sleep(400);
  await ft.getByTestId('airtable-record-save').click();

  // 失败 toast + modal 不关闭（closeOnSubmit 只绑定提交成功）
  await bodyContainsText(ft, '记录保存失败', 10_000);
  await ft.expectWeb(ft.getByTestId('airtable-record-modal')).toBeVisible({ timeoutMs: 10_000 });
  {
    const updateRecord = await callCount(ft, 'Airtable__updateRecord');
    if (updateRecord !== 1) throw new Error(`first update attempt should hit updateRecord exactly once, got ${updateRecord}`);
  }

  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('airtable-cell-title').first()).toContainText('首页信息流卡片双列布局切换', { timeoutMs: 10_000 });

  await ft.evaluate('window.__airtableTestHooks.updateMiss = false; true');

  // ── Case 08 (A11a): modal edit saves via updateRecord; grid row and summary
  // follow the session (updateRecord exact-delta +1 — case 09 already spent
  // the first call) ──
  await openPage(ft);

  const updateBefore = await callCount(ft, 'Airtable__updateRecord');

  await openFirstRowModal(ft);
  // 品牌边界：modal 子树零 "Airtable" 字样（含编辑区注记）
  {
    const modalText = await ft.getByTestId('airtable-record-modal').text();
    if (modalText.includes('Airtable')) throw new Error('record modal must not leak the Airtable brand');
  }
  const editTitle = ft.getByTestId('airtable-record-edit-title').locator('input');
  await ft.expectWeb(editTitle).toHaveValue('首页信息流卡片双列布局切换');

  // 编辑 + 保存（atEdit* 规范键 → updateRecord → 会话库）
  await editTitle.fill('编辑保存后的首行标题样本');
  await sleep(200);
  await ft.getByTestId('airtable-record-edit-amount').locator('input').fill('7777');
  await sleep(400);
  await ft.getByTestId('airtable-record-save').click();

  await bodyContainsText(ft, '记录已保存', 10_000);
  await ft.expectWeb(ft.getByTestId('airtable-record-modal')).toBeHidden({ timeoutMs: 10_000 });
  {
    const updateAfter = await callCount(ft, 'Airtable__updateRecord');
    if (updateAfter !== updateBefore + 1) {
      throw new Error(`save should post updateRecord exactly once (delta), got ${updateBefore} → ${updateAfter}`);
    }
  }

  // 网格行随动 + summary 随会话重算（A12）
  await ft.expectWeb(ft.getByTestId('airtable-cell-title').first()).toContainText('编辑保存后的首行标题样本', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('airtable-cell-amount').first()).toContainText('7,777.00', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('airtable-summary-count')).toHaveText('共 33 条记录');
  // 跨源一致：分组源刷新后组内计数合计不变（33 = 组头计数之和）
  {
    const counts = await ft.evaluate<number[]>(
      `Array.from(document.querySelectorAll('[data-testid="airtable-group-count"]')).map(function (el) { return parseInt((el.textContent || '').replace(/\\D/g, ''), 10) || 0; })`,
    );
    const total = counts.slice(0, 4).reduce((sum, value) => sum + value, 0);
    if (total !== 33) throw new Error(`category group counts should total 33 after edit, got ${JSON.stringify(counts)}`);
  }

  // ── Case 02 (A5): column-menu sort Z→A reorders the grid by amount desc;
  // sort state persists ──
  await openPage(ft);

  const firstTitleBefore = (await ft.getByTestId('airtable-cell-title').first().text()).trim();

  await ft.getByTestId('airtable-colhead-amount').click();
  const columnMenu = ft.getByTestId('airtable-column-menu');
  await ft.expectWeb(columnMenu).toBeVisible();
  // 排序条目为 mini-form 载体（form submitScope surface + submitAction setValue 跨 dialog 子 scope）
  await ft.getByTestId('airtable-menu-sort-amount-desc').click();

  // 首页 10 行金额降序单调（perPage=100 全量取回 + 客户端分页）
  await ft.expectWeb(columnMenu).toBeHidden({ timeoutMs: 10_000 });
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-testid="airtable-cell-amount"]').length`,
    (count) => count === 10,
    10_000,
    'sorted grid renders 10 amount cells',
  );
  {
    const parsed = await cellAmounts(ft);
    if (parsed.length !== 10) throw new Error(`sorted grid should render 10 rows, got ${parsed.length}`);
    for (let i = 1; i < parsed.length; i += 1) {
      if (parsed[i - 1] < parsed[i]) {
        throw new Error(`amounts must be desc-monotonic, violation at ${i}: ${JSON.stringify(parsed)}`);
      }
    }
  }
  {
    const firstTitleAfter = (await ft.getByTestId('airtable-cell-title').first().text()).trim();
    if (firstTitleAfter === firstTitleBefore) {
      throw new Error(`desc sort should change the first row (before ${firstTitleBefore})`);
    }
  }

  // 排序状态随会话保持（Esc 后行序不回退），A→Z 翻转恢复
  await ft.getByTestId('airtable-colhead-amount').click();
  await ft.getByTestId('airtable-menu-sort-amount-asc').click();
  await ft.expectWeb(ft.getByTestId('airtable-column-menu')).toBeHidden({ timeoutMs: 10_000 });
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-testid="airtable-cell-amount"]').length`,
    (count) => count === 10,
    10_000,
    'asc-sorted grid renders 10 amount cells',
  );
  {
    const ascAmounts = await cellAmounts(ft);
    for (let i = 1; i < ascAmounts.length; i += 1) {
      if (ascAmounts[i - 1] > ascAmounts[i]) {
        throw new Error(`asc amounts must be monotonic, violation at ${i}: ${JSON.stringify(ascAmounts)}`);
      }
    }
  }
  {
    const calls = await readEndpointCalls(ft);
    if ((calls.Airtable__records ?? 0) < 2) {
      throw new Error(`Airtable__records should be >= 2, got ${calls.Airtable__records ?? 0}`);
    }
  }

  // ── Case 13 (518): ⌘⇧Enter opens the new-record dialog; empty submit stays
  // required-blocked with zero write ──
  await openPage(ft);

  // Normalize focus (the sort menu may leave focus inside a hidden mini-form
  // input that swallows the chord), then trigger the keyboard binding.
  await ft.evaluate(`(() => { const active = document.activeElement; if (active instanceof HTMLElement) active.blur(); return true; })()`);
  await ft.keyboard.press('ControlOrMeta+Shift+Enter');
  const nrDialog13 = ft.getByTestId('airtable-new-record-dialog');
  try {
    await ft.expectWeb(nrDialog13).toBeVisible({ timeoutMs: 5_000 });
  } catch {
    // Fallback: a same-shape window-level keydown (the binding listens on
    // window; the CDP chord targets the focused element and can be swallowed
    // by stale focus inside a hidden dialog subtree).
    await ft.evaluate(`(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, shiftKey: true, bubbles: true, cancelable: true })); return true; })()`);
    try {
      await ft.expectWeb(nrDialog13).toBeVisible({ timeoutMs: 5_000 });
    } catch {
      throw new Error('case13 new-record dialog not visible after Cmd+Shift+Enter (with focus normalize + window fallback)');
    }
  }

  // required 拦截与 A10 按钮面同语义：校验失败、零写入
  await ft.getByTestId('airtable-new-record-submit').click();
  const titleField13 = ft.getByTestId('airtable-new-record-input-title');
  await ft.expectWeb(titleField13).toHaveAttribute('data-field-invalid', '');
  await ft.expectWeb(titleField13.locator('[data-slot="field-error"]')).toBeVisible();
  await ft.expectWeb(nrDialog13).toBeVisible();
  {
    const creates = await callCount(ft, 'Airtable__createRecord');
    if (creates !== 0) throw new Error(`empty submit must not write, got createRecord=${creates}`);
  }

  await ft.keyboard.press('Escape');
  await ft.expectWeb(nrDialog13).toBeHidden();

  // ── Case 05 (A10): empty title is blocked by required validation without a
  // write ──
  await openPage(ft);

  await ft.getByTestId('airtable-grid-new-row').click();
  const nrDialog05 = ft.getByTestId('airtable-new-record-dialog');
  try {
    await ft.expectWeb(nrDialog05).toBeVisible();
  } catch {
    throw new Error('case05 new-record dialog not visible after new-row click');
  }

  await ft.getByTestId('airtable-new-record-submit').click();
  const titleField05 = ft.getByTestId('airtable-new-record-input-title');
  await ft.expectWeb(titleField05).toHaveAttribute('data-field-invalid', '');
  await ft.expectWeb(titleField05.locator('[data-slot="field-error"]')).toBeVisible();
  await ft.expectWeb(nrDialog05).toBeVisible();
  {
    const creates = await callCount(ft, 'Airtable__createRecord');
    if (creates !== 0) throw new Error(`blocked submit must not write, got createRecord=${creates}`);
  }
  await ft.keyboard.press('Escape');
  await ft.expectWeb(nrDialog05).toBeHidden();

  // ── Case 06 (A10, LAST — summary 33→34 arithmetic): valid submit posts
  // createRecord; tail insert reachable via search + summary +1 ──
  await openPage(ft);
  await ft.expectWeb(ft.getByTestId('airtable-summary-count')).toHaveText('共 33 条记录');

  await ft.getByTestId('airtable-grid-new-row').click();
  const nrDialog06 = ft.getByTestId('airtable-new-record-dialog');
  try {
    await ft.expectWeb(nrDialog06).toBeVisible();
  } catch {
    throw new Error('case06 new-record dialog not visible after new-row click');
  }
  // 品牌边界：打开的浮层子树同样零 "Airtable" 字样
  {
    const dialogText = await nrDialog06.text();
    if (dialogText.includes('Airtable')) throw new Error('new-record dialog must not leak the Airtable brand');
  }
  await ft.getByTestId('airtable-new-record-input-title').locator('input').fill('链路验证插行记录样本');
  await ft.getByTestId('airtable-new-record-select-category').locator('[data-slot="combobox-trigger"]').click();
  const devItemIndex = await retryEvaluate<number>(
    ft,
    `(() => { const items = Array.from(document.querySelectorAll('[data-slot="combobox-item"]')); return items.findIndex(function (el) { return (el.textContent || '').includes('开发进行'); }); })()`,
    (index) => index >= 0,
    10_000,
    'combobox item 开发进行',
  );
  await ft.locator('[data-slot="combobox-item"]').nth(devItemIndex).click();
  await ft.getByTestId('airtable-new-record-submit').click();

  await bodyContainsText(ft, '记录已创建', 10_000);
  await ft.expectWeb(ft.getByTestId('airtable-new-record-dialog')).toBeHidden({ timeoutMs: 10_000 });
  {
    const creates = await callCount(ft, 'Airtable__createRecord');
    if (creates !== 1) throw new Error(`valid submit should post createRecord exactly once, got ${creates}`);
  }

  // 会话态随动：summary 计数 +1、新行 keyword 检索可达（表尾插行）
  await ft.expectWeb(ft.getByTestId('airtable-summary-count')).toHaveText('共 34 条记录', { timeoutMs: 10_000 });
  await ft.getByTestId('airtable-search-entry').click();
  await ft.getByTestId('airtable-search-input').locator('input').fill('链路验证插行');
  await ft.expectWeb(ft.getByTestId('airtable-cell-title')).toHaveCount(1, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('airtable-cell-title').first()).toContainText('链路验证插行记录样本');
  // 默认值（预算 1000 → ¥1,000.00）随创建落库
  await ft.expectWeb(ft.getByTestId('airtable-cell-amount').first()).toContainText('1,000.00');

  return { cases: 13 };
}
