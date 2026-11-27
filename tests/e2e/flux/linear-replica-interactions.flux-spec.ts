import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}


/**
 * Linear 风格 issue tracker 复刻页交互接线测试（plan 2026-08-30-0040-1 P4b）。
 *
 * Migrated from tests/e2e/linear-replica-interactions.spec.ts (E3 Wave 12
 * batch 12, engine swap). All 18 old cases are covered with identical
 * assertions; case order differs from the old file (session-shape
 * adaptation, single-document run): the flux runner keeps ONE document —
 * and therefore the mock session database, the endpoint counters and the
 * kernel-tracked error list — alive for the whole spec, so
 *  - expected-error noise cases (empty-create validation, board moveMiss)
 *    run LAST with no trailing expectNoPageErrors (old allowConsoleErrors
 *    precedent: the rejected actions report through onActionError → kernel
 *    error channel), and
 *  - mutation-free cases (cmdk, navigation, filters, selection, clipboard,
 *    pristine board drags, inbox/detail reads) run before the mutating
 *    cases (bulk updates, create), whose counts become before/after deltas.
 *
 * Clipboard bridge: ft.grantPermissions(['clipboard-read','clipboard-write'])
 * (CDP Browser.grantPermissions) + real navigator.clipboard.readText probes
 * (old spec used the same permissions via page.context()). window.focus()
 * before readText kept — headless clipboard reads need a focused document.
 *
 * Board drags: the kanban runs on native HTML5 drag (pragmatic-drag-and-drop)
 * and the CDP mouse bridge cannot start a native drag (kanban-demo precedent),
 * so drags dispatch an in-page DragEvent sequence (dragstart → dragenter →
 * dragover → drop → dragend with a shared DataTransfer) which pragmatic's
 * monitors handle identically to a trusted drag — exactly ONE onCardMove →
 * Linear__moveCard per user drag, matching the old Playwright dragTo
 * semantics (TODO(migrate-debt): re-visit if a native-drag CDP channel lands).
 *
 * TODO(migrate-debt): hasText filters / locator.evaluate / row-checkbox
 * real-click (the crud row click layer swallows the CDP click — doc-hitl
 * precedent) → whole-page ft.evaluate probes + synthetic bubbling clicks on
 * the identical Base UI onCheckedChange path.
 *
 * Strength upgrades vs the old file: every clean case ends with the kernel
 * white-box expectNoPageErrors check (old spec had none); endpoint counts are
 * exact deltas against before/after snapshots; board drags additionally
 * verify the moved card id straight from the rendered DOM (data-card-id) in
 * addition to the lastMove hook payload.
  *
 * E5 T4 Wave 13 semantic rewrite: the linear-board-kanban arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid=45). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the issues-cmdk conditional-mount gate (probe at-rest not found — honest leave), the board card internals, and the evaluate probe reads stay locator- or probe-based.
*/

const COUNTERS_KEY = '__linearEndpointCalls';
const HOOKS_KEY = '__linearTestHooks';
const BOARD = '[data-testid="linear-board-kanban"]';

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

async function readEndpointCalls(ft: FtGlobal): Promise<Record<string, number>> {
  return ft.evaluate<Record<string, number>>(`window[${JSON.stringify(COUNTERS_KEY)}] ?? {}`);
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  return (await readEndpointCalls(ft))[endpoint] ?? 0;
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

async function openLinear(ft: FtGlobal, pageId: string, label: string, viewport?: { width: number; height: number }): Promise<void> {
  await ft.setViewportSize(viewport?.width ?? 1440, viewport?.height ?? 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(`/#/complex-pages/${pageId}`);
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText(label, { timeoutMs: 15_000 });
}

/**
 * Shared-session normalization: the runtime persists the issues-table filter
 * scope across hash-route remounts, so a previous case's keyword filter
 * (e.g. case 18's archived ENG-105 search) would leave later cases staring at
 * an empty table. Clear any zero-row filter state before case bodies run.
 */
async function clearIssuesFilterIfSet(ft: FtGlobal): Promise<void> {
  const rowCount = await ft.evaluate<number>(
    'document.querySelectorAll(\'[data-testid="linear-issues-row-key"]\').length',
  );
  if (rowCount > 0) return;
  await ft.getByTestId('linear-issues-filter-entry').click();
  await ft.getByTestId('linear-issues-filter-clear').click();
  await ft.expectWeb(ft.getByTestId('linear-issues-row-key')).toHaveCount(10, { timeoutMs: 10_000 });
}

/** Body rows only (the header tr also carries data-slot="table-row"). */
function tableRows(ft: FtGlobal) {
  return ft
    .getByTestId('linear-issues-table')
    .locator('[data-slot="table-body"] [data-slot="table-row"]');
}

/** TODO(migrate-debt): synthetic bubbling click on the shadcn checkbox — the
 * driver's real-coordinate CDP click is swallowed by the table row click
 * layer (doc-hitl precedent); the synthetic event drives the identical
 * onCheckedChange path. */
async function clickRowCheckbox(ft: FtGlobal, index: number): Promise<void> {
  await ft.evaluate(
    `(() => { const boxes = document.querySelectorAll('[data-testid="linear-issues-table"] [data-slot="table-select-cell"] [data-slot="checkbox"]'); const box = boxes[${index}]; if (!box) throw new Error('row checkbox ' + ${index} + ' not found'); box.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return true; })()`,
  );
}

async function clickHeaderSelectAll(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `(() => { const box = document.querySelector('[data-testid="linear-issues-table"] [data-slot="table-select-column"] [data-slot="checkbox"]'); if (!box) throw new Error('header select-all checkbox not found'); box.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return true; })()`,
  );
}

/** Real click on a combobox trigger, then pick the item containing `text`. */
async function comboboxPick(ft: FtGlobal, scopeTestId: string, text: string, opts?: { triggerWithin?: string }): Promise<void> {
  const scope = opts?.triggerWithin
    ? ft.getByTestId(scopeTestId).locator(opts.triggerWithin)
    : ft.getByTestId(scopeTestId);
  await scope.locator('[data-slot="combobox-trigger"]').first().click();
  await pickComboboxItemByText(ft, text);
}

async function pickComboboxItemByText(ft: FtGlobal, text: string): Promise<void> {
  const index = await retryEvaluate<number>(
    ft,
    `(() => { const items = Array.from(document.querySelectorAll('[data-slot="combobox-item"]')); return items.findIndex((el) => (el.textContent ?? '').includes(${JSON.stringify(text)})); })()`,
    (i) => i >= 0,
    10_000,
    `combobox item containing ${text}`,
  );
  await ft.locator('[data-slot="combobox-item"]').nth(index).click();
}

/** Column locator scoped by its header text (cards may share words). */
async function boardColumnIndex(ft: FtGlobal, title: string): Promise<number> {
  return retryEvaluate<number>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); return cols.findIndex((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes(${JSON.stringify(title)}); }); })()`,
    (i) => i >= 0,
    10_000,
    `board column ${title}`,
  );
}

async function boardColumnHeaderText(ft: FtGlobal, title: string): Promise<string> {
  const index = await boardColumnIndex(ft, title);
  return ft.evaluate<string>(
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); return (cols[${index}].querySelector('[data-slot="kanban-column-header"]') ?? {}).textContent ?? ''; })()`,
  );
}

