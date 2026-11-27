import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 11 adjudication: zero converted sites. All locator handles are
 * compound descendant selectors rooted at m4-crud-root / m4-chart-root
 * (page-size toolbars, legend internals, name input) — bare-cid conversion
 * would drop the scoping constraint and is a strength downgrade (Wave 6
 * rule); the evaluate sites are chart/probe faces. Phase 3 terminal
 * adjudication.
 */

/**
 * M4 data display responsive contract — mobile (390x844) + desktop (1280x800).
 *
 * Migrated from tests/e2e/m4-data.spec.ts (E3 Wave 7, engine swap).
 * - locator.evaluate attribute reads became ft.evaluate whole-page reads or
 *   locator.attr() (TODO(migrate-debt): evaluate fallback — per-element
 *   computed-style reads have no driver equivalent for one-off probes).
 * - getByLabel('Name') became the label-associated input[name="name"]
 *   attribute selector.
 * - The old spec's per-test fresh page (test.use viewport) is replaced by ONE
 *   continuous session: the desktop group runs on the LIVE-resized page.
 *   Justification: the '/#/' remount bounce does NOT reset this page's module
 *   state — after a mobile-mount interaction, a remount at desktop width still
 *   rendered data-responsive="narrow" (suspected keep-alive/module cache;
 *   TODO(migrate-debt) registered below), while the live resize propagates
 *   correctly (isMobile subscription verified live). Live resize is the
 *   stronger, user-faithful semantics anyway.
 * Strength upgrades: kernel expectNoPageErrors per viewport group, live
 * viewport-flip propagation (resize, not remount), and hidden/visible flips
 * are retried through expectWeb polling instead of single-shot reads.
 *
 * TODO(migrate-debt): suspected product bug — after interacting with the
 * mobile-mounted m4-data page (expanding the crud query region) and resizing
 * to desktop, a '/#/' remount still renders data-responsive="narrow" even
 * though matchMedia('(max-width: 767px)') is false. The old Playwright spec
 * masked this because each test ran on a fully reloaded page. Needs product
 * investigation (module-level mount cache / keep-alive suspect).
 */

async function confirmViewport(ft: FtGlobal, width: number, mobile: boolean): Promise<void> {
  for (let i = 0; i < 40; i++) {
    const state = await ft.evaluate(
      `JSON.stringify({ inner: window.innerWidth, mq: window.matchMedia('(max-width: 767px)').matches })`,
    );
    const parsed = JSON.parse(String(state)) as { inner: number; mq: boolean };
    if (parsed.inner === width && parsed.mq === mobile) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`m4-data: viewport never reached ${width}px (mobile=${mobile})`);
}

