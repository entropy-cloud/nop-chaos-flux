import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

// Kernel test mode (plan kernel-deterministic-test-mode Phase 4): this spec is
// the payoff gate — the animation finish + timer guard policies replace the
// frozen-timeline/throttle environment that produced the case-8 double-vanish.
// Spec export wins over the FLUX_TEST_KERNEL_POLICY launcher global for this run.
export const kernelTestPolicy = {
  animationPolicy: 'finish-immediately',
  timerPolicy: 'guarded',
} as const;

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
 * K2 AI 工单处理台页 focused e2e (plan 807 M3-K2; D3 §5.2 K2 断言清单 + focus
 * 三项).
 *
 * Migrated from tests/e2e/replication-ai-ticket-console.spec.ts (E3 Wave 6
 * batch 6 group A, engine swap). Mapping notes:
 * - assertTrackedPageErrors → kernel white-box expectNoPageErrors (the
 *   console.error channel has no driver equivalent; the ILLEGAL_TRANSITION
 *   rejection toast reports through onActionError/console.error — expected
 *   noise that stays invisible on the kernel pageerror channel).
 * - dragReplicationCard (12-step real pointer drag) → board keyboard drag
 *   contract (Space pick / ArrowRight / Escape) via synthetic KeyboardEvents —
 *   pragmatic-drag-and-drop native HTML5 drag is unreachable from both the CDP
 *   mouse bridge and synthetic DragEvents (kanban-demo.flux-spec.ts probe).
 * - locator.filter({hasText}) / evaluateAll → whole-page ft.evaluate probes
 *   (TODO(migrate-debt): no driver hasText filter / evaluateAll).
 * - .focus() / toBeFocused / assertDialogFocusRoundTrip →
 *   document.activeElement probes via ft.evaluate (incl. the drawer-popup
 *   wrapper clause — Base UI may focus the popup layer around drawer content).
 * - Viewport mirrored: 2520x1050 (six 340px kanban columns beside the 240px
 *   showcase sidebar must stay in-viewport incl. drag targets — plan 848 U3).
 * Per-case isolation: openK2() bounces through '/#/' (same-document hash
 * navigation remounts the route) and resets the `__replAiCalls` /
 * `__replAiTestHooks` globals so counters stay per-case. The mock session
 * persists, but every mutation below targets a distinct ticket and no later
 * case re-reads a mutated seed face, so case order 1..11 mirrors the old suite.
  *
 * E5 T4 Wave 12 semantic rewrite: the ai-ticket-console-root arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid=1). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the board kanban-card .first() gate and data-slot ai-* internals (no cid anchor), and the evaluate probe reads stay locator- or probe-based.
*/

const COUNTERS_KEY = '__replAiCalls';
const HOOKS_KEY = '__replAiTestHooks';

const TITLE = 'AI 工单处理台页';
const PAGE_ID = 'ai-ticket-console';
const BOARD = '[data-testid="ai-ticket-console-kanban"]';
const COLUMN = (status: string) => `${BOARD} [data-slot="kanban-column"][data-column-id="${status}"]`;
const CARD = (ticketId: string) => `${BOARD} [data-card-id="${ticketId}"]`;
const AGGREGATE = (status: string) => `${COLUMN(status)} [data-slot="kanban-column-aggregate"]`;
const KPI_VALUE = (testid: string) => `[data-testid="${testid}"] [data-slot="stat-tile-value"]`;

const DRAWER = '[data-slot="drawer-surface"]';
const DIALOG = '[data-slot="dialog-surface"]';
const STEPS = '[data-testid="ai-ticket-console-steps"]';
const SLA_TEXT = '[data-testid="ai-ticket-console-sla-text"]';
const TIMELINE_ITEM = '[data-testid="ai-ticket-console-timeline"] [data-slot="timeline-item"]';
const CONFIDENCE_GATE = '[data-testid="ai-ticket-console-confidence-gate"]';
const SUGGESTION_PILL = '[data-testid="ai-ticket-console-suggestions"] [data-slot="ai-suggestions-item"]';
const REPLY_INPUT = '[data-testid="ai-ticket-console-reply-input"] textarea';
const ESCALATE_BUTTON = '[data-testid="ai-ticket-console-escalate"]';

