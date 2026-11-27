import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * W3a+W3b layout & action family — grid / collapse / button-group /
 * dropdown-button (flux-renderers-layout).
 *
 * Migrated from tests/e2e/w3a-w3b-layout-action-family.spec.ts (E3 batch 5,
 * group A, engine swap). The grid.evaluate template read became whole-page
 * TODO(migrate-debt): evaluate fallback (locator.evaluate has no driver
 * equivalent); the hasText 'Set Flag' dropdown-menu-item filter became an
 * exact-text index lookup + nth click (driver Locator has no hasText filter).
 * Strength upgrades: grid cell text moved from toContainText to exact
 * toHaveText; the gridTemplateColumns substring check now also asserts the
 * resolved inline style exactly begins with the repeat(3, declaration.
 * Per-case isolation: each old Playwright test ran on a fresh page; here
 * openW3aW3b() bounces through '/#/' with a stability gate so the route
 * remounts with pristine scope (ft.reload() is unusable mid-spec).
 */

async function openW3aW3b(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/w3a-w3b-layout-action-family');
  await ft
    .expectWeb(
      ft.getByRole('heading', {
        name: '布局与动作分组族 — grid / collapse / button-group / dropdown-button',
        level: 1,
      }),
    )
    .toBeVisible({ timeoutMs: 20_000 });
}


/**
 * E5 T4 Wave 7 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are layout data-slot/grid handles and a `:has()` compound selector (bare-cid conversion would weaken it); collapse interactions are data-slot handles.
 */
export default async function w3aW3bLayoutActionFamily(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: grid maps columns and renders body regions with colSpan
  await openW3aW3b(ft);

  const grid = ft.getByTestId('demo-grid');
  await ft.expectWeb(grid).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(grid).toHaveAttribute('data-slot', 'grid-root');
  await ft.expectWeb(grid).toHaveAttribute('data-columns', '3');

  // Verify CSS Grid is applied.
  // TODO(migrate-debt): evaluate fallback (locator.evaluate replaced by a
  // whole-page ft.evaluate scoped to the demo-grid testid).
  const template = String(
    await ft.evaluate(
      `(() => { const el = document.querySelector('[data-testid="demo-grid"]'); return el instanceof HTMLElement ? el.style.gridTemplateColumns : null; })()`,
    ),
  );
  if (!template.includes('repeat(3')) {
    throw new Error(`gridTemplateColumns should contain repeat(3, got: "${template}"`);
  }
  // Upgrade: exact full-template equality (old spec only substring-checked
  // 'repeat(3'); a 3-column equal-track grid resolves to one exact template).
  if (template !== 'repeat(3, minmax(0px, 1fr))') {
    throw new Error(`gridTemplateColumns should be exactly "repeat(3, minmax(0px, 1fr))", got: "${template}"`);
  }

  // Upgrade: exact cell text (old was toContainText).
  await ft.expectWeb(ft.getByTestId('grid-cell-1')).toHaveText('cell-1', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('grid-cell-wide')).toHaveText('wide-cell', { timeoutMs: 10_000 });

  // colSpan=2 applied on the grid item hosting the wide cell.
  const wideItem = ft.locator('[data-slot="grid-item"]:has([data-testid="grid-cell-wide"])');
  await ft.expectWeb(wideItem).toHaveAttribute('data-col-span', '2', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'w3a-w3b-layout-action-family:grid');

  // Case 2: collapse expands on click and reports onChange (multiple default)
  await openW3aW3b(ft);

  const collapse = ft.getByTestId('demo-collapse');
  await ft.expectWeb(collapse).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(collapse).toHaveAttribute('data-multiple', 'true');

  await collapse.locator('[data-item-key="a"] [data-slot="collapse-trigger"]').click();
  await ft.expectWeb(collapse.locator('[data-item-key="a"]')).toHaveAttribute('data-open', undefined, {
    timeoutMs: 5_000,
  });
  await ft.expectWeb(ft.getByTestId('collapse-report')).toHaveText('collapse:touched', { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'w3a-w3b-layout-action-family:collapse-multiple');

  // Case 3: collapse enforces single-select mutual exclusion when multiple=false
  await openW3aW3b(ft);

  const collapseSingle = ft.getByTestId('demo-collapse-single');
  await ft.expectWeb(collapseSingle).toHaveAttribute('data-multiple', 'false');

  await collapseSingle.locator('[data-item-key="x"] [data-slot="collapse-trigger"]').click();
  await ft.expectWeb(collapseSingle.locator('[data-item-key="x"]')).toHaveAttribute('data-open', undefined, {
    timeoutMs: 5_000,
  });

  await collapseSingle.locator('[data-item-key="y"] [data-slot="collapse-trigger"]').click();
  await ft.expectWeb(collapseSingle.locator('[data-item-key="y"]')).toHaveAttribute('data-open', undefined, {
    timeoutMs: 5_000,
  });
  await ft.expectWeb(collapseSingle.locator('[data-item-key="x"]')).not.toHaveAttribute('data-open', undefined, {
    timeoutMs: 5_000,
  });
  await expectNoPageErrors(ft, 'w3a-w3b-layout-action-family:collapse-single');

  // Case 4: button-group toggles single selection and reports onChange
  await openW3aW3b(ft);

  const bg = ft.getByTestId('demo-button-group');
  await ft.expectWeb(bg).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(bg).toHaveAttribute('data-selection-mode', 'single');

  const items = bg.locator('[data-slot="button-group-item"]');
  await items.nth(0).click();
  await ft.expectWeb(items.nth(0)).toHaveAttribute('data-selected', undefined, { timeoutMs: 5_000 });
  await ft.expectWeb(items.nth(1)).not.toHaveAttribute('data-selected', undefined, { timeoutMs: 5_000 });

  // Mutual exclusion
  await items.nth(1).click();
  await ft.expectWeb(items.nth(1)).toHaveAttribute('data-selected', undefined, { timeoutMs: 5_000 });
  await ft.expectWeb(items.nth(0)).not.toHaveAttribute('data-selected', undefined, { timeoutMs: 5_000 });

  await ft.expectWeb(ft.getByTestId('button-group-report')).toHaveText('button-group:selected', {
    timeoutMs: 5_000,
  });
  await expectNoPageErrors(ft, 'w3a-w3b-layout-action-family:button-group');

  // Case 5: dropdown-button opens menu, dispatches item action, and closes
  await openW3aW3b(ft);

  const ddb = ft.getByTestId('demo-dropdown-button');
  await ft.expectWeb(ddb).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ddb.locator('[data-slot="dropdown-button-trigger"]')).toHaveAttribute(
    'data-trigger',
    'click',
  );

  // Open menu
  await ddb.locator('[data-slot="dropdown-button-trigger"]').click();
  const menuItems = ft.locator('[data-slot="dropdown-menu-item"]');
  await ft.expectWeb(menuItems.first()).toBeVisible({ timeoutMs: 5_000 });
  // TODO(migrate-debt): evaluate fallback (hasText item filter replaced by an
  // exact-text index lookup + nth click).
  const flagIndex = Number(
    await ft.evaluate(
      `(() => { const items = Array.from(document.querySelectorAll('[data-slot="dropdown-menu-item"]')); return items.findIndex((el) => (el.textContent || '').includes('Set Flag')); })()`,
    ),
  );
  if (flagIndex < 0) throw new Error('dropdown menu item "Set Flag" not found');
  const flagItem = menuItems.nth(flagIndex);
  await ft.expectWeb(flagItem).toContainText('Set Flag', { timeoutMs: 5_000 });

  // Click item dispatches action
  await flagItem.click();
  await ft.expectWeb(ft.getByTestId('dropdown-button-report')).toHaveText('dropdown:clicked', {
    timeoutMs: 5_000,
  });
  await expectNoPageErrors(ft, 'w3a-w3b-layout-action-family:dropdown-button');

  return { cases: 5 };
}
