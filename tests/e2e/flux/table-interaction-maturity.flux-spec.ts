import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. Live probe 2026-11-28:
 * width-fixed-resize has selfCid=8 but every site is a compound descendant
 * selector (tbody tr nth-child / thead data-slot checkbox / attr reads /
 * toHaveCount) — bare-cid conversion would drop the table-scoping constraint
 * and is a strength downgrade (Wave 6 rule); the bounce unmount-poll sites
 * are evaluate probe faces. Phase 3 terminal adjudication.
 */

/**
 * FM-0 table interaction maturity probes (plan 642, host fixture:
 * apps/playground/src/pages/table-column-width-demo.tsx, table 3
 * `width-fixed-resize` = fixed-left column + rowSelection + stripe + resize).
 *
 * Real-browser discrimination — jsdom cannot execute CSS table layout, and the
 * two reported defects (column-width drag fighting content pressure, fixed
 * cells hiding row-state backgrounds) only exist in a real layout engine.
 *
 * RED on the pre-fix implementation:
 * - handle is 4px (`w-1`), flush inside the column edge, no z-index, no drag
 *   state;
 * - auto table layout lets content minimum width beat the dragged width, so a
 *   shrink drag does not track the pointer mid-drag nor hold after pointerup;
 * - fixed cells paint the static opaque `--table-fixed-bg` and never pick up
 *   row hover/selected/striped states (no overlay at all).
 *
 * Migrated from tests/e2e/table-interaction-maturity.spec.ts (E3 Wave 7,
 * engine swap).
 * - locator.evaluate computed-style reads became ft.evaluate whole-page reads
 *   (TODO(migrate-debt): evaluate fallback — per-element computed style has
 *   no driver primitive).
 * - expect.poll on boundingBox width became explicit inline poll loops with
 *   the last actual width in the failure message (strength upgrade).
 * - th.scrollIntoViewIfNeeded became an ft.evaluate scrollIntoView probe.
 * Strength upgrade: kernel expectNoPageErrors per case group.
 */

const TH_SELECTOR = '[data-testid="width-fixed-resize"] thead th[data-column-width-key^="description"]';
const HANDLE_SELECTOR = `${TH_SELECTOR} [data-slot="table-column-resize-handle"]`;

