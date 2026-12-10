import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * M1 responsive — high-frequency control viewport adaptation.
 *
 * Migrated from tests/e2e/m1-responsive.spec.ts (E3 Wave 7, engine swap).
 * Viewport matrix mirrors the old describe blocks: mobile 390x844, desktop
 * 1280x800, plus the two resize-switch directions.
 *
 * Origin cases (all thirteen kept):
 * - mobile: select opens the bottom-sheet, dialog auto-fullscreen (computed
 *   size reads), drawer side overridden to bottom, table responsive-expand
 *   mode, tabs overflow-x-auto + swipe wrapper, tree-select mobile sheet.
 * - desktop: select keeps Combobox, dialog keeps schema size, drawer keeps
 *   schema side, table without responsive-expand, tabs without scroll/swipe
 *   injection.
 * - resize: mobile→desktop and desktop→mobile both flip the select branch.
 *
 * Adaptations:
 * - Per-case isolation: old spec ran a fresh page per test; openM1() bounces
 *   through '/#/' with a stability gate so the route remounts per case.
 * - dialogSurface.evaluate(getComputedStyle) → whole-page ft.evaluate probe
 *   (TODO(migrate-debt): driver has no locator.evaluate).
 * - expect(getAttribute()).resolves.toBe(...)/toBeNull → explicit attr()
 *   reads with if/throw pins.
 *
 * Upgrades (strength above the old spec):
 * - the desktop dialog case additionally pins that NO dialog surface carries
 *   the fullscreen marker while the dialog is open (old spec only checked the
 *   generic [data-mobile-fullscreen] selector count on the whole document).
 * - kernel white-box expectNoPageErrors per viewport branch.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openM1(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await ft.goto('/#/m1-responsive');
  await ft.expectWeb(
    ft.getByRole('heading', { name: /M1 高频交互控件响应式/, level: 1 }),
  ).toBeVisible({ timeoutMs: 15_000 });
}

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. the tree-select-mobile-sheet root is a conditional sheet mount (live probe 2026-11-27: timedOut closed state — hidden/visible gates on it would be ancestor-less either way); responsive checks are viewport-geometry reads. Phase 3 terminal adjudication.
 */