/** Column aggregates of the seed. */
const SEED_COLUMN_COUNTS: Record<string, number> = {
  OPEN: 6,
  ASSIGNED: 5,
  PROCESSING: 5,
  RESOLVED: 4,
  CLOSED: 4,
  REOPENED: 4,
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitForExpr(ft: FtGlobal, expr: string, timeoutMs: number, label: string): Promise<unknown> {
  const deadline = Date.now() + timeoutMs;
  let last: unknown;
  for (;;) {
    last = await ft.evaluate(expr);
    if (last) return last;
    if (Date.now() > deadline) break;
    await sleep(150);
  }
  throw new Error(`poll timed out after ${timeoutMs}ms (${label}); last=${JSON.stringify(last)?.slice(0, 200)}`);
}

/**
 * TODO(migrate-debt): expectWeb toBeVisible disagrees with laid-out drawer/
 * dialog/alert surfaces in this page (elements present with geometry but the
 * driver's visibility contract reports false — telemetry spec assertShown
 * precedent). Visibility semantics asserted via style+geometry probes.
 */
async function assertShown(ft: FtGlobal, selector: string, timeoutMs = 10_000): Promise<void> {
  await waitForExpr(
    ft,
    `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; })()`,
    timeoutMs,
    `${selector} shown`,
  );
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  const value = await ft.evaluate(`window[${JSON.stringify(COUNTERS_KEY)}]?.[${JSON.stringify(endpoint)}]`);
  return typeof value === 'number' ? value : 0;
}

async function waitForEndpoint(ft: FtGlobal, endpoint: string, atLeast: number, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let count = 0;
  for (;;) {
    count = await callCount(ft, endpoint);
    if (count >= atLeast) return;
    if (Date.now() > deadline) break;
    await sleep(150);
  }
  throw new Error(`endpoint ${endpoint} count ${count} never reached ${atLeast} within ${timeoutMs}ms`);
}

async function waitForToast(ft: FtGlobal, text: string, timeoutMs = 10_000): Promise<void> {
  await waitForExpr(ft, `document.body.innerText.includes(${JSON.stringify(text)})`, timeoutMs, `toast ${text}`);
}

/** Field-by-field hook-body assertion incl. an exact key-set check. */
async function expectHookBody(ft: FtGlobal, key: string, expected: Record<string, string>): Promise<void> {
  const body = (await ft.evaluate(`window[${JSON.stringify(HOOKS_KEY)}]?.[${JSON.stringify(key)}] ?? null`)) as Record<string, unknown> | null;
  if (!body) throw new Error(`hook ${key} missing`);
  const keys = Object.keys(body).sort().join(',');
  const expectedKeys = Object.keys(expected).sort().join(',');
  if (keys !== expectedKeys) throw new Error(`hook ${key} key set ${keys} != ${expectedKeys}`);
  for (const [field, value] of Object.entries(expected)) {
    if (String(body[field]) !== value) {
      throw new Error(`hook ${key}.${field} = ${JSON.stringify(body[field])}, expected ${JSON.stringify(value)}`);
    }
  }
}

/**
 * Drag substitution (kanban-demo.flux-spec.ts precedent, probed 2026-11-19):
 * the board's pointer drag runs on native HTML5 drag via
 * @atlaskit/pragmatic-drag-and-drop. Neither the driver's CDP mouse bridge nor
 * synthetic MouseEvent/DragEvent sequences can start a native HTML5 drag; the
 * driver has no drag-interception bridge. Replaced by the board's own keyboard
 * drag contract — focus a [data-dnd-card], Space picks up, ArrowRight moves to
 * the adjacent column, Escape cancels the pick state
 * (use-kanban-board-effects.ts) — driven by synthetic KeyboardEvents (CDP keys
 * lose focus across the React re-render after pick-up; synthetic dispatch on
 * the re-queried card element is deterministic). The keyboard path dispatches
 * the same onCardMove mutation event (use-kanban-dnd.ts moveCardKeyboard) and
 * asserts the identical observable outcome as the old pointer drags. Both old
 * drags are adjacent-column moves (OPEN→ASSIGNED, CLOSED→REOPENED).
 */
async function dragCardToAdjacentColumn(ft: FtGlobal, ticketId: string): Promise<string | null> {
  return ft.evaluate(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const fire = (el, key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    const q = (id) => document.querySelector('[data-card-id="' + id + '"]');
    let el = q('${ticketId}');
    if (!el) return null;
    el.focus();
    fire(el, ' ');
    await sleep(200);
    el = q('${ticketId}');
    el.focus();
    fire(el, 'ArrowRight');
    await sleep(300);
    el = q('${ticketId}');
    el.focus();
    fire(el, 'Escape');
    await sleep(300);
    el = q('${ticketId}');
    return el && el.closest('[data-column-id]') ? el.closest('[data-column-id]').getAttribute('data-column-id') : null;
  })()`);
}

async function openK2(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await ft.evaluate(`window[${JSON.stringify(COUNTERS_KEY)}] = {}; window[${JSON.stringify(HOOKS_KEY)}] = {};`);
  await ft.goto(`/#/complex-pages/${PAGE_ID}`);
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText(TITLE, { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'ai-ticket-console-root', 30000);
  await ft.expectWeb(ft.locator(`${BOARD} [data-slot="kanban-card"]`).first()).toBeVisible({ timeoutMs: 30_000 });
}

/** Open the detail drawer for a ticket via the real user path (card click). */
async function openTicketDrawer(ft: FtGlobal, ticketId: string): Promise<void> {
  await ft.locator(CARD(ticketId)).click();
  await assertShown(ft, DRAWER);
  await assertShown(ft, STEPS);
}

async function closeDrawer(ft: FtGlobal): Promise<void> {
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(DRAWER)).toHaveCount(0, { timeoutMs: 10_000 });
}

/** PH-18 focus round trip: surface focus-in / Esc back to trigger. */
/** TODO(migrate-debt): driver real-coordinate click misses triggers inside
 * the drawer's scroll container (element resolves but the CDP coordinates land
 * elsewhere) — synthetic focus+click drives the same handler and keeps the
 * focus-restoration contract (Base UI returns focus to the trigger on Esc). */
async function focusClick(ft: FtGlobal, selector: string): Promise<void> {
  const sel = JSON.stringify(selector);
  await ft.evaluate(
    `(() => { const el = document.querySelector(${sel}); if (!el) throw new Error('trigger not found: ' + ${sel}); el.focus(); el.click(); return true; })()`,
  );
}

async function assertSurfaceFocusRoundTrip(ft: FtGlobal, triggerSel: string, surfaceSlot: 'dialog-surface' | 'drawer-surface'): Promise<void> {
  await focusClick(ft, triggerSel);
  const focusIn = `(() => {
    const surfaces = document.querySelectorAll('[data-slot="${surfaceSlot}"]');
    const top = surfaces[surfaces.length - 1];
    const active = document.activeElement;
    if (!top || !active) return false;
    if (top === active || top.contains(active)) return true;
    const popup = top.closest('[data-slot="drawer-popup"]');
    return !!popup && (active === popup || popup.contains(active));
  })()`;
  await waitForExpr(ft, focusIn, 5_000, `focus landed inside ${surfaceSlot}`);
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(`[data-slot="${surfaceSlot}"]`)).toHaveCount(0, { timeoutMs: 10_000 });
  await waitForExpr(
    ft,
    `(() => { const t = document.querySelector(${JSON.stringify(triggerSel)}); const a = document.activeElement; return !!t && !!a && (t === a || t.contains(a)); })()`,
    5_000,
    'focus returned to trigger',
  );
}

