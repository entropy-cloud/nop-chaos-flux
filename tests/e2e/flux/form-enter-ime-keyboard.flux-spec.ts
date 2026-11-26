import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * FM-8 J1 (plan 652; FM-1a watch-note candidate): the form's Enter-to-submit
 * path under a TRUSTED keyboard — plain Enter submits the form on the
 * `submitAction` prop and the committed username is echoed into the page.
 *
 * Migrated from tests/e2e/form-enter-ime-keyboard.spec.ts (E3 batch 5).
 * Strength upgrades: the old openStage used goto({waitUntil:'commit'}) plus an
 * implicit retry on the placeholder visibility; here openStage bounces through
 * '/#/' with a kernel stability gate and an explicit post-mount stability
 * wait, and the field value is asserted exactly ('apollo') via toHaveValue
 * before pressing Enter.
 *
 * NOT ported (old spec carried it as `test.fixme`, never executed on a clean
 * checkout): 'trusted IME Enter (keyCode 229 via CDP) does not submit the
 * form'. The driver's input relay exposes only key name + modifiers — no
 * windowsVirtualKeyCode override — so the keyCode-229 keyDown/keyUp pair is
 * not producible. The isComposing branch stays covered by the form-shell unit
 * tests (trusted isComposing is not producible in Chromium automation —
 * adjudicated fallback, plan 652 M3). `cases` counts the one active old test.
 */

const STAGE = 'submit-publishes-form-values-to-parent-scope-valuespath';

// E5 T4 Wave 1 adjudication: the stage arrival gate stays a DOM visibility
// expectation — the scenario-stage wrapper is page-level DOM without a
// `data-cid` anywhere in its ancestry, so `ft.expect.cid(...)` cannot resolve
// it (kernel `inspectByElement` guards on data-cid + runtime root; measured
// solo failure 2026-11-26). Registered as a semantic-zero residual for Phase 3
// terminal adjudication. The stage locator stays for the real-input fill/press
// chain and the echo text read (text and input-value assertions have no
// kernel semantic equivalent either).
async function openStage(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/lab/form');
  const stage = ft.locator(`[data-testid="scenario-stage-${STAGE}"]`);
  await ft.expectWeb(stage).toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

export default async function formEnterImeKeyboard(ft: FtGlobal): Promise<{ cases: number }> {
  // Case 1: plain trusted Enter in a text field submits the form
  await openStage(ft);

  const stage = ft.locator(`[data-testid="scenario-stage-${STAGE}"]`);
  const username = stage.locator('input[placeholder="Enter username"]');
  await ft.expectWeb(username).toBeVisible({ timeoutMs: 15_000 });

  await username.fill('apollo');
  await ft.expectWeb(username).toHaveValue('apollo');

  await username.press('Enter');

  // Echo sentence appears in the stage once the submit lifecycle commits.
  await ft.expectWeb(stage).toContainText('Echo: apollo (valuesPath)', { timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'form-enter-ime-keyboard:plain-enter-submits');

  return { cases: 1 };
}
