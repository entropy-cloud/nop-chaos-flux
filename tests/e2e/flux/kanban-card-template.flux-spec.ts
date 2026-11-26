import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * L4.8 kanban cardTemplate per-card params (plan 513 Phase 5): the card
 * template region renders with the bindings channel, so template expressions
 * resolve `$slot.card.*` / `$slot.index` per card.
 *
 * Migrated from tests/e2e/kanban-card-template.spec.ts (E3 batch 1, engine swap +
 * kernel expectWeb retry-polling in place of Playwright auto-waiting asserts).
 *
 * E5 T4 Wave 1 semantic rewrite: the board arrival gate travels the kernel
 * semantic face (`ft.expect.cid('kanban-card-template').visible()` retry).
 * The board locator stays for the cardTemplate text assertions — rendered
 * template text has no kernel semantic equivalent (Phase 3 terminal
 * adjudication).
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

export default async function kanbanCardTemplateSpec(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/lab/kanban');
  await waitSemanticallyVisible(ft, 'kanban-card-template', 10_000);
  const board = ft.locator('[data-testid="kanban-card-template"]');

  await ft.expectWeb(board).toContainText('FACE Alpha · idx 0', { timeoutMs: 10_000 });
  await ft.expectWeb(board).toContainText('FACE Beta · idx 1', { timeoutMs: 10_000 });

  await expectNoPageErrors(ft, 'kanban-card-template');
}