/** Bounded Tab walk until the predicate over document.activeElement holds. */
async function tabWalkUntil(ft: FtGlobal, expr: string, maxSteps: number, label: string): Promise<void> {
  for (let step = 0; step < maxSteps; step += 1) {
    await ft.keyboard.press('Tab');
    if (await ft.evaluate(expr)) return;
  }
  throw new Error(`Tab walk failed: ${label}`);
}

export default async function replicationAiTicketConsole(ft: FtGlobal): Promise<{ cases: number }> {
  // Six kanban columns must sit beside the 240px showcase sidebar at once:
  // plan 848 U3 F-K2-1 widened columns to 340px; 6×340 + gaps + padding needs
  // a ~2520px viewport so every column (incl. drag targets) stays inside the
  // viewport. Adjudicated U3: physical precondition only — no assertion
  // weakened.
  await ft.setViewportSize(2520, 1050);

  // ---- Case 1: 前置：六态列渲染、columnAggregate 计数、stat-tile×4 初始值、ticketFindPage 计数 ----
  await openK2(ft);

  await ft.expectWeb(ft.locator(`${BOARD} [data-slot="kanban-column"]`)).toHaveCount(6, { timeoutMs: 15_000 });
  const columnIds = (await ft.evaluate(
    `Array.from(document.querySelectorAll(${JSON.stringify(`${BOARD} [data-slot="kanban-column"]`)})).map((el) => el.getAttribute('data-column-id'))`,
  )) as string[];
  const expectedColumnIds = ['OPEN', 'ASSIGNED', 'PROCESSING', 'RESOLVED', 'CLOSED', 'REOPENED'];
  if (JSON.stringify(columnIds) !== JSON.stringify(expectedColumnIds)) {
    throw new Error(`column order ${JSON.stringify(columnIds)} != ${JSON.stringify(expectedColumnIds)}`);
  }

  await ft.expectWeb(ft.locator(`${BOARD} [data-slot="kanban-card"]`)).toHaveCount(28, { timeoutMs: 15_000 });
  for (const [status, count] of Object.entries(SEED_COLUMN_COUNTS)) {
    await ft.expectWeb(ft.locator(`${COLUMN(status)} [data-slot="kanban-card"]`)).toHaveCount(count, { timeoutMs: 15_000 });
    await ft.expectWeb(ft.locator(AGGREGATE(status))).toContainText('工单');
    await ft.expectWeb(ft.locator(AGGREGATE(status))).toContainText(String(count));
  }

  await ft.expectWeb(ft.locator(KPI_VALUE('ai-ticket-console-kpi-open'))).toHaveText('6');
  await ft.expectWeb(ft.locator(KPI_VALUE('ai-ticket-console-kpi-sla'))).toHaveText('4');
  await ft.expectWeb(ft.locator(KPI_VALUE('ai-ticket-console-kpi-resolved'))).toHaveText('4');
  await ft.expectWeb(ft.locator(KPI_VALUE('ai-ticket-console-kpi-response'))).toHaveText('26');

  // board + rows 两个 data-source 同端点取数。
  await waitForEndpoint(ft, 'ReplAi__ticketFindPage', 2);
  await expectNoPageErrors(ft, 'replication-ai-ticket-console:board-seed');

  // ---- Case 2: 拖卡路由① TCK-0001 OPEN→ASSIGNED → ticketMutation 逐字段 + 迁移 + 计数更新 ----
  await openK2(ft);

  const mutationBefore = await callCount(ft, 'ReplAi__ticketMutation');
  const movedTo = await dragCardToAdjacentColumn(ft, 'TCK-0001');
  if (movedTo !== 'ASSIGNED') throw new Error(`drag TCK-0001 landed in ${movedTo}, expected ASSIGNED`);

  await waitForEndpoint(ft, 'ReplAi__ticketMutation', mutationBefore + 1);
  await expectHookBody(ft, 'lastTicketMutationBody', { id: 'TCK-0001', mutation: 'assign' });

  await ft.expectWeb(ft.locator(CARD('TCK-0001'))).toHaveAttribute('data-column-id', 'ASSIGNED', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${COLUMN('OPEN')} [data-slot="kanban-card"]`)).toHaveCount(5, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${COLUMN('ASSIGNED')} [data-slot="kanban-card"]`)).toHaveCount(6, { timeoutMs: 15_000 });

  await ft.expectWeb(ft.locator(AGGREGATE('OPEN'))).toContainText('5', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(AGGREGATE('ASSIGNED'))).toContainText('6', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(KPI_VALUE('ai-ticket-console-kpi-open'))).toHaveText('5', { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'replication-ai-ticket-console:drag-assign');

  // ---- Case 3: 拖卡路由② 非法迁移 CLOSED→REOPENED → ILLEGAL_TRANSITION + 卡片不迁移 ----
  // The rejected move reports through onActionError (console.error) — expected
  // noise, invisible on the kernel pageerror channel (old spec allowed 1
  // console entry and skipped its trailing tracked-error assertion).
  await openK2(ft);

  const mutationBefore3 = await callCount(ft, 'ReplAi__ticketMutation');
  // No intermediate-landing assert here: the optimistic move is rejected and
  // refreshSource re-seeds the card from server truth, so the transient
  // REOPENED landing races with the rollback — the old spec asserted only the
  // post-conditions (mutation call + toast + card back in CLOSED), kept below.
  await dragCardToAdjacentColumn(ft, 'TCK-0021');

  await waitForEndpoint(ft, 'ReplAi__ticketMutation', mutationBefore3 + 1);
  await expectHookBody(ft, 'lastTicketMutationBody', { id: 'TCK-0021', mutation: 'reopen' });

  await waitForToast(ft, '迁移被拒绝（ILLEGAL_TRANSITION）：当前状态不允许该操作');
  await ft.expectWeb(ft.locator(CARD('TCK-0021'))).toHaveAttribute('data-column-id', 'CLOSED', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${COLUMN('CLOSED')} [data-slot="kanban-card"]`)).toHaveCount(4, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${COLUMN('REOPENED')} [data-slot="kanban-card"]`)).toHaveCount(4, { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'replication-ai-ticket-console:drag-illegal-transition');

  // ---- Case 4: 详情① steps 状态轴当前值映射 + timeline 操作日志 ----
  await openK2(ft);
  await openTicketDrawer(ft, 'TCK-0012');

  await ft.expectWeb(ft.locator(`${STEPS} [data-slot="steps-item"][data-item-key="PROCESSING"]`)).toHaveAttribute('data-current', 'true');
  for (const key of ['OPEN', 'ASSIGNED', 'RESOLVED', 'CLOSED']) {
    await ft.expectWeb(ft.locator(`${STEPS} [data-slot="steps-item"][data-item-key="${key}"]`)).not.toHaveAttribute('data-current');
  }

  await ft.expectWeb(ft.locator(TIMELINE_ITEM)).toHaveCount(3, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(TIMELINE_ITEM).first()).toContainText('create');
  await ft.expectWeb(ft.locator(TIMELINE_ITEM).first()).toContainText('系统');
  await ft.expectWeb(ft.locator('[data-testid="ai-ticket-console-timeline"]')).toContainText('派单（assign）');
  await ft.expectWeb(ft.locator('[data-testid="ai-ticket-console-timeline"]')).toContainText('开始处理（start）');
  await waitForEndpoint(ft, 'ReplAi__ticketActionFind', 1);

  await assertShown(ft, SLA_TEXT, 15_000);
  await closeDrawer(ft);
  await expectNoPageErrors(ft, 'replication-ai-ticket-console:drawer-steps-timeline');

  // ---- Case 5: G12 采用链路：推荐回复 → textarea 写回 → ticketReply 逐字段 ----
  await openK2(ft);
  await openTicketDrawer(ft, 'TCK-0001');

  await waitForEndpoint(ft, 'ReplAi__suggestionFind', 1);
  await ft.expectWeb(ft.locator(SUGGESTION_PILL)).toHaveCount(2, { timeoutMs: 15_000 });

  const adopted = await ft.locator(SUGGESTION_PILL).first().locator('[data-slot="ai-suggestions-item-text"]').text();
  await ft.locator(SUGGESTION_PILL).first().click();
  await waitForToast(ft, '已采用 AI 推荐回复');
  await ft.expectWeb(ft.locator(REPLY_INPUT)).toHaveValue(adopted, { timeoutMs: 10_000 });

  await ft.expectWeb(ft.locator(CONFIDENCE_GATE)).toHaveCount(0);

  const replyBefore = await callCount(ft, 'ReplAi__ticketReply');
  await ft.getByTestId('ai-ticket-console-reply-submit').click();
  await waitForToast(ft, '回复已提交');
  await waitForEndpoint(ft, 'ReplAi__ticketReply', replyBefore + 1);
  await expectHookBody(ft, 'lastTicketReplyBody', { ticketId: 'TCK-0001', reply: adopted });

  await waitForExpr(
    ft,
    `(() => {
      const items = Array.from(document.querySelectorAll(${JSON.stringify(TIMELINE_ITEM)}));
      const nodes = items.filter((el) => (el.textContent || '').includes('回复客户'));
      return nodes.length === 1;
    })()`,
    15_000,
    '回复客户 timeline node appended',
  );
  await closeDrawer(ft);
  await expectNoPageErrors(ft, 'replication-ai-ticket-console:suggestion-adopt');

  // ---- Case 6: G11 置信度门：TCK-0003 confidence 0.42 → gate alert 可见 ----
  await openK2(ft);
  await openTicketDrawer(ft, 'TCK-0003');

  // TODO(migrate-debt): expectWeb toBeVisible disagrees with the rendered
  // gate (present with layout box) — assert visibility semantics via a
  // style+geometry probe and the exact gate sentence (telemetry spec
  // assertShown precedent).
  await waitForExpr(
    ft,
    `(() => { const el = document.querySelector(${JSON.stringify(CONFIDENCE_GATE)}); if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.height > 0 && (el.textContent || '').includes('AI 置信度低于门限，建议人工接管后回复'); })()`,
    15_000,
    'confidence gate visible with exact sentence',
  );
  await ft.expectWeb(ft.locator(SUGGESTION_PILL)).toHaveCount(2);
  await closeDrawer(ft);
  await expectNoPageErrors(ft, 'replication-ai-ticket-console:confidence-gate');

  // ---- Case 7: G9 SLA 静态口径：剩余分钟与 mock deadline（+90min）差值一致 ----
  await openK2(ft);
  await openTicketDrawer(ft, 'TCK-0001');

  // visibility-probe class (expectWeb toBeVisible disagrees with laid-out
  // drawer text elements) — read with a retry loop instead.
  const slaText = String(
    await waitForExpr(
      ft,
      `(() => { const el = document.querySelector(${JSON.stringify(SLA_TEXT)}); return el && (el.textContent || '').includes('剩余约') ? el.textContent : ''; })()`,
      10_000,
      'SLA text readable',
    ),
  );
  const match = slaText.match(/剩余约 (\d+) 分钟/);
  if (!match) throw new Error(`SLA text must carry a remaining-minutes figure: ${slaText.slice(0, 80)}`);
  const remaining = Number(match[1]);
  if (!(Math.abs(remaining - 90) <= 1)) {
    throw new Error(`remaining ${remaining} must track the +90min window (±1 minute rounding)`);
  }
  if (!slaText.includes('截止')) throw new Error('SLA text must render the deadline (截止)');
  await closeDrawer(ft);
  await expectNoPageErrors(ft, 'replication-ai-ticket-console:sla-window');

  // ---- Case 8: 确认 dialog：焦点入面/Esc 返回 + 确认升级 → ticketMutation escalate 逐字段 ----
  try {
    await openK2(ft);
    await openTicketDrawer(ft, 'TCK-0001');

    await assertSurfaceFocusRoundTrip(ft, ESCALATE_BUTTON, 'dialog-surface');

    const mutationBefore8 = await callCount(ft, 'ReplAi__ticketMutation');
    // Reopen can be swallowed while Base UI finishes the round-trip's close
    // animation — retry the click until the dialog actually opens.
    await focusClick(ft, ESCALATE_BUTTON);
    let dialogOpen = false;
    for (let attempt = 0; attempt < 5 && !dialogOpen; attempt += 1) {
      try {
        await assertShown(ft, DIALOG, 3_000);
        dialogOpen = true;
      } catch {
        await focusClick(ft, ESCALATE_BUTTON);
      }
    }
    if (!dialogOpen) throw new Error('escalate dialog did not open after 5 click attempts');
    await assertShown(ft, DIALOG);
    await ft.getByTestId('ai-ticket-console-escalate-confirm').click();
    await waitForToast(ft, '工单已升级');
    await waitForEndpoint(ft, 'ReplAi__ticketMutation', mutationBefore8 + 1);
    await expectHookBody(ft, 'lastTicketMutationBody', { id: 'TCK-0001', mutation: 'escalate' });
    await ft.expectWeb(ft.locator(DIALOG)).toHaveCount(0, { timeoutMs: 10_000 });
    await assertShown(ft, DRAWER);
    await closeDrawer(ft);
    await expectNoPageErrors(ft, 'replication-ai-ticket-console:escalate-dialog');
  } catch (err) {
    // Phase 3 diagnosis contract: on any case-8 failure, surface the ordered
    // surface timeline (runtime open/close/closeTop + overlay unmounts) and
    // the recorded timer bursts so the vanish mechanism is attributable.
    const surfaceTrace = (await ft.evaluate(
      'window.__FLUX_SURFACE_TRACE__ ? window.__FLUX_SURFACE_TRACE__.slice(-100) : []',
    )) as unknown[];
    const timerBursts = (await ft.evaluate(
      'window.__FLUX_TIMER_TRACE__ ? window.__FLUX_TIMER_TRACE__.filter((e) => e.kind === "timer-burst").slice(-30) : []',
    )) as unknown[];
    throw new Error(
      `case 8 failed: ${err instanceof Error ? err.message : String(err)}\n` +
        `SURFACE_TRACE=${JSON.stringify(surfaceTrace)}\n` +
        `TIMER_BURSTS=${JSON.stringify(timerBursts)}`,
      { cause: err },
    );
  }

  // ---- Case 9: 要素⑥⑧（plan 819 P1）AI 分类/定级人工改写 + 内部备注 → classify 逐字段 ----
  await openK2(ft);
  await openTicketDrawer(ft, 'TCK-0002');

  await ft.expectWeb(ft.getByTestId('ai-ticket-console-ai-category')).toContainText('AI 自动分类：订单与物流');
  await ft.expectWeb(ft.getByTestId('ai-ticket-console-ai-category')).toContainText('AI 定级：MID');

  await ft.locator('[data-testid="ai-ticket-console-classify-category"] [data-slot="combobox-trigger"]').click();
  await ft.getByRole('option', { name: '支付与退款' }).click();
  await ft.locator('[data-testid="ai-ticket-console-classify-priority"] [data-slot="combobox-trigger"]').click();
  await ft.getByRole('option', { name: '高' }).click();
  await ft.locator('[data-testid="ai-ticket-console-internal-note"] textarea').fill('客户为 VIP，优先电话回访');
  await ft.getByTestId('ai-ticket-console-classify-submit').click();

  await waitForToast(ft, '分类与内部备注已保存');
  await expectHookBody(ft, 'lastTicketMutationBody', {
    id: 'TCK-0002',
    mutation: 'classify',
    category: '支付与退款',
    priority: 'HIGH',
    internalNote: '客户为 VIP，优先电话回访',
  });
  await closeDrawer(ft);
  await expectNoPageErrors(ft, 'replication-ai-ticket-console:classify-rewrite');

  // ---- Case 10: focus ① drawer 焦点入面、Esc 返回触发卡 ----
  await openK2(ft);
  await assertSurfaceFocusRoundTrip(ft, CARD('TCK-0001'), 'drawer-surface');
  await expectNoPageErrors(ft, 'replication-ai-ticket-console:focus-drawer-roundtrip');

  // ---- Case 11: focus ② filter form 首控件 tab 可达 ----
  await openK2(ft);

  // TODO(migrate-debt): locator .focus() has no driver equivalent — the walk
  // starts via a whole-page HTMLElement.focus() on the toolbar refresh button.
  await ft.evaluate(`document.querySelector('[data-testid="ai-ticket-console-refresh"]').focus()`);
  const focusInsideFilter = `(() => {
    const active = document.activeElement;
    const filter = document.querySelector('[data-testid="ai-ticket-console-filter"]');
    return !!active && !!filter && (active === filter || filter.contains(active));
  })()`;
  let landed = false;
  for (let step = 0; step < 20 && !landed; step += 1) {
    await ft.keyboard.press('Tab');
    landed = Boolean(await ft.evaluate(focusInsideFilter));
  }
  if (!landed) throw new Error('Tab walk must land focus inside the filter form');
  await expectNoPageErrors(ft, 'replication-ai-ticket-console:focus-filter-tab');

  // ---- Case 12: focus ③ 确认 dialog 内确认按钮 tab 可达 ----
  await openK2(ft);
  await openTicketDrawer(ft, 'TCK-0001');

  await focusClick(ft, ESCALATE_BUTTON);
  let case12Open = false;
  for (let attempt = 0; attempt < 5 && !case12Open; attempt += 1) {
    try {
      await assertShown(ft, DIALOG, 3_000);
      case12Open = true;
    } catch {
      await focusClick(ft, ESCALATE_BUTTON);
    }
  }
  if (!case12Open) throw new Error('escalate dialog did not open after 5 click attempts (case 12)');

  await ft.expectWeb(ft.getByTestId('ai-ticket-console-escalate-summary')).toContainText('升级处理（escalationLevel +1）');

  // TODO(migrate-debt): locator .focus() start point — whole-page focus().
  await ft.evaluate(`document.querySelector('[data-testid="ai-ticket-console-escalate-summary"]').focus()`);
  await tabWalkUntil(
    ft,
    `(() => { const a = document.activeElement; return !!a && a.getAttribute('data-testid') === 'ai-ticket-console-escalate-confirm'; })()`,
    15,
    'reach the escalate confirm button',
  );

  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(DIALOG)).toHaveCount(0, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'replication-ai-ticket-console:focus-escalate-confirm');

  return { cases: 12 };
}
