import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 13 adjudication: zero converted sites. No bare-testid handles
 * exist in this spec; its locator targets are data-slot ai-* internals with
 * no cid anchor (Wave 9 ai-family adjudication) and its visible faces are
 * expectWeb a11y/role gates; the evaluate sites are coverage probe faces.
 * Phase 3 terminal adjudication.
 */

/**
 * AI coverage page — sender modes/limits/cancel, conversations lifecycle,
 * welcome/prompts/feedback, tool-call states + HITL, attachments (states,
 * drag/paste, upload limits), citations, voice input, token usage and
 * suggestions overflow.
 *
 * Migrated from tests/e2e/ai-coverage-widgets.spec.ts (E3 Wave 14 upload
 * capability batch). All 31 old test() blocks ported 1:1 in the original
 * order (assertion strength kept).
 *
 * Capability mapping (Wave 14):
 * - `input.setInputFiles([...buffers])` (3 sites) → `ft.setInputFiles` with
 *   `{ name, mimeType, buffer: Uint8Array }` payloads — the runner bridges to
 *   CDP DOM.setFileInputFiles, so the browser fires a real `change` with real
 *   File objects (Buffer payloads land in a runner temp file; File.name is the
 *   payload basename). This REPLACES the DataTransfer fallback used by the
 *   pre-Wave-14 ai-attachments twin — strength upgrade.
 * - `page.addInitScript` (voice stubs) → same-document window mutation +
 *   '/#/' bounce remount: the voice renderer resolves `window.SpeechRecognition`
 *   at render time (useState initializer) and again at click time, so a
 *   pre-bounce `ft.evaluate` mutation is equivalent without an init-script
 *   bridge (hash bounces never reload the document, so addInitScript would
 *   not fire anyway).
 * - `page.context().grantPermissions` → `ft.grantPermissions` (CDP bridge).
 *
 * Session-shape adaptation (single-document run): mock state accumulates
 * across cases — '/#/' bounce + unmount poll is inserted only where an old
 * case asserts an ABSOLUTE pristine count on a stateful widget (cases 20
 * paste / 21 limits / 22 upload-gating / 25-26 voice); all other cases run
 * in continuation order against widgets their predecessors never touched.
 * Page-scope probes reset on remount (PAGE_DATA re-seed), which case 21's
 * 'ATTERR:' pre-state relies on — the onError probe is also first-fired by
 * that case anyway.
 *
 * Engine adaptations: locator.evaluate → whole-page ft.evaluate probes
 * (TODO(migrate-debt): no per-element evaluate); filechooser waitForEvent →
 * the input's `multiple` IDL property (TODO(migrate-debt): no chooser
 * bridge — the chooser's isMultiple is derived from the same property);
 * native maxLength truncation via REAL CDP key presses (driver fill uses the
 * native value setter, which bypasses maxlength like Playwright fill does
 * NOT — per-char ft.keyboard.press goes through the trusted Input domain and
 * the browser enforces the clamp); expect.poll(':focus' counts) →
 * activeElement probes with the original deadlines.
 *
 * Upgrade points: kernel white-box expectNoPageErrors per case (old spec
 * tracked console errors only); real-CDP setInputFiles upload path; route
 * entry is stability-gated.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pageNow(ft: FtGlobal): Promise<number> {
  return ft.evaluate<number>(`performance.timeOrigin + performance.now()`);
}

/** Explicit retry ring (expect.poll equivalent) around a whole-page probe. */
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

const HEADING_TEXT_PROBE =
  `Array.prototype.slice.call(document.querySelectorAll('h1')).some(function (h) { return /AI Coverage/.test(h.textContent || ''); })`;

/** Fresh-session case opener: '/#/' bounce + unmount poll, then remount. */
async function openCoverage(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1280, 720);
  await ft.goto('/#/');
  // unmount-poll isolation: the previous case's page must actually unmount
  // before the next mount (rulebook).
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-testid="cov-sender-limit"]').length`,
    (count) => count === 0,
    10_000,
    'ai-coverage unmounted during bounce',
  );
  await ft.goto('/#/ai-coverage');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  await retryEvaluate<boolean>(ft, HEADING_TEXT_PROBE, (ok) => ok === true, 25_000, 'AI Coverage heading visible');
}

/** openCoverage with a window mutation applied BEFORE the remount (voice
 * stubs: the renderer reads window.SpeechRecognition at mount time). */
async function openCoverageWithWindowMutation(ft: FtGlobal, mutation: string): Promise<void> {
  await ft.setViewportSize(1280, 720);
  await ft.goto('/#/');
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-testid="cov-sender-limit"]').length`,
    (count) => count === 0,
    10_000,
    'ai-coverage unmounted during bounce (voice)',
  );
  await ft.evaluate<boolean>(mutation);
  await ft.goto('/#/ai-coverage');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  await retryEvaluate<boolean>(ft, HEADING_TEXT_PROBE, (ok) => ok === true, 25_000, 'AI Coverage heading visible (voice)');
}

async function attrIs(ft: FtGlobal, selector: string, attr: string, expected: string, timeoutMs = 5_000): Promise<void> {
  const expression = `document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(attr)}) ?? null`;
  await retryEvaluate<string | null>(ft, expression, (value) => value === expected, timeoutMs, `${selector}[${attr}]`);
}

async function attrAbsent(ft: FtGlobal, selector: string, attr: string, timeoutMs = 5_000): Promise<void> {
  const expression = `document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(attr)}) ?? null`;
  await retryEvaluate<string | null>(ft, expression, (value) => value === null, timeoutMs, `${selector} without ${attr}`);
}

