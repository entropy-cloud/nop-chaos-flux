import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * AI P4 widgets — voice / token / suggestions.
 *
 * Migrated from tests/e2e/ai-p4-widgets.spec.ts (E3 batch 1, engine swap +
 * toHaveCount/containText assertions upgraded to retry-polling expectWeb and
 * kernel white-box error check in place of assertTrackedPageErrors).
 *
 * E5 T4 Wave 2 semantic rewrite: the four `[data-testid]` root arrival gates
 * (p4-voice ×2, p4-token, p4-suggestions) travel the kernel semantic face
 * (`ft.expect.cid(...).visible()` retry). Adjudicated residuals with no
 * kernel semantic equivalent (Phase 3 terminal adjudication): `data-slot`
 * child locators (ai-token-usage-total / ai-suggestions-item / ai-voice-input
 * internals), the toHaveCount(5)/(2) assertions, the toContainText('+3')
 * content check, the toHaveAttribute data-slot read, the SVG ring
 * waitFor('attached') attachment probe, and the real-input chain stays
 * locator-based.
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

async function openP4(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/ai-p4');
  await waitSemanticallyVisible(ft, 'p4-voice', 15_000);
}

export default async function aiP4Widgets(ft: FtGlobal): Promise<{ cases: number }> {
  // Case 1: ai-token-usage renders the token counts from metadata.usage
  await openP4(ft);
  const token = ft.locator('[data-testid="p4-token"]');
  await waitSemanticallyVisible(ft, 'p4-token', 5_000);
  // The mock message carries total_tokens=500.
  await ft.expectWeb(token.locator('[data-slot="ai-token-usage-total"]')).toContainText('500');
  // Driver gap: the ring is an <svg> (not HTMLElement) so expectWeb toBeVisible
  // always reports false — assert attachment instead (SVG has no display:none branch here).
  await token.locator('[data-slot="ai-token-usage-ring"]').waitFor('attached');
  await expectNoPageErrors(ft, 'ai-p4-token');

  // Case 2: ai-suggestions renders items in expand mode and a popover overflow trigger
  await openP4(ft);
  const expand = ft.locator('[data-testid="p4-suggestions"]');
  await waitSemanticallyVisible(ft, 'p4-suggestions', 5_000);
  await ft.expectWeb(expand.locator('[data-slot="ai-suggestions-item"]')).toHaveCount(5);

  const popover = ft.locator('[data-testid="p4-suggestions-popover"]');
  // maxVisible=2 → 2 inline pills + a +3 overflow trigger.
  await ft.expectWeb(popover.locator('[data-slot="ai-suggestions-item"]')).toHaveCount(2);
  await ft.expectWeb(popover.locator('[data-slot="ai-suggestions-overflow"]')).toContainText('+3');
  await expectNoPageErrors(ft, 'ai-p4-suggestions');

  // Case 3: ai-voice-input renders the marker button (unsupported browsers degrade gracefully)
  await openP4(ft);
  const voice = ft.locator('[data-testid="p4-voice"]');
  await waitSemanticallyVisible(ft, 'p4-voice', 5_000);
  // Headless chromium has no SpeechRecognition → the button degrades to disabled.
  // Assert the marker exists either way (state is browser-dependent).
  await ft.expectWeb(voice).toHaveAttribute('data-slot', 'ai-voice-input');
  await expectNoPageErrors(ft, 'ai-p4-voice');

  return { cases: 3 };
}
