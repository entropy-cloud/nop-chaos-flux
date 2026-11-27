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
 * K1 AI 知识库对话页 focused e2e (plan 806 M3-K1; D3 §5.1 K1 断言清单逐条 +
 * focus 三项).
 *
 * Migrated from tests/e2e/replication-ai-knowledge-chat.spec.ts (E3 Wave 6
 * batch 6 group A, engine swap). Mapping notes:
 * - assertTrackedPageErrors → kernel white-box expectNoPageErrors.
 * - waitForTimeout sampling between two streaming snapshots → explicit retry
 *   loop over rendered text length (monotonic-growth proof kept).
 * - locator.filter({hasText}) prompt-chip/conversation targeting → whole-page
 *   ft.evaluate index probes + locator.nth (TODO(migrate-debt): no driver
 *   hasText filter).
 * - .focus() / toBeFocused → document.activeElement probes via ft.evaluate.
 * Per-case isolation: openK1() bounces through '/#/' (same-document hash
 * navigation remounts the route) and resets the `__replAiCalls` /
 * `__replAiTestHooks` globals so counters stay per-case. The mock AI session
 * itself persists across cases (ft.reload() is banned), so the exact-seed
 * assertions (2 host-seeded conversations) are scoped to the pristine first
 * case via openK1({ freshSeed: true }); later cases legitimately observe the
 * conversation-create case's +1 row.
  *
 * E5 T4 Wave 12 semantic rewrite: the ai-knowledge-chat-root arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid=1). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the data-slot ai-welcome/sender internals (no cid anchor), the feedback/token-usage compound chains, and the evaluate probe reads stay locator- or probe-based.
*/

const COUNTERS_KEY = '__replAiCalls';
const HOOKS_KEY = '__replAiTestHooks';

const TITLE = 'AI 知识库对话页';
const PAGE_ID = 'ai-knowledge-chat';
const ROOT = `[data-testid="ai-knowledge-chat-root"]`;
const CONVERSATIONS = '[data-testid="ai-knowledge-chat-conversations"]';
const CHAT = '[data-testid="ai-knowledge-chat-chat"]';
const GUARDRAIL_ALERT = '[data-testid="ai-knowledge-chat-guardrail"]';
const CITATIONS = '[data-testid="ai-knowledge-chat-citations"]';
const TOKEN_USAGE = '[data-testid="ai-knowledge-chat-token-usage"]';
const CONVERSATION_ITEM = '[data-slot="ai-conversations-item"]';
const PROMPT_ITEM = '[data-testid="ai-knowledge-chat-prompts"] [data-slot="ai-prompts-item"]';
const SENDER_TEXTAREA = '[data-slot="ai-sender"] textarea';
const SENDER_SUBMIT = '[data-slot="ai-sender-submit"]';
const SENDER_CANCEL = '[data-slot="ai-sender-cancel"]';

const SLOW_STREAM_DELAY_MS = 120;
const SLOW_STREAM_FINAL_SENTENCE = '这是一段用于逐帧渲染采样的长答。';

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
    const found = els.findIndex((el) => (el.textContent || '').includes(${JSON.stringify(text)}));
    return found >= 0 ? found + 1 : null;
  })()`;
  const found = (await waitForExpr(ft, indexExpr, 10_000, `${label} (${text})`)) as number;
  await ft.locator(selector).nth(found - 1).click();
}

/**
 * Bounce to the page with per-case counter/hook reset. `freshSeed` marks the
 * single case that runs on the pristine host seed: the mock session persists
 * across the same-document bounce (ft.reload() is banned), so cases after the
 * conversation-create case legitimately see a +1 conversation row.
 */
async function openK1(ft: FtGlobal, options?: { freshSeed?: boolean }): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await ft.evaluate(`window[${JSON.stringify(COUNTERS_KEY)}] = {}; window[${JSON.stringify(HOOKS_KEY)}] = {};`);
  await ft.goto(`/#/complex-pages/${PAGE_ID}`);
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText(TITLE, { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'ai-knowledge-chat-root', 30000);
  await ft.expectWeb(ft.locator(CONVERSATION_ITEM).first()).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(SENDER_TEXTAREA)).toBeVisible({ timeoutMs: 15_000 });
  if (options?.freshSeed) {
    // Host-seeded conversation list (useConversation initialConversations).
    await ft.expectWeb(ft.locator(CONVERSATION_ITEM)).toHaveCount(2, { timeoutMs: 15_000 });
  }
}

