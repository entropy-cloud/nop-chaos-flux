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
 * K3 AI 审批轨迹页 focused e2e (plan 808 M3-K3; D3 §5.3 K3 断言清单 + focus 三项).
 *
 * Migrated from tests/e2e/replication-ai-approval-trail.spec.ts (E3 Wave 6
 * batch 6 group A, engine swap). Mapping notes:
 * - assertTrackedPageErrors → kernel white-box expectNoPageErrors (pageerror
 *   channel; the console.error channel has no driver equivalent).
 * - locator.filter({hasText}) row/card targeting → whole-page ft.evaluate
 *   index probes + locator.nth (TODO(migrate-debt): no driver hasText filter).
 * - toBeFocused / .focus() → document.activeElement probes via ft.evaluate.
 * - expect.poll (computed background-color) → explicit retry loop.
 * Per-case isolation: the old suite ran each test on a fresh page with fresh
 * `__replAiCalls`/`__replAiTestHooks` globals; here every openK3() bounces
 * through '/#/' (same-document hash navigation remounts the route) and resets
 * both globals via ft.evaluate so counters stay per-case (ft.reload() is
 * unusable mid-spec — it destroys the CDP evaluation context).
  *
 * E5 T4 Wave 12 semantic rewrite: the ai-approval-trail-root arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid=1). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the data-slot ai-* internals (no cid anchor), the timeline content faces, and the evaluate probe reads stay locator- or probe-based.
*/

const COUNTERS_KEY = '__replAiCalls';
const HOOKS_KEY = '__replAiTestHooks';

const TITLE = 'AI 审批轨迹页';
const PAGE_ID = 'ai-approval-trail';
const TODO_ROW = `[data-testid="ai-approval-trail-todos"] [data-slot="table-row"][data-interactive]`;
const DRAWER = '[data-slot="drawer-surface"]';
const DIALOG = '[data-slot="dialog-surface"]';
const STEPS = '[data-testid="ai-approval-trail-steps"]';
const STEP_ITEM = (key: string) => `${STEPS} [data-slot="steps-item"][data-item-key="${key}"]`;
const TIMELINE_ITEM = '[data-testid="ai-approval-trail-timeline"] [data-slot="timeline-item"]';
const HITL_CARD = '[data-testid="ai-approval-trail-hitl-card"]';

const SEED_TOTAL = 12;
const SEED_PAGE1_ROWS = 10;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Truthy-poll a whole-page expression (explicit retry loop replacing expect.poll). */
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

async function clickElementWithText(ft: FtGlobal, selector: string, text: string, label: string): Promise<void> {
  const indexExpr = `(() => {
    const els = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
    return els.findIndex((el) => (el.textContent || '').includes(${JSON.stringify(text)}));
  })()`;
  const deadline = Date.now() + 10_000;
  let index = -1;
  for (;;) {
    index = (await ft.evaluate(indexExpr)) as number;
    if (index >= 0) break;
    if (Date.now() > deadline) throw new Error(`no element matching ${selector} with text "${text}" (${label})`);
    await sleep(150);
  }
  await ft.locator(selector).nth(index).click();
}

async function openK3(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  // Fresh per-case counter/hook globals (≙ old per-test fresh page + seedReplicationCounters).
  await ft.evaluate(`window[${JSON.stringify(COUNTERS_KEY)}] = {}; window[${JSON.stringify(HOOKS_KEY)}] = {};`);
  await ft.goto(`/#/complex-pages/${PAGE_ID}`);
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText(TITLE, { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'ai-approval-trail-root', 30000);
  await ft.expectWeb(ft.locator(TODO_ROW).first()).toBeVisible({ timeoutMs: 30_000 });
}

/** Open the detail drawer for a task via the real user path (row click). */
async function openTaskDrawer(ft: FtGlobal, taskId: string): Promise<void> {
  await clickElementWithText(ft, TODO_ROW, taskId, `open drawer ${taskId}`);
  await ft.expectWeb(ft.locator(DRAWER)).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator(STEPS)).toBeVisible({ timeoutMs: 10_000 });
}

async function closeDrawer(ft: FtGlobal): Promise<void> {
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(DRAWER)).toHaveCount(0, { timeoutMs: 10_000 });
}

