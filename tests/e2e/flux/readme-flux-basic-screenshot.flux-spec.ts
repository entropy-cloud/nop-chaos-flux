import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * README screenshot asset helper (manual asset generation, NOT part of the
 * supported CI gate baseline).
 *
 * Migrated from tests/e2e/readme-flux-basic-screenshot.spec.ts (E3 Wave 12
 * misc family). The old spec is `test.describe.skip` — three capture cases
 * whose only side effect is writing PNGs into docs/images via Node fs, which
 * the in-browser flux runner cannot do (no fs surface; ft.screenshot goes to
 * the kernel S2 pipeline, not the repo tree). Parity adjudication
 * (code-editor.flux-spec precedent): the fs asset write stays unported (E4
 * owns the final Playwright deletion; asset regeneration remains a manual
 * Playwright-side task until then).
 *
 * Ported instead: each skipped case's underlying VISIBILITY GATE becomes a
 * runnable assertion (Flux Basic button / Username label / react-flow node
 * count 6) — so the pages the README documents keep an automated render gate.
 * Old case count 3 (0 runnable) → flux side 3 runnable gates, cases:
 * 3.
 *
 * Upgrade points: kernel white-box expectNoPageErrors per gate (old skipped
 * body had no error tracking); networkidle catch → stability wait.
 *
 * E5 T4 Wave 2 semantic rewrite: no gates converted. None of the three
 * arrival gates targets a `[data-testid]` root (button text-predicate
 * locator, aria-label/name locator, `.react-flow__node` count + first-node
 * visible); the count assertion has no kernel semantic equivalent and the
 * remaining locators are structural DOM — all residual by adjudication
 * (registered irreplaceable categories, Phase 3 terminal adjudication).
 */

export default async function readmeFluxBasicScreenshot(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1600, 900);

  // ── Case 1 gate: playground home renders the Flux Basic entry button ──
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('button', { predicate: (el) => (el.textContent ?? '').includes('Flux Basic') }).first()).toBeVisible({ timeoutMs: 20_000 });
  await expectNoPageErrors(ft, 'readme-flux-basic-screenshot:home-flux-basic-button');

  // ── Case 2 gate: flux-basic page renders the Username labelled field ──
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/flux-basic');
  await ft.expectWeb(ft.locator('[aria-label="Username"], [name="username"]').first()).toBeVisible({ timeoutMs: 20_000 });
  await expectNoPageErrors(ft, 'readme-flux-basic-screenshot:flux-basic-username');

  // ── Case 3 gate: flow-designer page renders exactly 6 react-flow nodes ──
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 20_000 });
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 20_000 });
  await expectNoPageErrors(ft, 'readme-flux-basic-screenshot:flow-designer-nodes');

  return { cases: 3 };
}