async function openFixture(ft: FtGlobal): Promise<void> {
  // goto to the same hash url is a no-op — bounce through '/#/' so the page remounts.
  // The stability gate alone can return BEFORE React processes the hashchange,
  // in which case the immediate second goto collapses both transitions into one
  // render of the SAME route (no remount, stale state) — poll until the fixture
  // actually unmounted before navigating back.
  if (await ft.evaluate(`(() => document.querySelector('[data-testid="width-fixed-resize"]') !== null)()`)) {
    await ft.goto('/#/');
    for (let i = 0; i < 40; i++) {
      const gone = await ft.evaluate(`(() => document.querySelector('[data-testid="width-fixed-resize"]') === null)()`);
      if (gone) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const stillThere = await ft.evaluate(`(() => document.querySelector('[data-testid="width-fixed-resize"]') !== null)()`);
    if (stillThere) throw new Error('fm0: fixture did not unmount after bounce to /#/');
  }
  await ft.goto('/#/table-column-width');
  await ft
    .expectWeb(ft.getByRole('heading', { name: /Table 列宽策略宿主 fixture/, level: 1 }))
    .toBeVisible({ timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

async function pollWidthAtMost(ft: FtGlobal, selector: string, max: number, label: string): Promise<number> {
  let last = 0;
  for (let i = 0; i < 50; i++) {
    last = Number(
      await ft.evaluate(`(() => {
        const el = document.querySelector('${selector}');
        return el ? el.getBoundingClientRect().width : 0;
      })()`),
    );
    if (last > 0 && last <= max) return last;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`table-interaction-maturity: ${label} width never reached <= ${max}, last=${last}`);
}

async function pollAttr(ft: FtGlobal, selector: string, attr: string, expectPresent: boolean, label: string): Promise<void> {
  let last: string | null = null;
  for (let i = 0; i < 50; i++) {
    last = await ft.evaluate(
      `(() => { const el = document.querySelector('${selector}'); return el ? el.getAttribute('${attr}') : null; })()`,
    );
    if (expectPresent ? last !== null : last === null) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`table-interaction-maturity: ${label} ${attr} ${expectPresent ? 'never appeared' : 'never cleared'} (last=${JSON.stringify(last)})`);
}

async function computedStyleOf(ft: FtGlobal, selector: string, prop: string): Promise<string> {
  return String(
    await ft.evaluate(`(() => {
      const el = document.querySelector('${selector}');
      return el ? getComputedStyle(el).${prop} : '';
    })()`),
  );
}

export default async function tableInteractionMaturity(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ---- FM-0 column resize (3 cases) ----
  await openFixture(ft);

  // Case 1: handle is a 7px overhanging target stacked above sticky cells
  {
    await ft.expectWeb(ft.locator(HANDLE_SELECTOR)).toBeVisible({ timeoutMs: 10_000 });
    const handleBox = await ft.locator(HANDLE_SELECTOR).boundingBox();
    const thBox = await ft.locator(TH_SELECTOR).boundingBox();
    if (!handleBox || !thBox) throw new Error('fm0-resize: handle/th bounding boxes missing');
    // AMIS colDragLine parity: 7px wide, 4px of it overhanging the column edge.
    if (handleBox.width < 7) throw new Error(`fm0-resize: handle width ${handleBox.width} < 7`);
    if (!(handleBox.x + handleBox.width > thBox.x + thBox.width)) {
      throw new Error(`fm0-resize: handle does not overhang the column edge (handle right ${handleBox.x + handleBox.width}, th right ${thBox.x + thBox.width})`);
    }
    // Must stack above the neighbouring sticky cells (old: `auto`).
    const zIndex = await computedStyleOf(ft, HANDLE_SELECTOR, 'zIndex');
    if (Number(zIndex) < 10) throw new Error(`fm0-resize: handle zIndex=${zIndex}, expected >= 10`);
  }

  // Case 2: drag-shrinking a long-content column tracks the pointer and holds
  {
    await ft.expectWeb(ft.locator(TH_SELECTOR)).toBeVisible({ timeoutMs: 10_000 });
    // The long-content column inflates the table past the container, so the
    // handle may sit in the clipped overflow region until scrolled into view.
    await ft.evaluate(`(() => {
      const el = document.querySelector('${TH_SELECTOR}');
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
    })()`);
    await new Promise((resolve) => setTimeout(resolve, 300));

    const startWidth = await ft.locator(TH_SELECTOR).boundingBox().then((box) => box?.width ?? 0);
    if (startWidth <= 200) throw new Error(`fm0-drag: start width ${startWidth} not > 200`);

    const handleBox = (await ft.locator(HANDLE_SELECTOR).boundingBox())!;
    // Aim at the handle's inner edge (it overhangs 4px past the column, and the
    // clipped outer part must not be load-bearing for hit-testing).
    const grabX = handleBox.x + 1;
    const grabY = handleBox.y + handleBox.height / 2;
    await ft.mouse.move(grabX, grabY);
    await ft.mouse.down();

    const target = startWidth - 80;
    for (let step = 1; step <= 8; step += 1) {
      const x = grabX - (80 * step) / 8;
      // steps: 2 in the old drag — emulate with two CDP moves per step.
      const prevX = grabX - (80 * (step - 1)) / 8;
      await ft.mouse.move((prevX + x) / 2, grabY);
      await ft.mouse.move(x, grabY);
    }

    // Mid-drag the rendered width must already follow the pointer (rAF-coalesced
    // updates — poll instead of a single read to avoid frame-alignment races).
    await pollWidthAtMost(ft, TH_SELECTOR, startWidth - 60, 'mid-drag');

    await ft.mouse.up();

    const finalWidth = await pollWidthAtMost(ft, TH_SELECTOR, startWidth - 70, 'after pointerup');
    if (Math.abs(finalWidth - target) > 2) {
      throw new Error(`fm0-drag: final width ${finalWidth} differs from target ${target} by > 2`);
    }
    await expectNoPageErrors(ft, 'fm0-drag');
  }

  // Case 3: table enters the deterministic fixed layout after a committed resize
  {
    // Fresh remount: the old spec ran this case on a fresh page, and case 2's
    // committed resize must not leak hasCommittedResize into the untouched
    // zero-regression face.
    await openFixture(ft);
    // A table whose user never resized stays auto layout (zero-regression face).
    const initialLayout = await ft.locator('[data-testid="width-fixed-resize"] table[data-slot="table"]').attr('data-layout-fixed');
    if (initialLayout !== null) throw new Error(`fm0-layout: untouched table already has data-layout-fixed=${initialLayout}`);

    await ft.evaluate(`(() => {
      const el = document.querySelector('${TH_SELECTOR}');
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
    })()`);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const handleBox = (await ft.locator(HANDLE_SELECTOR).boundingBox())!;
    const grabY = handleBox.y + handleBox.height / 2;
    await ft.mouse.move(handleBox.x + 1, grabY);
    await ft.mouse.down();
    // steps: 4 — emulate with intermediate CDP moves.
    const fromX = handleBox.x + 1;
    const toX = handleBox.x + 41;
    for (const frac of [0.25, 0.5, 0.75, 1]) {
      await ft.mouse.move(fromX + (toX - fromX) * frac, grabY);
    }
    // Session marker while the drag is live.
    await pollAttr(ft, '[data-testid="width-fixed-resize"] table[data-slot="table"]', 'data-col-resizing', true, 'live drag');
    await ft.mouse.up();

    await pollAttr(ft, '[data-testid="width-fixed-resize"] table[data-slot="table"]', 'data-col-resizing', false, 'drag end');
    await pollAttr(ft, '[data-testid="width-fixed-resize"] table[data-slot="table"]', 'data-layout-fixed', true, 'committed resize');
    // Every colgroup col is pinned once the deterministic layout is active.
    const colWidths = (await ft.evaluate(`(() => {
      const table = document.querySelector('[data-testid="width-fixed-resize"] table[data-slot="table"]');
      return JSON.stringify(Array.from(table.querySelectorAll('colgroup col')).map((col) => col.style.width));
    })()`)) as unknown as string[];
    const widths = typeof colWidths === 'string' ? (JSON.parse(colWidths) as string[]) : colWidths;
    for (const width of widths) {
      if (width === '') throw new Error('fm0-layout: unpinned colgroup col found (empty width)');
    }
    await expectNoPageErrors(ft, 'fm0-layout');
  }

  // ---- FM-0 fixed-cell row state (2 cases) ----
  await openFixture(ft);

  // Case 4: fixed cells show row state overlays while the base stays opaque
  {
    await ft.expectWeb(ft.locator('[data-testid="width-fixed-resize"] tbody tr')).toHaveCount(4);

    const backgroundImageOf = (selector: string) => computedStyleOf(ft, selector, 'backgroundImage');
    const backgroundColorOf = (selector: string) => computedStyleOf(ft, selector, 'backgroundColor');

    // Stripe layout is parity-based — detect striped rows at runtime and pick a
    // plain (non-striped, unselected) row as the no-overlay baseline.
    const stripedIndex: number[] = [];
    for (let index = 0; index < 4; index += 1) {
      const striped = await ft.evaluate(
        `(() => {
          const row = document.querySelectorAll('[data-testid="width-fixed-resize"] tbody tr')[${index}];
          return row ? String(row.hasAttribute('data-striped')) : 'false';
        })()`,
      );
      if (striped === 'true') stripedIndex.push(index);
    }
    if (stripedIndex.length === 0) throw new Error('fm0-rowstate: no striped rows found');
    const plainIndex = [0, 1, 2, 3].find((index) => !stripedIndex.includes(index))!;

    const fixedCellSelector = (index: number) =>
      `[data-testid="width-fixed-resize"] tbody tr:nth-child(${index + 1}) td[data-fixed="left"]`;

    // Baseline (pre-fix regression guard): a plain row's sticky cell paints the
    // static opaque background and carries no state overlay.
    const plainOverlay = await backgroundImageOf(fixedCellSelector(plainIndex));
    if (plainOverlay.includes('linear-gradient')) {
      throw new Error(`fm0-rowstate: plain row fixed cell has an overlay: ${plainOverlay}`);
    }

    // Select a striped row AND a plain row — their fixed cells must show the
    // SAME selected overlay (closure audit R1 Major-1 discriminator).
    const stripedRow = stripedIndex[0];
    await ft.locator(`[data-testid="width-fixed-resize"] tbody tr:nth-child(${stripedRow + 1}) [data-slot="checkbox"]`).click();
    await ft.locator(`[data-testid="width-fixed-resize"] tbody tr:nth-child(${plainIndex + 1}) [data-slot="checkbox"]`).click();
    await ft.expectWeb(ft.locator(`[data-testid="width-fixed-resize"] tbody tr:nth-child(${stripedRow + 1})`)).toHaveAttribute('data-state', 'selected');
    await ft.expectWeb(ft.locator(`[data-testid="width-fixed-resize"] tbody tr:nth-child(${plainIndex + 1})`)).toHaveAttribute('data-state', 'selected');
    const selectedStripedOverlay = await backgroundImageOf(fixedCellSelector(stripedRow));
    const selectedPlainOverlay = await backgroundImageOf(fixedCellSelector(plainIndex));
    if (!selectedStripedOverlay.includes('linear-gradient')) {
      throw new Error(`fm0-rowstate: selected striped fixed cell lacks overlay: ${selectedStripedOverlay}`);
    }
    if (selectedStripedOverlay !== selectedPlainOverlay) {
      throw new Error(`fm0-rowstate: selected overlays differ (striped=${selectedStripedOverlay} plain=${selectedPlainOverlay})`);
    }
    if (selectedPlainOverlay === plainOverlay) {
      throw new Error('fm0-rowstate: selected overlay equals the baseline (no overlay applied)');
    }
    // The opaque base must survive (semi-transparent state tokens must never
    // land on background-color of a sticky cell — see-through defect).
    const selectedColor = await backgroundColorOf(fixedCellSelector(stripedRow));
    if (selectedColor === 'rgba(0, 0, 0, 0)') {
      throw new Error('fm0-rowstate: selected sticky cell background is transparent (see-through defect)');
    }

    // Hover an unselected plain row — its fixed cell lights up with the hover
    // overlay.
    const hoverRow = [0, 1, 2, 3].find(
      (index) => !stripedIndex.includes(index) && index !== plainIndex,
    )!;
    await ft.locator(`[data-testid="width-fixed-resize"] tbody tr:nth-child(${hoverRow + 1}) td`).nth(2).hover();
    const hoverOverlay = await backgroundImageOf(fixedCellSelector(hoverRow));
    if (!hoverOverlay.includes('linear-gradient')) {
      throw new Error(`fm0-rowstate: hovered fixed cell lacks overlay: ${hoverOverlay}`);
    }
    if (hoverOverlay === plainOverlay) {
      throw new Error('fm0-rowstate: hover overlay equals the baseline');
    }

    // An UNSELECTED striped row carries its striped overlay without any
    // interaction (stripedRow is selected above — use another striped row).
    const idleStripedRow = stripedIndex.find((index) => index !== stripedRow)!;
    const stripedOverlay = await backgroundImageOf(fixedCellSelector(idleStripedRow));
    if (!stripedOverlay.includes('linear-gradient')) {
      throw new Error(`fm0-rowstate: idle striped fixed cell lacks overlay: ${stripedOverlay}`);
    }
    await expectNoPageErrors(ft, 'fm0-rowstate');
  }

  // Case 5: header select-all checkbox reports and shows its checked state
  {
    const headerCheckboxSel = '[data-testid="width-fixed-resize"] thead [data-slot="table-select-column"] [data-slot="checkbox"]';
    await ft.expectWeb(ft.locator(headerCheckboxSel)).toBeVisible({ timeoutMs: 10_000 });

    await ft.locator(headerCheckboxSel).click();
    // Base UI checkbox contract: aria-checked plus the data-checked marker
    // (this repo's checkbox does not use the shadcn data-state convention).
    await ft.expectWeb(ft.locator(headerCheckboxSel)).toHaveAttribute('aria-checked', 'true');
    await ft.expectWeb(ft.locator(headerCheckboxSel)).toHaveAttribute('data-checked');

    // The checked affordance must actually paint inside the sticky header cell.
    // TODO(migrate-debt): driver gap — Locator visibility gates on
    // `instanceof HTMLElement`, so toBeVisible/isVisible are always false for
    // SVG elements; the paint check goes through an explicit computed-style +
    // bounding-rect read instead.
    {
      let last = '';
      let painted = false;
      for (let i = 0; i < 30; i++) {
        last = String(
          await ft.evaluate(`(() => {
            const cb = document.querySelector('[data-testid="width-fixed-resize"] thead [data-slot="table-select-column"] [data-slot="checkbox"]');
            if (!cb) return 'no-checkbox';
            const svg = cb.querySelector('svg');
            if (!svg) return 'no-svg';
            const st = svg.ownerDocument.defaultView.getComputedStyle(svg);
            const rect = svg.getBoundingClientRect();
            return JSON.stringify({ display: st.display, visibility: st.visibility, w: rect.width, h: rect.height });
          })()`),
        );
        const parsed = JSON.parse(last) as { display: string; visibility: string; w: number; h: number };
        if (parsed.display !== 'none' && parsed.visibility !== 'hidden' && parsed.w > 0 && parsed.h > 0) {
          painted = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      if (!painted) throw new Error(`fm0-selectall: check-indicator svg never painted (last=${last})`);
    }
    await pollAttr(ft, '[data-testid="width-fixed-resize"] tbody tr:nth-child(1)', 'data-state', true, 'row 0 select-all');
    const row0State = await ft.locator('[data-testid="width-fixed-resize"] tbody tr:nth-child(1)').attr('data-state');
    if (row0State !== 'selected') throw new Error(`fm0-selectall: row 0 data-state=${row0State}`);
    await pollAttr(ft, '[data-testid="width-fixed-resize"] tbody tr:nth-child(4)', 'data-state', true, 'row 3 select-all');
    const row3State = await ft.locator('[data-testid="width-fixed-resize"] tbody tr:nth-child(4)').attr('data-state');
    if (row3State !== 'selected') throw new Error(`fm0-selectall: row 3 data-state=${row3State}`);
    await expectNoPageErrors(ft, 'fm0-selectall');
  }

  await expectNoPageErrors(ft, 'table-interaction-maturity');

  return { cases: 5 };
}