/** Assert the hook body field-by-field, including an exact key-set check. */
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

export default async function replicationAiApprovalTrail(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 720);

  // ---- Case 1: 前置：待办列表渲染 + approvalTaskFindPage 计数 ----
  await openK3(ft);

  await ft.expectWeb(ft.locator(TODO_ROW)).toHaveCount(SEED_PAGE1_ROWS, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByTestId('ai-approval-trail-caption')).toContainText(`${SEED_TOTAL} 条`);
  for (const label of ['未提交', '待审批', '已通过', '已驳回']) {
    await waitForExpr(
      ft,
      `(() => { const root = document.querySelector('[data-testid="ai-approval-trail-todos"]'); if (!root) return false; const hit = Array.from(root.querySelectorAll('*')).some((el) => el.children.length === 0 && (el.textContent || '').trim() === ${JSON.stringify(label)}); return hit; })()`,
      10_000,
      `status label ${label} visible`,
    );
  }
  await waitForEndpoint(ft, 'ReplAi__approvalTaskFindPage', 1);
  await expectNoPageErrors(ft, 'replication-ai-approval-trail:list-render');

  // ---- Case 4: 状态轴：四值 approveStatus fixture 各断言一次 steps 映射 ----
  await openK3(ft);

  const stepCases: Array<{ taskId: string; current: string; statusByKey: Record<string, string> }> = [
    {
      taskId: 'APT-0002',
      current: 'UNSUBMITTED',
      statusByKey: { UNSUBMITTED: 'process', SUBMITTED: 'wait', APPROVED: 'wait', REJECTED: 'wait' },
    },
    {
      taskId: 'APT-0001',
      current: 'SUBMITTED',
      statusByKey: { UNSUBMITTED: 'finish', SUBMITTED: 'process', APPROVED: 'wait', REJECTED: 'wait' },
    },
    {
      taskId: 'APT-0005',
      current: 'APPROVED',
      statusByKey: { UNSUBMITTED: 'finish', SUBMITTED: 'finish', APPROVED: 'finish', REJECTED: 'wait' },
    },
    {
      taskId: 'APT-0006',
      current: 'REJECTED',
      statusByKey: { UNSUBMITTED: 'finish', SUBMITTED: 'finish', APPROVED: 'wait', REJECTED: 'error' },
    },
  ];

  for (const { taskId, current, statusByKey } of stepCases) {
    await openTaskDrawer(ft, taskId);
    for (const [key, status] of Object.entries(statusByKey)) {
      await ft.expectWeb(ft.locator(STEP_ITEM(key))).toHaveAttribute('data-status', status);
      if (key === current) {
        await ft.expectWeb(ft.locator(STEP_ITEM(key))).toHaveAttribute('data-current', 'true');
      } else {
        await ft.expectWeb(ft.locator(STEP_ITEM(key))).not.toHaveAttribute('data-current');
      }
    }
    await closeDrawer(ft);
  }
  await expectNoPageErrors(ft, 'replication-ai-approval-trail:steps-mapping');

  // ---- Case 7: focus ① HITL 卡 pending 焦点圈：入面即聚焦 approve、Tab 圈内循环、Esc 还原 ----
  await openK3(ft);
  await openTaskDrawer(ft, 'APT-0001');

  // ai-tool-call focus trap：pending 挂载即聚焦 approve 钮。
  const approveFocused = `(() => { const a = document.activeElement; return !!a && a.getAttribute('data-slot') === 'ai-tool-call-approve'; })()`;
  const rejectFocused = `(() => { const a = document.activeElement; return !!a && a.getAttribute('data-slot') === 'ai-tool-call-reject'; })()`;
  await waitForExpr(ft, approveFocused, 10_000, 'approve button focused on mount');

  await ft.keyboard.press('Tab');
  await waitForExpr(ft, rejectFocused, 5_000, 'reject button focused after Tab');
  await ft.keyboard.press('Tab');
  await waitForExpr(ft, approveFocused, 5_000, 'approve button focused after second Tab');

  // Esc：焦点圈退出 + drawer 关闭 + 焦点回到触发行。
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(DRAWER)).toHaveCount(0, { timeoutMs: 10_000 });
  await waitForExpr(
    ft,
    `(() => { const a = document.activeElement; return !!a && a.getAttribute('data-slot') === 'table-row' && (a.textContent || '').includes('APT-0001'); })()`,
    10_000,
    'focus returned to APT-0001 row',
  );
  await expectNoPageErrors(ft, 'replication-ai-approval-trail:focus-hitl');

  // ---- Case 2: HITL approve：pending → hitlDecision（decision=approve 逐字段）→ 卡片转 decided ----
  await openK3(ft);
  await openTaskDrawer(ft, 'APT-0001');

  await ft.expectWeb(ft.locator(HITL_CARD)).toHaveAttribute('data-requires-approval', '');
  await ft.expectWeb(ft.locator(HITL_CARD)).toHaveAttribute('data-approval', 'pending');
  await ft.expectWeb(ft.locator('[data-slot="ai-tool-call-approve"]')).toBeVisible();
  await ft.expectWeb(ft.locator('[data-slot="ai-tool-call-reject"]')).toBeVisible();

  const before = await callCount(ft, 'ReplAi__hitlDecision');
  await ft.locator('[data-slot="ai-tool-call-approve"]').click();

  await waitForExpr(ft, `document.body.innerText.includes('HITL 决定已持久化（approve）')`, 10_000, 'hitl toast');
  await waitForEndpoint(ft, 'ReplAi__hitlDecision', before + 1);
  await expectHookBody(ft, 'lastHitlDecisionBody', { callId: 'call-apt-0001', decision: 'approve' });

  await ft.expectWeb(ft.locator(HITL_CARD)).not.toHaveAttribute('data-requires-approval', '');
  await ft.expectWeb(ft.locator(HITL_CARD)).toHaveAttribute('data-approval', 'approved');
  await ft.expectWeb(ft.locator('[data-approval-decision="approved"]')).toBeVisible({ timeoutMs: 10_000 });

  await closeDrawer(ft);
  await expectNoPageErrors(ft, 'replication-ai-approval-trail:hitl-approve');

  // ---- Case 3: reject 必填：空提交 required 拦截 → 填写后成功 → timeline reject 节点 level=error ----
  await openK3(ft);
  await openTaskDrawer(ft, 'APT-0003');

  await ft.expectWeb(ft.locator(TIMELINE_ITEM)).toHaveCount(2, { timeoutMs: 15_000 });

  await ft.getByTestId('ai-approval-trail-reject').click();
  await ft.expectWeb(ft.locator(DIALOG).last()).toBeVisible({ timeoutMs: 10_000 });
  const actBefore = await callCount(ft, 'ReplAi__approvalAct');
  await ft.getByTestId('ai-approval-trail-reject-confirm').click();
  await ft.expectWeb(ft.locator(DIALOG).last()).toBeVisible({ timeoutMs: 10_000 });
  await sleep(500);
  if ((await callCount(ft, 'ReplAi__approvalAct')) !== actBefore) {
    throw new Error('empty-comment reject submit must be blocked client-side (approvalAct must not fire)');
  }

  // TODO(migrate-debt): the field testid sits on the form wrapper label — the
  // editable control is filled via the descendant textarea selector.
  await ft.locator('[data-testid="ai-approval-trail-reject-comment"] textarea').fill('依据不充分，需要补充材料');
  await ft.getByTestId('ai-approval-trail-reject-confirm').click();
  await waitForExpr(ft, `document.body.innerText.includes('审批完成：已驳回')`, 10_000, 'reject toast');
  await waitForEndpoint(ft, 'ReplAi__approvalAct', actBefore + 1);
  await expectHookBody(ft, 'lastApprovalActBody', {
    taskId: 'APT-0003',
    decision: 'reject',
    comment: '依据不充分，需要补充材料',
  });

  await ft.expectWeb(ft.locator(TIMELINE_ITEM)).toHaveCount(3, { timeoutMs: 15_000 });
  // TODO(migrate-debt): hasText filter replacement — the reject node is located
  // by whole-page text probe over the timeline items.
  const rejectNodeProbe = `(() => {
    const items = Array.from(document.querySelectorAll(${JSON.stringify(TIMELINE_ITEM)}));
    const idx = items.findIndex((el) => (el.textContent || '').includes('审批驳回（reject）'));
    if (idx < 0) return null;
    const dot = items[idx].querySelector('[data-slot="timeline-dot"]');
    return {
      count: items.filter((el) => (el.textContent || '').includes('审批驳回（reject）')).length,
      level: items[idx].getAttribute('data-level'),
      dotLevel: dot ? dot.getAttribute('data-level') : null,
      dotColor: dot ? getComputedStyle(dot).backgroundColor : null,
    };
  })()`;
  const rejectNode = (await waitForExpr(ft, rejectNodeProbe, 15_000, 'reject timeline node')) as {
    count: number;
    level: string | null;
    dotLevel: string | null;
    dotColor: string | null;
  };
  if (rejectNode.count !== 1) throw new Error(`expected exactly 1 reject node, found ${rejectNode.count}`);
  if (rejectNode.level !== 'error') throw new Error(`reject node data-level=${rejectNode.level}, expected error`);
  if (rejectNode.dotLevel !== 'error') throw new Error(`reject dot data-level=${rejectNode.dotLevel}, expected error`);
  if (rejectNode.dotColor === 'rgba(0, 0, 0, 0)') {
    throw new Error('reject timeline dot must resolve a non-transparent semantic background color');
  }

  await ft.expectWeb(ft.locator(DIALOG)).toHaveCount(0, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator(DRAWER)).toBeVisible({ timeoutMs: 10_000 });
  await closeDrawer(ft);
  await expectNoPageErrors(ft, 'replication-ai-approval-trail:reject-required');

  // ---- Case 8: focus ② 转办 dialog 焦点往返 + user-select 面板焦点入/出返回触发钮 ----
  await openK3(ft);
  await openTaskDrawer(ft, 'APT-0004');

  const transferTriggerSel = '[data-testid="ai-approval-trail-transfer"]';
  // dialog 焦点入面（Base UI focuses the popup or its first focusable）。
  await ft.locator(transferTriggerSel).click();
  const dialogFocusIn = `(() => {
    const surfaces = document.querySelectorAll('[data-slot="dialog-surface"]');
    const top = surfaces[surfaces.length - 1];
    const active = document.activeElement;
    return !!top && !!active && (top === active || top.contains(active));
  })()`;
  await waitForExpr(ft, dialogFocusIn, 5_000, 'focus landed inside confirm dialog');
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(DIALOG)).toHaveCount(0, { timeoutMs: 10_000 });
  await waitForExpr(
    ft,
    `(() => { const t = document.querySelector(${JSON.stringify(transferTriggerSel)}); const a = document.activeElement; return !!t && !!a && (t === a || t.contains(a)); })()`,
    5_000,
    'focus returned to transfer trigger',
  );

  // 再开：user-select 面板焦点入（search 输入为面板首控件）。
  await ft.locator(transferTriggerSel).click();
  await ft.expectWeb(ft.locator(DIALOG).last()).toBeVisible({ timeoutMs: 10_000 });
  const orgTrigger = ft.locator('[data-slot="org-select-trigger"][data-testid="ai-approval-trail-transfer-user"]');
  await orgTrigger.click();
  await ft.expectWeb(ft.locator('[data-slot="org-select-panel"]')).toBeVisible({ timeoutMs: 10_000 });
  await waitForExpr(
    ft,
    `(() => { const s = document.querySelector('[data-slot="org-select-panel"]'); const a = document.activeElement; return !!s && !!a && (s === a || s.contains(a)); })()`,
    5_000,
    'focus landed inside org-select panel',
  );

  // 面板关闭（Esc）→ 焦点回 user-select 触发钮；dialog 关闭（Esc）→ 回转办触发钮。
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator('[data-slot="org-select-panel"]')).toHaveCount(0, { timeoutMs: 10_000 });
  await waitForExpr(
    ft,
    `(() => { const t = document.querySelector('[data-slot="org-select-trigger"][data-testid="ai-approval-trail-transfer-user"]'); const a = document.activeElement; return !!t && !!a && (t === a || t.contains(a)); })()`,
    5_000,
    'focus returned to user-select trigger',
  );
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(DIALOG)).toHaveCount(0, { timeoutMs: 10_000 });
  await waitForExpr(
    ft,
    `(() => { const t = document.querySelector(${JSON.stringify(transferTriggerSel)}); const a = document.activeElement; return !!t && !!a && (t === a || t.contains(a)); })()`,
    5_000,
    'focus returned to transfer trigger after dialog close',
  );

  await closeDrawer(ft);
  await expectNoPageErrors(ft, 'replication-ai-approval-trail:focus-dialog-roundtrip');

  // ---- Case 5: 转办 G13：user-select 选人 + 原因 → approvalTransfer（逐字段）→ timeline 转办节点 ----
  await openK3(ft);
  await openTaskDrawer(ft, 'APT-0004');

  await ft.expectWeb(ft.locator(TIMELINE_ITEM)).toHaveCount(2, { timeoutMs: 15_000 });

  const transferBefore = await callCount(ft, 'ReplAi__approvalTransfer');
  await ft.getByTestId('ai-approval-trail-transfer').click();
  await ft.expectWeb(ft.locator(DIALOG).last()).toBeVisible({ timeoutMs: 10_000 });

  // user-select：展开面板 → 进入研发部 → 选张三（G13 组合口径）。
  const trigger = ft.locator('[data-slot="org-select-trigger"][data-testid="ai-approval-trail-transfer-user"]');
  await trigger.click();
  const panel = ft.locator('[data-slot="org-select-panel"]');
  await ft.expectWeb(panel).toBeVisible({ timeoutMs: 10_000 });
  await clickElementWithText(ft, '[data-slot="org-select-panel"] [data-slot="org-select-node-name"]', '研发部', 'expand 研发部');
  // TODO(migrate-debt): hasText filter replacement — 张三's node is located by a
  // whole-page index probe over org-select-node elements.
  const zhangsanIndexExpr = `(() => {
    const nodes = Array.from(document.querySelectorAll('[data-slot="org-select-panel"] [data-slot="org-select-node"]'));
    const idx = nodes.findIndex((el) => (el.textContent || '').includes('张三'));
    return idx;
  })()`;
  const zhangsanIdx = (await waitForExpr(
    ft,
    `(() => { const i = ${zhangsanIndexExpr}; return i >= 0 ? i + 1 : null; })()`,
    10_000,
    'find 张三 node',
  )) as number;
  await panel.locator('[data-slot="org-select-node"]').nth(zhangsanIdx - 1).locator('[data-slot="org-select-node-name"]').click();
  await ft.expectWeb(ft.locator('[data-slot="org-select-value"]')).toHaveAttribute('data-value', 'user-zhangsan');

  await ft.locator('[data-testid="ai-approval-trail-transfer-reason"] textarea').fill('当前处理人休假，转办跟进');
  await ft.getByTestId('ai-approval-trail-transfer-confirm').click();

  await waitForExpr(ft, `document.body.innerText.includes('转办成功')`, 10_000, 'transfer toast');
  await waitForEndpoint(ft, 'ReplAi__approvalTransfer', transferBefore + 1);
  await expectHookBody(ft, 'lastApprovalTransferBody', {
    taskId: 'APT-0004',
    targetUserId: 'user-zhangsan',
    reason: '当前处理人休假，转办跟进',
  });

  await ft.expectWeb(ft.locator(TIMELINE_ITEM)).toHaveCount(3, { timeoutMs: 15_000 });
  await waitForExpr(
    ft,
    `(() => {
      const items = Array.from(document.querySelectorAll(${JSON.stringify(TIMELINE_ITEM)}));
      const node = items.find((el) => (el.textContent || '').includes('转办（transfer）'));
      return !!node && (node.textContent || '').includes('张三') && (node.textContent || '').includes('当前处理人休假，转办跟进');
    })()`,
    15_000,
    'transfer timeline node content',
  );

  await ft.expectWeb(ft.locator(DIALOG)).toHaveCount(0, { timeoutMs: 10_000 });
  await closeDrawer(ft);
  await expectNoPageErrors(ft, 'replication-ai-approval-trail:transfer-g13');

  // ---- Case 6: 审批动作区：approve → 列表翻转；重复审批 → APPROVAL_CONFLICT 拦截 ----
  // The duplicate-approve rejection reports through onActionError (console.error)
  // — expected noise; kernel channel (pageerror) stays clean.
  await openK3(ft);
  await openTaskDrawer(ft, 'APT-0007');

  const actBefore2 = await callCount(ft, 'ReplAi__approvalAct');
  await ft.getByTestId('ai-approval-trail-approve').click();
  await waitForExpr(ft, `document.body.innerText.includes('审批完成：已通过')`, 10_000, 'approve toast');
  await waitForEndpoint(ft, 'ReplAi__approvalAct', actBefore2 + 1);
  await expectHookBody(ft, 'lastApprovalActBody', { taskId: 'APT-0007', decision: 'approve' });

  // 列表行 APT-0007 状态翻转为 已通过（服务端真值回种）。
  await waitForExpr(
    ft,
    `(() => {
      const rows = Array.from(document.querySelectorAll(${JSON.stringify(TODO_ROW)}));
      const row = rows.find((el) => (el.textContent || '').includes('APT-0007'));
      return !!row && (row.textContent || '').includes('已通过');
    })()`,
    15_000,
    'row status flipped to 已通过',
  );

  // 轨迹刷新：timeline 追加 approve 节点（level=success）。
  await waitForExpr(
    ft,
    `(() => {
      const items = Array.from(document.querySelectorAll(${JSON.stringify(TIMELINE_ITEM)}));
      const nodes = items.filter((el) => (el.textContent || '').includes('审批通过（approve）'));
      return nodes.length === 1 && nodes[0].getAttribute('data-level') === 'success';
    })()`,
    15_000,
    'approve timeline node level=success',
  );

  // 重复审批：mock 端点守卫 APPROVAL_CONFLICT → toast 关键词。
  await ft.getByTestId('ai-approval-trail-approve').click();
  await waitForExpr(ft, `document.body.innerText.includes('审批被拒绝（APPROVAL_CONFLICT）')`, 10_000, 'conflict toast');
  await waitForEndpoint(ft, 'ReplAi__approvalAct', actBefore2 + 2);

  await closeDrawer(ft);
  await expectNoPageErrors(ft, 'replication-ai-approval-trail:approve-conflict');

  // ---- Case 9: focus ③ 首控件可达：Tab 链路落入待办列表首行 + 行 Enter 开启 drawer ----
  await openK3(ft);

  // 起点 = 工具条刷新钮（DOM 序紧邻列表之前）。TODO(migrate-debt): locator
  // .focus() has no driver equivalent — the starting point is set via a
  // whole-page HTMLElement.focus() call.
  await ft.evaluate(`document.querySelector('[data-testid="ai-approval-trail-refresh"]').focus()`);
  const focusInsideCrud = `(() => {
    const active = document.activeElement;
    const crud = document.querySelector('[data-testid="ai-approval-trail-todos"]');
    return !!active && !!crud && (active === crud || crud.contains(active));
  })()`;
  let landed = false;
  for (let step = 0; step < 20 && !landed; step += 1) {
    await ft.keyboard.press('Tab');
    landed = Boolean(await ft.evaluate(focusInsideCrud));
  }
  if (!landed) throw new Error('Tab walk must land focus inside the todo crud');

  // 行 Enter 键盘开启 drawer（键盘平价：焦点落首行 → Enter 触发 onRowClick）
  // → 焦点入面 → Esc 还原。
  await ft.evaluate(
    `document.querySelectorAll(${JSON.stringify(TODO_ROW)})[0].focus()`,
  );
  await ft.keyboard.press('Enter');
  await ft.expectWeb(ft.locator(DRAWER)).toBeVisible({ timeoutMs: 10_000 });
  // Drawer variant: Base UI may focus the popup layer WRAPPING the drawer
  // content (replication.ts assertDialogFocusRoundTrip drawer-popup clause).
  await waitForExpr(
    ft,
    `(() => {
      const s = document.querySelector('[data-slot="drawer-surface"]');
      const a = document.activeElement;
      if (!s || !a) return false;
      if (s === a || s.contains(a)) return true;
      const popup = s.closest('[data-slot="drawer-popup"]');
      return !!popup && (a === popup || popup.contains(a));
    })()`,
    10_000,
    'focus landed inside drawer after row Enter',
  );
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(DRAWER)).toHaveCount(0, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'replication-ai-approval-trail:focus-first-control');

  return { cases: 9 };
}
