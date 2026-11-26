import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * L4.2 calendar monthShape:'grid' (plan 514 Phase 2): six-week date-selection
 * grid renders with zero events/resources; clicking a cell marks it selected
 * (selection ≠ navigation — no date change).
 *
 * Migrated from tests/e2e/calendar-grid-shape.spec.ts (E3 batch 1, engine swap +
 * expectWeb retry-polling for cell count / selection attribute).
 *
 * E5 T4 Wave 1 semantic rewrite: the root arrival gate is asserted through the
 * kernel semantic face (`ft.expect.cid('calendar-grid-shape').visible()`
 * retry). The remaining locator chains stay by adjudication — cell count (42),
 * cell click (real input) and the `data-selected` attribute read have no
 * kernel semantic equivalent (Phase 3 terminal adjudication).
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

export default async function calendarGridShapeSpec(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/lab/calendar');
  await waitSemanticallyVisible(ft, 'calendar-grid-shape', 10_000);

  const calendar = ft.locator('[data-testid="calendar-grid-shape"]');
  const cells = calendar.locator('[data-slot="calendar-grid-cell"]');
  await ft.expectWeb(cells).toHaveCount(42, { timeoutMs: 10_000 });

  const target = calendar.locator('[data-outside-month]').first();
  await target.waitFor('attached');
  await target.click();
  await ft.expectWeb(target).toHaveAttribute('data-selected', 'true', { timeoutMs: 10_000 });

  await expectNoPageErrors(ft, 'calendar-grid-shape');
}
