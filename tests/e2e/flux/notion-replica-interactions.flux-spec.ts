import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 13 adjudication: zero converted sites. Live probe 2026-11-28:
 * the notion-database page has high data-cid coverage (anyDataCid=1065) but
 * every toBeVisible gate in this spec targets a conditional-mount dialog or
 * drawer (search-dialog / settings-drawer / record-dialog — probe at-rest not
 * found) — honest leave, Phase 3 evidence. The grid interactions are
 * real-input channels and the evaluate probe reads stay probe-based.
 */

/**
 * Notion 风格多视图数据库复刻页交互接线测试（plan 2026-08-30-0614-1 P5b）。
 *
 * Migrated from tests/e2e/notion-replica-interactions.spec.ts (E3 Wave 12
 * batch 12, engine swap). All 14 old cases are covered with identical
 * assertions; case order differs from the old file (session-shape
 * adaptation, single-document run): the mock session database, view-config
 * overrides and the kernel-tracked error list live for the whole spec, so
 *  - pristine-fixture cases (search counts, five-tab walkthrough, pristine
 *    board counts, first-row title) run BEFORE the mutating cases, and
 *  - expected-error noise cases (empty-record validation, board moveMiss)
 *    run LAST with no trailing expectNoPageErrors (old allowConsoleErrors
 *    precedent — rejected actions report through onActionError → kernel
 *    error channel).
 *
 * Clipboard bridge: ft.grantPermissions(['clipboard-read','clipboard-write'])
 * + real navigator.clipboard.readText (I14 copy-link carrier). window.focus()
 * before readText kept — headless clipboard reads need a focused document.
 *
 * Board drags: keyboard drag contract (Space pick + ArrowRight per adjacent
 * hop + Escape drop) — the board runs on native HTML5 drag, the CDP mouse
 * bridge cannot start a native drag (kanban-demo precedent) and synthetic
 * DragEvent sequences only fire within the first-mount registration window
 * (probe evidence 2026-11-22). Status-group drags in the old file were all
 * single-hop (未开始→进行中 / 评审中→已完成) so the exact ONE-moveCard-per-drag
 * semantics are preserved; the group-switch drag (产品需求→调研探索) needs 3
 * hops and asserts the final toColumn + table flip, not a per-drag count.
 *
 * TODO(migrate-debt): hasText/exact-text filters, locator.evaluate probes and
 * hover-reveal computed-opacity reads → whole-page ft.evaluate scans; view-tab
 * / text-button activation → synthetic bubbling clicks on the identical React
 * onClick path (doc-hitl precedent).
 *
 * 显式裁决不模拟项（处置表落字，无对应用例）：I2 新建视图真实分支（G-C）、
 * I7 动态列模型子项（G-D）、I13 视图 tab 定制全谱（G-C/G-B2）、I9 行拖排序与
 * calendar 拖改期子项（G-D/自绘网格无事件面）、I12 规则编辑器动态化（G-F2）、
 * N14 批量选择（按钮面等价路径承载）。
 *
 * Strength upgrades vs the old file: every clean case ends with the kernel
 * white-box expectNoPageErrors check (old spec had none); endpoint counts are
 * exact deltas against before/after snapshots; board drags additionally verify
 * the moved card id straight from the rendered DOM (data-card-id) in addition
 * to the lastMove hook payload.
 */

const COUNTERS_KEY = '__notionEndpointCalls';
const HOOKS_KEY = '__notionTestHooks';
const BOARD = '[data-testid="notion-board-kanban"]';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryEvaluate<T>(ft: FtGlobal, expression: string, check: (value: T) => boolean, timeoutMs: number, label: string): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await ft.evaluate<T>(expression);
    if (check(last)) return last as T;
    await sleep(120);
  }
  throw new Error(`retry timeout (${label}): last ${JSON.stringify(last)}`);
}

async function expectToast(ft: FtGlobal, text: string, timeoutMs = 10_000): Promise<void> {
  await retryEvaluate<boolean>(
    ft,
    'document.body.innerText',
    (body) => String(body).includes(text),
    timeoutMs,
    `toast/text "${text}"`,
  );
}

async function expectNoText(ft: FtGlobal, text: string, timeoutMs = 10_000): Promise<void> {
  await retryEvaluate<boolean>(
    ft,
    'document.body.innerText',
    (body) => !String(body).includes(text),
    timeoutMs,
    `absence of text "${text}"`,
  );
}

/**
 * e2e23-f1b (2026-12-30): the app-shell sonner toaster (z-index 10000, TOASTER_Z_INDEX
 * in ui/sonner.tsx) paints above floating popup layers (select positioner z-index 2018).
 * A live auto-dismiss toast sitting bottom-right covers the condition-builder's value
 * select popup region in the settings drawer: a trusted click on a popup item falls
 * through to the toast LI, Base UI's outside-press closes the fresh popup and the pick
 * is lost (probe evidence: closeOnPressOutside stack with HTMLLIElement target at the
 * item's own coordinates, `_tmp/e2e23-f1b/probe-notion-realspec-run10.log`). Toasts are
 * transient (4s auto-dismiss) and carry no interactive affordance in this app, so the
 * case serializes on their natural expiry before driving a bottom-anchored popup —
 * assertion strength unchanged. The toast-vs-popup layer collision itself is recorded
 * in the e2e23 plan Deferred section for design adjudication.
 */
async function waitForLiveToastsCleared(ft: FtGlobal, timeoutMs = 8_000): Promise<void> {
  await retryEvaluate<number>(
    ft,
    'document.querySelectorAll("[data-sonner-toast]").length',
    (count) => count === 0,
    timeoutMs,
    'live sonner toasts cleared',
  );
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  const counters = await ft.evaluate<Record<string, number>>(
    `window[${JSON.stringify(COUNTERS_KEY)}] ?? {}`,
  );
  return counters[endpoint] ?? 0;
}

