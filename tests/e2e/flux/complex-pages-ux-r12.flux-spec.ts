import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * ux-r12 Phase 2 复杂页面程序化断言（cp1-cp9，源自 26 页 sweep + 复审）。
 * 全部 DOM/boundingBox 判据；截图仅旁证。
 *
 * Migrated from tests/e2e/complex-pages-ux-r12.spec.ts (E3 Wave 9, engine
 * swap to the flux-test driver).
 *
 * Origin cases (all nine kept):
 * - cp1: linear content panes fill the flex row across 6 linear pages.
 * - cp2: debugger launcher does not overlap showcase sidebar items.
 * - cp3: antdpro pie legend names the channels, not the series.
 * - cp4: order-time column does not collide with the actions column.
 * - cp5: result icon badge is a compact circle; title renders beside it.
 * - cp6: cal-booking month grid renders full weeks for September 2026.
 * - cp7: notion-database page-size select has options; wide table scrolls.
 * - cp8: linear-issues topbar unclipped, dark table header, bulk bar gated.
 * - cp9: horizontal tab lists never scroll vertically (3 pages).
 *
 * Adaptations:
 * - page.goto + waitForTimeout(5000) → '/#/' bounce + stability gate + settle
 *   sleep (reload disabled in the flux runner; cp1/cp9's about:blank bounce is
 *   covered by the same '/#/' remount bounce).
 * - viewport 1440x900 → 1280x800 (flux runner desktop baseline; cp1's
 *   elementFromPoint probe clamps via Math.min so it degrades gracefully).
 * - page.evaluate → whole-page ft.evaluate string probes (single-expression
 *   IIFEs; no driver evaluate-with-fn-arg — TODO(migrate-debt)).
 * - raw expect(...) → if/throw with the same message content.
 *
 * Upgrades (strength above the old spec):
 * - cp1: the elementFromPoint hit must be a DOM descendant of the flex-1
 *   content pane, not merely "not the min-h-screen shell" — this pins the hit
 *   landing inside the flexible pane rather than any non-shell element
 *   (e.g. a sibling fixed rail would have passed the old check).
 *
 * E5 T4 Wave 4 semantic rewrite adjudication: zero converted sites in this
 * spec. There are no element-arrival visible gates at all — every case is a
 * whole-page in-page evaluate probe reading geometry, computed styles, class
 * membership, or text content (elementFromPoint hit descent, adjacent-cell
 * collision boxes, overflow computed values), followed by if/throw guards.
 * The replica pages also ride the complex-pages wrapper DOM with no data-cid
 * ancestor chain (registered gap ③ class). The testid references inside the
 * probe strings are attribute reads over querySelector, not bare-testid
 * arrival gates. Phase 3 terminal adjudication.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openComplexPage(ft: FtGlobal, id: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(`/#/complex-pages/${id}`);
  await sleep(5_000);
}

interface FlexProbe {
  err?: string;
  rowW: number;
  fixedW: number;
  contentW: number;
  flexibleFound: boolean;
  ratio: number;
  hitIsShell: boolean;
  hitInFlexible: boolean;
}

