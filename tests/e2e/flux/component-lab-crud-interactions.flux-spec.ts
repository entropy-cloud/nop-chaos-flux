import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Component lab CRUD page (#/lab/crud) interaction feedback:
 * - the page loads without tracked runtime errors;
 * - the Create toolbar button and the Inspect row action produce visible
 *   feedback (toast) instead of silently doing nothing;
 * - clicking them introduces no page errors.
 *
 * Guards the "buttons do nothing / errors go unnoticed" report.
 */
export default async function componentLabCrudInteractions(
  ft: FtGlobal,
): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  await ft.goto('/#/lab/crud');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'lab-crud:load');

  const create = ft.getByRole('button', { name: 'Create' }).first();
  await create.click();
  await ft.expectWeb(ft.getByText('Create clicked (demo)')).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'lab-crud:create');

  const inspect = ft.getByRole('button', { name: 'Inspect' }).first();
  await inspect.click();
  await ft.expectWeb(ft.getByText('Inspect clicked (demo)')).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'lab-crud:inspect');

  // Cards-mode selection toggles route through the crud owner capability
  // (component:toggleSelection) so the button label and the page-level
  // selection counter share one source of truth (P1-MA3.1b-R07 counter parity).
  const cardsToggle = ft.getByTestId('cards-mode-toggle');
  await cardsToggle.nth(0).click();
  await cardsToggle.nth(1).click();
  await ft.expectWeb(ft.getByText('✓ Selected').nth(1)).toBeVisible({ timeoutMs: 5_000 });
  await ft
    .expectWeb(ft.getByText('Selected: 2 / Total: 25'))
    .toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'lab-crud:cards-toggle');

  return { cases: 4 };
}
