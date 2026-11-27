import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E3 Wave 7 — migrated from tests/e2e/ai-bubble-visual.spec.ts (1 case).
 * Plan 472 V2 visual-layer assertions: computed styles, geometry, DOM
 * presence — fully programmatic, zero screenshots.
 *
 * Engine swap notes:
 * - element-level locator.evaluate reads (getComputedStyleValue / scroll
 *   manipulation) → whole-page ft.evaluate with descendant selectors.
 *   TODO(migrate-debt): evaluate fallback (registered).
 * - expect.poll (retry-disabled attribute; list box.y after jump) → tight
 *   inline ft.evaluate poll loops with the original deadlines.
 * - Strength upgrade: route entry is stability-gated; the scroll-to-bottom
 *   round trip keeps the box.y > 0 geometry poll after the unmount check.
 */

const ASSISTANT_BUBBLE = '[data-slot="ai-bubble"][data-role="assistant"]';
const USER_BUBBLE = '[data-slot="ai-bubble"][data-role="user"]';
const SCROLL_LIST = '[data-slot="ai-message-list"]';

interface Box { x: number; y: number; width: number; height: number }

async function gotoRoute(ft: FtGlobal, hash: string, stabilityTimeoutMs = 30_000): Promise<void> {
  await ft.goto(hash);
  const stable = await ft.waitFor({ type: 'stability' }, { timeoutMs: stabilityTimeoutMs });
  if (!stable.ok) throw new Error(`route ${hash} never stabilized: ${stable.lastError ?? 'timeout'}`);
}

async function evalString(ft: FtGlobal, expression: string): Promise<string> {
  const value = await ft.evaluate(expression);
  return value == null ? '' : String(value);
}

/** nthFromEnd = 0 → last match, 1 → second-to-last, … */
function lastNodeExpr(selector: string, nthFromEnd: number, body: string): string {
  return `(() => {
    const nodes = document.querySelectorAll(${JSON.stringify(selector)});
    if (!nodes.length) return null;
    const el = nodes[nodes.length - 1 - ${nthFromEnd}];
    if (!el) return null;
    ${body}
  })()`;
}

async function computedStyleAt(ft: FtGlobal, selector: string, prop: string, nthFromEnd = 0): Promise<string> {
  return evalString(
    ft,
    lastNodeExpr(selector, nthFromEnd, `return getComputedStyle(el).getPropertyValue(${JSON.stringify(prop)}).trim();`),
  );
}

async function boxAt(ft: FtGlobal, selector: string, nthFromEnd = 0): Promise<Box | null> {
  const value = await ft.evaluate(
    lastNodeExpr(selector, nthFromEnd, `const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };`),
  );
  return (value && typeof value === 'object') ? value as Box : null;
}

async function waitForBox(ft: FtGlobal, selector: string, nthFromEnd: number, timeoutMs = 15_000): Promise<Box> {
  const deadline = Date.now() + timeoutMs;
  let box: Box | null = null;
  while (Date.now() < deadline) {
    box = await boxAt(ft, selector, nthFromEnd);
    if (box && box.width > 0 && box.height > 0) return box;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`${selector}[${nthFromEnd} from end]: never produced a non-empty bounding box`);
}

async function waitForVisible(ft: FtGlobal, selector: string, timeoutMs = 15_000): Promise<void> {
  await ft.locator(selector, { timeoutMs }).waitFor('visible', { timeoutMs });
}

/** Poll until the predicate over the LAST matched element's attribute passes. */
async function pollLastAttr(
  ft: FtGlobal,
  selector: string,
  attr: string,
  predicate: (value: string | null) => boolean,
  timeoutMs: number,
  intervalMs: number,
  marker: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let value: string | null = null;
  while (Date.now() < deadline) {
    const raw = await ft.evaluate(
      lastNodeExpr(selector, 0, `return el.getAttribute(${JSON.stringify(attr)});`),
    );
    value = raw == null ? null : String(raw);
    if (predicate(value)) return;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`${marker}: attribute ${attr} never satisfied (last=${JSON.stringify(value)})`);
}

/** Wait until the chat is not processing (submit slot restored after the swap). */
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

async function sendUserMessage(ft: FtGlobal, text: string): Promise<void> {
  const input = '[data-slot="ai-sender-input"] textarea';
  await waitForVisible(ft, input);
  await ft.locator(input).fill(text);
  await ft.locator('[data-slot="ai-sender-submit"]').click();
}