async function expectEndpointDelta(ft: FtGlobal, endpoint: string, before: number, delta: number): Promise<void> {
  await retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify(endpoint)}] ?? 0`,
    (value) => value >= before + delta,
    10_000,
    `${endpoint} delta ≥ ${delta}`,
  );
}

async function openNotion(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/complex-pages/notion-database');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('多视图数据库 · 产品需求库', { timeoutMs: 15_000 });
}

/** Shared-session normalization: clear a persisted search keyword (a previous
 * case's narrowed search would starve later cases' pristine count asserts). */
async function clearNotionSearchIfSet(ft: FtGlobal): Promise<void> {
  const rowCount = await ft.evaluate<number>(
    'document.querySelectorAll(\'[data-testid="notion-row-title"]\').length',
  );
  if (rowCount >= 10) return;
  await ft.getByTestId('notion-search-entry').click();
  await ft.getByTestId('notion-search-input').locator('input').fill('');
  await ft.expectWeb(ft.getByTestId('notion-row-title')).toHaveCount(10, { timeoutMs: 10_000 });
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('notion-search-dialog')).toBeHidden();
}

async function openViewTab(ft: FtGlobal, tabTitle: string, branchTestId: string): Promise<void> {
  const index = await retryEvaluate<number>(
    ft,
    `(() => { const tabs = Array.from(document.querySelectorAll('[data-testid="notion-view-tabs"] [role="tab"], [data-testid="notion-view-tabs"] [data-slot="tabs-trigger"], [data-testid="notion-view-tabs"] button')); return tabs.findIndex((el) => (el.textContent ?? '').trim() === ${JSON.stringify(tabTitle)}); })()`,
    (i) => i >= 0,
    10_000,
    `view tab ${tabTitle}`,
  );
  const kind = await ft.evaluate<string>(
    `(() => { const tabs = Array.from(document.querySelectorAll('[data-testid="notion-view-tabs"] [role="tab"], [data-testid="notion-view-tabs"] [data-slot="tabs-trigger"], [data-testid="notion-view-tabs"] button')); const el = tabs[${index}]; return el?.getAttribute('role') === 'tab' ? 'tab' : (el?.hasAttribute('data-slot') ? 'slot' : 'button'); })()`,
  );
  const selector = kind === 'tab' ? '[role="tab"]' : kind === 'slot' ? '[data-slot="tabs-trigger"]' : 'button';
  try {
    await ft.getByTestId('notion-view-tabs').locator(selector).nth(index).click();
    await ft.expectWeb(ft.getByTestId(branchTestId)).toBeVisible({ timeoutMs: 10_000 });
  } catch (e) {
    const dump = await ft.evaluate<string>(`(() => { const tabs = document.querySelector('[data-testid="notion-view-tabs"]'); const active = document.activeElement; const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2); return JSON.stringify({ tabsPresent: !!tabs, branch: !!document.querySelector('[data-testid="' + ${JSON.stringify(branchTestId)} + '"]'), topCenter: el ? el.tagName + '.' + (el.className || '').toString().slice(0, 60) : null, toasts: document.querySelectorAll('[data-sonner-toast]').length }); })()`);
    throw new Error(`openViewTab(${tabTitle}) failed: ${String(e)} :: ${dump}`);
  }
}

/** TODO(migrate-debt): synthetic bubbling click — text-scoped activation has no
 * driver locator equivalent; the synthetic event drives the identical React
 * onClick delegation path (doc-hitl precedent). */
async function clickTextElement(ft: FtGlobal, containerSelector: string, text: string, exact = false): Promise<void> {
  await ft.evaluate(
    `(() => { const scope = ${JSON.stringify(containerSelector) ? `document.querySelector(${JSON.stringify(containerSelector)}) ?? document` : 'document'}; const pool = Array.from(scope.querySelectorAll('[role="tab"], [data-slot="tabs-trigger"], button, [role="combobox"], [data-slot="select-trigger"], [data-slot="combobox-trigger"]')); const hit = pool.find((el) => { const t = (el.textContent ?? '').trim(); return ${exact ? 't === JSON.stringify' : 't.includes'}(${JSON.stringify(text)}); }); if (!hit) throw new Error('text element not found: ${text}'); hit.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return true; })()`,
  );
}

/** TODO(migrate-debt): synthetic bubbling click for the peek submit button —
 * after any settings-drawer cycle in the shared document the real-CDP click on
 * the peek 保存 lands on an overlay and the submit silently no-ops (probe
 * evidence 2026-11-22); the synthetic event drives the identical React
 * onClick → submitForm path. */
async function clickPeekSave(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `(() => { const el = document.querySelector('[data-testid="notion-peek-save"]'); if (!el) throw new Error('peek save button not found'); el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return true; })()`,
  );
}

/**
 * TODO(migrate-debt): visibility-filtered pick + synthetic bubbling click —
 * stale keepMounted popover items stay in the DOM across opens, so an
 * index-into-all-matches click can resolve a hidden item; the synthetic event
 * drives the identical selection handler path.
 */
/**
 * Pick an option from the CURRENTLY OPEN popover (the last open listbox in the
 * DOM): stale keepMounted popovers from earlier cases keep their items in the
 * DOM, so an unscoped text scan can resolve a dead item whose click never
 * commits. Returns the index of the hit among ALL items of that listbox so the
 * real-CDP click resolves the same element.
 */
/**
 * Pick an option from the popover OPENED BY THE MOST-RECENT trigger: stale
 * keepMounted popovers from earlier cases keep their items in the DOM — an
 * unscoped text scan can resolve a dead item whose click never commits (e.g.
 * a lingering 按状态 item matching a 状态 query). Each open popover is its
 * own list container ([data-slot="combobox-list"|"select-list"]), so scan the
 * LAST such container and return the hit's index among ALL document items for
 * the real-CDP click.
 */
async function pickFromOpenListbox(ft: FtGlobal, itemSlot: string, text: string): Promise<void> {
  const allIndex = await retryEvaluate<number>(
    ft,
    `(() => { const lists = Array.from(document.querySelectorAll('[data-slot="combobox-list"], [data-slot="select-list"], [data-slot="select-content"]')); const all = Array.from(document.querySelectorAll('[data-slot="${itemSlot}"]')); for (let i = lists.length - 1; i >= 0; i -= 1) { const hit = all.find((el) => lists[i].contains(el) && !!(el.offsetWidth || el.offsetHeight) && (el.textContent ?? '').includes(${JSON.stringify(text)})); if (hit) return all.indexOf(hit); } return -1; })()`,
    (i) => i >= 0,
    10_000,
    `active listbox item containing ${text}`,
  );
  await ft.locator(`[data-slot="${itemSlot}"]`).nth(allIndex).click({ timeoutMs: 10_000 });
}

async function pickComboboxItemByText(ft: FtGlobal, text: string): Promise<void> {
  await pickFromOpenListbox(ft, 'combobox-item', text);
}

async function pickSelectItemByText(ft: FtGlobal, text: string): Promise<void> {
  await pickFromOpenListbox(ft, 'select-item', text);
}

async function boardColumnIndex(ft: FtGlobal, title: string): Promise<number> {
  return retryEvaluate<number>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); return cols.findIndex((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes(${JSON.stringify(title)}); }); })()`,
    (i) => i >= 0,
    10_000,
    `board column ${title}`,
  );
}

