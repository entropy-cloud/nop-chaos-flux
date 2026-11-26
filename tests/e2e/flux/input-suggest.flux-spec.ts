import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E3 input autocomplete (data-source async suggestions).
 *
 * Migrated from tests/e2e/input-suggest.spec.ts (E3 Wave 7, engine swap).
 *
 * Origin cases (all three kept):
 * - typing shows the suggestion popover and selecting writes back the value.
 * - suggestTemplate region renders custom item content.
 * - keyboard Escape closes the popover without changing the value.
 *
 * Adaptations:
 * - page.getByLabel('Fruit (async suggest)') → the input-text renderer puts
 *   the label string on aria-label, so the inputs are addressed as
 *   `input[aria-label="…"]` attribute selectors.
 * - Per-case isolation: old spec ran a fresh page per test; openPage() bounces
 *   through '/#/' with a stability gate so the route remounts.
 *
 * Upgrades (strength above the old spec):
 * - the suggestion popover is asserted ABSENT before typing — the
 *   absent→present transition is the causal face of the suggest gate.
 * - the first-item data-value is asserted non-empty AND the write-back is
 *   pinned to that exact value on both the input and the live-values panel.
 * - kernel white-box expectNoPageErrors per case.
 *
 * E5 T4 Wave 3 semantic rewrite adjudication: zero converted sites in this
 * spec — a correct semantic-zero outcome. The page arrival gate anchors on a
 * heading role selector (no kernel cid anchor); the inputs are addressed by
 * `input[aria-label]` attribute selectors and the popover/items by data-slot
 * internals — none have a bare kernel-resolvable testid root. The remaining
 * checks are toHaveValue/hidden-visibility assertions, a data-value
 * attribute read, and a live-panel text read (`input-suggest-fruit`), plus
 * real-input click/fill/press chains. Phase 3 terminal adjudication.
 */

async function openPage(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await ft.goto('/#/input-suggest');
  await ft.expectWeb(
    ft.getByRole('heading', { name: 'Input Autocomplete — Data-Source Async Suggestions', level: 1 }),
  ).toBeVisible({ timeoutMs: 15_000 });
}

export default async function inputSuggest(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  const list = ft.locator('[data-slot="input-suggest-list"]');

  // ── Case 1: typing shows the suggestion popover, selecting writes back ──
  await openPage(ft);
  const input = ft.locator('input[aria-label="Fruit (async suggest)"]');
  await ft.expectWeb(input).toBeVisible({ timeoutMs: 10_000 });

  // UPGRADE: popover starts closed — closed→open is the causal face
  await ft.expectWeb(list).toBeHidden({ timeoutMs: 3_000 });

  await input.click();
  await input.fill('ap');

  await ft.expectWeb(list).toBeVisible({ timeoutMs: 10_000 });

  const firstItem = ft.locator('[data-slot="input-suggest-item"]').first();
  await ft.expectWeb(firstItem).toBeVisible();
  const expectedValue = await firstItem.attr('data-value');
  if (!expectedValue) throw new Error(`input-suggest: first item must carry data-value, got "${expectedValue}"`);

  await firstItem.click();

  await ft.expectWeb(input).toHaveValue(expectedValue);

  const liveValue = await ft.getByTestId('input-suggest-fruit').text();
  if (!liveValue.includes(expectedValue)) {
    throw new Error(`input-suggest: live values panel must contain "${expectedValue}", got "${liveValue}"`);
  }

  await ft.expectWeb(list).toBeHidden({ timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'input-suggest:select-write-back');

  // ── Case 2: suggestTemplate region renders custom item content ──
  await openPage(ft);
  const tplInput = ft.locator('input[aria-label="Fruit (suggestTemplate region)"]');
  await ft.expectWeb(tplInput).toBeVisible({ timeoutMs: 10_000 });

  await tplInput.click();
  await tplInput.fill('che');

  await ft.expectWeb(list).toBeVisible({ timeoutMs: 10_000 });

  const tplItem = ft.locator('[data-slot="input-suggest-item"]').first();
  const text = await tplItem.text();
  if (!text.includes('value:')) {
    throw new Error(`input-suggest: suggestTemplate item must render "value: …", got "${text}"`);
  }

  await expectNoPageErrors(ft, 'input-suggest:template-region');

  // ── Case 3: Escape closes the popover without changing the value ──
  await openPage(ft);
  const escInput = ft.locator('input[aria-label="Fruit (async suggest)"]');
  await escInput.click();
  await escInput.fill('ap');

  await ft.expectWeb(list).toBeVisible({ timeoutMs: 10_000 });

  await escInput.press('Escape');

  await ft.expectWeb(list).toBeHidden({ timeoutMs: 5_000 });
  await ft.expectWeb(escInput).toHaveValue('ap');

  await expectNoPageErrors(ft, 'input-suggest:escape-close');

  return { cases: 3 };
}