export default async function complexPagesUxR12(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── cp1: linear content panes fill the flex row (6 pages) ──
  for (const id of ['linear-board', 'linear-inbox', 'linear-projects', 'linear-detail', 'linear-issues', 'linear-settings']) {
    await openComplexPage(ft, id);
    const probe = await ft.evaluate<FlexProbe>(`(function () {
      const row = Array.from(document.querySelectorAll('.nop-container')).find(function (el) {
        return /min-h-screen/.test(el.className || '');
      });
      if (!row) return { err: 'row missing' };
      const rowR = row.getBoundingClientRect();
      const rowW = rowR.width;
      const body = row.querySelector('[data-slot="container-body"]') || row;
      const kids = Array.from(body.children);
      const flexible = kids.find(function (el) { return /flex-1/.test(el.className || ''); });
      const fixedW = kids
        .filter(function (el) { return el !== flexible; })
        .reduce(function (sum, el) { return sum + el.getBoundingClientRect().width; }, 0);
      const contentW = flexible ? flexible.getBoundingClientRect().width : 0;
      const remaining = rowW - fixedW;
      const px = Math.min(1240, Math.round(((flexible ? flexible.getBoundingClientRect().right : 800)) - 60));
      const hit = document.elementFromPoint(px, 400);
      let hitInFlexible = false;
      if (hit && flexible) hitInFlexible = flexible.contains(hit) || hit === flexible;
      return {
        rowW: Math.round(rowW),
        fixedW: Math.round(fixedW),
        contentW: Math.round(contentW),
        flexibleFound: Boolean(flexible),
        ratio: remaining > 0 ? Number((contentW / remaining).toFixed(2)) : 0,
        hitIsShell: ((hit && hit.className) || '').toString().includes('min-h-screen'),
        hitInFlexible: hitInFlexible,
      };
    })()`);
    if (probe.err !== undefined) throw new Error(`${id}: row present — ${probe.err}`);
    if (!probe.flexibleFound) throw new Error(`${id}: a flex-1 content pane must be a direct flex child`);
    if (!(probe.ratio >= 0.9)) {
      throw new Error(`${id}: content width ${probe.contentW}px vs row remaining ${probe.rowW - probe.fixedW}px (ratio ${probe.ratio})`);
    }
    if (probe.hitIsShell) throw new Error(`${id}: elementFromPoint should hit pane content, not the shell`);
    // UPGRADE: the hit must land INSIDE the flex-1 pane, not just off the shell.
    if (!probe.hitInFlexible) throw new Error(`${id}: elementFromPoint must land inside the flex-1 content pane`);
    await expectNoPageErrors(ft, `complex-pages-ux-r12:cp1-${id}`);
  }

  // ── cp2: debugger launcher does not overlap showcase sidebar items ──
  await openComplexPage(ft, 'antdpro-list');
  const boxes = await ft.evaluate<{ launcher: { x: number; y: number; w: number; h: number } | null; overlaps: number }>(`(function () {
    const launcher = document.querySelector('.ndbg-launcher-icon, .ndbg-launcher-label');
    const nav = document.querySelector('[data-testid="complex-pages-nav"]');
    const navRect = nav ? nav.getBoundingClientRect() : null;
    const navButtons = Array.from(document.querySelectorAll('aside button, nav button')).filter(function (el) {
      return ((el.className || '') + '').includes('justify-start') || (el.textContent || '').includes('AntD Pro');
    });
    const lr = launcher ? launcher.getBoundingClientRect() : null;
    return {
      launcher: lr ? { x: lr.x, y: lr.y, w: lr.width, h: lr.height } : null,
      overlaps: navButtons.filter(function (el) {
        if (!lr || !navRect) return false;
        const r = el.getBoundingClientRect();
        const visibleTop = Math.max(r.y, navRect.top);
        const visibleBottom = Math.min(r.y + r.height, navRect.bottom);
        if (visibleBottom <= visibleTop) return false;
        return !(visibleBottom <= lr.y || lr.y + lr.height <= visibleTop);
      }).length,
    };
  })()`);
  if (!boxes.launcher) throw new Error('the debugger launcher must render');
  if (boxes.overlaps !== 0) throw new Error('no sidebar item shares a vertical band with the launcher');
  await expectNoPageErrors(ft, 'complex-pages-ux-r12:cp2');

  // ── cp3: antdpro pie legend names the channels, not the series ──
  await openComplexPage(ft, 'antdpro-dashboard');
  const legend = await ft.evaluate<{ err?: string; texts?: string[] }>(`(function () {
    const card = document.querySelector('[data-testid="antdpro-dashboard-channel-card"]');
    if (!card) return { err: 'pie card missing' };
    const texts = Array.from(card.querySelectorAll('svg text, span'))
      .map(function (t) { return (t.textContent || '').trim(); })
      .filter(Boolean);
    return { texts: texts };
  })()`);
  if (legend.err !== undefined) throw new Error(`cp3: ${legend.err}`);
  const joined = (legend.texts || []).join('|');
  for (const channel of ['官网', '小程序', '门店', 'App']) {
    if (!joined.includes(channel)) throw new Error(`pie legend texts: ${joined} — must contain ${channel}`);
  }
  if (/订单数.*订单数/.test(joined)) {
    throw new Error(`legend must not repeat the series name per slice: ${joined}`);
  }
  await expectNoPageErrors(ft, 'complex-pages-ux-r12:cp3');

  // ── cp4: order-time column does not collide with the actions column ──
  await openComplexPage(ft, 'antdpro-list');
  const collision = await ft.evaluate<number>(`(function () {
    const rows = Array.from(document.querySelectorAll('tr')).slice(0, 8);
    let hits = 0;
    for (const row of rows) {
      const cells = Array.from(row.querySelectorAll('td, th'));
      for (let i = 0; i < cells.length - 1; i += 1) {
        const a = cells[i].getBoundingClientRect();
        const b = cells[i + 1].getBoundingClientRect();
        if (a.width > 0 && b.width > 0 && a.right > b.left + 1) hits += 1;
      }
    }
    return hits;
  })()`);
  if (collision !== 0) throw new Error(`no adjacent-cell box collisions in the list table (got ${collision})`);
  await expectNoPageErrors(ft, 'complex-pages-ux-r12:cp4');

  // ── cp5: result icon badge compact circle, title beside the flow ──
  await openComplexPage(ft, 'antdpro-result');
  const resultState = await ft.evaluate<{ greens: Array<{ w: number; h: number }>; titleVisible: boolean }>(`(function () {
    const greens = Array.from(document.querySelectorAll('div'))
      .filter(function (el) { return getComputedStyle(el).backgroundColor === 'rgb(246, 255, 237)'; })
      .map(function (el) {
        const r = el.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height) };
      });
    const titleVisible = Array.from(document.querySelectorAll('[data-testid="antdpro-result-success-title"]')).some(function (el) {
      return (el.textContent || '').includes('订单提交成功') && el.getBoundingClientRect().height > 0;
    });
    return { greens: greens, titleVisible: titleVisible };
  })()`);
  if (!resultState.greens.every((g) => g.w <= 140)) {
    throw new Error(`green badge must be compact, got ${JSON.stringify(resultState.greens)}`);
  }
  if (resultState.greens.length < 1) throw new Error('icon badge present');
  if (!resultState.titleVisible) throw new Error('success title visible');
  await expectNoPageErrors(ft, 'complex-pages-ux-r12:cp5');

  // ── cp6: cal-booking month grid renders full weeks ──
  await openComplexPage(ft, 'cal-booking');
  const cal = await ft.evaluate<{ dayCells: number; septemberCells: number; skeletons: number; selectedDate: string }>(`(function () {
    const dayCells = document.querySelectorAll('[role="gridcell"][data-date], [data-slot="calendar-cell"][data-date]').length;
    const septemberCells = document.querySelectorAll('[data-date^="2026-09"]').length;
    const skeletons = document.querySelectorAll('.cal-skeleton').length;
    const selectedDate = Array.from(document.querySelectorAll('[data-testid="cal-booking-selected-date"]'))
      .map(function (el) { return (el.textContent || '').trim(); })
      .join('');
    return { dayCells: dayCells, septemberCells: septemberCells, skeletons: skeletons, selectedDate: selectedDate };
  })()`);
  if (!(cal.dayCells >= 28)) throw new Error(`month grid cells=${cal.dayCells} should render ≥28 day cells`);
  if (!(cal.septemberCells >= 28)) {
    throw new Error('displayed month must contain the selected date month (September)');
  }
  if (cal.skeletons !== 0) throw new Error('loading skeleton must hide after slots arrive');
  if (!cal.selectedDate.includes('9月3日')) {
    throw new Error(`selected date panel shows the anchored slot date, got "${cal.selectedDate}"`);
  }
  await expectNoPageErrors(ft, 'complex-pages-ux-r12:cp6');

  // ── cp7: notion-database page-size select + table scroll affordance ──
  await openComplexPage(ft, 'notion-database');
  const notion = await ft.evaluate<{ pageSizeSelects: number; emptySelects: number; scrollable: boolean }>(`(function () {
    const selects = Array.from(document.querySelectorAll('select')).map(function (el) {
      return { value: el.value, options: el.options.length };
    });
    const scrollWrap = Array.from(document.querySelectorAll('div')).find(function (el) {
      const cs = getComputedStyle(el);
      return cs.overflowX === 'auto' && el.querySelector('table') && el.scrollWidth >= el.clientWidth;
    });
    return {
      pageSizeSelects: selects.filter(function (s) { return s.options > 0; }).length,
      emptySelects: selects.filter(function (s) { return s.options === 0; }).length,
      scrollable: Boolean(scrollWrap),
    };
  })()`);
  if (notion.emptySelects !== 0) throw new Error('no empty option-less selects');
  if (!(notion.pageSizeSelects >= 1)) throw new Error('page-size select present with options');
  if (!notion.scrollable) throw new Error('wide table has a horizontal scroll affordance');
  await expectNoPageErrors(ft, 'complex-pages-ux-r12:cp7');

  // ── cp8: linear-issues topbar unclipped, dark header, bulk bar gated ──
  await openComplexPage(ft, 'linear-issues');
  const ln = await ft.evaluate<{ tabTop: number | null; rootTop: number | null; thBg: string | null; bulkHidden: boolean }>(`(function () {
    const tab = Array.from(document.querySelectorAll('[class*="ln-tab"]')).find(function (e) {
      return (e.textContent || '').includes('列表');
    });
    const tabR = tab ? tab.getBoundingClientRect() : null;
    const rootEl = document.querySelector('.ln-root');
    const rootR = rootEl ? rootEl.getBoundingClientRect() : null;
    const th = document.querySelector('thead th');
    const thBg = th ? getComputedStyle(th).backgroundColor : null;
    const bulk = document.querySelector('[data-testid="linear-issues-bulk-bar"]');
    const bulkR = bulk ? bulk.getBoundingClientRect() : null;
    return {
      tabTop: tabR ? Math.round(tabR.y) : null,
      rootTop: rootR ? Math.round(rootR.y) : null,
      thBg: thBg,
      bulkHidden: !bulk || (bulkR ? bulkR.height : 0) === 0,
    };
  })()`);
  if (ln.tabTop === null || ln.rootTop === null || ln.tabTop < ln.rootTop) {
    throw new Error('list tab must not be clipped above the replica top edge');
  }
  if (ln.thBg !== 'rgb(15, 16, 17)') {
    throw new Error(`table header bg ${ln.thBg} should be the dark panel color`);
  }
  if (!ln.bulkHidden) throw new Error('bulk bar hidden at zero selection');
  await expectNoPageErrors(ft, 'complex-pages-ux-r12:cp8');

  // ── cp9: horizontal tab lists never scroll vertically (3 pages) ──
  for (const id of ['dynamic-tabs', 'master-detail', 'notion-database']) {
    await openComplexPage(ft, id);
    const lists = await ft.evaluate<Array<{ overflowX: string; overflowY: string }>>(`(function () {
      return Array.from(document.querySelectorAll('[role="tablist"]')).map(function (el) {
        const cs = getComputedStyle(el);
        return { overflowX: cs.overflowX, overflowY: cs.overflowY };
      });
    })()`);
    if (!(lists.length > 0)) throw new Error(`${id}: tablist present`);
    for (const list of lists) {
      if (list.overflowY === 'auto' || list.overflowY === 'scroll') {
        throw new Error(`${id}: tablist overflow-y=${list.overflowY} materializes a vertical scrollbar`);
      }
      if (list.overflowX !== 'auto') throw new Error(`${id}: horizontal scroll contract intact (got ${list.overflowX})`);
    }
    await expectNoPageErrors(ft, `complex-pages-ux-r12:cp9-${id}`);
  }

  return { cases: 9 };
}