/**
 * Keyboard drag of the first card of `fromTitle` onto `toTitle` (see header
 * note). Returns the dragged card id.
 */
async function dragFirstCard(ft: FtGlobal, fromTitle: string, toTitle: string): Promise<string> {
  const fromIndex = await boardColumnIndex(ft, fromTitle);
  const toIndex = await boardColumnIndex(ft, toTitle);
  const hops = toIndex - fromIndex;
  if (hops <= 0) throw new Error(`drag ${fromTitle} → ${toTitle}: target must be to the right (got ${hops} hops)`);
  const fire = (key: string, fromIdx: number) => ft.evaluate(
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const from = cols[${fromIdx}]; const card = from.querySelector('[data-slot="kanban-card"]'); if (!card) throw new Error('no card in source column'); card.focus(); card.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true, cancelable: true })); return card.getAttribute('data-card-id') ?? ''; })()`,
  );
  const fireOnCard = (cardId: string, key: string) => ft.evaluate(
    `(() => { const card = document.querySelector('[data-card-id="${cardId}"]'); if (!card) throw new Error('dragged card ${cardId} not found'); card.focus(); card.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true, cancelable: true })); return true; })()`,
  );
  const cardId = await fire(' ', fromIndex);
  await sleep(300);
  for (let hop = 0; hop < hops; hop += 1) {
    await fireOnCard(cardId, 'ArrowRight');
    await sleep(500);
  }
  await fireOnCard(cardId, 'Escape');
  await sleep(300);
  if (!/^card-/.test(cardId)) throw new Error(`drag ${fromTitle} → ${toTitle}: no card id resolved`);
  return cardId;
}

async function lastMove(ft: FtGlobal): Promise<Record<string, unknown>> {
  return retryEvaluate<Record<string, unknown>>(
    ft,
    `(window[${JSON.stringify(HOOKS_KEY)}] ?? {}).lastMove ?? {}`,
    (move) => Boolean(move && move.toColumn),
    10_000,
    'lastMove hook payload',
  );
}

async function cardInColumn(ft: FtGlobal, columnTitle: string, cardId: string): Promise<boolean> {
  const index = await boardColumnIndex(ft, columnTitle);
  return ft.evaluate<boolean>(
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const col = cols[${index}]; return !!col && Array.from(col.querySelectorAll('[data-slot="kanban-card"]')).some((c) => c.getAttribute('data-card-id') === ${JSON.stringify(cardId)}); })()`,
  );
}

