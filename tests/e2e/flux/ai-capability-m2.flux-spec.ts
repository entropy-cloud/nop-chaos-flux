import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * M2 capability guarantee suite (flux-ai M2-WI5) — keyword-driven coverage of
 * the flux-ai M2 presentation semantics on the `/#/ai-coverage` kitchen-sink
 * route:
 *
 * - stopped freeze (abort mid-stream → `data-stopped` bubble + badge)
 * - tool row lifecycle preparing → running → success (named-delta preparing
 *   window, executor running window, three structured `resultSummary` kinds)
 * - TextShimmer presence on the running tool name
 * - turn-error status row (`lastError` projection on an error turn)
 * - max-tokens status row (`finish_reason: 'length'`)
 * - schema-level faces: `questionCard` region replaces the composer (including
 *   `requestKey` toggle), `ai-tool-call` host `body` region,
 *   `data-inherited-history` divider part
 *
 * Region order: static regions 00–01 run on the pristine page, then the
 * connector-driven regions 02–05 each drive their own dedicated chat
 * (independent engines — no restore-order coupling).
 *
 * Async-chain discipline (docs/lessons/32): every post-trigger assertion polls
 * with a deadline. Per-region screenshots go through `ft.screenshot({ tag })`;
 * with `FTS_EXPORT_SCREENSHOTS=1` the runner exports real CDP PNGs into the
 * run dir (M2-WI5 export channel) — review evidence only, never pass/fail
 * proof. Cloned-row discipline (lesson 35): each chat drives its own engine
 * instance; no live-message array is reused across cases.
 */

const PAGE = '/#/ai-coverage';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Scroll a selector into view, then capture exportable diagnostic evidence. */
async function shoot(ft: FtGlobal, region: string, focusSelector?: string): Promise<void> {
  if (focusSelector) {
    await ft.evaluate(
      `document.querySelector(${JSON.stringify(focusSelector)})?.scrollIntoView({ block: 'center' })`,
    );
    await sleep(150);
  }
  await ft.screenshot({ tag: `ai-capability-m2:${region}` });
}

async function pageNow(ft: FtGlobal): Promise<number> {
  return ft.evaluate<number>(`performance.timeOrigin + performance.now()`);
}

/** Explicit retry ring around a whole-page probe (async action chains). */
async function retryEvaluate<T>(
  ft: FtGlobal,
  expression: string,
  check: (value: T) => boolean,
  timeoutMs: number,
  label: string,
): Promise<T> {
  const deadline = (await pageNow(ft)) + timeoutMs;
  let last: T | undefined;
  while ((await pageNow(ft)) < deadline) {
    last = await ft.evaluate<T>(expression);
    if (check(last)) return last as T;
    await sleep(150);
  }
  throw new Error(`retry timeout (${label}): last ${JSON.stringify(last)}`);
}

const HEADING_PROBE =
  `Array.prototype.slice.call(document.querySelectorAll('h1')).some(function (h) { return /AI Coverage/.test(h.textContent || ''); })`;

async function openCoverage(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1280, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  await ft.goto(PAGE);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  await retryEvaluate<boolean>(ft, HEADING_PROBE, (ok) => ok === true, 25_000, 'AI Coverage heading visible');
}

async function countOf(ft: FtGlobal, selector: string): Promise<number> {
  return ft.evaluate<number>(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
}

/** Wait until the selector exists (visibility optional). */
async function pollExists(ft: FtGlobal, selector: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if ((await countOf(ft, selector)) > 0) return;
    await sleep(150);
  }
  throw new Error(`element never appeared: ${selector}`);
}

/** Poll until the selector disappears. */
async function pollGone(ft: FtGlobal, selector: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if ((await countOf(ft, selector)) === 0) return;
    await sleep(150);
  }
  throw new Error(`element never disappeared: ${selector}`);
}

