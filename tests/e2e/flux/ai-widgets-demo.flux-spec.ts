import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

// NOTE (runner registration): this spec spans 7 streamed turns and needs a
// per-spec timeout entry in flux-test-server cli.ts (like
// ai-widgets-button-actions) or `--timeout 180000` when run standalone.
// TODO(migrate-debt): register the per-spec timeout override (packages/ edit
// out of scope for this migration batch).

/**
 * E3 Wave 7 — migrated from tests/e2e/ai-widgets-demo.spec.ts (17 cases).
 *
 * Engine swap notes:
 * - `page.emulateMedia({ colorScheme: 'dark' })` has no driver equivalent
 *   (TODO(migrate-debt): registered capability gap). The operative
 *   dark-track — `documentElement[data-mode="dark"]` — is set via
 *   ft.evaluate exactly as the old comment described (the media track was
 *   already inert in the playground).
 * - locator.evaluate reads (avatar box/radius, katex counts, computed
 *   typography) → whole-page ft.evaluate. TODO(migrate-debt): evaluate
 *   fallback (registered).
 * - expect.poll (katex count ≥ 2) → inline ft.evaluate poll loop.
 * - Continuation adaptation: old spec ran each case on a fresh page, so
 *   "first assistant bubble" always belonged to that case's own turn. Here
 *   the widget showcase page loads once; turn-scoped assertions scope to the
 *   LAST assistant bubble (the current turn's reply) unless the contract is
 *   explicitly about the first bubble (avatar geometry, D3). Each turn
 *   completes before the next case starts (submit↔cancel swap gating).
 * - Strength upgrades: stability-gated route entry, per-case
 *   expectNoPageErrors markers, end-of-spec white-box check.
 */

const ROOT = '[data-slot="ai-chat-root"]';
const INPUT = '[data-slot="ai-sender-input"] textarea';
const SUBMIT = '[data-slot="ai-sender-submit"]';
const USER_BUBBLE = '[data-slot="ai-bubble"][data-role="user"]';
const ASSISTANT_BUBBLE = '[data-slot="ai-bubble"][data-role="assistant"]';
const LAST_ASSISTANT_MD = `${ASSISTANT_BUBBLE}:last-of-type [data-slot="ai-bubble-markdown"]`;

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

async function waitForCountAtLeast(ft: FtGlobal, selector: string, min: number, timeoutMs: number, marker: string): Promise<number> {
  const deadline = Date.now() + timeoutMs;
  let count = 0;
  while (Date.now() < deadline) {
    count = await countOf(ft, selector);
    if (count >= min) return count;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`${marker}: count never reached ${min} (last=${count})`);
}

/** Wait until the demo chat finished processing (submit slot restored). */
async function waitForChatIdle(ft: FtGlobal, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let state = '';
  while (Date.now() < deadline) {
    state = await evalString(ft, `document.querySelector(${JSON.stringify(ROOT)})?.getAttribute('data-state') ?? ''`);
    if (state === 'idle' || state === 'completed' || state === '') return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`chat never went idle (state=${state})`);
}

async function sendUserMessage(ft: FtGlobal, text: string): Promise<void> {
  await waitForChatIdle(ft);
  await waitForVisible(ft, INPUT);
  await ft.locator(INPUT).fill(text);
  await ft.locator(SUBMIT).click();
}