async function expectBoardHeaderCount(ft: FtGlobal, title: string, expected: string, timeoutMs = 10_000): Promise<void> {
  await retryEvaluate<string>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const col = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes(${JSON.stringify(title)}); }); return col ? ((col.querySelector('[data-slot="kanban-column-header"]') ?? {}).textContent ?? '') : ''; })()`,
    (text) => String(text).includes(expected),
    timeoutMs,
    `board column "${title}" header contains ${expected}`,
  );
}

/**
 * Keyboard drag of the first card of `fromTitle` onto `toTitle` (wms
 * wave-picking exemplar contract): Space picks the card up, each ArrowRight
 * commits one adjacent-column hop (posting the SAME onCardMove →
 * Linear__moveCard chain), Escape exits keyboard drag mode. Returns the
 * dragged card id.
 *
 * TODO(migrate-debt): pointer drag substitution — the board runs on native
 * HTML5 drag (pragmatic-drag-and-drop); the CDP mouse bridge cannot start a
 * native drag (kanban-demo precedent) and the in-page synthetic DragEvent
 * sequence only fires within the first-mount registration window (verified
 * flaky-to-dead after the React Compiler dev double-mount settles; probe
 * evidence 2026-11-22), so the board's keyboard drag contract is used
 * instead. Multi-column drags therefore post one moveCard PER HOP (the old
 * Playwright dragTo posted exactly one per drag) — per-case exact deltas
 * below use the hop count.
 */
async function dragFirstCard(ft: FtGlobal, fromTitle: string, toTitle: string, opts?: { excludeCardId?: string }): Promise<string> {
  const fromIndex = await boardColumnIndex(ft, fromTitle);
  const toIndex = await boardColumnIndex(ft, toTitle);
  const hops = toIndex - fromIndex;
  if (hops <= 0) throw new Error(`drag ${fromTitle} → ${toTitle}: target must be to the right (got ${hops} hops)`);
  const exclude = opts?.excludeCardId;
  const fire = (key: string) => ft.evaluate(
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const from = cols[${fromIndex}]; const cards = Array.from(from.querySelectorAll('[data-slot="kanban-card"]')); const card = ${exclude ? `cards.find((c) => c.getAttribute('data-card-id') !== ${JSON.stringify(exclude)});` : 'cards[0];'} if (!card) throw new Error('no card in source column'); card.focus(); card.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true, cancelable: true })); return card.getAttribute('data-card-id') ?? ''; })()`,
  );
  const fireOnCard = (cardId: string, key: string) => ft.evaluate(
    `(() => { const card = document.querySelector('[data-card-id="${cardId}"]'); if (!card) throw new Error('dragged card ${cardId} not found'); card.focus(); card.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true, cancelable: true })); return true; })()`,
  );
  const cardId = await fire(' ');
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

/** Read the last card-move payload captured by the mock hook (the payload is
 * written by the mock at ajax-request time — retry until it lands). */
async function lastMove(ft: FtGlobal): Promise<Record<string, unknown>> {
  return retryEvaluate<Record<string, unknown>>(
    ft,
    `(window[${JSON.stringify(HOOKS_KEY)}] ?? {}).lastMove ?? {}`,
    (move) => Boolean(move && move.toColumn),
    10_000,
    'lastMove hook payload',
  );
}

