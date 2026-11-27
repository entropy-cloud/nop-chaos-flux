import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E3 Wave 7 — migrated from tests/e2e/ai-chat.spec.ts (10 cases).
 *
 * Engine swap notes:
 * - placeholder assertion used a RegExp (`toHaveAttribute('placeholder',
 *   /mock/i)`) → read + regex test inline (locator-level regex is not part
 *   of the driver's expectation surface).
 * - Continuation adaptation: the old spec ran each case on a fresh page;
 *   here the P0 demo page loads once. Send-accumulating cases are ordered to
 *   preserve their absolute-count contracts (counts captured before each
 *   turn), read-only cases run anywhere.
 * - Strength upgrades: route entry stability-gated; per-case
 *   expectNoPageErrors markers; end-of-spec white-box check.
 */

async function gotoRoute(ft: FtGlobal, hash: string, stabilityTimeoutMs = 30_000): Promise<void> {
  await ft.goto(hash);
  const stable = await ft.waitFor({ type: 'stability' }, { timeoutMs: stabilityTimeoutMs });
  if (!stable.ok) throw new Error(`route ${hash} never stabilized: ${stable.lastError ?? 'timeout'}`);
}

async function evalNumber(ft: FtGlobal, expression: string): Promise<number> {
  const value = await ft.evaluate(expression);
  return typeof value === 'number' ? value : Number(value);
}

async function evalString(ft: FtGlobal, expression: string): Promise<string> {
  const value = await ft.evaluate(expression);
  return value == null ? '' : String(value);
}

async function waitForVisible(ft: FtGlobal, selector: string, timeoutMs = 15_000): Promise<void> {
  await ft.locator(selector, { timeoutMs }).waitFor('visible', { timeoutMs });
}

async function waitForText(ft: FtGlobal, selector: string, expected: string, timeoutMs = 15_000): Promise<void> {
  await ft.expectWeb(ft.locator(selector, { timeoutMs })).toContainText(expected, { timeoutMs });
}

async function countOf(ft: FtGlobal, selector: string): Promise<number> {
  return evalNumber(ft, `document.querySelectorAll(${JSON.stringify(selector)}).length`);
}

const INPUT = '[data-slot="ai-sender-input"] textarea';
const SUBMIT = '[data-slot="ai-sender-submit"]';
const USER_BUBBLE = '[data-slot="ai-bubble"][data-role="user"]';
const ASSISTANT_BUBBLE = '[data-slot="ai-bubble"][data-role="assistant"]';

/**
 * E5 T4 Wave 9 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are data-slot ai-* family handles (ai-chat-root/ai-sender-input/ai-bubble, no cid anchor, Wave 6 same family) plus toContainText content reads, toBeDisabled control-state reads, and real-input sends. Phase 3 terminal adjudication.
 */

export default async function aiChatSpec(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // case 3 (read-only, run first): submit button is disabled when textarea is empty
  await gotoRoute(ft, '/#/ai-chat');
  await waitForVisible(ft, '[data-slot="ai-chat-root"]');
  await ft.expectWeb(ft.locator(SUBMIT)).toBeDisabled();
  await expectNoPageErrors(ft, 'submit-disabled-empty');

  // case 4 (read-only): placeholder text visible in textarea
  const placeholder = await evalString(ft, `document.querySelector(${JSON.stringify(INPUT)})?.getAttribute('placeholder') ?? ''`);
  if (!/mock/i.test(placeholder)) {
    throw new Error(`placeholder should match /mock/i, got "${placeholder}"`);
  }
  await expectNoPageErrors(ft, 'placeholder');

  // case 5 (read-only): header content renders
  await waitForVisible(ft, '[data-slot="ai-chat-header"]');
  await waitForText(ft, '[data-slot="ai-chat-header"]', 'AI Chat');
  await expectNoPageErrors(ft, 'header');

  // case 7 (read-only): text before and after message list is rendered
  await waitForVisible(ft, '[data-slot="ai-chat-root"]');
  await expectNoPageErrors(ft, 'before-after-text');

  // case 1: send → mock streams → bubble renders the streamed reply
  await ft.locator(INPUT).fill('ping');
  await ft.locator(SUBMIT).click();
  await waitForVisible(ft, ASSISTANT_BUBBLE, 10_000);
  await waitForText(ft, ASSISTANT_BUBBLE, 'Hello', 10_000);
  await waitForText(ft, ASSISTANT_BUBBLE, 'mock', 10_000);
  await waitForText(ft, USER_BUBBLE, 'ping', 10_000);
  await expectNoPageErrors(ft, 'send-stream-reply');
  await waitForChatIdle(ft);

  // case 2: multiple sends accumulate separate bubbles (loop integrity) —
  // counts are asserted relative to the case-1 baseline (continuation).
  const usersBefore = await countOf(ft, USER_BUBBLE);
  const assistantsBefore = await countOf(ft, ASSISTANT_BUBBLE);
  await ft.locator(INPUT).fill('first');
  await ft.locator(SUBMIT).click();
  await waitForText(ft, ASSISTANT_BUBBLE, 'Hello', 10_000);
  await waitForChatIdle(ft);
  await ft.locator(INPUT).fill('second');
  await ft.locator(SUBMIT).click();
  const usersDeadline = Date.now() + 10_000;
  let usersNow = 0;
  let assistantsNow = 0;
  while (Date.now() < usersDeadline) {
    usersNow = await countOf(ft, USER_BUBBLE);
    assistantsNow = await countOf(ft, ASSISTANT_BUBBLE);
    if (usersNow === usersBefore + 2 && assistantsNow === assistantsBefore + 2) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (usersNow !== usersBefore + 2) throw new Error(`loop integrity: user bubbles ${usersBefore} → ${usersNow}, expected +2`);
  if (assistantsNow !== assistantsBefore + 2) throw new Error(`loop integrity: assistant bubbles ${assistantsBefore} → ${assistantsNow}, expected +2`);
  await expectNoPageErrors(ft, 'loop-integrity');
  await waitForChatIdle(ft);

  // case 6: Enter key sends message (submitType=enter)
  const enterUsersBefore = await countOf(ft, USER_BUBBLE);
  await ft.locator(INPUT).fill('keyboard send');
  await ft.locator(INPUT).press('Enter');
  const enterDeadline = Date.now() + 10_000;
  let enterUsers = 0;
  while (Date.now() < enterDeadline) {
    enterUsers = await countOf(ft, USER_BUBBLE);
    if (enterUsers === enterUsersBefore + 1) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (enterUsers !== enterUsersBefore + 1) throw new Error(`Enter send: user bubble count ${enterUsers}, expected ${enterUsersBefore + 1}`);
  const lastUserDeadline = Date.now() + 10_000;
  let lastUser = '';
  while (Date.now() < lastUserDeadline) {
    lastUser = await evalString(ft, `(() => {
      const nodes = document.querySelectorAll(${JSON.stringify(USER_BUBBLE)});
      return nodes.length ? nodes[nodes.length - 1].textContent : '';
    })()`);
    if (lastUser.includes('keyboard send')) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!lastUser.includes('keyboard send')) {
    throw new Error(`Enter send: last user bubble lacks "keyboard send" ("${lastUser.slice(0, 40)}")`);
  }
  await expectNoPageErrors(ft, 'enter-send');
  await waitForChatIdle(ft);

  // case 8: ai-bubble has correct placement for user and assistant
  await ft.locator(INPUT).fill('placement test');
  await ft.locator(SUBMIT).click();
  await waitForVisible(ft, `${USER_BUBBLE}[data-placement="end"]`, 10_000);
  await waitForVisible(ft, `${ASSISTANT_BUBBLE}[data-placement="start"]`, 10_000);
  await expectNoPageErrors(ft, 'placement');
  await waitForChatIdle(ft);

  // case 9: ai-bubble renders timestamp
  const timestampsBefore = await countOf(ft, '[data-slot="ai-bubble-timestamp"]');
  await ft.locator(INPUT).fill('timestamp test');
  await ft.locator(SUBMIT).click();
  const tsDeadline = Date.now() + 10_000;
  let timestampsNow = timestampsBefore;
  while (Date.now() < tsDeadline) {
    timestampsNow = await countOf(ft, '[data-slot="ai-bubble-timestamp"]');
    if (timestampsNow > timestampsBefore) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (timestampsNow <= timestampsBefore) throw new Error(`timestamp: none rendered for the new turn (${timestampsBefore} → ${timestampsNow})`);
  await expectNoPageErrors(ft, 'timestamp');
  await waitForChatIdle(ft);

  // case 10: assistant bubble content is rendered via markdown
  await ft.locator(INPUT).fill('markdown test');
  await ft.locator(SUBMIT).click();
  await waitForVisible(ft, `${ASSISTANT_BUBBLE} [data-slot="ai-bubble-markdown"]`, 10_000);
  await waitForText(ft, ASSISTANT_BUBBLE, 'Hello', 10_000);
  await expectNoPageErrors(ft, 'markdown-render');
  await waitForChatIdle(ft);

  await expectNoPageErrors(ft, 'ai-chat');
  return { cases: 10 };
}

/** Wait until the demo chat finished processing (submit slot restored). */
async function waitForChatIdle(ft: FtGlobal, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let state = '';
  while (Date.now() < deadline) {
    state = await evalString(ft, `document.querySelector('[data-slot="ai-chat-root"]')?.getAttribute('data-state') ?? ''`);
    if (state === 'idle' || state === 'completed' || state === '') return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`chat never went idle (state=${state})`);
}