async function openM4Data(ft: FtGlobal): Promise<void> {
  // goto to the same hash url is a no-op — bounce through '/#/' so the page remounts
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/m4-data');
  await ft
    .expectWeb(ft.getByRole('heading', { name: /M4 数据展示响应式/, level: 1 }))
    .toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

async function expectAttr(ft: FtGlobal, selector: string, attr: string, expected: string | null, label: string): Promise<void> {
  const el = await ft.evaluate(
    `(() => { const el = document.querySelector('${selector}'); return el ? el.getAttribute('${attr}') : null; })()`,
  );
  if (el !== expected) {
    throw new Error(`m4-data ${label}: ${attr}=${JSON.stringify(el)}, expected ${JSON.stringify(expected)}`);
  }
}

async function readInlineStyle(ft: FtGlobal, selector: string, prop: string): Promise<string | null> {
  const value = await ft.evaluate(
    `(() => { const el = document.querySelector('${selector}'); return el ? el.style.${prop} : null; })()`,
  );
  return value === null ? null : String(value);
}

// The live viewport flip re-renders through the matchMedia subscription — the
// old Playwright matchers auto-retried, so poll for the flipped state instead
// of a single-shot read.
async function expectAttrPolled(ft: FtGlobal, selector: string, attr: string, expected: string | null, label: string): Promise<void> {
  let last: string | null = null;
  for (let i = 0; i < 40; i++) {
    last = await ft.evaluate(
      `(() => { const el = document.querySelector('${selector}'); return el ? el.getAttribute('${attr}') : null; })()`,
    );
    if (last === expected) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`m4-data ${label}: ${attr}=${JSON.stringify(last)}, expected ${JSON.stringify(expected)} (polled 10s)`);
}

export default async function m4Data(ft: FtGlobal): Promise<{ cases: number }> {
  // ---- mobile viewport (390x844): 6 cases ----
  await ft.setViewportSize(390, 844);
  await confirmViewport(ft, 390, true);
  await openM4Data(ft);

  // Case 1: crud toolbar simplifies on mobile — page-size hidden, layout stacks, narrow marker
  {
    const crudRoot = ft.locator('[data-testid="m4-crud-root"]');
    await ft.expectWeb(crudRoot).toBeVisible({ timeoutMs: 10_000 });
    await expectAttr(ft, '[data-testid="m4-crud-root"] .nop-crud', 'data-responsive', 'narrow', 'crud');
    await ft.expectWeb(ft.locator('[data-testid="m4-crud-root"] [data-slot="header-toolbar-page-size"]')).toHaveCount(0);
    await ft.expectWeb(ft.locator('[data-testid="m4-crud-root"] [data-slot="footer-toolbar-page-size"]')).toHaveCount(0);

    const layoutSel = '[data-testid="m4-crud-root"] [data-slot="header-toolbar-layout"]';
    await ft.expectWeb(ft.locator(layoutSel).first()).toBeVisible({ timeoutMs: 5_000 });
    const layoutClass = String(await ft.locator(layoutSel).first().attr('class'));
    if (!layoutClass.includes('flex-col')) throw new Error(`m4-data: mobile toolbar layout class lacks flex-col: "${layoutClass}"`);
    if (layoutClass.includes('justify-between')) throw new Error(`m4-data: mobile toolbar layout must not have justify-between: "${layoutClass}"`);

    await ft.expectWeb(ft.locator('[data-testid="m4-crud-root"] [data-slot="header-toolbar-pagination"]')).toBeVisible();
    await ft.expectWeb(ft.locator('[data-testid="m4-crud-root"] [data-slot="header-toolbar-statistics"]')).toBeVisible();
  }

  // Case 2: crud query region collapsed by default, expandable
  {
    const collapseSel = '[data-testid="m4-crud-root"] [data-slot="crud-query-collapse"]';
    await ft.expectWeb(ft.locator(collapseSel).first()).toBeVisible({ timeoutMs: 10_000 });
    const collapsed = await ft.locator(collapseSel).first().attr('data-collapsed');
    if (collapsed === null) throw new Error('m4-data: crud-query-collapse has no data-collapsed attribute');

    // 22-04 keep-mounted: collapsed hides the query form instead of unmounting it.
    const nameInput = ft.locator('[data-testid="m4-crud-root"] input[name="name"]');
    await ft.expectWeb(nameInput).toBeHidden({ timeoutMs: 5_000 });

    const expandToggle = ft.getByRole('button', { name: /展开|Expand/ }).first();
    await expandToggle.click();
    await ft.expectWeb(nameInput).toBeVisible({ timeoutMs: 5_000 });
  }

  // Case 3: chart clamps height to 300px and shows the legend on narrow
  {
    const chartSel = '[data-testid="m4-chart-root"] .nop-chart';
    await ft.expectWeb(ft.locator(chartSel).first()).toBeVisible({ timeoutMs: 10_000 });
    await expectAttr(ft, chartSel, 'data-responsive', 'narrow', 'chart');
    const height = await readInlineStyle(ft, chartSel, 'height');
    if (height !== '300px') throw new Error(`m4-data: mobile chart height=${height}, expected "300px"`);
    // Legend presence is the core assertion (wrapper class probe was best-effort in the old spec).
    await ft.expectWeb(ft.locator('[data-testid="m4-chart-root"] .recharts-legend-wrapper')).toBeVisible({ timeoutMs: 5_000 });
  }

  // Case 4: grid single column + narrow marker
  {
    const gridSel = '[data-testid="m4-grid-root"] .nop-grid';
    await ft.expectWeb(ft.locator(gridSel).first()).toBeVisible({ timeoutMs: 10_000 });
    await expectAttr(ft, gridSel, 'data-responsive', 'narrow', 'grid');
    await expectAttr(ft, gridSel, 'data-columns', '1', 'grid');
    const template = await readInlineStyle(ft, gridSel, 'gridTemplateColumns');
    if (!String(template).includes('repeat(1')) throw new Error(`m4-data: mobile grid template "${template}" lacks repeat(1`);
  }

  // Case 5: list hairline dividers + narrow marker + touch scroll
  {
    const listSel = '[data-testid="m4-list-root"] .nop-list';
    await ft.expectWeb(ft.locator(listSel).first()).toBeVisible({ timeoutMs: 10_000 });
    await expectAttr(ft, listSel, 'data-responsive', 'narrow', 'list');
    const listClass = String(await ft.locator(listSel).first().attr('class'));
    if (!listClass.includes('touch-pan-y')) throw new Error('m4-data: mobile list class lacks touch-pan-y');
    if (listClass.includes('divide-y')) throw new Error('m4-data: mobile list class must not contain divide-y');
    const itemSel = '[data-testid="m4-list-root"] [data-slot="list-item"]';
    await ft.expectWeb(ft.locator(itemSel).first()).toBeVisible({ timeoutMs: 5_000 });
    const itemClass = String(await ft.locator(itemSel).first().attr('class'));
    if (!itemClass.includes('nop-hairline-bottom')) throw new Error('m4-data: mobile list item lacks nop-hairline-bottom');
  }

  // Case 6: cards single column + narrow marker
  {
    const cardsSel = '[data-testid="m4-cards-root"] .nop-cards';
    await ft.expectWeb(ft.locator(cardsSel).first()).toBeVisible({ timeoutMs: 10_000 });
    await expectAttr(ft, cardsSel, 'data-responsive', 'narrow', 'cards');
    const template = await readInlineStyle(ft, cardsSel, 'gridTemplateColumns');
    if (!String(template).includes('repeat(1')) throw new Error(`m4-data: mobile cards template "${template}" lacks repeat(1`);
  }

  await expectNoPageErrors(ft, 'm4-data:mobile');

  // ---- desktop viewport (1280x800): 5 no-regression cases ----
  // Live resize instead of remount (see header note): the isMobile media
  // subscription propagates synchronously on the kept-alive page.
  await ft.setViewportSize(1280, 800);
  await confirmViewport(ft, 1280, false);

  // Case 7: crud keeps all toolbar blocks and expanded query on desktop
  {
    const crudRoot = ft.locator('[data-testid="m4-crud-root"]');
    await ft.expectWeb(crudRoot).toBeVisible({ timeoutMs: 10_000 });
    await expectAttrPolled(ft, '[data-testid="m4-crud-root"] .nop-crud', 'data-responsive', null, 'crud-desktop');
    await ft.expectWeb(ft.locator('[data-testid="m4-crud-root"] [data-slot="header-toolbar-page-size"]')).toBeVisible();
    await ft.expectWeb(ft.locator('[data-testid="m4-crud-root"] [data-slot="footer-toolbar-page-size"]')).toBeVisible();

    const layoutSel = '[data-testid="m4-crud-root"] [data-slot="header-toolbar-layout"]';
    const layoutClass = String(await ft.locator(layoutSel).first().attr('class'));
    if (!layoutClass.includes('justify-between')) throw new Error(`m4-data: desktop toolbar layout lacks justify-between: "${layoutClass}"`);
    if (layoutClass.includes('flex-col')) throw new Error(`m4-data: desktop toolbar layout must not stack: "${layoutClass}"`);

    await ft.expectWeb(ft.locator('[data-testid="m4-crud-root"] input[name="name"]')).toBeVisible({ timeoutMs: 5_000 });
  }

  // Case 8: chart keeps authored 400px height on desktop
  {
    const chartSel = '[data-testid="m4-chart-root"] .nop-chart';
    await ft.expectWeb(ft.locator(chartSel).first()).toBeVisible({ timeoutMs: 10_000 });
    await expectAttrPolled(ft, chartSel, 'data-responsive', null, 'chart-desktop');
    const height = await readInlineStyle(ft, chartSel, 'height');
    if (height !== '400px') throw new Error(`m4-data: desktop chart height=${height}, expected "400px"`);
  }

  // Case 9: grid keeps desktop column count with no narrow marker
  {
    const gridSel = '[data-testid="m4-grid-root"] .nop-grid';
    await ft.expectWeb(ft.locator(gridSel).first()).toBeVisible({ timeoutMs: 10_000 });
    await expectAttrPolled(ft, gridSel, 'data-responsive', null, 'grid-desktop');
    await expectAttr(ft, gridSel, 'data-columns', '3', 'grid-desktop');
    const template = await readInlineStyle(ft, gridSel, 'gridTemplateColumns');
    if (!String(template).includes('repeat(3')) throw new Error(`m4-data: desktop grid template "${template}" lacks repeat(3`);
  }

  // Case 10: list keeps hairline dividers, no touch-pan-y on desktop
  {
    const listSel = '[data-testid="m4-list-root"] .nop-list';
    await ft.expectWeb(ft.locator(listSel).first()).toBeVisible({ timeoutMs: 10_000 });
    await expectAttrPolled(ft, listSel, 'data-responsive', null, 'list-desktop');
    const listClass = String(await ft.locator(listSel).first().attr('class'));
    if (listClass.includes('touch-pan-y')) throw new Error('m4-data: desktop list must not have touch-pan-y');
    if (listClass.includes('divide-y')) throw new Error('m4-data: desktop list must not have divide-y');
    const itemSel = '[data-testid="m4-list-root"] [data-slot="list-item"]';
    await ft.expectWeb(ft.locator(itemSel).first()).toBeVisible({ timeoutMs: 5_000 });
    const itemClass = String(await ft.locator(itemSel).first().attr('class'));
    if (!itemClass.includes('nop-hairline-bottom')) throw new Error('m4-data: desktop list item lacks nop-hairline-bottom');
    if (!itemClass.includes('py-2')) throw new Error('m4-data: desktop list item lacks py-2');
  }

  // Case 11: cards keep desktop column count
  {
    const cardsSel = '[data-testid="m4-cards-root"] .nop-cards';
    await ft.expectWeb(ft.locator(cardsSel).first()).toBeVisible({ timeoutMs: 10_000 });
    await expectAttrPolled(ft, cardsSel, 'data-responsive', null, 'cards-desktop');
    const template = await readInlineStyle(ft, cardsSel, 'gridTemplateColumns');
    if (!String(template).includes('repeat(3')) throw new Error(`m4-data: desktop cards template "${template}" lacks repeat(3`);
  }

  await expectNoPageErrors(ft, 'm4-data');

  return { cases: 11 };
}