async function textOf(ft: FtGlobal, selector: string): Promise<string> {
  return String(
    await ft.evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`),
  );
}

async function clickScrolled(ft: FtGlobal, selector: string): Promise<void> {
  await ft.evaluate(
    `document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: 'center' })`,
  );
  await sleep(120);
  await ft.locator(selector).click();
}

/** Send a turn into one of the M2 chats. */
async function sendTurn(ft: FtGlobal, testid: string, text: string): Promise<void> {
  const textarea = `[data-testid="${testid}"] [data-slot="ai-sender-input"] textarea`;
  await pollExists(ft, textarea);
  await ft.evaluate(
    `document.querySelector(${JSON.stringify(textarea)})?.scrollIntoView({ block: 'center' })`,
  );
  await sleep(120);
  await ft.locator(textarea).fill(text);
  await ft.locator(`[data-testid="${testid}"] [data-slot="ai-sender-submit"]`).click();
}

/** Wait until the chat root reaches one of the given data-state values. */
async function chatState(
  ft: FtGlobal,
  testid: string,
  expected: string[],
  timeoutMs: number,
  label: string,
): Promise<void> {
  const expression = `document.querySelector('[data-testid="${testid}"][data-slot="ai-chat-root"]')?.getAttribute('data-state') ?? ''`;
  await retryEvaluate<string>(ft, expression, (state) => expected.includes(state), timeoutMs, label);
}

export default async function aiCapabilityM2(ft: FtGlobal): Promise<{ cases: number }> {
  await openCoverage(ft);

  // ── 00 mount: every M2 fixture surface is present ──
  for (const testid of [
    'cov-chat-m2-stop',
    'cov-chat-m2-tools',
    'cov-chat-m2-length',
    'cov-chat-m2-error',
    'cov-chat-m2-question',
    'cov-tool-body-host',
    'cov-bubble-inherited',
  ]) {
    await pollExists(ft, `[data-testid="${testid}"]`);
  }
  await shoot(ft, '00-mount', '[data-testid="cov-chat-m2-stop"]');
  await expectNoPageErrors(ft, 'ai-m2:00-mount');

  // ── 01 schema-level faces (questionCard + requestKey toggle, host body, inherited) ──
  {
    const questionChat = '[data-testid="cov-chat-m2-question"]';
    await pollExists(ft, `${questionChat} [data-slot="ai-chat-question-card"]`);
    const questionText = await textOf(ft, `${questionChat} [data-testid="cov-m2-question-card"]`);
    if (!questionText.includes('m2-req-1')) {
      throw new Error(`questionCard requestKey not projected: "${questionText}"`);
    }
    if ((await countOf(ft, `${questionChat} [data-slot="ai-sender"]`)) !== 0) {
      throw new Error('questionCard region must REPLACE the composer');
    }

    // ai-tool-call host body region replaces the built-in args/result expansion
    const hostTool = '[data-testid="cov-tool-body-host"]';
    await pollExists(ft, `${hostTool} [data-testid="cov-tool-host-body"]`);
    if ((await countOf(ft, `${hostTool} [data-slot="ai-tool-call-args"]`)) !== 0) {
      throw new Error('host body region must hide the built-in args expansion');
    }
    if ((await countOf(ft, `${hostTool} [data-slot="ai-tool-call-result"]`)) !== 0) {
      throw new Error('host body region must hide the built-in result expansion');
    }

    // data-inherited-history content part renders the divider row
    const inherited = '[data-testid="cov-bubble-inherited"]';
    await pollExists(ft, `${inherited} [data-slot="ai-bubble-inherited-history"]`);
    const inheritedText = await textOf(ft, inherited);
    if (!inheritedText.includes('content after the inherited divider')) {
      throw new Error(`inherited bubble lost its text tail: "${inheritedText}"`);
    }
    await shoot(ft, '01-schema-level-faces', '[data-testid="cov-tool-body-host"]');

    // requestKey toggle: dismiss restores composer, re-show replaces it with m2-req-2
    await clickScrolled(ft, '[data-testid="cov-m2-q-hide"]');
    await pollExists(ft, `${questionChat} [data-slot="ai-sender"]`, 10_000);
    await pollGone(ft, `${questionChat} [data-slot="ai-chat-question-card"]`, 10_000);
    await clickScrolled(ft, '[data-testid="cov-m2-q-show"]');
    await pollExists(ft, `${questionChat} [data-slot="ai-chat-question-card"]`, 10_000);
    await retryEvaluate<string>(
      ft,
      `document.querySelector('[data-testid="cov-m2-question-card"]')?.textContent ?? ''`,
      (t) => t.includes('m2-req-2'),
      10_000,
      'questionCard requestKey re-armed to m2-req-2',
    );
    await pollGone(ft, `${questionChat} [data-slot="ai-sender"]`, 10_000);
    await expectNoPageErrors(ft, 'ai-m2:01-schema-faces');
  }

  // ── 02 stopped freeze: abort mid-stream → data-stopped bubble + badge ──
  {
    const chat = 'cov-chat-m2-stop';
    await chatState(ft, chat, ['idle'], 15_000, 'm2-stop idle before send');
    await sendTurn(ft, chat, 'stop me mid-stream');
    // streaming window (slow connector: 600ms first gap + 300ms per chunk) —
    // wait for the FIRST chunk so the abort retains a non-vacuous partial
    // (zero-chunk aborts drop the residue and produce no stopped badge).
    const partialProbe = `[data-testid="${chat}"] [data-slot="ai-message-list"]`;
    await retryEvaluate<string>(
      ft,
      `document.querySelector(${JSON.stringify(partialProbe)})?.textContent ?? ''`,
      (text) => text.includes('Stop me'),
      20_000,
      'm2-stop first partial chunk arrived',
    );
    const cancelBtn = `[data-testid="${chat}"] [data-slot="ai-sender-cancel"]`;
    await pollExists(ft, cancelBtn, 10_000);
    await ft.locator(cancelBtn).click();
    await pollGone(ft, cancelBtn, 10_000);
    // the retained partial assistant is frozen with the stopped marker
    const stoppedBubble = `[data-testid="${chat}"] [data-slot="ai-bubble"][data-stopped]`;
    await pollExists(ft, stoppedBubble, 15_000);
    const bubbleText = await textOf(ft, stoppedBubble);
    if (!bubbleText.includes('Stop')) {
      throw new Error(`stopped bubble lost its partial content: "${bubbleText}"`);
    }
    const badge = await ft.evaluate<string>(
      `document.querySelector(${JSON.stringify(stoppedBubble)})?.querySelector('[data-slot="ai-bubble-stopped"]')?.textContent ?? ''`,
    );
    if (!/Stopped|已停止/.test(badge)) {
      throw new Error(`stopped badge noun missing: "${badge}"`);
    }
    await chatState(ft, chat, ['aborted', 'idle'], 10_000, 'm2-stop aborted after cancel');
    await shoot(ft, '02-stopped-frozen', `[data-testid="${chat}"]`);
    await expectNoPageErrors(ft, 'ai-m2:02-stopped');
  }

  // ── 03 tool row lifecycle: preparing → running(shimmer) → success summaries ──
  {
    const chat = 'cov-chat-m2-tools';
    const root = `[data-testid="${chat}"]`;
    await chatState(ft, chat, ['idle'], 15_000, 'm2-tools idle before send');
    await sendTurn(ft, chat, 'run the three tools');

    // preparing window: first named delta creates the row; 900ms gap before
    // finish_reason 'tool_calls' hands execution to the loop.
    await pollExists(ft, `${root} [data-tool-status="preparing"]`, 20_000);
    await shoot(ft, '03a-tool-preparing', root);

    // running window: executor delay 500ms per tool; the running tool name
    // renders through TextShimmer.
    await pollExists(ft, `${root} [data-tool-status="running"]`, 20_000);
    await pollExists(ft, `${root} [data-shimmer]`, 10_000);
    await shoot(ft, '03b-tool-running-shimmer', root);

    // success: all three rows settle with their structured resultSummary kinds
    await chatState(ft, chat, ['completed'], 30_000, 'm2-tools completed');
    await pollExists(ft, `${root} [data-tool-status="success"]`, 15_000);
    const successCount = await countOf(ft, `${root} [data-tool-status="success"]`);
    if (successCount < 3) throw new Error(`expected 3 success tool rows, got ${successCount}`);
    for (const kind of ['exit-code', 'diff-totals', 'text']) {
      await pollExists(ft, `${root} [data-summary-kind="${kind}"]`, 15_000);
    }
    const exitLine = await textOf(ft, `${root} [data-summary-kind="exit-code"]`);
    // C-11（2026-12-15 DSH parity D-2）：exit-code 徽标是 FAILURE-only 形态——旧断言
    // 「code 0 渲染徽标且含 0」先于 C-11，属断言漂移；fixture 同步改为非零退出码 3
    // （工具执行 ok:true，构建完成但进程非零退出），徽标文本 'Exit code 3'。
    if (!exitLine.includes('3')) throw new Error(`exit-code summary wrong: "${exitLine}"`);
    const diffLine = await textOf(ft, `${root} [data-summary-kind="diff-totals"]`);
    // D-9（2026-12-15 DSH parity audit）：diff 总数为内联 ASCII 连字符对（+N -M），
    // 无红绿着色——旧断言的 U+2212 minus（−3）是漂移写法，按 D-9 设计值改 ASCII。
    if (!/\+12/.test(diffLine) || !/-3/.test(diffLine)) {
      throw new Error(`diff-totals summary wrong: "${diffLine}"`);
    }
    const textLine = await textOf(ft, `${root} [data-summary-kind="text"]`);
    if (!textLine.includes('built in 2.1s')) throw new Error(`text summary wrong: "${textLine}"`);
    // follow-up round text arrived
    const listText = await textOf(ft, `${root} [data-slot="ai-message-list"]`);
    if (!listText.includes('All three tools finished.')) {
      throw new Error(`tool-loop follow-up text missing: "${listText.slice(-160)}"`);
    }
    // shimmer gone after the run settled
    await pollGone(ft, `${root} [data-shimmer]`, 10_000);
    await shoot(ft, '03c-tool-success-summaries', root);
    await expectNoPageErrors(ft, 'ai-m2:03-tool-loop');
  }

  // ── 04 turn-error row: error turn WITH partial content ──
  {
    const chat = 'cov-chat-m2-error';
    await chatState(ft, chat, ['idle'], 15_000, 'm2-error idle before send');
    await sendTurn(ft, chat, 'trigger a fault');
    const row = `[data-testid="${chat}"] [data-slot="ai-status-turn-error"]`;
    await pollExists(ft, row, 20_000);
    const rowText = await textOf(ft, row);
    if (!rowText.includes('m2 connector exploded')) {
      throw new Error(`turn-error row lost the engine error message: "${rowText}"`);
    }
    await chatState(ft, chat, ['error'], 10_000, 'm2-error state');
    await shoot(ft, '04-turn-error-row', `[data-testid="${chat}"]`);
    await expectNoPageErrors(ft, 'ai-m2:04-turn-error');
  }

  // ── 05 max-tokens row: finish_reason 'length' ──
  {
    const chat = 'cov-chat-m2-length';
    await chatState(ft, chat, ['idle'], 15_000, 'm2-length idle before send');
    await sendTurn(ft, chat, 'truncate please');
    const row = `[data-testid="${chat}"] [data-slot="ai-status-max-tokens"]`;
    await pollExists(ft, row, 20_000);
    await chatState(ft, chat, ['completed'], 10_000, 'm2-length completed');
    await shoot(ft, '05-max-tokens-row', `[data-testid="${chat}"]`);
    await expectNoPageErrors(ft, 'ai-m2:05-max-tokens');
  }

  return { cases: 6 };
}