async function setReplAiHooks(ft: FtGlobal, patch: Record<string, unknown>): Promise<void> {
  await ft.evaluate(
    `(() => { const hooks = window[${JSON.stringify(HOOKS_KEY)}]; if (hooks) Object.assign(hooks, ${JSON.stringify(patch)}); })()`,
  );
}

/** Send a question through the sender textarea (real user path: fill + Enter). */
async function ask(ft: FtGlobal, text: string): Promise<void> {
  const textarea = ft.locator(SENDER_TEXTAREA);
  await textarea.click();
  await textarea.fill(text);
  await textarea.press('Enter');
}

async function chatText(ft: FtGlobal): Promise<string> {
  return await ft.locator(CHAT).text();
}

export default async function replicationAiKnowledgeChat(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 720);

  // ---- Case 1: 前置：host 骨架（会话列表 + sender + welcome/prompts + afterMessages 控件）----
  await openK1(ft, { freshSeed: true });

  await ft.expectWeb(ft.locator(CONVERSATION_ITEM).nth(0)).toContainText('产品知识库');
  await ft.expectWeb(ft.locator(CONVERSATION_ITEM).nth(1)).toContainText('部署手册问答');
  await ft.expectWeb(ft.locator(CONVERSATION_ITEM).nth(0)).toHaveAttribute('aria-current', 'true');

  await ft.expectWeb(ft.locator(`${ROOT} [data-slot="ai-welcome"]`)).toBeVisible();
  await ft.expectWeb(ft.locator(PROMPT_ITEM)).toHaveCount(3);

  // afterMessages 控件在位（activeAnswer 未写回：citations 空列表按存在性断言
  // + token 占位）。feedback 动作条空态隐藏。
  await ft.expectWeb(ft.locator(CITATIONS)).toHaveCount(1);
  await ft.expectWeb(ft.locator('[data-testid="ai-knowledge-chat-feedback"]')).not.toBeVisible();
  await ft.expectWeb(ft.locator(`${TOKEN_USAGE}[data-empty]`)).toBeVisible();
  await ft.expectWeb(ft.locator(GUARDRAIL_ALERT)).toHaveCount(0);

  // 无写操作发生（会话列表来自 host 种子，非 conversationFindPage 取数）.
  const calls = (await ft.evaluate(`window[${JSON.stringify(COUNTERS_KEY)}] ?? {}`)) as Record<string, number>;
  if (Object.keys(calls).length !== 0) {
    throw new Error(`expected zero endpoint calls on the skeleton face, got ${JSON.stringify(calls)}`);
  }
  await expectNoPageErrors(ft, 'replication-ai-knowledge-chat:skeleton');

  // ---- Case 2: streaming 逐帧：长答两次采样单调增长 → 终句 + messageSave 快照 ----
  await openK1(ft);
  await setReplAiHooks(ft, { streamDelayMs: SLOW_STREAM_DELAY_MS });

  // 走 prompts chip 预设提问（ai:send 通道）。TODO(migrate-debt): hasText
  // filter replacement — the 长答 chip is located by a text index probe.
  await clickElementWithText(ft, PROMPT_ITEM, '长答', '长答 prompt chip');

  // 逐帧渲染：两次 innerText 采样单调增长（D3 §5.1 ①）— the second sample
  // must strictly grow past the first (explicit retry loop replaces the old
  // waitForTimeout(700) + single compare).
  const sample1 = await chatText(ft);
  await waitForExpr(
    ft,
    `document.querySelector(${JSON.stringify(CHAT)}).innerText.length > ${sample1.length}`,
    10_000,
    'streaming text grew between samples',
  );

  // 完成后含 fixture 终句；发送钮恢复（loading 解除）。
  await ft.expectWeb(ft.locator(CHAT)).toContainText(SLOW_STREAM_FINAL_SENTENCE, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(SENDER_SUBMIT)).toBeVisible({ timeoutMs: 10_000 });

  await waitForEndpoint(ft, 'ReplAi__messageSave', 1);
  const saved = (await ft.evaluate(
    `window[${JSON.stringify(HOOKS_KEY)}]?.lastMessageSaveBody ?? null`,
  )) as Record<string, unknown> | null;
  if (!saved) throw new Error('lastMessageSaveBody hook missing');
  if (saved.conversationId !== 'conv-kb-001') {
    throw new Error(`saved.conversationId = ${JSON.stringify(saved.conversationId)}, expected conv-kb-001`);
  }
  const savedMessage = saved.message as Record<string, unknown>;
  if (savedMessage.role !== 'assistant') throw new Error(`saved role ${savedMessage.role}, expected assistant`);
  if (!String(savedMessage.content).includes(SLOW_STREAM_FINAL_SENTENCE)) {
    throw new Error('saved assistant content missing the slow-stream final sentence');
  }
  if ((savedMessage.metadata as Record<string, unknown>).finishReason !== 'stop') {
    throw new Error('saved metadata.finishReason must be stop');
  }
  if (!Array.isArray(savedMessage.sources)) throw new Error('saved message must carry a sources array');
  if ((savedMessage.usage as Record<string, unknown>).total_tokens !== 224) {
    throw new Error('saved usage.total_tokens must be 224');
  }
  if (savedMessage.refused !== false) throw new Error('saved refused must be false');
  await expectNoPageErrors(ft, 'replication-ai-knowledge-chat:streaming-frames');

  // ---- Case 3: 停止按钮：慢流期间 cancel 可见可点 → loading 解除、输入框恢复 ----
  await openK1(ft);
  await setReplAiHooks(ft, { streamDelayMs: 300 });

  await ask(ft, '长答：请尽量完整作答');
  await ft.expectWeb(ft.locator(SENDER_CANCEL)).toBeVisible({ timeoutMs: 5_000 });

  await ft.locator(SENDER_CANCEL).click();
  await ft.expectWeb(ft.locator(SENDER_SUBMIT)).toBeVisible({ timeoutMs: 5_000 });
  const textarea = ft.locator(SENDER_TEXTAREA);
  await ft.expectWeb(textarea).toBeEnabled({ timeoutMs: 5_000 });
  // toBeEditable ≙ not readonly (driver has no dedicated editable matcher).
  if ((await ft.evaluate(`document.querySelector(${JSON.stringify(SENDER_TEXTAREA)}).readOnly`))) {
    throw new Error('sender textarea must stay editable after cancel');
  }

  // 停止后的残留增量保留（非 vacuous 提交）→ messageSave 不触发（无 completed）。
  await sleep(1_000);
  if ((await callCount(ft, 'ReplAi__messageSave')) !== 0) {
    throw new Error('messageSave must not fire after an aborted stream');
  }
  await expectNoPageErrors(ft, 'replication-ai-knowledge-chat:cancel-button');

  // ---- Case 4: 引用回答：citations 2 条 + like → feedbackCreate + token 用量 ----
  await openK1(ft);

  await ask(ft, '引用：flux 的样式契约是什么？');
  const citationItems = ft.locator(`${CITATIONS} [data-slot="ai-citation-item"]`);
  await ft.expectWeb(citationItems).toHaveCount(2, { timeoutMs: 15_000 });
  await ft.expectWeb(citationItems.nth(0)).toContainText('flux 渲染器样式契约');
  await ft.expectWeb(citationItems.nth(1)).toContainText('stack-* 间距别名规范');

  await ft.expectWeb(ft.locator(CHAT)).toContainText('[1]');

  await ft.expectWeb(ft.locator(`${TOKEN_USAGE} [data-slot="ai-token-usage-total"]`)).toHaveText('224');
  await ft.expectWeb(ft.locator(`${TOKEN_USAGE} [data-slot="ai-token-usage-text"]`)).toContainText('/ 8,192');

  const like = ft.locator('[data-testid="ai-knowledge-chat-feedback"] [data-slot="ai-feedback-like"]');
  await like.click();
  await ft.expectWeb(like).toHaveAttribute('aria-pressed', 'true');
  await waitForEndpoint(ft, 'ReplAi__feedbackCreate', 1);

  await ft.expectWeb(ft.locator(GUARDRAIL_ALERT)).toHaveCount(0);
  await waitForEndpoint(ft, 'ReplAi__messageSave', 1);
  await expectNoPageErrors(ft, 'replication-ai-knowledge-chat:citations-feedback');

  // ---- Case 5: G11 护栏：forceGuardrail → 拒绝流 + guardrail alert + 快照落库 ----
  await openK1(ft);
  await setReplAiHooks(ft, { forceGuardrail: true });

  await ask(ft, '随便问点什么');
  const alert = ft.locator(GUARDRAIL_ALERT);
  await ft.expectWeb(alert).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(alert).toContainText('本次回答触发内容护栏已被拦截');

  await ft.expectWeb(ft.locator(CHAT)).toContainText('触及内容护栏');
  await ft.expectWeb(ft.locator(`${TOKEN_USAGE} [data-slot="ai-token-usage-total"]`)).toHaveText('224');

  await waitForEndpoint(ft, 'ReplAi__messageSave', 1);
  const guardSaved = (await ft.evaluate(
    `window[${JSON.stringify(HOOKS_KEY)}]?.lastMessageSaveBody ?? null`,
  )) as Record<string, unknown> | null;
  const guardMessage = (guardSaved?.message ?? {}) as Record<string, unknown>;
  if (guardMessage.refused !== true) throw new Error('guardrail snapshot refused must be true');
  if ((guardMessage.metadata as Record<string, unknown>).finishReason !== 'content_filter') {
    throw new Error('guardrail snapshot finishReason must be content_filter');
  }
  await expectNoPageErrors(ft, 'replication-ai-knowledge-chat:guardrail');

  // ---- Case 6: 新建会话 + 会话切换（replAi:setActive）：回显往返 ----
  await openK1(ft);

  await ask(ft, '引用：样式契约');
  await ft.expectWeb(ft.locator(`${CITATIONS} [data-slot="ai-citation-item"]`)).toHaveCount(2, { timeoutMs: 15_000 });
  await waitForEndpoint(ft, 'ReplAi__messageSave', 1);

  // 新建会话：ai:createConversation（host 列表 +1）+ conversationSave 持久化副写。
  await ft.locator('[data-slot="ai-conversations-create"]').click();
  await waitForEndpoint(ft, 'ReplAi__conversationSave', 1);
  await ft.expectWeb(ft.locator(CONVERSATION_ITEM)).toHaveCount(3, { timeoutMs: 15_000 });
  await clickElementWithText(ft, CONVERSATION_ITEM, '新会话', 'new conversation row');
  await ft.expectWeb(ft.locator(`${CONVERSATION_ITEM}[aria-current="true"]`)).toContainText('新会话', { timeoutMs: 10_000 });

  // 切到部署手册会话：host 取历史（messageFindPage 计数证据）→ 灌入引擎回显。
  await clickElementWithText(ft, CONVERSATION_ITEM, '部署手册问答', 'switch to alt conversation');
  await waitForEndpoint(ft, 'ReplAi__messageFindPage', 1);
  await ft.expectWeb(ft.locator(`${CONVERSATION_ITEM}[aria-current="true"]`)).toContainText('部署手册问答', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator(CHAT)).toContainText('如何部署 playground？', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(CHAT)).toContainText('pnpm build 产出各包 dist 构建物');

  // 切回主会话：刚问的轮次（引擎缓存保留）原样回显——切换全语义成立，不收窄。
  await clickElementWithText(ft, CONVERSATION_ITEM, '产品知识库', 'switch back to main conversation');
  await ft.expectWeb(ft.locator(CHAT)).toContainText('引用：样式契约', { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${CITATIONS} [data-slot="ai-citation-item"]`)).toHaveCount(0, { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'replication-ai-knowledge-chat:conversation-switch');

  // ---- Case 7: focus ①：Tab 链路可达 sender 输入框且可输入 ----
  await openK1(ft);

  // TODO(migrate-debt): locator .focus() has no driver equivalent — the walk
  // starts via a whole-page HTMLElement.focus() on the conversations search.
  await ft.evaluate(
    `document.querySelector(${JSON.stringify(`${CONVERSATIONS} [data-testid="ai-conversations-search"]`)}).focus()`,
  );
  const focusInSender = `(() => { const a = document.activeElement; return a instanceof HTMLTextAreaElement && a.closest('[data-slot="ai-sender"]') !== null; })()`;
  let focused = false;
  for (let step = 0; step < 30 && !focused; step += 1) {
    await ft.keyboard.press('Tab');
    focused = Boolean(await ft.evaluate(focusInSender));
  }
  if (!focused) throw new Error('Tab walk must land focus inside the sender textarea');

  await ft.locator(SENDER_TEXTAREA).fill('焦点落点可输入');
  await ft.expectWeb(ft.locator(SENDER_TEXTAREA)).toHaveValue('焦点落点可输入');
  await expectNoPageErrors(ft, 'replication-ai-knowledge-chat:focus-tab-sender');

  // ---- Case 8: focus ②：streaming 中发送钮切换为停止钮、textarea 保持可输入 ----
  await openK1(ft);
  await setReplAiHooks(ft, { streamDelayMs: 300 });

  await ask(ft, '长答：状态采样');
  await ft.expectWeb(ft.locator(SENDER_CANCEL)).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.locator(SENDER_SUBMIT)).toHaveCount(0);
  await ft.expectWeb(ft.locator(SENDER_TEXTAREA)).toBeEnabled({ timeoutMs: 5_000 });

  await ft.locator(SENDER_CANCEL).click();
  await ft.expectWeb(ft.locator(SENDER_SUBMIT)).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.locator(SENDER_CANCEL)).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(ft.locator(SENDER_TEXTAREA)).toBeEnabled({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'replication-ai-knowledge-chat:focus-text-gating');

  // ---- Case 9: focus ③：会话切换后焦点保持文档内、sender 仍可输入 ----
  await openK1(ft);

  await clickElementWithText(ft, CONVERSATION_ITEM, '部署手册问答', 'switch conversation (focus case)');
  await ft.expectWeb(ft.locator(CHAT)).toContainText('pnpm build 产出各包 dist 构建物', { timeoutMs: 15_000 });

  // 切换动作不把焦点掷出文档（activeElement 仍在页面 DOM 内）。
  const focusInsidePage = await ft.evaluate(
    `(() => { const a = document.activeElement; const root = document.querySelector('[data-testid="ai-knowledge-chat-root"]'); return a !== null && root !== null && (a === root || root.contains(a)); })()`,
  );
  if (!focusInsidePage) throw new Error('conversation switch must not throw focus out of the document');

  await ft.locator(SENDER_TEXTAREA).click();
  await ft.locator(SENDER_TEXTAREA).fill('切换后仍可输入');
  await ft.expectWeb(ft.locator(SENDER_TEXTAREA)).toHaveValue('切换后仍可输入');
  await expectNoPageErrors(ft, 'replication-ai-knowledge-chat:focus-stays-in-page');

  return { cases: 9 };
}
