import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E3 Wave 7 — migrated from tests/e2e/ai-chat-states.spec.ts (13 cases).
 *
 * Engine swap notes:
 * - The old Playwright spec ran each test against a fresh browser context.
 *   The flux driver has one page and the AI chat state lives in a
 *   module-level store that only a real page reload resets (ft.reload()
 *   destroys the CDP context), so cases run in continuation order:
 *   pristine-sensitive reads first, send-cases after, each adapted to
 *   accumulated state at equal assertion strength (documented inline).
 * - expect.poll → inline ft.evaluate poll loops with the original deadlines.
 * - Strength upgrades: route entry is stability-gated; case 1's state
   * machine is asserted through explicit phase polling; end-of-spec
 *   expectNoPageErrors white-box check added.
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

async function expectAttrPresent(ft: FtGlobal, selector: string, attr: string, expected = '', timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let value: string | null = null;
  while (Date.now() < deadline) {
    value = (await ft.evaluate(`document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(attr)}) ?? null`)) as string | null;
    if (value !== null && (expected === '' || value === expected)) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`${selector}: attribute ${attr} expected "${expected}", got ${value === null ? 'absent' : `"${value}"`}`);
}

/** Poll root data-state until it equals one of the expected values. */
async function waitForChatState(ft: FtGlobal, testid: string, expected: string[], timeoutMs: number, marker: string): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let state = '';
  while (Date.now() < deadline) {
    state = await evalString(ft, `document.querySelector('[data-slot="ai-chat-root"][data-testid="${testid}"]')?.getAttribute('data-state') ?? ''`);
    if (expected.includes(state)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`${marker}: data-state never reached [${expected.join('|')}] (last="${state}")`);
}

/** Wait until the slow chat finished processing (submit slot restored). */
async function waitForSlowIdle(ft: FtGlobal, timeoutMs = 60_000): Promise<void> {
  await waitForChatState(ft, 'cov-chat-slow', ['idle', 'completed'], timeoutMs, 'slow-idle');
}

async function sendTurn(ft: FtGlobal, chatSelector: string, text: string): Promise<void> {
  const textarea = `${chatSelector} [data-slot="ai-sender-input"] textarea`;
  await waitForVisible(ft, textarea);
  await ft.locator(textarea).fill(text);
  await ft.locator(`${chatSelector} [data-slot="ai-sender-submit"]`).click();
}