async function countOf(ft: FtGlobal, selector: string): Promise<number> {
  const value = await ft.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
  return typeof value === 'number' ? value : Number(value);
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are `[data-slot="ai-*"]` family handles and visual hash/screenshot channels (whitelist class) — no bare-testid root.
 */
export default async function aiBubbleVisualSpec(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  await gotoRoute(ft, '/#/ai-widgets');
  await waitForVisible(ft, '[data-slot="ai-chat-root"]');

  await sendUserMessage(ft, 'Hello');
  await waitForVisible(ft, USER_BUBBLE, 15_000);

  // Mid-stream: the last assistant bubble's retry must be disabled while the
  // engine is processing (regenerate refuses in-flight turns; the code preset
  // below streams for ~19s, so this window is reliably observable).
  // The driver is faster than Playwright's actionability waits, so the second
  // send must gate on the first turn having completed (submit↔cancel swap).
  await waitForChatIdle(ft);
  await sendUserMessage(ft, 'Help me debug this code');
  await waitForVisible(ft, USER_BUBBLE, 15_000);
  await waitForVisible(ft, ASSISTANT_BUBBLE, 15_000);
  await pollLastAttr(ft, '[data-slot="ai-action-retry"]', 'disabled', (v) => v !== null, 8_000, 300, 'retry-disabled-midstream');

  // Surface layer (survey §1.2): assistant bubble carries a card surface and
  // rounded corners; user bubble carries the distinct user surface and is
  // right-aligned in the column (geometry, not just CSS declaration).
  const assistantBg = await computedStyleAt(ft, ASSISTANT_BUBBLE, 'background-color');
  const assistantRadius = await computedStyleAt(ft, ASSISTANT_BUBBLE, 'border-radius');
  if (!assistantBg || assistantBg === 'rgba(0, 0, 0, 0)') {
    throw new Error(`assistant surface: background transparent or missing ("${assistantBg}")`);
  }
  if (!assistantRadius || assistantRadius === '0px') {
    throw new Error(`assistant surface: border-radius 0 or missing ("${assistantRadius}")`);
  }

  const userBg = await computedStyleAt(ft, USER_BUBBLE, 'background-color');
  if (userBg === assistantBg) throw new Error(`user/assistant surfaces identical: "${userBg}"`);

  const listBox = await waitForBox(ft, SCROLL_LIST, 0);
  const userBox = await waitForBox(ft, USER_BUBBLE, 0);
  const userRightGap = listBox.x + listBox.width - (userBox.x + userBox.width);
  const assistantBox = await waitForBox(ft, ASSISTANT_BUBBLE, 0);
  const assistantLeftGap = assistantBox.x - listBox.x;
  if (!(userRightGap < 24)) throw new Error(`user right alignment: right gap ${userRightGap} >= 24`);
  if (!(assistantLeftGap < userRightGap + 8)) {
    throw new Error(`assistant left gap ${assistantLeftGap} should be < userRightGap + 8 (${userRightGap + 8})`);
  }

  // Assistant action bar: copy on every assistant bubble, retry on the last
  // one only (regenerate truncates to the final user turn).
  await waitForVisible(ft, '[data-slot="ai-action-copy"]');
  const copyCount = await countOf(ft, '[data-slot="ai-action-copy"]');
  const retryCount = await countOf(ft, '[data-slot="ai-action-retry"]');
  const assistantCount = await countOf(ft, ASSISTANT_BUBBLE);
  if (copyCount !== assistantCount) throw new Error(`action bar: copy count ${copyCount} != assistant count ${assistantCount}`);
  if (retryCount !== 1) throw new Error(`action bar: retry count ${retryCount} != 1`);

  // tok-comment (A5): the code fixture carries a comment line; its token
  // color must differ from the surrounding code text color.
  const commentToken = '[data-slot="ai-bubble-markdown"] code .tok-comment';
  await waitForVisible(ft, commentToken, 30_000);
  const commentColor = await computedStyleAt(ft, commentToken, 'color');
  const codeColor = await computedStyleAt(ft, '[data-slot="ai-bubble-markdown"] code', 'color');
  if (!commentColor || !codeColor) throw new Error(`tok-comment probe: missing computed colors (${commentColor}/${codeColor})`);
  if (commentColor === codeColor) throw new Error(`tok-comment: color ${commentColor} matches code text color`);

  // Scroll-to-bottom affordance (survey §1.4): scroll up in the list → the
  // floating button appears; clicking it returns to the bottom and the
  // button unmounts (pinned again).
  // TODO(migrate-debt): element-level list.evaluate scroll control → whole-page ft.evaluate.
  await ft.evaluate(`(() => {
    const list = document.querySelector(${JSON.stringify(SCROLL_LIST)});
    list.scrollTop = 0;
    list.dispatchEvent(new Event('scroll', { bubbles: true }));
  })()`);
  await waitForVisible(ft, '[data-slot="ai-scroll-to-bottom"]');
  await ft.locator('[data-slot="ai-scroll-to-bottom"]').click();
  await ft.expectWeb(ft.locator('[data-slot="ai-scroll-to-bottom"]')).toHaveCount(0, { timeoutMs: 10_000 });
  // The old expect.poll asserted list box.y > 0 after the jump.
  const jumpDeadline = Date.now() + 8_000;
  let listY = 0;
  while (Date.now() < jumpDeadline) {
    const box = await boxAt(ft, SCROLL_LIST, 0);
    listY = box ? box.y : 0;
    if (listY > 0) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!(listY > 0)) throw new Error(`scroll-to-bottom: list box.y never returned > 0 (last=${listY})`);

  await expectNoPageErrors(ft, 'ai-bubble-visual');
  return { cases: 1 };
}
