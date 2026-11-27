import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * X2 schema-driven preventDefault / stopPropagation: native submit/link
 * blocking, and keydown prevention gating real keystroke insertion.
 *
 * Migrated from tests/e2e/event-prevention.spec.ts (E3 batch 5, engine swap +
 * kernel white-box expectNoPageErrors).
 * Keystrokes go through ft.keyboard.press per character (real CDP key bridge,
 * text carried on the single keyDown so preventDefault is honored) — NOT
 * ft.keyboard.type, whose synthetic fallback appends to value directly and
 * would bypass the very prevention under test.
 * Per-case isolation: each old Playwright test ran on a fresh page; here
 * openDemoPage() bounces through '/#/' with a stability gate so the route
 * remounts (ft.reload() is unusable mid-spec).
 * TODO(migrate-debt): input.focus() has no driver equivalent — focusing is
 * done via a real mouse click on the input.
 *
 * E5 T4 Wave 5 semantic rewrite: the case-3 input arrival gate
 * (`native-keydown-input`, bare testid root, 10s) travels the kernel semantic
 * face (`ft.expect.cid(...).visible()` retry). Adjudicated residuals
 * (migrate-debt-registered): the heading arrival gate is a role+name+level
 * locator (no bare testid); cases 1/2 clicks and the case-3/4 real-input
 * chains (click-to-focus, per-char CDP keystrokes, exact toHaveValue reads)
 * stay locator-based — they are the prevention behavior under test, not
 * arrival gates; the checkbox state probe stays an in-page evaluate probe
 * (third span[role=checkbox], no cid anchor).
 */

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

async function openDemoPage(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/event-prevention');
  await ft.expectWeb(ft.getByRole('heading', { name: 'X2 Schema-Driven preventDefault / stopPropagation', level: 1 })).toBeVisible({
    timeoutMs: 15_000,
  });
}

async function typeChars(ft: FtGlobal, text: string): Promise<void> {
  for (const ch of text) {
    await ft.keyboard.press(ch);
  }
}

export default async function eventPrevention(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: preventDefault on native form submit blocks submission (no navigation)
  await openDemoPage(ft);

  const initialUrl = await ft.evaluate('location.href');
  await ft.locator('[data-testid="native-submit-button"]').click();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 });
  // Strength upgrade: blind waitForTimeout(200) → stability gate; URL compared exactly.
  const urlAfterSubmit = await ft.evaluate('location.href');
  if (urlAfterSubmit !== initialUrl) {
    throw new Error(`submit should not navigate: ${initialUrl} -> ${urlAfterSubmit}`);
  }

  await expectNoPageErrors(ft, 'event-prevention:submit-blocked');

  // Case 2: preventDefault on native link blocks navigation
  await openDemoPage(ft);

  const urlBeforeLink = await ft.evaluate('location.href');
  await ft.locator('[data-testid="native-link"]').click();
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 });
  const urlAfterLink = await ft.evaluate('location.href');
  if (urlAfterLink !== urlBeforeLink) {
    throw new Error(`link should not navigate: ${urlBeforeLink} -> ${urlAfterLink}`);
  }

  await expectNoPageErrors(ft, 'event-prevention:link-blocked');

  // Case 3: preventDefault on keydown blocks all keystrokes from entering the input
  await openDemoPage(ft);

  const input = ft.locator('[data-testid="native-keydown-input"]');
  await waitSemanticallyVisible(ft, 'native-keydown-input', 10_000);
  await input.click();
  await typeChars(ft, 'a1b2');
  await ft.expectWeb(input).toHaveValue('', { timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'event-prevention:keydown-blocked');

  // Case 4: toggling keydown prevention off allows typing
  await openDemoPage(ft);

  // Base UI Checkbox renders a span[role="checkbox"] (button-like, tabindex=0)
  // plus an aria-hidden native input; Demo 3's toggle is the third span in
  // DOM order. Select explicitly and verify the aria flip on that same element.
  const toggleProbe = '(() => { const boxes = document.querySelectorAll(\'span[role="checkbox"]\'); const box = boxes[2]; if (!box) return "missing"; return box.getAttribute("aria-checked"); })()';
  const checkedState = await ft.evaluate(toggleProbe);
  if (checkedState !== 'true') {
    throw new Error(`keydown prevention toggle should start checked, got ${checkedState}`);
  }
  await ft.locator('span[role="checkbox"]').nth(2).click();
  const checkedAfterClick = await ft.evaluate(toggleProbe);
  if (checkedAfterClick !== 'false') {
    throw new Error(`keydown prevention toggle click did not flip state, aria-checked=${checkedAfterClick}`);
  }

  const input2 = ft.locator('[data-testid="native-keydown-input"]');
  await input2.click();
  await typeChars(ft, 'a1b2');
  // Exact full-value equality (old spec also expected exact 'a1b2').
  await ft.expectWeb(input2).toHaveValue('a1b2', { timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'event-prevention:keydown-allowed');

  return { cases: 4 };
}