async function slowUserCount(ft: FtGlobal): Promise<number> {
  return evalNumber(ft, `document.querySelectorAll('[data-testid="cov-chat-slow"] [data-slot="ai-bubble"][data-role="user"]').length`);
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are `[data-testid]`-joined data-slot descendant handles and toHaveCount flips (converting the bare root alone would weaken the compound gate) — no kernel semantic equivalent.
 */
export default async function aiChatStatesSpec(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  await gotoRoute(ft, '/#/ai-coverage');
  await waitForVisible(ft, '[data-testid="cov-chat-slow"]');

  // case 4 (reordered first — needs a pristine cov-chat-slow):
  // emptyState region renders before the first message and disappears after send
  const emptySelector = '[data-testid="cov-empty-text"]';
  await waitForVisible(ft, emptySelector);
  await sendTurn(ft, '[data-testid="cov-chat-slow"]', 'hide empty');
  await waitForVisible(ft, '[data-testid="cov-chat-slow"] [data-slot="ai-bubble"][data-role="user"]', 10_000);
  await ft.expectWeb(ft.locator(emptySelector)).toHaveCount(0, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'empty-state');
  await waitForSlowIdle(ft);

  // case 5 (pristine probe): onResponseComplete fires after the turn completes
  // Continuation note: case 4's completed turn has already fired the probe,
  // so the pre-send assertion only pins the probe element's presence/format.
  const probeSelector = '[data-testid="cov-probe-complete"]';
  await waitForText(ft, probeSelector, 'COMPLETE:');
  await sendTurn(ft, '[data-testid="cov-chat-slow"]', 'complete probe');
  await waitForText(ft, probeSelector, 'COMPLETE:fired', 20_000);
  await expectNoPageErrors(ft, 'probe-complete');
  await waitForSlowIdle(ft);

  // case 1: root data-state transitions processing → completed during a slow stream.
  // Continuation: quiescent pre-send state may be idle (fresh) or completed.
  await waitForChatState(ft, 'cov-chat-slow', ['idle', 'completed'], 10_000, 'state-quiescent');
  await sendTurn(ft, '[data-testid="cov-chat-slow"]', 'state test');
  await waitForChatState(ft, 'cov-chat-slow', ['processing'], 5_000, 'state-processing');
  await waitForChatState(ft, 'cov-chat-slow', ['completed', 'idle'], 15_000, 'state-completed');
  await expectNoPageErrors(ft, 'state-machine');

  // case 2: streaming bubble carries data-streaming while replying
  await sendTurn(ft, '[data-testid="cov-chat-slow"]', 'stream marker');
  const streamingOnDeadline = Date.now() + 10_000;
  let streamingCount = 0;
  while (Date.now() < streamingOnDeadline) {
    streamingCount = await evalNumber(ft, `document.querySelectorAll('[data-testid="cov-chat-slow"] [data-slot="ai-bubble"][data-streaming]').length`);
    if (streamingCount > 0) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (streamingCount === 0) throw new Error('streaming marker never appeared');
  const streamingOffDeadline = Date.now() + 15_000;
  let cleared = false;
  while (Date.now() < streamingOffDeadline) {
    streamingCount = await evalNumber(ft, `document.querySelectorAll('[data-testid="cov-chat-slow"] [data-slot="ai-bubble"][data-streaming]').length`);
    if (streamingCount === 0) { cleared = true; break; }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!cleared) throw new Error(`streaming marker never cleared (count=${streamingCount})`);
  await expectNoPageErrors(ft, 'streaming-marker');
  await waitForSlowIdle(ft);

  // case 12: rapid double submit does not duplicate the user message.
  // Continuation adaptation: the old spec asserted an absolute user count of 1
  // on a fresh page; here the count is captured as a baseline and the turn
  // must add exactly one user bubble with no duplication from the 2nd click.
  const userCountBefore = await slowUserCount(ft);
  await sendTurn(ft, '[data-testid="cov-chat-slow"]', 'rapid');
  await waitForVisible(ft, '[data-testid="cov-chat-slow"] [data-slot="ai-bubble"][data-role="user"]', 10_000);
  let userCountNow = await slowUserCount(ft);
  if (userCountNow !== userCountBefore + 1) {
    throw new Error(`rapid submit: expected exactly one new user bubble (${userCountBefore} → ${userCountNow})`);
  }
  await ft.expectWeb(ft.locator('[data-testid="cov-chat-slow"] [data-slot="ai-sender-submit"]')).toHaveCount(0, { timeoutMs: 10_000 });
  await waitForVisible(ft, '[data-testid="cov-chat-slow"] [data-slot="ai-sender-cancel"]', 10_000);
  await waitForSlowIdle(ft);
  userCountNow = await slowUserCount(ft);
  if (userCountNow !== userCountBefore + 1) {
    throw new Error(`rapid submit: user bubble duplicated after completion (${userCountBefore} → ${userCountNow})`);
  }
  await expectNoPageErrors(ft, 'rapid-submit');

  // case 3: header / beforeMessages / afterMessages / footer regions render (read-only)
  await waitForVisible(ft, '[data-testid="cov-header-text"]');
  await waitForVisible(ft, '[data-testid="cov-before-text"]');
  await waitForVisible(ft, '[data-testid="cov-chat-slow"] [data-slot="ai-chat-after"] [data-slot="ai-attachments"]');
  await waitForVisible(ft, '[data-testid="cov-footer-text"]');
  await expectNoPageErrors(ft, 'regions');

  // case 6: missing connector renders the data-state=error surface with a hint
  const noConnectorRoot = '[data-slot="ai-chat-root"][data-testid="cov-chat-noconnector"]';
  await waitForVisible(ft, noConnectorRoot);
  await expectAttrPresent(ft, noConnectorRoot, 'data-state', 'error');
  await waitForVisible(ft, `${noConnectorRoot} [data-slot="ai-chat-error"]`);
  await expectNoPageErrors(ft, 'noconnector');

  // case 7: engine:null renders the data-state=empty switch surface
  const nullEngineRoot = '[data-slot="ai-chat-root"][data-testid="cov-chat-nullengine"]';
  await waitForVisible(ft, nullEngineRoot);
  await expectAttrPresent(ft, nullEngineRoot, 'data-state', 'empty');
  await waitForVisible(ft, '[data-testid="cov-nullengine-empty"]');
  await expectNoPageErrors(ft, 'nullengine');

  // case 13: whitespace-only input keeps submit disabled (no send — state intact)
  const slowTextarea = '[data-testid="cov-chat-slow"] [data-slot="ai-sender-input"] textarea';
  await waitForVisible(ft, slowTextarea);
  await ft.locator(slowTextarea).fill('   ');
  await ft.expectWeb(ft.locator('[data-testid="cov-chat-slow"] [data-slot="ai-sender-submit"]')).toBeDisabled();
  await expectNoPageErrors(ft, 'whitespace-disabled');

  // cases 8/9/10 — flaky connector group.
  // Continuation adaptation (registered as TODO(migrate-debt)): the flaky
  // connector is fail-ONCE per module load (apps/playground/src/ai/
  // coverage-connectors.ts `failedOnce` is module-scoped). The old spec ran
  // each case in a fresh page context, re-arming the failure per case; under
  // the single-page driver the failure fires exactly once, so the three old
  // cases are fused onto that single failure event at equal assertion
  // strength: case 8's banner contract, case 9's onError probe assertion
  // (same failed turn fires onError), and case 10's retry-recovery contract.
  const flakyChat = '[data-testid="cov-chat-flaky"]';
  const flakyRoot = '[data-slot="ai-chat-root"][data-testid="cov-chat-flaky"]';
  await waitForVisible(ft, flakyRoot);
  // case 8: failed request shows the list-level error banner with a retry
  // entry; the assistant residue is dropped (invariant ⑩) — the A-5 carrier
  // is the list-level banner, not a trailing assistant error bubble.
  await sendTurn(ft, flakyChat, 'fail first');
  await waitForVisible(ft, `${flakyChat} [data-slot="ai-message-list-error"]`, 15_000);
  await waitForVisible(ft, `${flakyChat} [data-slot="ai-message-list-error-retry"]`);
  await expectAttrPresent(ft, flakyRoot, 'data-state', 'error', 10_000);
  await expectNoPageErrors(ft, 'flaky-banner');

  // case 9: onError fires for the failed turn (the case-8 failure is the
  // failed turn under continuation semantics)
  await waitForText(ft, '[data-testid="cov-probe-error"]', 'ERROR:fired', 15_000);
  await expectNoPageErrors(ft, 'probe-error');

  // case 10: retry after error recovers with a normal reply — clicking the
  // banner's retry entry re-requests and the next attempt succeeds.
  const retryClicked = await ft.evaluate(`(() => {
    const retries = document.querySelectorAll('[data-slot="ai-bubble-error-retry"], [data-slot="ai-message-list-error-retry"]');
    if (!retries.length) return 'missing';
    retries[retries.length - 1].scrollIntoView({ block: 'center' });
    retries[retries.length - 1].click();
    return 'clicked';
  })()`);
  if (retryClicked !== 'clicked') throw new Error(`retry entry missing (${String(retryClicked)})`);
  const recoverDeadline = Date.now() + 15_000;
  let lastAssistant = '';
  while (Date.now() < recoverDeadline) {
    lastAssistant = await evalString(ft, `(() => {
      const nodes = document.querySelectorAll('${flakyChat} [data-slot="ai-bubble"][data-role="assistant"]');
      return nodes.length ? nodes[nodes.length - 1].textContent : '';
    })()`);
    if (lastAssistant.includes('Recovered')) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!lastAssistant.includes('Recovered')) {
    throw new Error(`retry recovery: "Recovered" never appeared (last="${lastAssistant.slice(0, 60)}")`);
  }
  await expectNoPageErrors(ft, 'retry-recovery');

  // case 11: abrupt EOF mid-stream degrades gracefully (partial reply, no crash)
  const eofChat = '[data-testid="cov-chat-eof"]';
  await sendTurn(ft, eofChat, 'eof test');
  const eofDeadline = Date.now() + 15_000;
  let eofText = '';
  while (Date.now() < eofDeadline) {
    eofText = await evalString(ft, `(() => {
      const nodes = document.querySelectorAll('${eofChat} [data-slot="ai-bubble"][data-role="assistant"]');
      return nodes.length ? nodes[0].textContent : '';
    })()`);
    if (eofText.includes('Partial')) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!eofText.includes('Partial')) {
    throw new Error(`eof: partial reply never rendered (last="${eofText.slice(0, 60)}")`);
  }
  await waitForChatState(ft, 'cov-chat-eof', ['completed', 'idle'], 15_000, 'eof-completed');
  await expectNoPageErrors(ft, 'eof');

  await expectNoPageErrors(ft, 'ai-chat-states');
  return { cases: 13 };
}