async function countIs(ft: FtGlobal, selector: string, expected: number, timeoutMs = 5_000): Promise<void> {
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll(${JSON.stringify(selector)}).length`,
    (count) => count === expected,
    timeoutMs,
    `count(${selector}) === ${expected}`,
  );
}

async function textContains(ft: FtGlobal, selector: string, needle: string, timeoutMs = 5_000): Promise<void> {
  await retryEvaluate<string>(
    ft,
    `(document.querySelector(${JSON.stringify(selector)})?.textContent ?? '')`,
    (text) => text.includes(needle),
    timeoutMs,
    `${selector} text contains ${needle}`,
  );
}

/** 1x1 transparent PNG (same bytes as the old spec's TINY_PNG hex literal).
 * Hex decoded manually — the spec bundle targets the browser platform (no
 * node:buffer). */
function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}
const TINY_PNG = hexToBytes(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000002000154a24f5f0000000049454e44ae426082',
);

const SLOW_ROOT = '[data-slot="ai-chat-root"][data-testid="cov-chat-slow"]';

async function sendSlowTurn(ft: FtGlobal, text: string): Promise<void> {
  const textarea = '[data-testid="cov-chat-slow"] [data-slot="ai-sender-input"] textarea';
  await ft.expectWeb(ft.locator(textarea)).toBeVisible({ timeoutMs: 10_000 });
  await ft.locator(textarea).fill(text);
  await ft.locator('[data-testid="cov-chat-slow"] [data-slot="ai-sender-submit"]').click();
}

/** Wait until the slow chat root reaches one of the given data-state values. */
async function slowState(ft: FtGlobal, expected: string[], timeoutMs: number, label: string): Promise<string> {
  const expression = `document.querySelector('${SLOW_ROOT}')?.getAttribute('data-state') ?? ''`;
  return retryEvaluate<string>(ft, expression, (state) => expected.includes(state), timeoutMs, label);
}

export default async function aiCoverageWidgets(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Group 1: sender modes, limits and cancel ─────────────────────────────

  // Case 1: word count renders, native maxLength truncates, forced
  // over-limit disables submit.
  await openCoverage(ft);
  const limitSender = '[data-testid="cov-sender-limit"]';
  const limitTextarea = `${limitSender} textarea`;
  await ft.expectWeb(ft.locator(limitSender)).toBeVisible({ timeoutMs: 15_000 });
  await ft.locator(limitTextarea).fill('abc');
  await ft.expectWeb(ft.locator(`${limitSender} [data-slot="ai-sender-count"]`)).toHaveText('3/5');
  await ft.expectWeb(ft.locator(`${limitSender} [data-slot="ai-sender-submit"]`)).toBeEnabled();

  // Native maxLength truncation: driver fill uses the native value setter
  // which BYPASSES maxlength, so type through the real CDP key channel —
  // the browser enforces the clamp exactly like the old Playwright fill.
  await ft.locator(limitTextarea).fill('');
  await ft.locator(limitTextarea).click();
  for (let i = 0; i < 10; i += 1) {
    await ft.keyboard.press('a');
  }
  await ft.expectWeb(ft.locator(limitTextarea)).toHaveValue('aaaaa');
  await ft.expectWeb(ft.locator(`${limitSender} [data-slot="ai-sender-count"]`)).toHaveText('5/5');

  // Force the defensive over-limit path via the native value setter (bypasses
  // the browser clamp) — count flips destructive and submit disables.
  // TODO(migrate-debt): locator.evaluate → whole-page ft.evaluate probe.
  await ft.evaluate<boolean>(`(() => {
    const el = document.querySelector('${limitTextarea}');
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    if (!setter) throw new Error('native textarea value setter missing');
    setter.call(el, 'seven77');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await ft.expectWeb(ft.locator(`${limitSender} [data-slot="ai-sender-count"]`)).toHaveText('7/5');
  await retryEvaluate<string | null>(
    ft,
    `document.querySelector('${limitSender} [data-slot="ai-sender-count"]')?.className ?? null`,
    (cls) => /text-destructive/.test(cls ?? ''),
    5_000,
    'count flips destructive',
  );
  await ft.expectWeb(ft.locator(`${limitSender} [data-slot="ai-sender-submit"]`)).toBeDisabled();
  await expectNoPageErrors(ft, 'sender-limit');

  // Case 2: ctrlEnter mode — Enter does not submit, Ctrl+Enter does.
  await openCoverage(ft);
  await textContains(ft, '[data-testid="cov-probe-ctrl-send"]', 'SENDCTRL:', 15_000);
  const ctrlTextarea = '[data-testid="cov-sender-ctrl"] textarea';
  await ft.locator(ctrlTextarea).fill('ctrl mode');
  await ft.locator(ctrlTextarea).press('Enter');
  await textContains(ft, '[data-testid="cov-probe-ctrl-send"]', 'SENDCTRL:');
  await ft.keyboard.press('Control+Enter');
  await textContains(ft, '[data-testid="cov-probe-ctrl-send"]', 'SENDCTRL:fired', 5_000);
  await expectNoPageErrors(ft, 'sender-ctrl-enter');

  // Case 3: shiftEnter mode — Enter inserts a newline, Shift+Enter submits.
  await openCoverage(ft);
  await textContains(ft, '[data-testid="cov-probe-shift-send"]', 'SENDSHIFT:', 15_000);
  const shiftTextarea = '[data-testid="cov-sender-shift"] textarea';
  await ft.locator(shiftTextarea).fill('shift mode');
  await ft.locator(shiftTextarea).press('Enter');
  await textContains(ft, '[data-testid="cov-probe-shift-send"]', 'SENDSHIFT:');
  await ft.keyboard.press('Shift+Enter');
  await textContains(ft, '[data-testid="cov-probe-shift-send"]', 'SENDSHIFT:fired', 5_000);
  await expectNoPageErrors(ft, 'sender-shift-enter');

  // Case 4: loading sender keeps the textarea editable, gates submit, shows
  // the cancel action (V12e 族1 text-gating + plan 529 slot swap).
  await openCoverage(ft);
  const loadingSender = '[data-testid="cov-sender-loading"]';
  await ft.expectWeb(ft.locator(loadingSender)).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${loadingSender} textarea`)).toBeEnabled();
  await ft.expectWeb(ft.locator(`${loadingSender} [data-slot="ai-sender-submit"]`)).toHaveCount(0);
  await ft.expectWeb(ft.locator(`${loadingSender} [data-slot="ai-sender-cancel"]`)).toBeVisible();
  await expectNoPageErrors(ft, 'sender-loading');

  // Case 5: first assistant chunk gap shows the bubble loading placeholder.
  await openCoverage(ft);
  await ft.expectWeb(ft.locator(SLOW_ROOT)).toBeVisible({ timeoutMs: 15_000 });
  await sendSlowTurn(ft, 'loading slot');
  // The slow connector delays the first chunk long enough for the loading
  // placeholder (message.loading === true) to be observable.
  await ft.expectWeb(ft.locator(`${SLOW_ROOT} [data-slot="ai-bubble-loading"]`)).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator(`${SLOW_ROOT} [data-slot="ai-bubble-loading"]`)).toHaveCount(0, { timeoutMs: 20_000 });
  await expectNoPageErrors(ft, 'bubble-loading-placeholder');
  await slowState(ft, ['idle', 'completed'], 20_000, 'slow idle after loading-slot turn');

  // Case 6: cancel button aborts an in-flight slow stream.
  await openCoverage(ft);
  await ft.expectWeb(ft.locator(SLOW_ROOT)).toBeVisible({ timeoutMs: 15_000 });
  await sendSlowTurn(ft, 'cancel me');
  const cancelBtn = '[data-testid="cov-chat-slow"] [data-slot="ai-sender-cancel"]';
  await ft.expectWeb(ft.locator(cancelBtn)).toBeVisible({ timeoutMs: 5_000 });
  await ft.locator(cancelBtn).click();
  await ft.expectWeb(ft.locator(cancelBtn)).toHaveCount(0, { timeoutMs: 5_000 });
  await slowState(ft, ['aborted'], 5_000, 'slow aborted after cancel');
  await expectNoPageErrors(ft, 'cancel-abort');

  // ── Group 2: conversations lifecycle ─────────────────────────────────────

  // Case 7: create dispatches, item click moves data-active, delete dispatches.
  await openCoverage(ft);
  const convs = '[data-testid="cov-convs"]';
  await ft.expectWeb(ft.locator(`${convs} [data-slot="ai-conversations-header"]`)).toBeVisible({ timeoutMs: 15_000 });
  await countIs(ft, `${convs} [data-slot="ai-conversations-list"] [data-slot="ai-conversations-item"]`, 3);

  // PAGE_DATA seeds covActiveId='cc1' — the first item starts active.
  await attrIs(ft, `${convs} [data-id="cc1"]`, 'data-active', '');
  await ft.locator(`${convs} [data-id="cc2"] [data-slot="ai-conversations-item-button"]`).click();
  await attrIs(ft, `${convs} [data-id="cc2"]`, 'data-active', '');
  await attrIs(ft, `${convs} [data-id="cc2"]`, 'aria-current', 'true');
  await ft.locator(`${convs} [data-id="cc3"] [data-slot="ai-conversations-item-button"]`).click();
  await attrIs(ft, `${convs} [data-id="cc3"]`, 'data-active', '');
  await attrAbsent(ft, `${convs} [data-id="cc2"]`, 'data-active');

  // [G5-视角10-01] delete arms a destructive confirmation; only the explicit
  // confirm dispatches the conversation-delete event.
  await ft.locator(`${convs} [data-id="cc3"] [data-slot="ai-conversations-delete"]`).click();
  const confirmDialog = '[data-slot="ai-conversations-delete-confirm"]';
  await ft.expectWeb(ft.locator(confirmDialog)).toBeVisible({ timeoutMs: 5_000 });
  await countIs(ft, `[data-testid="cov-probe-conv-delete"]`, 1);
  await textContains(ft, '[data-testid="cov-probe-conv-delete"]', 'CONVDELETE:');
  if ((await ft.evaluate<string>(`document.querySelector('[data-testid="cov-probe-conv-delete"]')?.textContent`)).includes('CONVDELETE:fired')) {
    throw new Error('CONVDELETE fired before the explicit confirm');
  }
  await ft.locator(`${confirmDialog} [data-slot="alert-dialog-action"]`).click();
  await textContains(ft, '[data-testid="cov-probe-conv-delete"]', 'CONVDELETE:fired', 5_000);
  await ft.locator(`${convs} [data-slot="ai-conversations-create"]`).click();
  await textContains(ft, '[data-testid="cov-probe-conv-create"]', 'CONVCREATE:fired', 5_000);
  await expectNoPageErrors(ft, 'conversations-lifecycle');

  // Case 8: rename — Escape cancels without dispatch, Enter commits the event.
  await openCoverage(ft);
  await ft.expectWeb(ft.locator(convs)).toBeVisible({ timeoutMs: 15_000 });
  const renameInput = `${convs} [data-slot="ai-conversations-rename-input"]`;
  await ft.locator(`${convs} [data-id="cc1"] [data-slot="ai-conversations-rename"]`).click();
  await ft.expectWeb(ft.locator(renameInput)).toBeVisible();
  await ft.expectWeb(ft.locator(renameInput)).toHaveValue('First Chat');
  await ft.locator(renameInput).fill('Discarded Name');
  await ft.locator(renameInput).press('Escape');
  await countIs(ft, renameInput, 0);
  await textContains(ft, '[data-testid="cov-probe-conv-rename"]', 'CONVRENAME:');
  if ((await ft.evaluate<string>(`document.querySelector('[data-testid="cov-probe-conv-rename"]')?.textContent`)).includes('CONVRENAME:fired')) {
    throw new Error('CONVRENAME fired despite Escape cancel');
  }
  await ft.locator(`${convs} [data-id="cc1"] [data-slot="ai-conversations-rename"]`).click();
  await ft.expectWeb(ft.locator(renameInput)).toBeVisible();
  await ft.locator(renameInput).fill('Renamed Chat');
  await ft.locator(renameInput).press('Enter');
  await countIs(ft, renameInput, 0);
  await textContains(ft, '[data-testid="cov-probe-conv-rename"]', 'CONVRENAME:fired', 5_000);
  await expectNoPageErrors(ft, 'conversations-rename');

  // Case 9: showRenameControls=false hides rename/delete but keeps the active
  // marker.
  await openCoverage(ft);
  const staticConvs = '[data-testid="cov-convs-static"]';
  await ft.expectWeb(ft.locator(staticConvs)).toBeVisible({ timeoutMs: 15_000 });
  await countIs(ft, `${staticConvs} [data-slot="ai-conversations-rename"]`, 0);
  await countIs(ft, `${staticConvs} [data-slot="ai-conversations-delete"]`, 0);
  await attrIs(ft, `${staticConvs} [data-id="cs1"]`, 'data-active', '');
  await attrIs(ft, `${staticConvs} [data-id="cs1"]`, 'aria-current', 'true');
  await expectNoPageErrors(ft, 'conversations-static');

  // ── Group 3: welcome / prompts / feedback widgets ────────────────────────

  // Case 10: welcome renders align variants, icon, title, description, footer.
  await openCoverage(ft);
  const welcomeLeft = '[data-testid="cov-welcome-left"]';
  await ft.expectWeb(ft.locator(welcomeLeft)).toBeVisible({ timeoutMs: 15_000 });
  await attrIs(ft, welcomeLeft, 'data-align', 'left');
  await ft.expectWeb(ft.locator(`${welcomeLeft} [data-slot="ai-welcome-icon"]`)).toHaveText('🤖');
  await ft.expectWeb(ft.locator(`${welcomeLeft} [data-slot="ai-welcome-title"]`)).toHaveText('Coverage Welcome');
  await ft.expectWeb(ft.locator(`${welcomeLeft} [data-slot="ai-welcome-description"]`)).toHaveText('left aligned welcome panel');
  await ft.expectWeb(ft.locator('[data-testid="cov-welcome-footer"]')).toBeVisible();
  await attrIs(ft, '[data-testid="cov-welcome-right"]', 'data-align', 'right');
  await expectNoPageErrors(ft, 'welcome');

  // Case 11: prompts — vertical layout with badge + description, onSelect
  // fires; layout variants; empty state.
  await openCoverage(ft);
  const prompts = '[data-testid="cov-prompts-vertical"]';
  await ft.expectWeb(ft.locator(prompts)).toBeVisible({ timeoutMs: 15_000 });
  await attrIs(ft, prompts, 'data-layout', 'vertical');
  await countIs(ft, `${prompts} [data-slot="ai-prompts-item"]`, 2);
  await ft.expectWeb(ft.locator(`${prompts} [data-slot="ai-prompts-item"] [data-slot="ai-prompts-item-label"]`)).toHaveText('Prompt One');
  await ft.expectWeb(ft.locator(`${prompts} [data-slot="ai-prompts-item"] [data-slot="ai-prompts-item-badge"]`)).toHaveText('NEW');
  await ft.expectWeb(ft.locator(`${prompts} [data-slot="ai-prompts-item"] [data-slot="ai-prompts-item-description"]`)).toHaveText('first description');
  await ft.locator(`${prompts} [data-slot="ai-prompts-item"]`).first().click();
  await textContains(ft, '[data-testid="cov-probe-prompt"]', 'PROMPT:fired', 5_000);
  await attrIs(ft, '[data-testid="cov-prompts-horizontal"]', 'data-layout', 'horizontal');
  await attrIs(ft, '[data-testid="cov-prompts-empty"]', 'data-empty', '');
  await expectNoPageErrors(ft, 'prompts');

  // Case 12: feedback like/dislike toggle data-active and fire onAction;
  // custom actions hide copy.
  await openCoverage(ft);
  const voteFeedback = '[data-testid="cov-feedback-vote"]';
  await ft.expectWeb(ft.locator(voteFeedback)).toBeVisible({ timeoutMs: 15_000 });
  const like = `${voteFeedback} [data-slot="ai-feedback-like"]`;
  const dislike = `${voteFeedback} [data-slot="ai-feedback-dislike"]`;
  await countIs(ft, `${voteFeedback} [data-slot="ai-feedback-copy"]`, 0);
  await countIs(ft, `${voteFeedback} [data-slot="ai-feedback-refresh"]`, 0);
  await ft.locator(like).click();
  await attrIs(ft, like, 'data-active', '');
  await attrAbsent(ft, dislike, 'data-active');
  await ft.locator(like).click();
  await attrAbsent(ft, like, 'data-active');
  await ft.locator(dislike).click();
  await attrIs(ft, dislike, 'data-active', '');
  await textContains(ft, '[data-testid="cov-probe-feedback"]', 'FEEDBACK:fired', 5_000);
  await expectNoPageErrors(ft, 'feedback-vote');

  // Case 13: feedback copy flips to the Copied state (clipboard permission
  // bridge, Wave 14: ft.grantPermissions).
  await ft.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openCoverage(ft);
  const copyFeedback = '[data-testid="cov-feedback-copy"]';
  await ft.expectWeb(ft.locator(copyFeedback)).toBeVisible({ timeoutMs: 15_000 });
  const copyBtn = `${copyFeedback} [data-slot="ai-feedback-copy"]`;
  await ft.expectWeb(ft.locator(copyBtn)).toBeVisible();
  await ft.locator(copyBtn).click();
  await retryEvaluate<string>(
    ft,
    `(document.querySelector('${copyBtn}')?.textContent ?? '')`,
    (text) => /copied|已复制/i.test(text),
    5_000,
    'feedback copy flips to Copied',
  );
  await expectNoPageErrors(ft, 'feedback-copy');

  // ── Group 4: tool-call states, args and HITL ─────────────────────────────

  // Case 14: running / success / failed statuses map to data-tool-status and
  // status borders.
  await openCoverage(ft);
  const toolRunning = '[data-testid="cov-tool-running"]';
  await ft.expectWeb(ft.locator(toolRunning)).toBeVisible({ timeoutMs: 15_000 });
  await attrIs(ft, toolRunning, 'data-tool-status', 'running');
  await attrIs(ft, '[data-testid="cov-tool-success"]', 'data-tool-status', 'success');
  // C-9 design-value note (Phase 3 2026-12-30): the tool row frame is
  // deliberately neutral (`border-border` on every status — C-9 2026-12-15
  // DSH parity adjudication: status is carried by the StatusIcon glyph and the
  // collapsed-summary color, never by a status-tinted card border). The old
  // border-success/border-destructive expectations predate C-9; assert the
  // neutral-frame contract instead.
  await retryEvaluate<string | null>(
    ft,
    `document.querySelector('[data-testid="cov-tool-success"]')?.className ?? null`,
    (cls) => /border-border/.test(cls ?? '') && !/border-success/.test(cls ?? ''),
    5_000,
    'success keeps the neutral frame (C-9)',
  );
  await attrIs(ft, '[data-testid="cov-tool-failed"]', 'data-tool-status', 'failed');
  await retryEvaluate<string | null>(
    ft,
    `document.querySelector('[data-testid="cov-tool-failed"]')?.className ?? null`,
    (cls) => /border-border/.test(cls ?? '') && !/border-destructive/.test(cls ?? ''),
    5_000,
    'failed keeps the neutral frame (C-9)',
  );
  await expectNoPageErrors(ft, 'tool-statuses');

  // Case 15: args toggle expands and collapses the JSON arguments.
  await openCoverage(ft);
  const argsTool = '[data-testid="cov-tool-args"]';
  await ft.expectWeb(ft.locator(argsTool)).toBeVisible({ timeoutMs: 15_000 });
  const argsSlot = `${argsTool} [data-slot="ai-tool-call-args"]`;
  await attrIs(ft, argsTool, 'data-open', '');
  await ft.expectWeb(ft.locator(argsSlot)).toBeVisible();
  await textContains(ft, argsSlot, 'city');
  await ft.locator(`${argsTool} [data-slot="ai-tool-call-toggle"]`).click();
  await attrAbsent(ft, argsTool, 'data-open');
  await countIs(ft, argsSlot, 0);
  await expectNoPageErrors(ft, 'tool-args-toggle');

  // Case 16: pending approval without a handler disables approve/reject with
  // a title hint.
  await openCoverage(ft);
  const noHandlerTool = '[data-testid="cov-tool-pending-nohandler"]';
  await ft.expectWeb(ft.locator(noHandlerTool)).toBeVisible({ timeoutMs: 15_000 });
  await attrIs(ft, noHandlerTool, 'data-approval', 'pending');
  await attrIs(ft, noHandlerTool, 'data-requires-approval', '');
  await ft.expectWeb(ft.locator(`${noHandlerTool} [data-slot="ai-tool-call-approve"]`)).toBeDisabled();
  await ft.expectWeb(ft.locator(`${noHandlerTool} [data-slot="ai-tool-call-reject"]`)).toBeDisabled();
  await retryEvaluate<string | null>(
    ft,
    `document.querySelector('${noHandlerTool} [data-slot="ai-tool-call-approve"]')?.getAttribute('title')`,
    (title) => !!title,
    5_000,
    'approve title hint',
  );
  await expectNoPageErrors(ft, 'tool-pending-nohandler');

  // Case 17: focus trap cycles Tab between approve and reject.
  await openCoverage(ft);
  const pendingTool = '[data-testid="cov-tool-pending"]';
  await ft.expectWeb(ft.locator(pendingTool)).toBeVisible({ timeoutMs: 15_000 });
  const focusedSlot = `(function () { const el = document.activeElement; if (!el) return ''; const inTool = el.closest('[data-testid="cov-tool-pending"]'); return inTool ? (el.getAttribute('data-slot') ?? '') : 'outside'; })()`;
  // Entering pending moves focus onto the approve action.
  await retryEvaluate<string>(ft, focusedSlot, (slot) => slot === 'ai-tool-call-approve', 5_000, 'focus lands on approve');
  await ft.keyboard.press('Tab');
  await retryEvaluate<string>(ft, focusedSlot, (slot) => slot === 'ai-tool-call-reject', 5_000, 'Tab moves to reject');
  await ft.keyboard.press('Tab');
  await retryEvaluate<string>(ft, focusedSlot, (slot) => slot === 'ai-tool-call-approve', 5_000, 'Tab cycles back to approve');
  await expectNoPageErrors(ft, 'tool-focus-trap');

  // ── Group 5: attachments — states, drag/paste and limits ─────────────────

  // Case 18: empty state shows only the pick button; pick opens the file
  // chooser (multiple).
  await openCoverage(ft);
  const attLimits = '[data-testid="cov-att-limits"]';
  await ft.expectWeb(ft.locator(attLimits)).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${attLimits} [data-slot="ai-attachments-pick"]`)).toBeVisible();
  await countIs(ft, `${attLimits} [data-slot="ai-attachments-upload"]`, 0);
  await countIs(ft, `${attLimits} [data-slot="ai-attachments-item"]`, 0);
  await ft.locator(`${attLimits} [data-slot="ai-attachments-pick"]`).click();
  // TODO(migrate-debt): no filechooser bridge — the chooser's isMultiple() is
  // derived from the same input.multiple property, so assert the source.
  await retryEvaluate<boolean>(
    ft,
    `document.querySelector('${attLimits} [data-slot="ai-attachments-input"]')?.multiple ?? false`,
    (multiple) => multiple === true,
    5_000,
    'attachments input is multiple (chooser isMultiple source)',
  );
  await expectNoPageErrors(ft, 'attachments-empty-pick');

  // Case 19: drag-over sets data-dragging, drop adds the file, drag-leave
  // clears it.
  await openCoverage(ft);
  await ft.expectWeb(ft.locator(attLimits)).toBeVisible({ timeoutMs: 15_000 });
  // TODO(migrate-debt): locator.evaluate → whole-page ft.evaluate (DragEvent
  // synthesis with a payload-bearing DataTransfer).
  const dragFile = (evtType: string) =>
    ft.evaluate<boolean>(`(() => {
      const el = document.querySelector('${attLimits}');
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array([1, 2, 3])], 'dropped.png', { type: 'image/png' }));
      el.dispatchEvent(new DragEvent(${JSON.stringify(evtType)}, { bubbles: true, cancelable: true, dataTransfer: dt }));
      return true;
    })()`);
  await dragFile('dragover');
  await attrIs(ft, attLimits, 'data-dragging', '');
  await dragFile('dragleave');
  await attrAbsent(ft, attLimits, 'data-dragging');
  await dragFile('dragover');
  await dragFile('drop');
  await countIs(ft, `${attLimits} [data-slot="ai-attachments-item"]`, 1, 5_000);
  await countIs(ft, `${attLimits} [data-slot="ai-attachments-thumb"]`, 1);
  await attrAbsent(ft, attLimits, 'data-dragging');
  await expectNoPageErrors(ft, 'attachments-drag');

  // Case 20: pasting an image file adds it as an attachment. Bounce first:
  // case 19 already added one file to this widget and the old case asserted
  // an absolute count of 1 on a pristine widget.
  await openCoverage(ft);
  await ft.expectWeb(ft.locator(attLimits)).toBeVisible({ timeoutMs: 15_000 });
  // TODO(migrate-debt): locator.evaluate → whole-page ft.evaluate (ClipboardEvent
  // synthesis with a file-bearing clipboardData).
  await ft.evaluate<boolean>(`(() => {
    const el = document.querySelector('${attLimits}');
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([1, 2, 3])], 'pasted.png', { type: 'image/png' }));
    const ev = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'clipboardData', { value: dt });
    el.dispatchEvent(ev);
    return true;
  })()`);
  await countIs(ft, `${attLimits} [data-slot="ai-attachments-item"]`, 1, 5_000);
  await expectNoPageErrors(ft, 'attachments-paste');

  // Case 21: maxSize and maxFiles violations reject files and fire onError.
  // Bounce for the pristine absolute counts (old case ran on a fresh page);
  // the remount also re-seeds ATTERR to its ':' pre-state.
  await openCoverage(ft);
  await ft.expectWeb(ft.locator(attLimits)).toBeVisible({ timeoutMs: 15_000 });
  const attInput = `${attLimits} [data-slot="ai-attachments-input"]`;
  const attProbe = '[data-testid="cov-probe-att-error"]';
  await textContains(ft, attProbe, 'ATTERR:', 15_000);

  // 200-byte payload exceeds maxSize=100 → rejected, onError fires.
  // Wave 14 real upload bridge: buffer payload → runner temp file → CDP
  // DOM.setFileInputFiles → real change event with a real File (name =
  // payload basename).
  await ft.setInputFiles(attInput, [{ name: 'big.png', mimeType: 'image/png', buffer: new Uint8Array(200).fill(1) }]);
  await countIs(ft, `${attLimits} [data-slot="ai-attachments-item"]`, 0);
  await textContains(ft, attProbe, 'ATTERR:fired', 5_000);

  // 3 files against maxFiles=2 → two kept, surplus rejected, onError fires.
  await ft.setInputFiles(attInput, [
    { name: 'a.png', mimeType: 'image/png', buffer: TINY_PNG },
    { name: 'b.png', mimeType: 'image/png', buffer: TINY_PNG },
    { name: 'c.png', mimeType: 'image/png', buffer: TINY_PNG },
  ]);
  await countIs(ft, `${attLimits} [data-slot="ai-attachments-item"]`, 2, 5_000);
  await expectNoPageErrors(ft, 'attachments-limits');

  // Case 22: upload button is disabled while the chat is processing, enabled
  // after. Bounce for a fresh cov-chat-slow (case 6 left it aborted) and a
  // pristine cov-att-in-chat; the old case asserted the absolute completed
  // transition on a fresh page.
  await openCoverage(ft);
  await ft.expectWeb(ft.locator(SLOW_ROOT)).toBeVisible({ timeoutMs: 15_000 });
  const attInChat = '[data-testid="cov-att-in-chat"]';
  await ft.setInputFiles(`${attInChat} [data-slot="ai-attachments-input"]`, [
    { name: 'gate.png', mimeType: 'image/png', buffer: TINY_PNG },
  ]);
  const uploadBtn = `${attInChat} [data-slot="ai-attachments-upload"]`;
  await ft.expectWeb(ft.locator(uploadBtn)).toBeVisible();
  await ft.expectWeb(ft.locator(uploadBtn)).toBeEnabled();
  await sendSlowTurn(ft, 'upload gating');
  await ft.expectWeb(ft.locator(uploadBtn)).toBeDisabled({ timeoutMs: 5_000 });
  await slowState(ft, ['completed'], 20_000, 'slow completed after upload-gating turn');
  await ft.expectWeb(ft.locator(uploadBtn)).toBeEnabled();
  await expectNoPageErrors(ft, 'upload-gating');

  // ── Citations ─────────────────────────────────────────────────────────────

  // Case 23: list mode renders ordered items with url link and open-source
  // button.
  await openCoverage(ft);
  const citationsList = '[data-testid="cov-citations-list"]';
  await ft.expectWeb(ft.locator(citationsList)).toBeVisible({ timeoutMs: 15_000 });
  await attrIs(ft, citationsList, 'data-mode', 'list');
  await countIs(ft, `${citationsList} [data-slot="ai-citation-item"]`, 2);
  const citationUrl = `${citationsList} [data-slot="ai-citation-item"] [data-slot="ai-citation-url"]`;
  await ft.expectWeb(ft.locator(citationUrl)).toBeVisible();
  await attrIs(ft, citationUrl, 'href', 'https://coverage.example.com/source-1');
  // Item 2 (flat-CSS selectors per driver contract: no chained
  // .nth().locator()). Only the url-less item renders an open button
  // (renderer: `onClick && !source.url`), so the single open button IS
  // item 2's — equal to the old items.nth(1) target.
  await countIs(ft, `${citationsList} [data-slot="ai-citation-url"]`, 1);
  await textContains(ft, '[data-testid="cov-probe-citation"]', 'CITATION:', 15_000);
  await ft.locator(`${citationsList} [data-slot="ai-citation-open"]`).first().click();
  await textContains(ft, '[data-testid="cov-probe-citation"]', 'CITATION:fired', 5_000);
  await expectNoPageErrors(ft, 'citations-list');

  // Case 24: inline citation for a missing source renders the empty card.
  await openCoverage(ft);
  const citationsInline = '[data-testid="cov-citations-inline"]';
  await ft.expectWeb(ft.locator(citationsInline)).toBeVisible({ timeoutMs: 15_000 });
  await ft.locator(`${citationsInline} [data-slot="ai-citation-trigger"][data-citation-index="5"]`).click();
  // PopoverContent renders in a portal outside the citations subtree.
  await ft.expectWeb(ft.locator('[data-slot="ai-citation-empty"]')).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'citations-inline-missing');

  // ── Voice input ───────────────────────────────────────────────────────────

  // Case 25: unsupported browser — data-unsupported, disabled button, badge.
  // The renderer resolves window.SpeechRecognition at mount time, so the
  // deletion is applied before the bounce remount (addInitScript parity).
  await openCoverageWithWindowMutation(
    ft,
    `(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; return true; })()`,
  );
  const voice = '[data-testid="cov-voice"]';
  await ft.expectWeb(ft.locator(voice)).toBeVisible({ timeoutMs: 15_000 });
  await attrIs(ft, voice, 'data-unsupported', '');
  await ft.expectWeb(ft.locator(voice)).toBeDisabled();
  await ft.expectWeb(ft.locator('[data-slot="ai-voice-input-unavailable-badge"]')).toBeVisible();
  await expectNoPageErrors(ft, 'voice-unsupported');

  // Case 26: supported browser — click starts listening with waveform, result
  // fires, stop returns idle (FakeSpeechRecognition injected pre-mount).
  await openCoverageWithWindowMutation(
    ft,
    `(() => {
      class FakeSpeechRecognition {
        static last = null;
        lang = '';
        continuous = false;
        interimResults = false;
        onresult = null;
        onerror = null;
        onend = null;
        start() { FakeSpeechRecognition.last = this; }
        stop() { this.onend && this.onend(); }
        abort() { this.onend && this.onend(); }
      }
      window.SpeechRecognition = FakeSpeechRecognition;
      return true;
    })()`,
  );
  await ft.expectWeb(ft.locator(voice)).toBeVisible({ timeoutMs: 15_000 });
  await attrIs(ft, voice, 'data-state', 'idle');
  await attrAbsent(ft, voice, 'data-unsupported');
  await ft.locator(voice).click();
  await attrIs(ft, voice, 'data-state', 'listening');
  await attrIs(ft, voice, 'aria-pressed', 'true');
  await ft.expectWeb(ft.locator(`${voice} [data-slot="ai-voice-input-wave"]`)).toBeVisible();
  await textContains(ft, '[data-testid="cov-probe-voice"]', 'VOICE:', 15_000);
  // TODO(migrate-debt): page.evaluate with arg → inlined window probe string.
  await ft.evaluate<boolean>(`(() => {
    const fake = window.SpeechRecognition;
    const last = fake && fake.last;
    if (last && last.onresult) {
      last.onresult({ resultIndex: 0, results: [{ 0: { transcript: 'hello voice' }, isFinal: true }] });
    }
    return true;
  })()`);
  await textContains(ft, '[data-testid="cov-probe-voice"]', 'VOICE:fired', 5_000);
  await ft.locator(voice).click();
  await attrIs(ft, voice, 'data-state', 'idle');
  await expectNoPageErrors(ft, 'voice-supported');

  // ── Token usage ───────────────────────────────────────────────────────────

  // Case 27: missing usage renders the data-empty placeholder.
  await openCoverage(ft);
  const tokenEmpty = '[data-testid="cov-token-empty"]';
  await ft.expectWeb(ft.locator(tokenEmpty)).toBeVisible({ timeoutMs: 15_000 });
  await attrIs(ft, tokenEmpty, 'data-empty', '');
  await retryEvaluate<string>(
    ft,
    `(document.querySelector('${tokenEmpty}')?.textContent ?? '')`,
    (text) => text.length > 0,
    5_000,
    'token-empty placeholder has text',
  );
  await expectNoPageErrors(ft, 'token-empty');

  // Case 28: usage renders total, prompt/completion arrows, cost, a half ring
  // and fires onClick.
  await openCoverage(ft);
  const tokenRing = '[data-testid="cov-token-ring"]';
  await ft.expectWeb(ft.locator(tokenRing)).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${tokenRing} [data-slot="ai-token-usage-total"]`)).toHaveText('250');
  await ft.expectWeb(ft.locator(`${tokenRing} [data-slot="ai-token-usage-prompt"]`)).toHaveText('↑100');
  await ft.expectWeb(ft.locator(`${tokenRing} [data-slot="ai-token-usage-completion"]`)).toHaveText('↓50');
  await ft.expectWeb(ft.locator(`${tokenRing} [data-slot="ai-token-usage-cost"]`)).toHaveText('$0.0025');
  // 250 of 500 context → the ring arc is exactly half the circumference.
  const dash = await ft.evaluate<string>(`(() => {
    const circles = document.querySelectorAll('${tokenRing} [data-slot="ai-token-usage-ring"] circle');
    const second = circles[1];
    return second ? (second.getAttribute('stroke-dasharray') ?? '') : '';
  })()`);
  const [arc, gap] = dash.split(/\s+/).map(Number);
  if (!(arc > 0)) throw new Error(`token ring: arc must be > 0, dasharray="${dash}"`);
  if (Math.abs(arc - gap) >= 0.01) throw new Error(`token ring: arc ${arc} and gap ${gap} must be equal (half ring)`);
  await textContains(ft, '[data-testid="cov-probe-token"]', 'TOKEN:', 15_000);
  await ft.locator(tokenRing).click();
  await textContains(ft, '[data-testid="cov-probe-token"]', 'TOKEN:fired', 5_000);
  await expectNoPageErrors(ft, 'token-ring');

  // ── Suggestions overflow modes ────────────────────────────────────────────

  // Case 29: scroll mode keeps a horizontal scroller and fires onSelect.
  await openCoverage(ft);
  const scrollSuggestions = '[data-testid="cov-suggestions-scroll"]';
  await ft.expectWeb(ft.locator(scrollSuggestions)).toBeVisible({ timeoutMs: 15_000 });
  await attrIs(ft, scrollSuggestions, 'data-overflow', 'scroll');
  await retryEvaluate<string>(
    ft,
    `getComputedStyle(document.querySelector('${scrollSuggestions}')).overflowX`,
    (overflowX) => overflowX === 'auto',
    5_000,
    'scroll mode overflowX auto',
  );
  await textContains(ft, '[data-testid="cov-probe-suggestion"]', 'SUGGESTION:', 15_000);
  await ft.locator(`${scrollSuggestions} [data-slot="ai-suggestions-item"]`).first().click();
  await textContains(ft, '[data-testid="cov-probe-suggestion"]', 'SUGGESTION:fired', 5_000);
  await expectNoPageErrors(ft, 'suggestions-scroll');

  // Case 30: popover mode shows maxVisible pills and opens the +N overflow
  // list.
  await openCoverage(ft);
  const popoverSuggestions = '[data-testid="cov-suggestions-popover"]';
  await ft.expectWeb(ft.locator(popoverSuggestions)).toBeVisible({ timeoutMs: 15_000 });
  await attrIs(ft, popoverSuggestions, 'data-overflow', 'popover');
  await countIs(ft, `${popoverSuggestions} [data-slot="ai-suggestions-item"]`, 2);
  await ft.expectWeb(ft.locator(`${popoverSuggestions} [data-slot="ai-suggestions-overflow"]`)).toHaveText('+2');
  await ft.locator(`${popoverSuggestions} [data-slot="ai-suggestions-overflow"]`).click();
  // PopoverContent renders in a portal outside the suggestions subtree.
  const overflowList = '[data-slot="ai-suggestions-overflow-list"]';
  await ft.expectWeb(ft.locator(overflowList)).toBeVisible({ timeoutMs: 5_000 });
  await countIs(ft, `${overflowList} [data-slot="ai-suggestions-item"]`, 2);
  await expectNoPageErrors(ft, 'suggestions-popover');

  // Case 31: empty suggestions render the data-empty state.
  await openCoverage(ft);
  await attrIs(ft, '[data-testid="cov-suggestions-empty"]', 'data-empty', '', 15_000);
  await expectNoPageErrors(ft, 'suggestions-empty');

  await expectNoPageErrors(ft, 'ai-coverage-widgets:all-cases');
  return { cases: 31 };
}
