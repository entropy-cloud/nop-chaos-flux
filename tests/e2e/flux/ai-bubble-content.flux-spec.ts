import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. The data-slot ai-* bubble
 * family has no cid anchor; every three-mode site is an evaluate probe face
 * (content/scroll/geometry reads) with no kernel semantic equivalent. Phase 3
 * terminal adjudication.
 */

/**
 * E3 Wave 7 — migrated from tests/e2e/ai-bubble-content.spec.ts (14 cases).
 *
 * Engine swap with equivalent strength. Notable adaptations:
 * - `page.context().grantPermissions(['clipboard-read','clipboard-write'])`
 *   has no flux-driver equivalent → navigator.clipboard stubbed via
 *   ft.evaluate (mirrors the unit-test seam). TODO(migrate-debt): driver
 *   capability gap — no grantPermissions API (registered).
 * - locator.evaluate / chat.evaluate element reads → whole-page ft.evaluate
 *   with descendant selectors. TODO(migrate-debt): evaluate fallback
 *   (registered, mirrors the old page.evaluate bodies).
 * - expect.poll loops → tight inline ft.evaluate poll loops with the original
 *   deadlines (strength upgrade: gotoRoute is now stability-gated).
 * - toBeAttached / attribute-absence → waitFor('attached') / explicit attr
 *   reads through ft.evaluate.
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

async function expectVisible(ft: FtGlobal, selector: string, timeoutMs = 15_000): Promise<void> {
  await ft.locator(selector, { timeoutMs }).waitFor('visible', { timeoutMs });
}

async function waitForText(ft: FtGlobal, selector: string, expected: string, timeoutMs = 15_000): Promise<void> {
  await ft.expectWeb(ft.locator(selector, { timeoutMs })).toContainText(expected, { timeoutMs });
}

/** Last matched element's text (Playwright `.last()` semantics). */
async function lastText(ft: FtGlobal, selector: string): Promise<string> {
  return evalString(
    ft,
    `(() => {
      const nodes = document.querySelectorAll(${JSON.stringify(selector)});
      return nodes.length ? nodes[nodes.length - 1].textContent : '';
    })()`,
  );
}

async function waitForLastText(ft: FtGlobal, selector: string, expected: string, timeoutMs: number, marker: string): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let text = '';
  while (Date.now() < deadline) {
    text = await lastText(ft, selector);
    if (text.includes(expected)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`${marker}: last element never contained "${expected}" (last="${text.slice(0, 60)}")`);
}

