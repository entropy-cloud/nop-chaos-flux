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

  // Cards-mode selection toggle writes through selectionStatePath ($selCards)
  // and the card label reflects the new selection.
  const cardsToggle = ft.getByTestId('cards-mode-toggle').first();
  await cardsToggle.click();
  await ft.expectWeb(ft.getByText('✓ Selected').first()).toBeVisible({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'lab-crud:cards-toggle');

  return { cases: 4 };
}