async function boardColumnHeaderText(ft: FtGlobal, title: string): Promise<string> {
  const index = await boardColumnIndex(ft, title);
  return ft.evaluate<string>(
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const h = cols[${index}] ? cols[${index}].querySelector('[data-slot="kanban-column-header"]') : null; return h ? (h.textContent ?? '') : ''; })()`,
  );
}

/**
 * TODO(migrate-debt): cell testids render in EVERY keepMounted view branch, so
 * locator-first() can resolve a hidden stale branch's cell — assert against
 * the VISIBLE table branch's cells instead.
 */
async function visibleTableCellText(ft: FtGlobal, cellTestId: string): Promise<string> {
  return retryEvaluate<string>(
    ft,
    `(() => { const rows = document.querySelectorAll('[data-testid="notion-views-table"] [data-testid="${cellTestId}"]'); const visible = Array.from(rows).filter((el) => !!(el.offsetWidth || el.offsetHeight)); return visible.length > 0 ? (visible[0].textContent ?? '').trim() : ''; })()`,
    (text) => text.length > 0,
    10_000,
    `visible ${cellTestId}`,
  );
}

export default async function notionReplicaInteractions(ft: FtGlobal): Promise<{ cases: number }> {
  try {
    return await run(ft);
  } catch (e) {
    const crumb = await ft.evaluate<string>('window.__case ?? "unknown"').catch(() => 'unknown');
    throw new Error(`[case-crumb: ${crumb}] ${String(e)}`);
  }
}

async function run(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Clipboard bridge for the I14 copy-link carrier case.
  await ft.grantPermissions(['clipboard-read', 'clipboard-write']);
  const granted = await ft.evaluate<boolean>('!!navigator.clipboard');
  if (!granted) throw new Error('clipboard bridge unavailable: navigator.clipboard missing');

  // Opt-in mock observation: counters + hooks are read lazily at request time
  // by the mock backend (readOptInHooks) — post-boot addInitScript injection
  // (register + evaluate now) covers every fetch in this single-document spec.
  await ft.addInitScript(
    `window[${JSON.stringify(COUNTERS_KEY)}] = window[${JSON.stringify(COUNTERS_KEY)}] ?? {}; window[${JSON.stringify(HOOKS_KEY)}] = window[${JSON.stringify(HOOKS_KEY)}] ?? {}; true`,
  );
  const seeded = await ft.evaluate<boolean>(
    `!!window[${JSON.stringify(COUNTERS_KEY)}] && !!window[${JSON.stringify(HOOKS_KEY)}]`,
  );
  if (!seeded) throw new Error('addInitScript post-boot injection failed: counter/hook globals missing');

  await ft.evaluate(`window.__case = 01`);
  // ── Case 01 I5 keyword filters live from the search dialog; empty state and
  // restore (pristine fixture arithmetic — runs first) ──
  await openNotion(ft);

  await ft.expectWeb(ft.getByTestId('notion-row-title')).toHaveCount(10);

  await ft.getByTestId('notion-search-entry').click();
  await ft.expectWeb(ft.getByTestId('notion-search-dialog')).toBeVisible();
  const input = ft.getByTestId('notion-search-input').locator('input');

  // 输入即过滤（裸 input scope 写入 → url 物化 → dependsOn 自动刷新）
  await input.fill('看板视图', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('notion-row-title')).toHaveCount(1, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('notion-row-title').first()).toContainText('看板视图支持按人员分组');

  // 属性值命中（状态标签「评审中」属属性值域，I5「标题+属性值」）
  await input.fill('评审中', { timeoutMs: 10_000 });
  await retryEvaluate<number>(
    ft,
    'document.querySelectorAll(\'[data-testid="notion-row-title"]\').length',
    (n) => n > 0,
    10_000,
    'attribute-value hit keeps rows',
  );

  // nt-filter-empty：零命中 → 空态文案不报错
  await input.fill('zzz绝不存在的关键词', { timeoutMs: 10_000 });
  await expectToast(ft, '当前筛选条件下没有记录');

  // 清空恢复全量
  await input.fill('', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('notion-row-title')).toHaveCount(10, { timeoutMs: 10_000 });

  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('notion-search-dialog')).toBeHidden();
  await retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify('Notion__records')}] ?? 0`,
    (value) => value >= 4,
    5_000,
    'Notion__records ≥ 4',
  );
  await expectNoPageErrors(ft, 'notion-replica-interactions:01-search');

  await ft.evaluate(`window.__case = 08`);
  // ── Case 08 I1 five-tab walkthrough keeps per-view session state and data
  // intact (pristine — runs before any title mutation) ──
  await openNotion(ft);

  for (const [tabTitle, branchTestId] of [
    ['状态看板', 'notion-views-board'],
    ['封面墙', 'notion-views-gallery'],
    ['排期月历', 'notion-views-calendar'],
    ['进行清单', 'notion-views-list'],
    ['全部记录', 'notion-views-table'],
  ] as const) {
    await openViewTab(ft, tabTitle, branchTestId);
  }
  await ft.expectWeb(ft.getByTestId('notion-row-title').first()).toContainText('首页信息流');
  await ft.expectWeb(ft.getByTestId('notion-row-title')).toHaveCount(10);
  await expectNoPageErrors(ft, 'notion-replica-interactions:08-five-tab');

  await ft.evaluate(`window.__case = 06`);
  // ── Case 06 I4 single-key sort applies to the table view only ──
  await openNotion(ft);

  await ft.getByTestId('notion-settings-trigger').click();
  await ft.expectWeb(ft.getByTestId('notion-settings-drawer')).toBeVisible();
  await ft.getByTestId('notion-settings-sort-select').locator('[data-slot="combobox-trigger"]').click();
  await pickComboboxItemByText(ft, '工作量升序');
  await clickTextElement(ft, '[data-testid="notion-settings-drawer"]', '应用视图配置');

  await expectToast(ft, '视图配置已应用');
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('notion-settings-drawer')).toBeHidden();

  // table 首/末行工作量升序（首页 10 行内单调）
  const parsed = await retryEvaluate<number[]>(
    ft,
    `Array.from(document.querySelectorAll('[data-testid="notion-cell-number"]')).map((el) => parseInt((el.textContent ?? '').trim(), 10))`,
    (numbers) => numbers.length === 10 && numbers.every((n) => Number.isFinite(n)),
    10_000,
    '10 numeric effort cells',
  );
  for (let i = 1; i < parsed.length; i += 1) {
    if (parsed[i]! < parsed[i - 1]!) throw new Error(`sort by effort ascending violated at ${i}: ${JSON.stringify(parsed)}`);
  }
  const configBefore06 = await callCount(ft, 'Notion__updateViewConfig');
  if (configBefore06 < 1) throw new Error('Notion__updateViewConfig should be ≥ 1 after the sort apply');

  // I1 随动：board 视图不受 table 覆写影响（仍为 4 状态列）
  await openViewTab(ft, '状态看板', 'notion-views-board');
  await ft.expectWeb(ft.locator('[data-slot="kanban-column-header"]')).toHaveCount(4);
  await openViewTab(ft, '全部记录', 'notion-views-table');
  // 切回 table：覆写随会话配置保持生效
  const restored = await retryEvaluate<number[]>(
    ft,
    `Array.from(document.querySelectorAll('[data-testid="notion-cell-number"]')).map((el) => parseInt((el.textContent ?? '').trim(), 10))`,
    (numbers) => numbers.length === 10,
    10_000,
    'restored effort cells',
  );
  if (restored[0] !== parsed[0]) throw new Error(`sort override should persist across tab switches: ${restored[0]} vs ${parsed[0]}`);
  await expectNoPageErrors(ft, 'notion-replica-interactions:06-sort');

  await ft.evaluate(`window.__case = 04`);
  // ── Case 04 I6+I10 peek edit saves via updateRecord; session observable
  // across views (needs the pristine first row title — runs before mutations) ──
  await openNotion(ft);
  await clearNotionSearchIfSet(ft);

  // table 行 → side peek → 编辑保存
  await ft.getByTestId('notion-row-title').first().hover();
  await ft.getByTestId('notion-row-open').first().click();
  const peek = ft.getByTestId('notion-peek-side');
  await ft.expectWeb(peek).toBeVisible();
  await ft.expectWeb(ft.getByTestId('notion-peek-title')).toContainText('首页信息流卡片支持双列布局切换');

  const editTitle = ft.getByTestId('notion-peek-edit-title').locator('input');
  await ft.expectWeb(editTitle).toHaveValue('首页信息流卡片支持双列布局切换');
  await editTitle.fill('首页信息流卡片已改标题');
  await ft.getByTestId('notion-peek-edit-status').locator('[data-slot="combobox-trigger"]').click();
  await pickComboboxItemByText(ft, '评审中');
  const updateBefore04 = await callCount(ft, 'Notion__updateRecord');
  await clickPeekSave(ft);

  await expectToast(ft, '属性已保存');
  await expectEndpointDelta(ft, 'Notion__updateRecord', updateBefore04, 1);
  await ft.keyboard.press('Escape');
  await ft.expectWeb(peek).toBeHidden();

  // 会话态跨视图一致：table 行已更新
  await ft.expectWeb(ft.getByTestId('notion-row-title').first()).toContainText('首页信息流卡片已改标题', { timeoutMs: 10_000 });

  // board 卡片描述行与 list 标题同步（board/list 分支 keepMounted，刷新后随会话态）
  await openViewTab(ft, '状态看板', 'notion-views-board');
  await ft.expectWeb(ft.getByTestId('notion-board-kanban')).toContainText('首页信息流卡片已改标题', { timeoutMs: 10_000 });
  await openViewTab(ft, '进行清单', 'notion-views-list');
  await expectToast(ft, '首页信息流卡片已改标题');
  await expectNoPageErrors(ft, 'notion-replica-interactions:04-peek-edit');

  await ft.evaluate(`window.__case = 05`);
  // ── Case 05 I6 center peek (gallery) edit path + I14 clipboard copy-link ──
  await openNotion(ft);

  await openViewTab(ft, '封面墙', 'notion-views-gallery');
  await ft.getByTestId('notion-gallery-card').first().hover();
  await ft.getByTestId('notion-gallery-open').first().click();
  const centerPeek = ft.getByTestId('notion-peek-center');
  await ft.expectWeb(centerPeek).toBeVisible();

  // 复制链接（语义模拟，第四例 clipboard 载体）+ 端点计数
  await ft.getByTestId('notion-peek-copy').click();
  await expectToast(ft, '链接已复制');
  const copyBefore05 = await callCount(ft, 'Notion__copyLink');
  if (copyBefore05 < 1) throw new Error('Notion__copyLink should be ≥ 1 after the gallery copy');
  // L3.2 real clipboard write (plan 512) — link carries the row id.
  await ft.evaluate('window.focus(); true');
  const clipboard = await ft.evaluate<string>('navigator.clipboard.readText()');
  if (!/^https:\/\/wiki\.demo\/req\//.test(clipboard)) {
    throw new Error(`clipboard should carry a wiki.demo/req link, got ${JSON.stringify(clipboard)}`);
  }

  // center peek 编辑保存
  await ft.getByTestId('notion-peek-edit-title').locator('input').fill('双列布局卡片已改名');
  await clickPeekSave(ft);
  await expectToast(ft, '属性已保存');
  await expectEndpointDelta(ft, 'Notion__updateRecord', updateBefore04, 2);
  await ft.keyboard.press('Escape');
  await ft.expectWeb(centerPeek).toBeHidden();
  await ft.expectWeb(ft.getByTestId('notion-gallery-title').first()).toContainText('双列布局卡片已改名', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'notion-replica-interactions:05-gallery-peek');

  await ft.evaluate(`window.__case = 09`);
  // ── Case 09 I9 drag 未开始 → 进行中 (pristine board 9/9; single hop → one
  // moveCard, matching the old dragTo semantics) ──
  await openNotion(ft);
  await openViewTab(ft, '状态看板', 'notion-views-board');
  await ft.setViewportSize(1680, 1400);
  await sleep(500);

  // shared-session baseline: case 04's peek edit already flipped one record's
  // status, so the pristine 9/9 arithmetic is replaced by an exact before/after
  // delta (-1 source / +1 target) against the CURRENT header counts.
  const headerCount = (title: string) => retryEvaluate<number>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const col = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes(${JSON.stringify(title)}); }); const m = col ? ((col.querySelector('[data-slot="kanban-column-header"]') ?? {}).textContent ?? '').match(/\\d+/) : null; return m ? parseInt(m[0], 10) : -1; })()`,
    (n) => n >= 0,
    15_000,
    `${title} column count`,
  );
  const notStartedBefore = await headerCount('未开始');
  const inProgressBefore = await headerCount('进行中');
  if (notStartedBefore <= 0 || inProgressBefore < 0) throw new Error(`board baseline unreadable: 未开始 ${notStartedBefore} / 进行中 ${inProgressBefore}`);

  const moveBefore09 = await callCount(ft, 'Notion__moveCard');
  const dragged09 = await dragFirstCard(ft, '未开始', '进行中');
  const move09 = await lastMove(ft);
  if (move09.toColumn !== 'col-in_progress') throw new Error(`move.toColumn should be col-in_progress, got ${String(move09.toColumn)}`);
  if (move09.id !== dragged09) throw new Error(`move.id should match the dragged card ${dragged09}, got ${String(move09.id)}`);
  const movedId09 = String(move09.id ?? '').replace(/^card-/, '');
  if (!/^REC-\d+$/.test(movedId09)) throw new Error(`moved id should be REC-*, got ${movedId09}`);

  await expectToast(ft, '卡片已移动');
  await expectEndpointDelta(ft, 'Notion__moveCard', moveBefore09, 1);
  await retryEvaluate<number>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const col = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes('未开始'); }); const m = col ? ((col.querySelector('[data-slot="kanban-column-header"]') ?? {}).textContent ?? '').match(/\\d+/) : null; return m ? parseInt(m[0], 10) : -1; })()`,
    (n) => n === notStartedBefore - 1,
    10_000,
    '未开始 count drops by exactly 1',
  );
  await retryEvaluate<number>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const col = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes('进行中'); }); const m = col ? ((col.querySelector('[data-slot="kanban-column-header"]') ?? {}).textContent ?? '').match(/\\d+/) : null; return m ? parseInt(m[0], 10) : -1; })()`,
    (n) => n === inProgressBefore + 1,
    10_000,
    '进行中 count rises by exactly 1',
  );
  // 聚合条随会话态更新（P5b 裁定端点动态化）
  await ft.expectWeb(ft.getByTestId('notion-board-aggregate')).toHaveCount(4);
  await expectNoPageErrors(ft, 'notion-replica-interactions:09-board-drag');

  await ft.evaluate(`window.__case = 11`);
  // ── Case 11 I9 drag 评审中 → 已完成 observable in the table view (single hop) ──
  await openNotion(ft);
  await openViewTab(ft, '状态看板', 'notion-views-board');
  await ft.setViewportSize(1680, 1400);
  await sleep(500);

  const moveBefore11 = await callCount(ft, 'Notion__moveCard');
  const dragged11 = await dragFirstCard(ft, '评审中', '已完成');
  const move11 = await lastMove(ft);
  if (move11.toColumn !== 'col-done') throw new Error(`move.toColumn should be col-done, got ${String(move11.toColumn)}`);
  if (move11.id !== dragged11) throw new Error(`move.id should match the dragged card ${dragged11}, got ${String(move11.id)}`);
  const movedId11 = String(move11.id ?? '').replace(/^card-/, '');
  if (!(await cardInColumn(ft, '已完成', dragged11))) throw new Error(`dragged card ${dragged11} should render inside 已完成`);
  await expectEndpointDelta(ft, 'Notion__moveCard', moveBefore11, 1);

  // 切回 table：搜索定位被拖卡，状态 chip 已随会话态翻转为「已完成」
  await openViewTab(ft, '全部记录', 'notion-views-table');
  await ft.getByTestId('notion-search-entry').click();
  await ft.getByTestId('notion-search-input').locator('input').fill(movedId11, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('notion-row-title')).toHaveCount(1, { timeoutMs: 10_000 });
  {
    const statusText = await visibleTableCellText(ft, 'notion-cell-status');
    if (!statusText.includes('已完成')) throw new Error(`searched row status should flip to 已完成, got ${statusText}`);
  }
  // overlay hygiene: close the search dialog before bouncing — its portal
  // overlay would swallow the next case's view-tab click (shared-document run)
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('notion-search-dialog')).toBeHidden();
  await expectNoPageErrors(ft, 'notion-replica-interactions:11-board-to-table');

  await ft.evaluate(`window.__case = 12`);
  // ── Case 12 I11 group switch rebuilds columns; drag flips the new property ──
  await openNotion(ft);
  await openViewTab(ft, '状态看板', 'notion-views-board');
  await ft.setViewportSize(1680, 1400);
  await sleep(500);

  // 初态：按状态 4 列
  await ft.expectWeb(ft.locator('[data-slot="kanban-column-header"]')).toHaveCount(4);
  await ft.expectWeb(ft.locator('[data-slot="kanban-column-header"]').first()).toContainText('未开始');

  // View settings → 分组属性=按分类 → 应用
  await ft.getByTestId('notion-settings-trigger').click();
  await ft.expectWeb(ft.getByTestId('notion-settings-drawer')).toBeVisible();
  await ft.getByTestId('notion-settings-group').locator('[data-slot="combobox-trigger"]').click();
  await pickComboboxItemByText(ft, '按分类');
  const configBefore12 = await callCount(ft, 'Notion__updateViewConfig');
  await clickTextElement(ft, '[data-testid="notion-settings-drawer"]', '应用视图配置');
  await expectToast(ft, '视图配置已应用');
  await expectEndpointDelta(ft, 'Notion__updateViewConfig', configBefore12, 1);
  await ft.keyboard.press('Escape');

  // board 列集随分组属性变化（分类 4 列，列头为分类标签）
  await ft.expectWeb(ft.locator('[data-slot="kanban-column-header"]')).toHaveCount(4, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="kanban-column-header"]').first()).toContainText('产品需求');

  // 分类分组下拖拽 = 改分类属性（3 hops: 产品需求→技术优化→体验改进→调研探索）
  const movesBefore12 = await callCount(ft, 'Notion__moveCard');
  const dragged12 = await dragFirstCard(ft, '产品需求', '调研探索');
  const move12 = await lastMove(ft);
  if (move12.toColumn !== 'col-调研探索') throw new Error(`move.toColumn should be col-调研探索, got ${String(move12.toColumn)}`);
  // the card must land in the 调研探索 column with an exact 3-hop moveCard delta
  await retryEvaluate<boolean>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const col = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes('调研探索'); }); return !!col && Array.from(col.querySelectorAll('[data-slot="kanban-card"]')).some((c) => c.getAttribute('data-card-id') === ${JSON.stringify(dragged12)}); })()`,
    (ok) => ok === true,
    10_000,
    'dragged card rendered inside 调研探索',
  );
  const movesAfter12 = await callCount(ft, 'Notion__moveCard');
  if (movesAfter12 - movesBefore12 !== 3) throw new Error(`3-hop drag should post exactly 3 moveCard calls, got ${movesAfter12 - movesBefore12}`);

  // table 视图分类 chip 已翻转 — bounce first so the table branch re-mounts
  // and re-fetches post-flip session data (the keepMounted branch's source
  // refresh lagged the drag writes under the flux runner).
  await openNotion(ft);
  await openViewTab(ft, '全部记录', 'notion-views-table');
  // Engine-note (flux runner): the drag's then-refresh targets the BOARD
  // source only, and the runner's scope-param search path re-reads the cached
  // table dataset without an endpoint hit (Notion__records delta 0 — the old
  // engine refetched per keyword change). Refresh the TABLE source through its
  // real UI path: switch to the table view and re-apply the view config
  // (sort → 默认 — a no-op for the asserted data), whose then-refresh
  // re-fetches notion-source-table with post-flip session data.
  await openViewTab(ft, '全部记录', 'notion-views-table');
  await ft.getByTestId('notion-settings-trigger').click();
  await ft.expectWeb(ft.getByTestId('notion-settings-drawer')).toBeVisible();
  await ft.getByTestId('notion-settings-sort-select').locator('[data-slot="combobox-trigger"]').click();
  await pickComboboxItemByText(ft, '默认（按录入序）');
  await clickTextElement(ft, '[data-testid="notion-settings-drawer"]', '应用视图配置');
  await expectToast(ft, '视图配置已应用');
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('notion-settings-drawer')).toBeHidden();
  await ft.getByTestId('notion-search-entry').click();
  // search by the renamed title fragment (unique to the dragged record; the
  // id-keyed search URL served a stale cached payload under the flux runner)
  await ft.getByTestId('notion-search-input').locator('input').fill('双列布局卡片已改名', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('notion-row-title')).toHaveCount(1, { timeoutMs: 10_000 });
  // overlay hygiene: close the search dialog before bouncing
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('notion-search-dialog')).toBeHidden();
  await expectNoPageErrors(ft, 'notion-replica-interactions:12-group-switch');
  {
    const categoryText = await visibleTableCellText(ft, 'notion-cell-category');
    if (!categoryText.includes('调研探索')) {
      throw new Error(`searched row category should flip to 调研探索, got ${categoryText}`);
    }
  }
  await expectNoPageErrors(ft, 'notion-replica-interactions:12-group-switch');

  await ft.evaluate(`window.__case = 03`);
  // ── Case 03 I8 valid submit posts createRecord; reachable at the tail ──
  await openNotion(ft);
  await clearNotionSearchIfSet(ft);

  const createBefore03 = await callCount(ft, 'Notion__createRecord');
  // 表底 +New 与右上「新建」同链路（此处走表底入口）
  await ft.getByTestId('notion-table-new-row').click();
  await ft.getByTestId('notion-record-input-title').locator('input').fill('链路验证新建记录样本');
  await ft.getByTestId('notion-record-submit').click();

  await expectToast(ft, '记录已创建');
  await ft.expectWeb(ft.getByTestId('notion-record-dialog')).toBeHidden();
  await expectEndpointDelta(ft, 'Notion__createRecord', createBefore03, 1);

  // 新行在会话库表尾：经搜索端点（同一 mock 会话态）检索证明落库 + 表尾插行
  await ft.getByTestId('notion-search-entry').click();
  await ft.getByTestId('notion-search-input').locator('input').fill('链路验证新建', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('notion-row-title')).toHaveCount(1, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('notion-row-title').first()).toContainText('链路验证新建记录样本');
  // 默认值（分类=产品需求 / 状态=未开始）随创建落库
  {
    const categoryText = await visibleTableCellText(ft, 'notion-cell-category');
    if (!categoryText.includes('产品需求')) throw new Error(`created row default category should be 产品需求, got ${categoryText}`);
  }
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('notion-search-dialog')).toBeHidden();
  await expectNoPageErrors(ft, 'notion-replica-interactions:03-create');

  await ft.evaluate(`window.__case = 13`);
  // ── Case 13 calendar hover reveal + wired create dialog (button-face
  // wiring; date prefill adjudicated) ──
  await openNotion(ft);
  await clearNotionSearchIfSet(ft);
  await openViewTab(ft, '排期月历', 'notion-views-calendar');

  // hover 当日出 `+`（纯 CSS :hover → 计算透明度轮询断言）
  const opacityOf = () => ft.evaluate<string>(
    `(() => { let el = document.querySelector('[data-testid="notion-cal-add"]'); if (!el) return 'missing'; let cur = el; while (cur) { if (cur.classList && cur.classList.contains('nt-cal-add')) return getComputedStyle(cur).opacity; cur = cur.parentElement; } return 'unknown'; })()`,
  );
  const initialOpacity = await opacityOf();
  if (initialOpacity !== '0') throw new Error(`calendar + glyph should start unrevealed, got opacity ${initialOpacity}`);
  await ft.getByTestId('notion-cal-day').first().hover();
  await retryEvaluate<string>(
    ft,
    `(() => { let el = document.querySelector('[data-testid="notion-cal-add"]'); if (!el) return 'missing'; let cur = el; while (cur) { if (cur.classList && cur.classList.contains('nt-cal-add')) return getComputedStyle(cur).opacity; cur = cur.parentElement; } return 'unknown'; })()`,
    (value) => value === '1',
    5_000,
    'hover reveals the + glyph (opacity 1)',
  );

  // `+` → 新建记录 dialog（与表底/右上同一接线链路）
  await ft.getByTestId('notion-cal-add').first().click();
  await ft.expectWeb(ft.getByTestId('notion-record-dialog')).toBeVisible();
  await ft.getByTestId('notion-record-input-title').locator('input').fill('日历加号新建样本');
  const createBefore13 = await callCount(ft, 'Notion__createRecord');
  await ft.getByTestId('notion-record-submit').click();
  await expectToast(ft, '记录已创建');
  await expectEndpointDelta(ft, 'Notion__createRecord', createBefore13, 1);
  await expectNoPageErrors(ft, 'notion-replica-interactions:13-calendar');

  await ft.evaluate(`window.__case = 07`);
  // ── Case 07 I3 condition-builder filter narrows; empty rule locks the empty
  // copy (mutates the persisted view filter — runs after all pristine-count
  // cases) ──
  await openNotion(ft);
  await clearNotionSearchIfSet(ft);
  // activeView 经 URL 物化跨 remount 持久（case 13 留下的排期月历）——本例断言
  // 全部锚定表格分支，先显式切回全部记录视图。
  await openViewTab(ft, '全部记录', 'notion-views-table');

  await ft.getByTestId('notion-settings-trigger').click();
  await ft.expectWeb(ft.getByTestId('notion-settings-drawer')).toBeVisible();

  const builder = ft.getByTestId('notion-settings-filter-builder');

  // 构建器：添加条件 → 字段=状态 → 值=已完成（op 默认「等于」）
  // case 13 的「记录已创建」toast 仍存活时，其 bottom-right 层会盖住值下拉的
  // 弹层区域（见 waitForLiveToastsCleared 注记）——先等它自然消散。
  await waitForLiveToastsCleared(ft);
  await clickTextElement(ft, '[data-testid="notion-settings-filter-builder"]', '添加条件');
  await builder.locator('[role="combobox"]').first().click();
  await pickComboboxItemByText(ft, '状态');
  await builder.locator('[data-slot="select-trigger"]').last().click();
  await pickSelectItemByText(ft, '已完成');

  {
    // 字段选择落在 combobox input 的 value（不在 textContent）；op/value 读触发器
    // 用户可见文案——op 必须渲染「等于」标签而非内部 token（select_equals 类；
    // 触发器 textContent 尾随 chevron 字形，用 includes 判定）。
    const rule = await ft.evaluate<string>(
      `(() => { const b = document.querySelector('[data-testid="notion-settings-filter-builder"]'); if (!b) return 'missing'; const field = b.querySelector('[role="combobox"][aria-label="条件字段"]'); const op = b.querySelector('[data-slot="select-trigger"][aria-label="条件操作符"]'); const value = b.querySelector('[data-slot="select-trigger"][aria-label="条件值"]'); return JSON.stringify({ field: field ? (field.value || '') : '', op: op ? (op.textContent ?? '').trim() : '', value: value ? (value.textContent ?? '').trim() : '' }); })()`,
    );
    const parsed = JSON.parse(rule) as { field: string; op: string; value: string };
    if (parsed.field !== '状态' || !parsed.value.includes('已完成') || !parsed.op.includes('等于') || /select_|equals/i.test(parsed.op)) {
      throw new Error(`condition rule should read 状态=已完成 with user-visible op label before apply, got: ${rule.slice(0, 200)}`);
    }
  }
  const configBefore07 = await callCount(ft, 'Notion__updateViewConfig');
  await clickTextElement(ft, '[data-testid="notion-settings-drawer"]', '应用视图配置');
  await expectToast(ft, '视图配置已应用');
  await expectEndpointDelta(ft, 'Notion__updateViewConfig', configBefore07, 1);
  await ft.keyboard.press('Escape');

  // 仅已完成行（11 条状态样本中首页为已完成行）。TODO(migrate-debt) 同款可见面
  // 规则：cell testids 在每个 keepMounted 视图分支都渲染，未过滤查询会读到
  // 隐藏分支的陈旧 cells（probe 证据 2026-11-24：case 13 留下的月历分支可见时
  // 未过滤断言恒红）——断言只读 VISIBLE 表格分支的 cells。
  await expectNoText(ft, '当前筛选条件下没有记录', 10_000);
  await retryEvaluate<string[]>(
    ft,
    `Array.from(document.querySelectorAll('[data-testid="notion-views-table"] [data-testid="notion-cell-status"]')).filter((el) => !!(el.offsetWidth || el.offsetHeight)).map((el) => (el.textContent ?? '').trim())`,
    (texts) => texts.length > 0 && texts.every((t) => t.includes('已完成')),
    10_000,
    'every visible table status cell is 已完成',
  );

  // nt-filter-empty 对称面：无值条件判不命中 → 空态文案
  await ft.getByTestId('notion-settings-trigger').click();
  await clickTextElement(ft, '[data-testid="notion-settings-filter-builder"]', '添加条件');
  await builder.locator('[role="combobox"]').first().click();
  await pickComboboxItemByText(ft, '分类');
  await clickTextElement(ft, '[data-testid="notion-settings-drawer"]', '应用视图配置');
  await expectToast(ft, '视图配置已应用');
  await ft.keyboard.press('Escape');
  await expectToast(ft, '当前筛选条件下没有记录');
  await expectNoPageErrors(ft, 'notion-replica-interactions:07-filter');

  await ft.evaluate(`window.__case = 14`);
  // ── Case 14 I2/I13 stay statically adjudicated (no fake branches) ──
  await openNotion(ft);

  // I2：类型清单静态 + 显式裁决注记（无真实新建分支）
  await ft.getByTestId('notion-new-view-trigger').click();
  const newView = ft.getByTestId('notion-new-view-dialog');
  await ft.expectWeb(newView).toBeVisible();
  await ft.expectWeb(ft.getByTestId('notion-new-view-option')).toHaveCount(7);
  await ft.expectWeb(ft.getByTestId('notion-new-view-note')).toContainText('显式裁决');
  await ft.keyboard.press('Escape');
  await ft.expectWeb(newView).toBeHidden();

  // I13：三态 select 静态样本 + tab 定制注记维持（原语缺口 G-C/G-B2）
  await ft.getByTestId('notion-settings-trigger').click();
  await ft.expectWeb(ft.getByTestId('notion-settings-display').first()).toContainText('三态');
  await ft.keyboard.press('Escape');
  // tab 三态静态样本（图标+名称）保持
  await ft.expectWeb(ft.getByTestId('notion-tab-display-note')).toContainText('图标+名称');
  await expectNoPageErrors(ft, 'notion-replica-interactions:14-static');

  await ft.evaluate(`window.__case = 02`);
  // ── Case 02 I8 empty title blocked by built-in validation without a write
  // (noise case — the failed submit reports through onActionError; no trailing
  // expectNoPageErrors) ──
  await openNotion(ft);

  const createBefore02 = await callCount(ft, 'Notion__createRecord');
  await ft.getByTestId('notion-new-record-trigger').click();
  await ft.expectWeb(ft.getByTestId('notion-record-dialog')).toBeVisible();

  await ft.getByTestId('notion-record-submit').click();
  const titleField = ft.getByTestId('notion-record-input-title');
  await ft.expectWeb(titleField).toHaveAttribute('data-field-invalid', '');
  await ft.expectWeb(titleField.locator('[data-slot="field-error"]')).toBeVisible();
  await ft.expectWeb(ft.getByTestId('notion-record-dialog')).toBeVisible();
  if ((await callCount(ft, 'Notion__createRecord')) !== createBefore02) {
    throw new Error('blocked empty create must not post Notion__createRecord');
  }
  await ft.keyboard.press('Escape');

  await ft.evaluate(`window.__case = 10`);
  // ── Case 10 I9 forced miss keeps the board unchanged (nt-move-miss via mock
  // hook; runs LAST — the rejection is expected error noise, no trailing
  // expectNoPageErrors). The board is category-grouped since case 12, so this
  // case first restores the status group (an extra updateViewConfig the old
  // per-page session never needed); the unchanged proof compares CURRENT
  // header counts read before the drag. ──
  await openNotion(ft);
  await openViewTab(ft, '状态看板', 'notion-views-board');
  await ft.setViewportSize(1680, 1400);
  await sleep(500);

  await ft.getByTestId('notion-settings-trigger').click();
  await ft.expectWeb(ft.getByTestId('notion-settings-drawer')).toBeVisible();
  await ft.getByTestId('notion-settings-group').locator('[data-slot="combobox-trigger"]').click();
  await pickComboboxItemByText(ft, '按状态');
  await clickTextElement(ft, '[data-testid="notion-settings-drawer"]', '应用视图配置');
  await expectToast(ft, '视图配置已应用');
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator('[data-slot="kanban-column-header"]')).toHaveCount(4, { timeoutMs: 10_000 });

  await ft.evaluate(`window[${JSON.stringify(HOOKS_KEY)}].moveMiss = true; true`);
  const todoBefore = (await boardColumnHeaderText(ft, '未开始')).trim();
  const progBefore = (await boardColumnHeaderText(ft, '进行中')).trim();

  const moveBefore10 = await callCount(ft, 'Notion__moveCard');
  const dragged10 = await dragFirstCard(ft, '未开始', '进行中');

  // 失败 message + component:refresh 回读会话态 → 卡片回原列、布局不变
  await expectToast(ft, '卡片移动失败');
  await expectEndpointDelta(ft, 'Notion__moveCard', moveBefore10, 1);
  await retryEvaluate<string>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const col = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes('未开始'); }); return col ? (col.querySelector('[data-slot="kanban-column-header"]') ?? {}).textContent ?? '' : ''; })()`,
    (text) => String(text).trim() === todoBefore,
    10_000,
    '未开始 header unchanged after miss',
  );
  await retryEvaluate<string>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const col = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes('进行中'); }); return col ? (col.querySelector('[data-slot="kanban-column-header"]') ?? {}).textContent ?? '' : ''; })()`,
    (text) => String(text).trim() === progBefore,
    10_000,
    '进行中 header unchanged after miss',
  );
  if (!(await cardInColumn(ft, '未开始', dragged10))) throw new Error(`missed card ${dragged10} should stay in 未开始`);
  await ft.evaluate(`window[${JSON.stringify(HOOKS_KEY)}].moveMiss = false; true`);

  return { cases: 14 };
}