async function waitForUserBubble(ft: FtGlobal, text: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  while (Date.now() < deadline) {
    last = await evalString(ft, `(() => {
      const nodes = document.querySelectorAll(${JSON.stringify(USER_BUBBLE)});
      return nodes.length ? nodes[nodes.length - 1].textContent : '';
    })()`);
    if (last.includes(text)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`user bubble "${text}" never rendered (last="${last.slice(0, 40)}")`);
}


/**
 * E5 T4 Wave 8 semantic rewrite adjudication: zero converted sites in this
 * spec. gates/handles are the data-slot ai-* family handles (ai-chat-root/ai-sender-input/ai-welcome/ai-prompts-item, no cid anchor) plus toHaveCount/toContainText content reads and real-input sends. Phase 3 terminal adjudication.
 */

export default async function aiWidgetsDemoSpec(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  await gotoRoute(ft, '/#/ai-widgets');
  await waitForVisible(ft, ROOT);

  // case 1: ai-welcome renders with title, description, and icon (read-only)
  await waitForVisible(ft, '[data-slot="ai-welcome"]');
  await waitForText(ft, '[data-slot="ai-welcome-title"]', 'Welcome to AI Widgets');
  await waitForText(ft, '[data-slot="ai-welcome-description"]', 'flux-renderers-ai widgets');
  await waitForVisible(ft, '[data-slot="ai-welcome-icon"]');
  const welcomeAlign = await evalString(ft, `document.querySelector('[data-slot="ai-welcome"]')?.getAttribute('data-align') ?? ''`);
  if (welcomeAlign !== 'center') throw new Error(`welcome data-align expected center, got "${welcomeAlign}"`);
  await expectNoPageErrors(ft, 'welcome');

  // case 2: ai-prompts renders items with labels (read-only)
  await waitForVisible(ft, '[data-slot="ai-prompts"]');
  const promptsLayout = await evalString(ft, `document.querySelector('[data-slot="ai-prompts"]')?.getAttribute('data-layout') ?? ''`);
  if (promptsLayout !== 'wrap') throw new Error(`prompts data-layout expected wrap, got "${promptsLayout}"`);
  await ft.expectWeb(ft.locator('[data-slot="ai-prompts-item"]')).toHaveCount(4);
  const promptLabels = await evalString(ft, `(() => {
    return [...document.querySelectorAll('[data-slot="ai-prompts-item"]')].map((n) => n.textContent).join('\\u0001');
  })()`);
  for (const expected of ['What is the weather?', 'Help me debug', 'Summarize the docs', 'Show me a chart']) {
    if (!promptLabels.includes(expected)) throw new Error(`prompts item missing "${expected}"`);
  }
  await expectNoPageErrors(ft, 'prompts');

  // case 3: ai-prompts item has description (read-only)
  await waitForText(ft, '[data-slot="ai-prompts-item"]', 'Check current weather');
  await expectNoPageErrors(ft, 'prompts-description');

  // case 4: ai-token-usage displays token counts and cost (read-only)
  await waitForVisible(ft, '[data-slot="ai-token-usage"]');
  await waitForText(ft, '[data-slot="ai-token-usage-total"]', '500');
  await waitForVisible(ft, '[data-slot="ai-token-usage-ring"]');
  await waitForText(ft, '[data-slot="ai-token-usage-cost"]', '0.0012');
  await expectNoPageErrors(ft, 'token-usage');

  // case 5: ai-token-usage prompt and completion breakdowns (read-only)
  await waitForText(ft, '[data-slot="ai-token-usage-prompt"]', '320');
  await waitForText(ft, '[data-slot="ai-token-usage-completion"]', '180');
  await expectNoPageErrors(ft, 'token-usage-breakdown');

  // case 6: ai-suggestions items render in expand mode (read-only)
  await waitForVisible(ft, '[data-slot="ai-suggestions"]');
  const suggestionsOverflow = await evalString(ft, `document.querySelector('[data-slot="ai-suggestions"]')?.getAttribute('data-overflow') ?? ''`);
  if (suggestionsOverflow !== 'expand') throw new Error(`suggestions data-overflow expected expand, got "${suggestionsOverflow}"`);
  await ft.expectWeb(ft.locator('[data-slot="ai-suggestions-item"]')).toHaveCount(5);
  const suggestionLabels = await evalString(ft, `(() => {
    return [...document.querySelectorAll('[data-slot="ai-suggestions-item"]')].map((n) => n.textContent).join('\\u0001');
  })()`);
  if (!suggestionLabels.includes('Summarize')) throw new Error('suggestions item missing "Summarize"');
  if (!suggestionLabels.includes('Translate')) throw new Error('suggestions item missing "Translate"');
  await expectNoPageErrors(ft, 'suggestions');

  // case 7: ai-voice-input renders marker button (read-only)
  await waitForVisible(ft, '[data-slot="ai-voice-input"]');
  await expectNoPageErrors(ft, 'voice-input');

  // case 11: beforeMessages area renders welcome before messages (read-only)
  await waitForVisible(ft, '[data-slot="ai-chat-before"]');
  await waitForVisible(ft, '[data-slot="ai-chat-before"] [data-slot="ai-welcome"]');
  await expectNoPageErrors(ft, 'before-messages');

  // case 12: afterMessages area renders suggestions (read-only)
  await waitForVisible(ft, '[data-slot="ai-chat-after"]');
  await waitForVisible(ft, '[data-slot="ai-chat-after"] [data-slot="ai-suggestions"]');
  await expectNoPageErrors(ft, 'after-messages');

  // case 10: welcome icon renders the Bot lucide preset instead of the literal
  // "bot" text (read-only, D3). Continuation: scoped svg check on the first
  // icon node — after the first turn the page can host more than one welcome
  // icon node, so the old fresh-page count===1 becomes per-node svg === 1.
  await waitForVisible(ft, '[data-slot="ai-welcome-icon"]');
  const welcomeIconNodes = await countOf(ft, '[data-slot="ai-welcome-icon"]');
  if (welcomeIconNodes < 1) throw new Error('welcome icon missing');
  const iconSvgCount = await countOf(ft, '[data-slot="ai-welcome-icon"] svg');
  if (iconSvgCount !== welcomeIconNodes) {
    throw new Error(`welcome icon: expected exactly one lucide svg per icon node (${iconSvgCount} svg / ${welcomeIconNodes} nodes)`);
  }
  const iconText = await evalString(ft, `document.querySelector('[data-slot="ai-welcome-icon"]')?.textContent ?? ''`);
  if (iconText === 'bot') throw new Error('welcome icon rendered the literal "bot" text instead of the lucide svg');
  await expectNoPageErrors(ft, 'welcome-icon');

  // case 8 (first send): sending a message through ai-chat with widgets
  await sendUserMessage(ft, 'widgets test');
  await waitForUserBubble(ft, 'widgets test');
  await waitForText(ft, ASSISTANT_BUBBLE, 'Hello', 10_000);
  await expectNoPageErrors(ft, 'send-with-widgets');
  await waitForChatIdle(ft);

  // case 9 (D3): assistant bubble avatar renders 32×32 circle with a lucide
  // svg — pinned to the FIRST assistant bubble per the old selector.
  await sendUserMessage(ft, 'avatar geometry');
  await waitForUserBubble(ft, 'avatar geometry');
  const firstAssistantDeadline = Date.now() + 10_000;
  let firstAssistantText = '';
  while (Date.now() < firstAssistantDeadline) {
    firstAssistantText = await evalString(ft, `(() => {
      const nodes = document.querySelectorAll(${JSON.stringify(ASSISTANT_BUBBLE)});
      return nodes.length ? nodes[0].textContent : '';
    })()`);
    if (firstAssistantText.includes('Hello')) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!firstAssistantText.includes('Hello')) {
    throw new Error(`avatar geometry: first assistant lacks "Hello" ("${firstAssistantText.slice(0, 40)}")`);
  }
  await waitForVisible(ft, `${ASSISTANT_BUBBLE} [data-slot="ai-bubble-avatar"]`);
  // Continuation: multiple assistant bubbles exist — pin the svg on the FIRST
  // assistant bubble (the old `.first()` selector), not on all of them.
  const firstBubbleAvatarExpr = await ft.evaluate(`(() => {
    const nodes = document.querySelectorAll(${JSON.stringify(ASSISTANT_BUBBLE)});
    if (!nodes.length) return -1;
    return nodes[0].querySelectorAll('[data-slot="ai-bubble-avatar"] svg').length;
  })()`);
  const firstBubbleAvatarCount = typeof firstBubbleAvatarExpr === 'number' ? firstBubbleAvatarExpr : Number(firstBubbleAvatarExpr);
  if (firstBubbleAvatarCount !== 1) {
    throw new Error(`avatar geometry: first assistant bubble should carry exactly 1 avatar svg, got ${firstBubbleAvatarCount}`);
  }
  // TODO(migrate-debt): avatar.evaluate box/radius reads → whole-page ft.evaluate.
  const avatarBox = await ft.evaluate(`(() => {
    const nodes = document.querySelectorAll(${JSON.stringify(`${ASSISTANT_BUBBLE} [data-slot="ai-bubble-avatar"]`)});
    if (!nodes.length) return null;
    const r = nodes[0].getBoundingClientRect();
    return { w: r.width, h: r.height };
  })()`);
  if (!avatarBox || typeof avatarBox !== 'object') throw new Error('avatar geometry: avatar slot not found');
  const { w, h } = avatarBox as { w: number; h: number };
  if (w !== 32) throw new Error(`avatar geometry: width ${w} !== 32`);
  if (h !== 32) throw new Error(`avatar geometry: height ${h} !== 32`);
  const avatarRadius = await evalString(ft, `(() => {
    const nodes = document.querySelectorAll(${JSON.stringify(`${ASSISTANT_BUBBLE} [data-slot="ai-bubble-avatar"]`)});
    return nodes.length ? getComputedStyle(nodes[0]).borderRadius : '';
  })()`);
  if (avatarRadius !== '9999px') throw new Error(`avatar geometry: border-radius ${avatarRadius} !== 9999px`);
  await expectNoPageErrors(ft, 'avatar-geometry');
  await waitForChatIdle(ft);

  // case 13 (G5): formula keyword renders KaTeX spans for block and inline
  // math — scoped to the last assistant bubble (this turn's reply).
  await sendUserMessage(ft, 'Explain the formula for mass energy equivalence');
  await waitForVisible(ft, `${LAST_ASSISTANT_MD} span.katex`, 30_000);
  // With per-chunk streaming (bug 166 fixed) the first span appears as soon
  // as its segment arrives — poll for the remaining segments.
  await waitForCountAtLeast(ft, `${LAST_ASSISTANT_MD} span.katex`, 2, 30_000, 'katex-count');
  await waitForVisible(ft, `${LAST_ASSISTANT_MD} .katex-display`, 30_000);
  await expectNoPageErrors(ft, 'katex');
  await waitForChatIdle(ft);

  // case 14 (G6): code keyword renders lowlight token spans in the fenced block
  await sendUserMessage(ft, 'Help me debug this code');
  await waitForVisible(ft, `${LAST_ASSISTANT_MD} [data-slot="ai-bubble-code"]`, 30_000);
  await waitForVisible(ft, `${LAST_ASSISTANT_MD} [data-slot="ai-bubble-code"] [class*="tok-"]`, 30_000);
  const tokenCount = await countOf(ft, `${LAST_ASSISTANT_MD} [data-slot="ai-bubble-code"] [class*="tok-"]`);
  if (tokenCount < 1) throw new Error(`lowlight tokens: expected >= 1, got ${tokenCount}`);
  await expectNoPageErrors(ft, 'lowlight');
  await waitForChatIdle(ft);

  // case 15 (DV row 1): citation fixture typography computes styled
  // h2/blockquote/link — scoped to the last assistant bubble.
  await sendUserMessage(ft, 'Give me a citation summary of the papers');
  await waitForVisible(ft, `${LAST_ASSISTANT_MD} h2`, 30_000);
  await waitForVisible(ft, `${LAST_ASSISTANT_MD} blockquote`, 30_000);
  await waitForVisible(ft, `${LAST_ASSISTANT_MD} a`, 30_000);
  // h2 computed fontSize = 20px (1.25rem) — the D2 rule, not the browser
  // default 1.5em = 24px.
  const h2FontSize = await evalString(ft, `(() => {
    const md = document.querySelector(${JSON.stringify(LAST_ASSISTANT_MD)});
    if (!md) return '';
    const h2 = md.querySelector('h2');
    return h2 ? getComputedStyle(h2).fontSize : '';
  })()`);
  if (h2FontSize !== '20px') throw new Error(`citation h2 fontSize ${h2FontSize} !== 20px`);
  const blockquoteBg = await evalString(ft, `(() => {
    const md = document.querySelector(${JSON.stringify(LAST_ASSISTANT_MD)});
    if (!md) return '';
    const bq = md.querySelector('blockquote');
    return bq ? getComputedStyle(bq).backgroundColor : '';
  })()`);
  if (!blockquoteBg || blockquoteBg === 'rgba(0, 0, 0, 0)') {
    throw new Error(`citation blockquote background transparent ("${blockquoteBg}")`);
  }
  const linkColor = await evalString(ft, `(() => {
    const md = document.querySelector(${JSON.stringify(LAST_ASSISTANT_MD)});
    if (!md) return '';
    const a = md.querySelector('a');
    return a ? getComputedStyle(a).color : '';
  })()`);
  if (!linkColor || linkColor === 'rgb(0, 0, 238)') {
    throw new Error(`citation link color is the browser default blue ("${linkColor}")`);
  }
  await expectNoPageErrors(ft, 'citation-typography');
  await waitForChatIdle(ft);

  // case 16 (DV row 2): dark-mode typography computes a dark fenced-code
  // background. TODO(migrate-debt): no emulateMedia capability — the operative
  // host-attribute dark track (documentElement[data-mode="dark"]) is applied
  // directly, as the old comment already identified as the operative one in
  // the playground.
  await ft.evaluate(`document.documentElement.setAttribute('data-mode', 'dark')`);
  await sendUserMessage(ft, 'Help me debug this code');
  await waitForVisible(ft, `${LAST_ASSISTANT_MD} [data-slot="ai-bubble-pre"]`, 30_000);
  const preBg = await evalString(ft, `(() => {
    const md = document.querySelector(${JSON.stringify(LAST_ASSISTANT_MD)});
    if (!md) return '';
    const pre = md.querySelector('[data-slot="ai-bubble-pre"]');
    return pre ? getComputedStyle(pre).backgroundColor : '';
  })()`);
  if (!preBg || preBg === 'rgba(0, 0, 0, 0)') {
    throw new Error(`dark mode: fenced code must have a painted background, got "${preBg}"`);
  }
  const channelMatches = preBg.match(/\d+(\.\d+)?/g) ?? [];
  const channels = channelMatches.map(Number).slice(0, 3);
  if (channels.length !== 3) throw new Error(`dark mode: expected rgb() channels from ${preBg}`);
  // Dark fallback values: theme classic-dark --muted hsl(217 33% 18%) ≈
  // rgb(31, 42, 61); light muted ≈ rgb(240, 245, 250) must fail this.
  if (Math.max(...channels) >= 100) {
    throw new Error(`dark mode: expected a dark fenced-code background, got ${preBg}`);
  }
  await ft.evaluate(`document.documentElement.removeAttribute('data-mode')`);
  await expectNoPageErrors(ft, 'dark-mode-typography');
  await waitForChatIdle(ft);

  // case 17 (DV last row): streaming cadence — full widgets-demo stream spans
  // seconds, not milliseconds (200ms/word × >= 10 words ⇒ >= 2s).
  await sendUserMessage(ft, 'plain greeting');
  const startedAt = Date.now();
  const cadenceDeadline = Date.now() + 20_000;
  let cadenceState = '';
  let completed = false;
  while (Date.now() < cadenceDeadline) {
    cadenceState = await evalString(ft, `document.querySelector(${JSON.stringify(ROOT)})?.getAttribute('data-state') ?? ''`);
    if (cadenceState === 'completed') { completed = true; break; }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!completed) throw new Error(`cadence: chat never completed (state=${cadenceState})`);
  const elapsedMs = Date.now() - startedAt;
  if (elapsedMs < 2000) throw new Error(`cadence: stream finished in ${elapsedMs}ms, expected >= 2000ms`);
  await expectNoPageErrors(ft, 'streaming-cadence');

  await expectNoPageErrors(ft, 'ai-widgets-demo');
  return { cases: 17 };
}