export default async function m1Responsive(ft: FtGlobal): Promise<{ cases: number }> {
  // ── mobile viewport branch (old describe: viewport 390x844) ──
  await ft.setViewportSize(390, 844);

  // Case 1: select opens bottom-sheet (data-side="bottom")
  await openM1(ft);
  const selectTrigger = ft.locator('[data-slot="select-mobile-trigger"]').first();
  await ft.expectWeb(selectTrigger).toBeVisible({ timeoutMs: 10_000 });
  await selectTrigger.click();
  await ft.expectWeb(
    ft.locator('[data-slot="sheet-content"][data-side="bottom"]'),
  ).toBeVisible({ timeoutMs: 5_000 });
  // Close the sheet before leaving (old spec ran a fresh page per test; on
  // the shared page an open overlay survives the route bounce and swallows
  // the next case's clicks).
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator('[data-slot="sheet-content"][data-side="bottom"]')).toBeHidden({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'm1-responsive:mobile-select-sheet');

  // Case 2: dialog auto-fullscreen (data-mobile-fullscreen marker)
  await openM1(ft);
  await ft.getByRole('button', { name: 'Open Dialog' }).click();
  const dialogSurface = ft.locator('[data-slot="dialog-surface"][data-mobile-fullscreen="true"]');
  await ft.expectWeb(dialogSurface).toBeVisible({ timeoutMs: 5_000 });
  const size = await ft.evaluate<{ width: string; height: string } | null>(
    `(function(){var el=document.querySelector('[data-slot="dialog-surface"][data-mobile-fullscreen="true"]');if(!el)return null;var c=getComputedStyle(el);return {width:c.width,height:c.height};})()`,
  );
  if (!size) throw new Error('m1-responsive: fullscreen dialog surface not found for size probe');
  if (!/^\d+px$/.test(size.width) || !/^\d+px$/.test(size.height)) {
    throw new Error(`m1-responsive: dialog size must be px-valued, got ${JSON.stringify(size)}`);
  }
  await ft.keyboard.press('Escape');
  await ft.expectWeb(dialogSurface).toBeHidden({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'm1-responsive:mobile-dialog-fullscreen');

  // Case 3: drawer overrides side to bottom (data-mobile-side-overridden)
  await openM1(ft);
  await ft.getByRole('button', { name: 'Open Drawer' }).click();
  await ft.expectWeb(
    ft.locator('[data-slot="drawer-surface"][data-mobile-side-overridden="true"]'),
  ).toBeVisible({ timeoutMs: 5_000 });
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator('[data-slot="drawer-surface"][data-mobile-side-overridden="true"]')).toBeHidden({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'm1-responsive:mobile-drawer-override');

  // Case 4: table activates responsive expand mode
  await openM1(ft);
  const table = ft.locator('.nop-table').first();
  await ft.expectWeb(table).toBeVisible({ timeoutMs: 10_000 });
  const expandAttr = await table.attr('data-responsive-expand');
  if (expandAttr !== 'true') {
    throw new Error(`m1-responsive: mobile table must set data-responsive-expand="true", got "${expandAttr}"`);
  }
  await expectNoPageErrors(ft, 'm1-responsive:mobile-table-expand');

  // Case 5: tabs list has overflow-x-auto and swipe wrapper
  await openM1(ft);
  const tabsList = ft.locator('[data-slot="tabs-list"]').first();
  await ft.expectWeb(tabsList).toBeVisible({ timeoutMs: 10_000 });
  const tabsClass = (await tabsList.attr('class')) ?? '';
  if (!tabsClass.includes('overflow-x-auto')) {
    throw new Error(`m1-responsive: mobile tabs list class must contain "overflow-x-auto", got "${tabsClass}"`);
  }
  await ft.expectWeb(ft.locator('[data-slot="tabs-panels-swipe"]').first()).toBeVisible();
  await expectNoPageErrors(ft, 'm1-responsive:mobile-tabs-swipe');

  // Case 6: tree-select mobile trigger renders and opens sheet
  await openM1(ft);
  const treeSelectTrigger = ft.locator('[data-slot="tree-select-mobile-trigger"]').first();
  await ft.expectWeb(treeSelectTrigger).toBeVisible({ timeoutMs: 10_000 });
  await treeSelectTrigger.click();
  await ft.expectWeb(ft.getByTestId('tree-select-mobile-sheet')).toBeVisible({ timeoutMs: 5_000 });
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.getByTestId('tree-select-mobile-sheet')).toBeHidden({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'm1-responsive:mobile-tree-select');

  // ── desktop viewport branch (old describe: viewport 1280x800) ──
  await ft.setViewportSize(1280, 800);

  // Case 7: select keeps Combobox (no mobile trigger)
  await openM1(ft);
  await ft.expectWeb(ft.locator('[data-slot="select-mobile-trigger"]')).toHaveCount(0);

  // Case 8: dialog keeps schema size (no mobile-fullscreen marker)
  await openM1(ft);
  await ft.getByRole('button', { name: 'Open Dialog' }).click();
  // UPGRADE: while the dialog is open, no surface may carry the marker
  await ft.expectWeb(ft.locator('[data-slot="dialog-surface"]')).not.toHaveCount(0);
  await ft.expectWeb(ft.locator('[data-slot="dialog-surface"][data-mobile-fullscreen="true"]')).toHaveCount(0);
  await expectNoPageErrors(ft, 'm1-responsive:desktop-dialog-size');

  // Case 9: drawer keeps schema side right (no override marker)
  await openM1(ft);
  await ft.getByRole('button', { name: 'Open Drawer' }).click();
  await ft.expectWeb(ft.locator('[data-mobile-side-overridden="true"]')).toHaveCount(0);
  await expectNoPageErrors(ft, 'm1-responsive:desktop-drawer-side');

  // Case 10: table does not activate responsive expand
  await openM1(ft);
  const desktopTable = ft.locator('.nop-table').first();
  await ft.expectWeb(desktopTable).toBeVisible({ timeoutMs: 10_000 });
  const desktopExpand = await desktopTable.attr('data-responsive-expand');
  if (desktopExpand !== null) {
    throw new Error(`m1-responsive: desktop table must not set data-responsive-expand, got "${desktopExpand}"`);
  }

  // Case 11: tabs do not get scroll/swipe injection
  await openM1(ft);
  await ft.expectWeb(ft.locator('[data-slot="tabs-panels-swipe"]')).toHaveCount(0);
  await expectNoPageErrors(ft, 'm1-responsive:desktop-branch');

  // ── viewport resize switch branch ──
  await ft.setViewportSize(1280, 800);

  // Case 12: resize from mobile to desktop flips select branch
  await openM1(ft);
  await ft.setViewportSize(390, 844);
  await ft.expectWeb(ft.locator('[data-slot="select-mobile-trigger"]').first()).toBeVisible({ timeoutMs: 10_000 });
  await ft.setViewportSize(1280, 800);
  await ft.expectWeb(ft.locator('[data-slot="select-mobile-trigger"]')).toHaveCount(0);

  // Case 13: resize from desktop to mobile flips select branch
  await openM1(ft);
  await ft.setViewportSize(1280, 800);
  await ft.expectWeb(ft.locator('[data-slot="select-mobile-trigger"]')).toHaveCount(0);
  await ft.setViewportSize(390, 844);
  await ft.expectWeb(ft.locator('[data-slot="select-mobile-trigger"]').first()).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'm1-responsive:resize-switch');
  await sleep(0);

  // restore the desktop baseline for any subsequent spec on the shared page
  await ft.setViewportSize(1280, 800);

  return { cases: 13 };
}