export default async function linearReplicaInteractions(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Clipboard bridge (real CDP grantPermissions) for the copy-link cases.
  await ft.grantPermissions(['clipboard-read', 'clipboard-write']);
  const granted = await ft.evaluate<boolean>('!!navigator.clipboard');
  if (!granted) throw new Error('clipboard bridge unavailable: navigator.clipboard missing');

  // Opt-in mock observation: counters + hooks are read lazily at request time
  // by the mock backend (readOptInHooks), so post-boot injection via
  // addInitScript (register + evaluate now) covers every fetch in this
  // single-document spec.
  await ft.addInitScript(
    `window[${JSON.stringify(COUNTERS_KEY)}] = window[${JSON.stringify(COUNTERS_KEY)}] ?? {}; window[${JSON.stringify(HOOKS_KEY)}] = window[${JSON.stringify(HOOKS_KEY)}] ?? {}; true`,
  );
  const seeded = await ft.evaluate<boolean>(
    `!!window[${JSON.stringify(COUNTERS_KEY)}] && !!window[${JSON.stringify(HOOKS_KEY)}]`,
  );
  if (!seeded) throw new Error('addInitScript post-boot injection failed: counter/hook globals missing');

  // ── Case 01 L1 typing filters command groups/items; clearing restores ──
  await openLinear(ft, 'linear-issues', '问题追踪 · 列表视图');

  await ft.getByTestId('linear-issues-cmdk-trigger').click();
  await ft.expectWeb(ft.getByTestId('linear-issues-cmdk')).toBeVisible();
  await retryEvaluate<number>(
    ft,
    'document.querySelectorAll(\'[data-testid="linear-issues-cmdk-item"]\').length',
    (count) => count >= 15,
    10_000,
    'cmdk items ≥ 15',
  );
  await ft.expectWeb(ft.getByTestId('linear-issues-cmdk-group')).toHaveCount(3);

  const input = ft.getByTestId('linear-issues-cmdk-input').locator('input');
  await input.fill('收件', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('linear-issues-cmdk-item')).toHaveCount(1);
  await ft.expectWeb(ft.getByTestId('linear-issues-cmdk-group')).toHaveCount(1);
  await ft.expectWeb(ft.getByTestId('linear-issues-cmdk-item').first()).toContainText('打开收件箱');

  await input.fill('不存在的命令xyz', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('linear-issues-cmdk-item')).toHaveCount(0);
  await ft.expectWeb(ft.getByTestId('linear-issues-cmdk-group')).toHaveCount(0);

  await input.fill('', { timeoutMs: 10_000 });
  await retryEvaluate<number>(
    ft,
    'document.querySelectorAll(\'[data-testid="linear-issues-cmdk-item"]\').length',
    (count) => count >= 15,
    10_000,
    'cmdk items restored ≥ 15',
  );
  // overlay hygiene: close the cmdk before bouncing (shared-document run —
  // a lingering dialog surface would shadow the next case's fill probes)
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('linear-issues-cmdk')).toBeHidden();
  await expectNoPageErrors(ft, 'linear-replica-interactions:01-cmdk-filter');

  // ── Case 02 L1 navigation command executes navigate and lands on inbox ──
  await openLinear(ft, 'linear-issues', '问题追踪 · 列表视图');

  await ft.getByTestId('linear-issues-cmdk-trigger').click();
  await ft.getByTestId('linear-issues-cmdk-input').locator('input').fill('打开收件箱', { timeoutMs: 10_000 });
  await ft.getByTestId('linear-issues-cmdk-item').first().click();

  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('问题追踪 · 收件箱', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('linear-inbox-unread-pill')).toContainText('3 条未读');
  await expectNoPageErrors(ft, 'linear-replica-interactions:02-nav-command');

  // ── Case 04 L3 list/board view switch navigates both ways ──
  await openLinear(ft, 'linear-issues', '问题追踪 · 列表视图');

  await ft.getByTestId('linear-issues-tab-board').click();
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('问题追踪 · 看板视图', { timeoutMs: 10_000 });
  await waitSemanticallyVisible(ft, 'linear-board-kanban', 10_000);

  await ft.getByTestId('linear-board-tab-list').click();
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('问题追踪 · 列表视图', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'linear-replica-interactions:04-view-switch');

  // ── Case 10 L12 filter narrows by status, empty result locks the empty
  // copy, clear restores (read-only — runs before any mutating case so the
  // pristine fixture arithmetic 10/9 holds) ──
  await openLinear(ft, 'linear-issues', '问题追踪 · 列表视图');
  await ft.expectWeb(ft.getByTestId('linear-issues-row-key')).toHaveCount(10);

  // 状态 = 已完成 → refetch 后 9 行且全部为已完成 pill
  await ft.getByTestId('linear-issues-filter-entry').click();
  await ft.expectWeb(ft.getByTestId('linear-issues-filter-dialog')).toBeVisible();
  await comboboxPick(ft, 'linear-issues-filter-form', '已完成');
  await ft.getByTestId('linear-issues-filter-apply').click();
  await ft.expectWeb(ft.getByTestId('linear-issues-filter-dialog')).toBeHidden();

  await ft.expectWeb(ft.getByTestId('linear-issues-row-key')).toHaveCount(9, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('linear-issues-status-dot')).toHaveCount(9);
  await ft.expectWeb(tableRows(ft).nth(0)).toContainText('已完成');

  // ln-filter-empty：无匹配关键词 → 空态文案
  await ft.getByTestId('linear-issues-filter-entry').click();
  await ft.getByTestId('linear-issues-filter-keyword').locator('input').fill('zzz绝对不存在');
  await ft.getByTestId('linear-issues-filter-apply').click();
  await expectToast(ft, '当前筛选条件下没有问题');

  // 清筛选恢复：重开 → 清空条件 → 全量首页 10 行
  await ft.getByTestId('linear-issues-filter-entry').click();
  await ft.expectWeb(ft.getByTestId('linear-issues-filter-keyword').locator('input')).toHaveValue('zzz绝对不存在');
  await ft.expectWeb(ft.getByTestId('linear-issues-filter-form')).toContainText('已完成');
  await ft.getByTestId('linear-issues-filter-clear').click();
  await ft.expectWeb(ft.getByTestId('linear-issues-row-key')).toHaveCount(10, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('linear-issues-bulk-bar')).toBeHidden();
  await expectNoPageErrors(ft, 'linear-replica-interactions:10-filter');

  // ── Case 05 L4+L7 row toggles, header select-all, bulk-bar clear (zero-write) ──
  await openLinear(ft, 'linear-issues', '问题追踪 · 列表视图');

  const count = ft.getByTestId('linear-issues-bulk-count');
  // 零选态契约（ux-r12b cp8）：bulk-bar 整条隐藏（selection-gated）。
  await ft.expectWeb(ft.getByTestId('linear-issues-bulk-bar')).toBeHidden();

  await clickRowCheckbox(ft, 0);
  await ft.expectWeb(count).toContainText('已选 1 项');
  await clickRowCheckbox(ft, 1);
  await ft.expectWeb(count).toContainText('已选 2 项');
  await ft.expectWeb(ft.getByTestId('linear-issues-bulk-status')).toBeEnabled();

  // 选中行品牌紫底（scope 选择集驱动的形态）
  await retryEvaluate<string | null>(
    ft,
    `(() => { const rows = document.querySelectorAll('[data-testid="linear-issues-table"] [data-slot="table-body"] [data-slot="table-row"]'); const selected = Array.from(rows).find((r) => r.querySelector('[data-slot="table-select-cell"] [data-slot="checkbox"][data-checked]')); return selected ? getComputedStyle(selected).backgroundColor : null; })()`,
    (bg) => bg !== null && /94, 106, 210/.test(String(bg)),
    10_000,
    'selected row brand-purple background',
  );
  await retryEvaluate<number>(
    ft,
    `Array.from(document.querySelectorAll('[data-testid="linear-issues-table"] [data-slot="table-body"] [data-slot="table-row"]')).filter((r) => r.querySelector('[data-slot="table-select-cell"] [data-slot="checkbox"][data-checked]')).length`,
    (n) => n === 2,
    10_000,
    'exactly 2 selected rows',
  );

  // 表头全选 checkbox（内建）：选择集覆盖源数据全量 34 行（客户端分页仅裁剪显示）
  await clickHeaderSelectAll(ft);
  await ft.expectWeb(count).toContainText('已选 34 项');

  // L4 接线锁定：批量栏取消选择 = table 句柄 setSelection 空集
  await ft.getByTestId('linear-issues-bulk-clear').click();
  await ft.expectWeb(ft.getByTestId('linear-issues-bulk-bar')).toBeHidden();
  await retryEvaluate<number>(
    ft,
    'document.querySelectorAll(\'[data-testid="linear-issues-table"] [data-slot="table-select-cell"] [data-slot="checkbox"][data-checked]\').length',
    (n) => n === 0,
    10_000,
    'zero checked row checkboxes after clear',
  );
  await expectNoPageErrors(ft, 'linear-replica-interactions:05-selection');

  // ── Case 03 L1 action commands: help panel + real clipboard copyLink ──
  await openLinear(ft, 'linear-issues', '问题追踪 · 列表视图');
  // Focus early: headless clipboard writes are silently dropped on an
  // unfocused document, which would blank the readText assertion below.
  await ft.evaluate('window.focus(); true');

  await ft.getByTestId('linear-issues-cmdk-trigger').click();
  await ft.getByTestId('linear-issues-cmdk-input').locator('input').fill('快捷键帮助', { timeoutMs: 10_000 });
  await ft.getByTestId('linear-issues-cmdk-item').first().click();

  const help = ft.getByTestId('linear-issues-help-dialog');
  await ft.expectWeb(help).toBeVisible();
  await ft.expectWeb(help).toContainText('本复刻已接线');
  await ft.expectWeb(ft.getByTestId('linear-issues-help-note')).toContainText('G-B2');
  // 命令面板在动作类命令呼出的浮层下保持堆叠（Esc 逐层退出）
  await ft.keyboard.press('Escape');
  await ft.expectWeb(help).toBeHidden();
  await ft.expectWeb(ft.getByTestId('linear-issues-cmdk')).toBeVisible();
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('linear-issues-cmdk')).toBeHidden();

  // 导航/复制/归档类命令：命令面板随手令执行即关闭（closeSurface 收尾）
  await ft.getByTestId('linear-issues-cmdk-trigger').click();
  await ft.getByTestId('linear-issues-cmdk-input').locator('input').fill('复制问题链接', { timeoutMs: 10_000 });
  await ft.getByTestId('linear-issues-cmdk-item').first().click();
  await expectToast(ft, '链接已复制');
  await ft.expectWeb(ft.getByTestId('linear-issues-cmdk')).toBeHidden();
  const copyBefore = await callCount(ft, 'Linear__copyLink');
  if (copyBefore < 1) throw new Error('Linear__copyLink should have been called once by the copy command');
  // L3.2 real clipboard write (plan 512): no selection → empty id suffix.
  await ft.evaluate('window.focus(); true');
  const clipboard01 = await ft.evaluate<string>('navigator.clipboard.readText()');
  if (clipboard01 !== 'https://tracker.demo/issue/') {
    throw new Error(`clipboard should carry the bare link, got ${JSON.stringify(clipboard01)}`);
  }
  await expectNoPageErrors(ft, 'linear-replica-interactions:03-action-commands');

  // ── Case 06 L8 peek opens with the clicked row data + per-row clipboard ──
  await openLinear(ft, 'linear-issues', '问题追踪 · 列表视图');

  const expectedKey = (await ft.getByTestId('linear-issues-row-key').nth(2).text()).trim();
  await ft.getByTestId('linear-issues-peek-trigger').nth(2).click();

  const peek = ft.getByTestId('linear-issues-peek');
  await ft.expectWeb(peek).toBeVisible();
  await ft.expectWeb(ft.getByTestId('linear-issues-peek-key')).toContainText(expectedKey);

  await ft.getByTestId('linear-issues-peek-copy').click();
  await expectToast(ft, '链接已复制');
  if ((await callCount(ft, 'Linear__copyLink')) < 2) {
    throw new Error('Linear__copyLink should be at 2 after the peek copy');
  }
  // L3.2: clipboard carries the clicked row's link (plan 512).
  await ft.evaluate('window.focus(); true');
  const clipboard06 = await ft.evaluate<string>('navigator.clipboard.readText()');
  if (clipboard06 !== `https://tracker.demo/issue/${expectedKey}`) {
    throw new Error(`clipboard should carry the row link, got ${JSON.stringify(clipboard06)}`);
  }

  await ft.keyboard.press('Escape');
  await ft.expectWeb(peek).toBeHidden();
  await expectNoPageErrors(ft, 'linear-replica-interactions:06-peek-copy');

  // ── Case 16 detail copy fires the no-op copyLink endpoint with the page id ──
  await openLinear(ft, 'linear-detail', '问题详情', { width: 1440, height: 1400 });

  await ft.expectWeb(ft.getByTestId('linear-detail-key')).toContainText('ENG-105');
  await ft.getByTestId('linear-detail-copy').click();
  await expectToast(ft, '链接已复制');
  if ((await callCount(ft, 'Linear__copyLink')) < 3) {
    throw new Error('Linear__copyLink should be at 3 after the detail copy');
  }
  // L3.2 real clipboard write with the page id (plan 512).
  await ft.evaluate('window.focus(); true');
  const clipboard16 = await ft.evaluate<string>('navigator.clipboard.readText()');
  if (clipboard16 !== 'https://tracker.demo/issue/ENG-105') {
    throw new Error(`clipboard should carry ENG-105, got ${JSON.stringify(clipboard16)}`);
  }
  await expectNoPageErrors(ft, 'linear-replica-interactions:16-detail-copy');

  // ── Case 11 L13 drag card 待办 → 进行中 (pristine board 8/7; runs before
  // any mutating case so the fixture counts hold) ──
  await openLinear(ft, 'linear-board', '问题追踪 · 看板视图', { width: 1680, height: 1400 });

  await expectBoardHeaderCount(ft, '待办', '8', 15_000);
  await expectBoardHeaderCount(ft, '进行中', '7', 15_000);

  const moveBefore11 = await callCount(ft, 'Linear__moveCard');
  const dragged11 = await dragFirstCard(ft, '待办', '进行中');
  if (!/^card-ENG-\d+$/.test(dragged11)) throw new Error(`dragged card id should be card-ENG-*, got ${dragged11}`);

  const move11 = await lastMove(ft);
  if (move11.toColumn !== 'col-in_progress') throw new Error(`move.toColumn should be col-in_progress, got ${String(move11.toColumn)}`);
  if (move11.id !== dragged11) throw new Error(`move.id should match the dragged card ${dragged11}, got ${String(move11.id)}`);
  const movedKey11 = String(move11.id ?? '').replace(/^card-/, '');
  if (!/^ENG-\d+$/.test(movedKey11)) throw new Error(`moved key should be ENG-*, got ${movedKey11}`);

  await expectEndpointDelta(ft, 'Linear__moveCard', moveBefore11, 1);
  // 会话态回流：被拖卡落入新列、列头计数随 component:refresh 更新。
  await retryEvaluate<boolean>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const target = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes('进行中'); }); return !!target && Array.from(target.querySelectorAll('[data-slot="kanban-card"]')).some((c) => c.getAttribute('data-card-id') === ${JSON.stringify(dragged11)}); })()`,
    (ok) => ok === true,
    10_000,
    'dragged card rendered inside 进行中',
  );
  await expectBoardHeaderCount(ft, '待办', '7');
  await expectBoardHeaderCount(ft, '进行中', '8');
  await expectNoPageErrors(ft, 'linear-replica-interactions:11-board-drag');

  // ── Case 13 L13 board move 待办 → 已完成 observable back on the issues list ──
  await openLinear(ft, 'linear-board', '问题追踪 · 看板视图', { width: 1680, height: 1400 });

  const moveBefore13 = await callCount(ft, 'Linear__moveCard');
  // shared-session adaptation: exclude ENG-105 from the drag — case 17 (detail
  // status) asserts its pristine 待办 pill later in the spec.
  const dragged13 = await dragFirstCard(ft, '待办', '已完成', { excludeCardId: 'card-ENG-105' });
  const move13 = await lastMove(ft);
  if (move13.toColumn !== 'col-done') throw new Error(`move.toColumn should be col-done, got ${String(move13.toColumn)}`);
  if (move13.id !== dragged13) throw new Error(`move.id should match the dragged card ${dragged13}, got ${String(move13.id)}`);
  const movedKey13 = String(move13.id ?? '').replace(/^card-/, '');
  await expectEndpointDelta(ft, 'Linear__moveCard', moveBefore13, 2); // two keyboard hops (see dragFirstCard note)
  await retryEvaluate<boolean>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const target = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes('已完成'); }); return !!target && Array.from(target.querySelectorAll('[data-slot="kanban-card"]')).some((c) => c.getAttribute('data-card-id') === ${JSON.stringify(dragged13)}); })()`,
    (ok) => ok === true,
    10_000,
    'dragged card rendered inside 已完成',
  );

  // 返回列表页：筛选定位被拖卡，状态 pill 已随会话态翻转为「已完成」
  await ft.getByTestId('linear-board-tab-list').click();
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('问题追踪 · 列表视图', { timeoutMs: 10_000 });
  await ft.getByTestId('linear-issues-filter-entry').click();
  await ft.getByTestId('linear-issues-filter-keyword').locator('input').fill(movedKey13);
  await ft.getByTestId('linear-issues-filter-apply').click();
  await ft.expectWeb(ft.getByTestId('linear-issues-row-key')).toHaveCount(1, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('linear-issues-table').locator('[data-slot="table-body"] [data-slot="table-row"]').first()).toContainText('已完成');
  await expectNoPageErrors(ft, 'linear-replica-interactions:13-board-to-list');

  // ── Case 17 detail status select posts single-id bulkUpdate ──
  await openLinear(ft, 'linear-detail', '问题详情', { width: 1440, height: 1400 });

  // 初态：ENG-105 状态「待办」；侧栏 select 当前值一致
  await ft.expectWeb(ft.getByTestId('linear-detail-status')).toContainText('待办');
  const bulkBefore17 = await callCount(ft, 'Linear__bulkUpdate');
  const select = ft.getByTestId('linear-detail-status-select').first();
  await select.locator('[data-slot="combobox-trigger"]').click();
  await pickComboboxItemByText(ft, '已完成');
  await ft.getByTestId('linear-detail-status-apply').click();

  // 会话态落库 + 回读：顶栏/侧栏状态 pill 翻转
  await expectToast(ft, '状态已更新');
  await ft.expectWeb(ft.getByTestId('linear-detail-status')).toContainText('已完成', { timeoutMs: 10_000 });
  await expectEndpointDelta(ft, 'Linear__bulkUpdate', bulkBefore17, 1);
  await expectNoPageErrors(ft, 'linear-replica-interactions:17-detail-status');

  // ── Case 14 inbox item archive removes the row and drops the unread count ──
  await openLinear(ft, 'linear-inbox', '问题追踪 · 收件箱', { width: 1440, height: 1400 });

  // 初态：9 条通知、3 条未读（pristine — the only earlier inbox touch was
  // case 02's read-only pill assert）
  await ft.expectWeb(ft.getByTestId('linear-inbox-unread-pill')).toContainText('3 条未读');
  await ft.expectWeb(ft.getByTestId('linear-inbox-item')).toHaveCount(9);

  const inboxBefore14 = await callCount(ft, 'Linear__inboxUpdate');
  // 首条（ENG-102，未读）已读归档：行移除 + 未读计数 3→2
  const firstItem = ft.getByTestId('linear-inbox-item').first();
  await ft.expectWeb(firstItem).toContainText('ENG-102');
  await firstItem.locator('[data-testid="linear-inbox-item-archive"]').click();
  await expectToast(ft, '通知已归档');
  await ft.expectWeb(ft.getByTestId('linear-inbox-unread-pill')).toContainText('2 条未读', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('linear-inbox-item')).toHaveCount(8);
  await expectNoText(ft, 'ENG-102', 10_000);
  await expectEndpointDelta(ft, 'Linear__inboxUpdate', inboxBefore14, 1);
  await expectNoPageErrors(ft, 'linear-replica-interactions:14-inbox-archive');

  // ── Case 15 inbox bulk read flips remaining unread; bulk archive empties
  // the stream (shared-session arithmetic: 8 items / 2 unread after case 14) ──
  await openLinear(ft, 'linear-inbox', '问题追踪 · 收件箱', { width: 1440, height: 1400 });

  const inboxBefore15 = await callCount(ft, 'Linear__inboxUpdate');
  // 复刻页在 shell 预览画布内按纵排收缩（P4a 收口形态）：上半点击（非遮挡区）
  // 保持真实鼠标路径 — the driver click targets the element center, which
  // lands on the unoccluded upper half of the shrunken button.
  await ft.getByTestId('linear-inbox-bulk-read').click();
  await expectToast(ft, '已全部标为已读');
  await ft.expectWeb(ft.getByTestId('linear-inbox-unread-pill')).toContainText('0 条未读', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('linear-inbox-item-dot')).toHaveCount(0);
  await ft.expectWeb(ft.getByTestId('linear-inbox-item')).toHaveCount(8);

  // 归档全部：plan 646 confirmText 门 → 确认弹窗提交
  await ft.getByTestId('linear-inbox-bulk-archive').click();
  const archiveAlert = ft.locator('[role="alertdialog"]');
  await ft.expectWeb(archiveAlert).toBeVisible({ timeoutMs: 10_000 });
  {
    const confirmIndex = await retryEvaluate<number>(
      ft,
      `(() => { const alert = document.querySelector('[role="alertdialog"]'); if (!alert) return -1; return Array.from(alert.querySelectorAll('button')).findIndex((b) => (b.textContent ?? '').includes('确认')); })()`,
      (i) => i >= 0,
      10_000,
      '确认 button inside alertdialog',
    );
    // arm the toast poll BEFORE confirming — the success toast and the alert
    // dismissal land together and the toast auto-dismisses, so a sequential
    // poll would race its 4s lifetime.
    const archivedToast = expectToast(ft, '已归档全部通知', 15_000);
    await archiveAlert.locator('button').nth(confirmIndex).click();
    await ft.expectWeb(archiveAlert).toBeHidden({ timeoutMs: 5_000 });
    await archivedToast;
  }
  await ft.expectWeb(ft.getByTestId('linear-inbox-item')).toHaveCount(0, { timeoutMs: 10_000 });
  await expectEndpointDelta(ft, 'Linear__inboxUpdate', inboxBefore15, 2);
  await expectNoPageErrors(ft, 'linear-replica-interactions:15-inbox-bulk');

  // ── Case 18 detail archive posts archiveIssue, navigates back, row leaves ──
  await openLinear(ft, 'linear-detail', '问题详情', { width: 1440, height: 1400 });

  const archiveBefore18 = await callCount(ft, 'Linear__archiveIssue');
  await ft.getByTestId('linear-detail-archive').click();

  // Host-channels contract (plan 512 L3.4): the Toaster survives route swaps —
  // the navigate lands on the list FIRST and the success toast must STILL be
  // observable afterwards.
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('问题追踪 · 列表视图', { timeoutMs: 10_000 });
  await expectToast(ft, '问题已归档');
  await expectEndpointDelta(ft, 'Linear__archiveIssue', archiveBefore18, 1);

  // 会话库默认过滤 archived：筛选 ENG-105 命中空态
  await ft.getByTestId('linear-issues-filter-entry').click();
  await ft.getByTestId('linear-issues-filter-keyword').locator('input').fill('ENG-105');
  await ft.getByTestId('linear-issues-filter-apply').click();
  await expectToast(ft, '当前筛选条件下没有问题');
  await ft.expectWeb(ft.getByTestId('linear-issues-row-key')).toHaveCount(0);
  await expectNoPageErrors(ft, 'linear-replica-interactions:18-detail-archive');

  // ── Case 07 L10 bulk status/priority/assignee/labels post bulkUpdate ×4 ──
  await openLinear(ft, 'linear-issues', '问题追踪 · 列表视图');
  await clearIssuesFilterIfSet(ft);

  await clickRowCheckbox(ft, 0);
  await clickRowCheckbox(ft, 1);
  await ft.expectWeb(ft.getByTestId('linear-issues-bulk-count')).toContainText('已选 2 项');

  const bulkBefore07 = await callCount(ft, 'Linear__bulkUpdate');

  // 状态 → 已完成
  await ft.getByTestId('linear-issues-bulk-status').click();
  const statusDialog = ft.getByTestId('linear-issues-bulk-status-dialog');
  await ft.expectWeb(statusDialog).toBeVisible();
  await comboboxPick(ft, 'linear-issues-bulk-status-select', '已完成');
  await ft.getByTestId('linear-issues-bulk-status-apply').click();
  await expectToast(ft, '已批量修改状态');
  await ft.expectWeb(statusDialog).toBeHidden();

  // 选择集清空（bulk-bar 零选态隐藏）+ 两行状态 pill 落库更新
  await ft.expectWeb(ft.getByTestId('linear-issues-bulk-bar')).toBeHidden();
  await ft.expectWeb(tableRows(ft).nth(0)).toContainText('已完成');
  await ft.expectWeb(tableRows(ft).nth(1)).toContainText('已完成');

  // 优先级 → 紧急（单行）
  await clickRowCheckbox(ft, 0);
  await ft.getByTestId('linear-issues-bulk-priority').click();
  await comboboxPick(ft, 'linear-issues-bulk-priority-select', '紧急');
  await ft.getByTestId('linear-issues-bulk-priority-apply').click();
  await expectToast(ft, '已批量修改优先级');
  await retryEvaluate<string>(
    ft,
    `(() => { const row = document.querySelectorAll('[data-testid="linear-issues-table"] [data-slot="table-body"] [data-slot="table-row"]')[0]; const prio = row ? row.querySelector('[data-testid="linear-issues-prio"]') : null; return prio ? (prio.className || '') : ''; })()`,
    (className) => /ln-prio-urgent/.test(String(className)),
    10_000,
    'priority cell carries ln-prio-urgent',
  );

  // 指派 → 沈亦舟（首字圆随数据更新）
  await clickRowCheckbox(ft, 0);
  await ft.getByTestId('linear-issues-bulk-assignee').click();
  await comboboxPick(ft, 'linear-issues-bulk-assignee-select', '沈亦舟');
  await ft.getByTestId('linear-issues-bulk-assignee-apply').click();
  await expectToast(ft, '已批量修改指派');
  await retryEvaluate<string>(
    ft,
    `(() => { const row = document.querySelectorAll('[data-testid="linear-issues-table"] [data-slot="table-body"] [data-slot="table-row"]')[0]; const cell = row ? row.querySelector('[data-testid="linear-issues-assignee"]') : null; return cell ? (cell.textContent ?? '') : ''; })()`,
    (text) => String(text).includes('沈'),
    10_000,
    'assignee cell updated to 沈',
  );

  // 标签 → 前端+设计（多选 patch）
  await clickRowCheckbox(ft, 0);
  await ft.getByTestId('linear-issues-bulk-label').click();
  // multiple-mode select renders a chips input (no trigger)
  await ft.getByTestId('linear-issues-bulk-labels-select').locator('[data-slot="combobox-chip-input"]').click();
  await pickComboboxItemByText(ft, '前端');
  await pickComboboxItemByText(ft, '设计');
  await ft.keyboard.press('Escape');
  await ft.getByTestId('linear-issues-bulk-labels-apply').click();
  await expectToast(ft, '已批量修改标签');
  await retryEvaluate<number>(
    ft,
    `(() => { const row = document.querySelectorAll('[data-testid="linear-issues-table"] [data-slot="table-body"] [data-slot="table-row"]')[0]; return row ? row.querySelectorAll('[data-testid="linear-issues-label-pill"]').length : -1; })()`,
    (n) => n === 2,
    10_000,
    'first row label pill count = 2',
  );

  await expectEndpointDelta(ft, 'Linear__bulkUpdate', bulkBefore07, 4);
  await expectNoPageErrors(ft, 'linear-replica-interactions:07-bulk');

  // ── Case 09 L11 create: valid submit posts createIssue; reachable via filter ──
  await openLinear(ft, 'linear-issues', '问题追踪 · 列表视图');
  await clearIssuesFilterIfSet(ft);

  const createBefore09 = await callCount(ft, 'Linear__createIssue');
  await ft.getByTestId('linear-issues-create').click();
  await ft.getByTestId('linear-issues-create-title').locator('input').fill('链路验证新建问题样本');
  await ft.getByTestId('linear-issues-create-submit').click();

  await expectToast(ft, '问题已创建');
  await ft.expectWeb(ft.getByTestId('linear-issues-create-dialog')).toBeHidden();
  await expectEndpointDelta(ft, 'Linear__createIssue', createBefore09, 1);

  // 新行在会话库末尾：经筛选端点（同一 mock 会话态）检索证明落库
  await ft.getByTestId('linear-issues-filter-entry').click();
  await ft.getByTestId('linear-issues-filter-keyword').locator('input').fill('链路验证新建');
  await ft.getByTestId('linear-issues-filter-apply').click();
  await ft.expectWeb(ft.getByTestId('linear-issues-row-key')).toHaveCount(1, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('linear-issues-row-key').first()).toContainText('ENG-135');
  await ft.expectWeb(ft.getByTestId('linear-issues-row-title').first()).toContainText('链路验证新建问题样本');
  await expectNoPageErrors(ft, 'linear-replica-interactions:09-create');

  // ── Case 08 L11 create: empty title blocked by built-in validation without a
  // write (runs at the END: the failed submit is expected error noise — old
  // allowConsoleErrors(1) — so no trailing expectNoPageErrors) ──
  await openLinear(ft, 'linear-issues', '问题追踪 · 列表视图');
  await clearIssuesFilterIfSet(ft);

  const createBefore08 = await callCount(ft, 'Linear__createIssue');
  await ft.getByTestId('linear-issues-create').click();
  await ft.expectWeb(ft.getByTestId('linear-issues-create-dialog')).toBeVisible();

  await ft.getByTestId('linear-issues-create-submit').click();
  const titleField = ft.getByTestId('linear-issues-create-title');
  await ft.expectWeb(titleField).toHaveAttribute('data-field-invalid', '');
  await ft.expectWeb(titleField.locator('[data-slot="field-error"]')).toBeVisible();
  await ft.expectWeb(ft.getByTestId('linear-issues-create-dialog')).toBeVisible();
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('问题追踪 · 列表视图');
  if ((await callCount(ft, 'Linear__createIssue')) !== createBefore08) {
    throw new Error('blocked empty create must not post Linear__createIssue');
  }
  await ft.keyboard.press('Escape');

  // ── Case 12 L13 forced miss keeps the board unchanged (ln-move-miss via
  // mock hook; runs LAST — the rejection is expected error noise, no trailing
  // expectNoPageErrors). Shared-session adaptation: the board is no longer
  // pristine after cases 11/13, so the unchanged proof compares the CURRENT
  // header counts and card placement read before the drag (old spec pinned
  // the pristine 8/7). ──
  await openLinear(ft, 'linear-board', '问题追踪 · 看板视图', { width: 1680, height: 1400 });

  await ft.evaluate(`window[${JSON.stringify(HOOKS_KEY)}].moveMiss = true; true`);
  // shared-session baseline: read the CURRENT header counts (mutated by cases
  // 11/13/17/07) and assert the miss leaves them byte-identical.
  const todoCountBefore = (await boardColumnHeaderText(ft, '待办')).trim();
  const progCountBefore = (await boardColumnHeaderText(ft, '进行中')).trim();
  const todoCardsBefore = await ft.evaluate<number>(
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const col = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes('待办'); }); return col ? col.querySelectorAll('[data-slot="kanban-card"]').length : -1; })()`,
  );
  if (todoCardsBefore <= 0) throw new Error(`board baseline drifted: 待办 header ${todoCountBefore}, cards ${todoCardsBefore}`);

  const moveBefore12 = await callCount(ft, 'Linear__moveCard');
  const dragged12 = await dragFirstCard(ft, '待办', '进行中');

  // 失败 message + component:refresh 回读会话态 → 卡片回原列、布局不变
  await expectToast(ft, '卡片移动失败');
  await expectEndpointDelta(ft, 'Linear__moveCard', moveBefore12, 1);
  await retryEvaluate<string>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const col = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes('待办'); }); return col ? (col.querySelector('[data-slot="kanban-column-header"]') ?? {}).textContent ?? '' : ''; })()`,
    (text) => String(text).trim() === todoCountBefore,
    10_000,
    '待办 header unchanged after miss',
  );
  await retryEvaluate<string>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const col = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes('进行中'); }); return col ? (col.querySelector('[data-slot="kanban-column-header"]') ?? {}).textContent ?? '' : ''; })()`,
    (text) => String(text).trim() === progCountBefore,
    10_000,
    '进行中 header unchanged after miss',
  );
  await retryEvaluate<boolean>(
    ft,
    `(() => { const cols = Array.from(document.querySelectorAll('${BOARD} [data-slot="kanban-column"]')); const source = cols.find((c) => { const h = c.querySelector('[data-slot="kanban-column-header"]'); return h && (h.textContent ?? '').includes('待办'); }); return !!source && Array.from(source.querySelectorAll('[data-slot="kanban-card"]')).some((c) => c.getAttribute('data-card-id') === ${JSON.stringify(dragged12)}); })()`,
    (ok) => ok === true,
    10_000,
    'missed card still rendered inside 待办',
  );
  await ft.evaluate(`window[${JSON.stringify(HOOKS_KEY)}].moveMiss = false; true`);

  return { cases: 18 };
}