/** Attribute must be absent; polls so a state that just flipped away settles. */
async function expectAttrAbsent(ft: FtGlobal, selector: string, attr: string, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let value: string | null = 'pending';
  while (Date.now() < deadline) {
    value = (await ft.evaluate(`document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(attr)}) ?? null`)) as string | null;
    if (value === null) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`${selector}: attribute ${attr} should be absent, got "${value}"`);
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

/** Poll until the predicate over the matched element's attribute passes. */
async function pollAttr(
  ft: FtGlobal,
  selector: string,
  attr: string,
  predicate: (value: string | null) => boolean,
  timeoutMs: number,
  marker: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let value: string | null = null;
  while (Date.now() < deadline) {
    value = (await ft.evaluate(`document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(attr)}) ?? null`)) as string | null;
    if (predicate(value)) return;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`${marker}: attribute ${attr} never satisfied (last=${JSON.stringify(value)})`);
}

/**
 * TODO(migrate-debt): driver real-input click cannot reach hover-revealed
 * action-bar buttons that sit outside the viewport (no scrollIntoView + hover
 * coordination); the bubble edit bar measured at y ≈ -3029 and the CDP click
 * was swallowed. DOM-level click preserves the behavioral contract.
 */
async function domClick(ft: FtGlobal, selector: string): Promise<void> {
  const result = await ft.evaluate(
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return 'missing';
      el.scrollIntoView({ block: 'center' });
      el.click();
      return 'clicked';
    })()`,
  );
  if (result !== 'clicked') throw new Error(`domClick: ${selector} not found (${String(result)})`);
}

/** Hash-bounce isolation: forces a remount of the route without page.reload. */
async function bounceRoute(ft: FtGlobal, hash: string, stabilityTimeoutMs = 30_000): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: stabilityTimeoutMs });
  await gotoRoute(ft, hash, stabilityTimeoutMs);
}

async function sendTurn(ft: FtGlobal, chatSelector: string, text: string): Promise<void> {
  const textarea = `${chatSelector} [data-slot="ai-sender-input"] textarea`;
  await expectVisible(ft, textarea);
  await ft.locator(textarea).fill(text);
  await ft.locator(`${chatSelector} [data-slot="ai-sender-submit"]`).click();
}

export default async function aiBubbleContentSpec(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // case 1: corner shape sets data-shape
  await gotoRoute(ft, '/#/ai-coverage');
  const cornerBubble = '[data-testid="cov-bubble-corner"][data-slot="ai-bubble"]';
  await expectVisible(ft, cornerBubble);
  await expectAttrPresent(ft, cornerBubble, 'data-shape', 'corner');
  await expectNoPageErrors(ft, 'corner-shape');

  // case 2: avatar slot and timestamp footer render
  const avatarBubble = '[data-testid="cov-bubble-avatar"][data-slot="ai-bubble"]';
  await expectVisible(ft, avatarBubble);
  // The avatar is a host-stylable marker slot (aria-hidden, zero size by
  // default) — assert presence, not visibility.
  await ft.locator(`${avatarBubble} [data-slot="ai-bubble-avatar"]`).waitFor('attached', { timeoutMs: 10_000 });
  const timeSelector = `${avatarBubble} time[data-slot="ai-bubble-timestamp"]`;
  await expectVisible(ft, timeSelector);
  const datetime = await ft.locator(timeSelector).attr('datetime');
  if (!datetime || !datetime.includes('2025')) {
    throw new Error(`timestamp datetime should contain 2025, got "${String(datetime)}"`);
  }
  await expectNoPageErrors(ft, 'avatar-timestamp');

  // case 3: markdown renders headings, bold text and fenced code blocks
  const markdownBubble = '[data-testid="cov-bubble-markdown"][data-slot="ai-bubble"]';
  await expectVisible(ft, markdownBubble);
  await waitForText(ft, `${markdownBubble} [data-slot="ai-bubble-markdown"] h1`, 'Coverage Heading');
  await waitForText(ft, `${markdownBubble} [data-slot="ai-bubble-markdown"] strong`, 'bold');
  await expectVisible(ft, `${markdownBubble} [data-slot="ai-bubble-code"]`);
  await waitForText(ft, markdownBubble, 'const answer = 42;');
  await expectNoPageErrors(ft, 'markdown-content');

  // case 4: code block copy button flips to Copied
  // TODO(migrate-debt): driver has no grantPermissions — clipboard stubbed via
  // ft.evaluate instead (same seam the unit tests use).
  await ft.evaluate(
    `(() => {
      const writeText = () => Promise.resolve();
      try {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      } catch {
        navigator.clipboard = { writeText };
      }
    })()`,
  );
  const copySelector = `${markdownBubble} [data-slot="ai-bubble-copy-code"]`;
  await expectVisible(ft, copySelector);
  await ft.locator(copySelector).click();
  const copyDeadline = Date.now() + 5_000;
  let copyText = '';
  while (Date.now() < copyDeadline) {
    copyText = await evalString(ft, `document.querySelector(${JSON.stringify(copySelector)})?.textContent ?? ''`);
    if (/copied|已复制/i.test(copyText)) break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  if (!/copied|已复制/i.test(copyText)) {
    throw new Error(`copy button never flipped to Copied (last="${copyText.trim().slice(0, 40)}")`);
  }
  await expectNoPageErrors(ft, 'copy-code');

  // case 5: reasoning panel collapses and expands
  const reasoningBubble = '[data-testid="cov-bubble-reasoning"][data-slot="ai-bubble"]';
  await expectVisible(ft, reasoningBubble);
  const reasoningPanel = `${reasoningBubble} [data-slot="ai-bubble-reasoning"]`;
  await expectVisible(ft, reasoningPanel);
  await expectAttrAbsent(ft, reasoningPanel, 'data-open');
  await ft.locator(`${reasoningPanel} button`).first().click();
  await expectAttrPresent(ft, reasoningPanel, 'data-open', '', 5_000);
  await waitForText(ft, reasoningPanel, 'coverage thinking trace');
  await ft.locator(`${reasoningPanel} button`).first().click();
  await expectAttrAbsent(ft, reasoningPanel, 'data-open');
  await expectNoPageErrors(ft, 'reasoning-toggle');

  // case 6: image content renders a responsive grid of image items
  const imageBubble = '[data-testid="cov-bubble-image"][data-slot="ai-bubble"]';
  await expectVisible(ft, imageBubble);
  await expectVisible(ft, `${imageBubble} [data-slot="ai-bubble-image"]`);
  await ft.expectWeb(ft.locator(`${imageBubble} [data-slot="ai-bubble-image-item"]`)).toHaveCount(2);
  await expectNoPageErrors(ft, 'image-content');

  // case 7: data-* content part renders the JSON preview
  const dataBubble = '[data-testid="cov-bubble-datapart"][data-slot="ai-bubble"]';
  await expectVisible(ft, dataBubble);
  const partSelector = `${dataBubble} [data-slot="ai-bubble-data-part"]`;
  await expectVisible(ft, partSelector);
  await expectAttrPresent(ft, partSelector, 'data-part-kind', 'chart');
  await waitForText(ft, `${partSelector} [data-slot="ai-bubble-data-part-payload"]`, '"kind": "bar"');
  await expectNoPageErrors(ft, 'data-part');

  // case 8: error message carries data-error and the error renderer
  const errorBubble = '[data-testid="cov-bubble-error"][data-slot="ai-bubble"]';
  await expectVisible(ft, errorBubble);
  await expectAttrPresent(ft, errorBubble, 'data-error', '');
  await expectVisible(ft, `${errorBubble} [data-slot="ai-bubble-error"]`);
  await expectNoPageErrors(ft, 'error-bubble');

  // case 9: user message edit toggle → textarea → submit regenerates the reply
  // (bounce isolation: the old spec loaded the route fresh per test)
  await bounceRoute(ft, '/#/ai-coverage');
  const editChat = '[data-testid="cov-edit-chat"]';
  const editUserBubble = `${editChat} [data-slot="ai-bubble"][data-role="user"]`;
  await waitForText(ft, editUserBubble, 'edit this message');
  await domClick(ft, `${editUserBubble} [data-slot="ai-bubble-edit-toggle"]`);
  const editorSelector = `${editUserBubble} [data-slot="ai-bubble-edit-input"]`;
  await expectVisible(ft, editorSelector, 5_000);
  await ft.locator(editorSelector).fill('edited message text');
  await domClick(ft, `${editUserBubble} [data-slot="ai-bubble-edit-submit"]`);
  await waitForText(ft, editUserBubble, 'edited message text', 10_000);
  await waitForLastText(ft, `${editChat} [data-slot="ai-bubble"][data-role="assistant"]`, 'Hello', 15_000, 'edit-submit');
  await expectNoPageErrors(ft, 'edit-submit');

  // case 10: user message edit cancel via Escape restores the bubble.
  // Continuation semantics (ai-persistence precedent): the AI chat state
  // lives in a module-level store that only a real page reload resets and
  // ft.reload() destroys the CDP context, so this case continues from case 9
  // — the restored bubble text is the case-9 edited text, not the seed text.
  const preEditBubbleText = await evalString(
    ft,
    `(() => {
      const el = document.querySelector('${editUserBubble}');
      return el ? el.innerText : '';
    })()`,
  );
  await domClick(ft, `${editUserBubble} [data-slot="ai-bubble-edit-toggle"]`);
  await expectVisible(ft, editorSelector, 5_000);
  await ft.locator(editorSelector).fill('should not persist');
  await ft.locator(editorSelector).press('Escape');
  await ft.expectWeb(ft.locator(editorSelector)).toHaveCount(0, { timeoutMs: 5_000 });
  const restoredText = await evalString(
    ft,
    `(() => {
      const el = document.querySelector('${editUserBubble}');
      return el ? el.innerText : '';
    })()`,
  );
  if (!restoredText.includes(preEditBubbleText.split('\n')[0].trim()) || restoredText.includes('should not persist')) {
    throw new Error(`edit-cancel: bubble should restore pre-edit text, got "${restoredText.slice(0, 60)}" (pre="${preEditBubbleText.slice(0, 40)}")`);
  }
  await expectNoPageErrors(ft, 'edit-cancel');

  // case 11: message list exposes role=log, aria-live and aria-busy while processing
  const slowChat = '[data-testid="cov-chat-slow"]';
  const slowList = `${slowChat} [data-slot="ai-message-list"]`;
  await expectVisible(ft, slowList);
  await expectAttrPresent(ft, slowList, 'role', 'log');
  await expectAttrPresent(ft, slowList, 'aria-live', 'polite');
  await sendTurn(ft, slowChat, 'busy check');
  await pollAttr(ft, slowList, 'aria-busy', (v) => v === 'true', 5_000, 'aria-busy-true');
  // processing ends: aria-busy returns to absent
  await pollAttr(ft, slowList, 'aria-busy', (v) => v === null, 15_000, 'aria-busy-null');
  await expectNoPageErrors(ft, 'aria-busy');

  // case 12: empty message list carries data-empty before the first send
  const flakyList = '[data-testid="cov-chat-flaky"] [data-slot="ai-message-list"]';
  await expectVisible(ft, flakyList);
  await expectAttrPresent(ft, flakyList, 'data-empty', '');
  await expectNoPageErrors(ft, 'data-empty');

  // case 13: auto-scroll keeps the latest message visible after a turn
  await sendTurn(ft, slowChat, 'scroll check');
  await waitForLastText(ft, `${slowChat} [data-slot="ai-bubble"][data-role="assistant"]`, 'done.', 20_000, 'auto-scroll');
  // TODO(migrate-debt): element-level list.evaluate scroll metrics → whole-page ft.evaluate.
  const scrollOk = await ft.evaluate(
    `(() => {
      const list = document.querySelector('${slowChat} [data-slot="ai-message-list"]');
      return list ? list.scrollHeight - list.scrollTop - list.clientHeight < 40 : false;
    })()`,
  );
  if (scrollOk !== true) throw new Error(`auto-scroll: list not scrolled to bottom (${String(scrollOk)})`);
  await expectNoPageErrors(ft, 'auto-scroll');

  // case 14: scrolling up pauses auto-scroll for the next turn
  await sendTurn(ft, slowChat, 'first turn');
  await waitForLastText(ft, `${slowChat} [data-slot="ai-bubble"][data-role="assistant"]`, 'done.', 20_000, 'pause-scroll-first');

  // Plan 472: two short turns can fit the fixed-height panel exactly — shrink
  // the panel first so the scroll-up is real.
  // TODO(migrate-debt): chat.evaluate style mutation → whole-page ft.evaluate.
  await ft.evaluate(`document.querySelector('${slowChat}').style.height = '160px'`);
  const overflowDeadline = Date.now() + 5_000;
  let overflowing = false;
  while (Date.now() < overflowDeadline) {
    overflowing = await ft.evaluate(
      `(() => {
        const list = document.querySelector('${slowChat} [data-slot="ai-message-list"]');
        return list ? list.scrollHeight > list.clientHeight : false;
      })()`,
    );
    if (overflowing) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!overflowing) throw new Error('pause-scroll: list never overflowed after panel shrink');
  await ft.evaluate(
    `(() => {
      const list = document.querySelector('${slowChat} [data-slot="ai-message-list"]');
      list.scrollTop = 0;
      list.dispatchEvent(new Event('scroll', { bubbles: true }));
    })()`,
  );
  // The unpinned state is observable: the scroll-to-bottom affordance shows.
  await expectVisible(ft, `${slowChat} [data-slot="ai-scroll-to-bottom"]`);
  await sendTurn(ft, slowChat, 'second turn');
  await waitForLastText(ft, `${slowChat} [data-slot="ai-bubble"][data-role="assistant"]`, 'done.', 20_000, 'pause-scroll-second');
  // pause contract: auto-scroll stays off — scrollTop remains 0 after the turn.
  const scrollTopAfter = await evalNumber(ft, `document.querySelector('${slowChat} [data-slot="ai-message-list"]')?.scrollTop ?? -1`);
  if (scrollTopAfter !== 0) {
    throw new Error(`pause-scroll: scrollTop should stay 0 while paused, got ${scrollTopAfter}`);
  }
  await expectNoPageErrors(ft, 'pause-scroll');

  await expectNoPageErrors(ft, 'ai-bubble-content');
  return { cases: 14 };
}
