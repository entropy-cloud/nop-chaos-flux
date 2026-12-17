import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}


/**
 * 网格任务跟踪复刻页初屏结构测试（plan 2026-08-30-0614-2 P6a）。
 *
 * Migrated from tests/e2e/airtable-replica-visual.spec.ts (E3 Wave 12
 * visual/replica family). All 6 old test() blocks ported 1:1 (assertion
 * strength kept). 覆盖 airtable-grid 单页：工具栏 + 视图栏 + 高密度网格主
 * 视图 + summary bar + 分组态样本 + 行高四档密度样本 + 浮层族（列头菜单 /
 * 隐藏字段抽屉 / 记录展开 modal）。pass/fail 全部程序化断言；截图仅人审
 * 佐证——kernel ft.screenshot（诊断产物）替代 Playwright 文件截图。
 *
 * Engine adaptations: locator.evaluate / evaluateAll → whole-page
 * ft.evaluate probes (TODO(migrate-debt): no locator.evaluate — computed
 * style / token reads run as document-scoped evaluate strings);
 * `:visible` counts → checkVisibility() evaluate probes; expect.poll →
 * explicit retry loops; hover → ft.mouse.move to element center; networkidle
 * + waitForTimeout(800) → stability wait + settle.
 *
 * Upgrade points: kernel white-box expectNoPageErrors per case; hover-reveal
 * probe keeps the before('0') / after('1') transition proof with an explicit
 * deadline loop.
  *
 * E5 T4 Wave 12 semantic rewrite: the airtable-hide-fields-trigger / rowheight-control / search-entry / filter-entry / grid-new-row / summary-rating arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid 15-156 (probes 2026-11-28)). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the colhead loop / cell-* / group-row .first() gates (repeated or dynamic testids — downgrade), the record-avatar / hide-fields popover contents / record-modal / drawer conditional-mount gates (probe at-rest not found — honest leave), and the ux-visual screenshot face stay locator- or probe-based.
*/

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openPage(ft: FtGlobal, pageId: string, label: string): Promise<void> {
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(`/#/complex-pages/${pageId}`);
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText(label, { timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await sleep(800);
}

/** Whole-page computed-style probe on a testid element (locator.evaluate stand-in). */
async function styleOf(ft: FtGlobal, testId: string, prop: string, nth = 0): Promise<string> {
  return ft.evaluate<string>(`(() => {
    const els = document.querySelectorAll('[data-testid=${JSON.stringify(testId)}]');
    const el = els[${nth}];
    if (!el) return '__missing__';
    return getComputedStyle(el).${prop};
  })()`);
}

/** reveal-group opacity probe: walk ancestors for `.at-row-tools` (old revealOpacity). */
async function revealOpacity(ft: FtGlobal, testId: string): Promise<string> {
  return ft.evaluate<string>(`(() => {
    const el = document.querySelector('[data-testid=${JSON.stringify(testId)}]');
    if (!el) return 'unknown';
    let cur = el;
    while (cur) {
      if (cur.classList && cur.classList.contains('at-row-tools')) return getComputedStyle(cur).opacity;
      cur = cur.parentElement;
    }
    return 'unknown';
  })()`);
}

async function retryRevealOpacity(ft: FtGlobal, testId: string, expected: string, timeoutMs: number, label: string): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  while (Date.now() < deadline) {
    last = await revealOpacity(ft, testId);
    if (last === expected) return;
    await sleep(100);
  }
  throw new Error(`retry timeout (${label}): reveal opacity last ${JSON.stringify(last)}`);
}

async function hoverTestId(ft: FtGlobal, testId: string): Promise<void> {
  const box = await ft.getByTestId(testId).first().boundingBox();
  if (!box) throw new Error(`airtable-visual: cannot hover ${testId} (no bounding box)`);
  await ft.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
}

/** Diagnostic evidence only (never an assertion). */
async function shoot(ft: FtGlobal, label: string): Promise<void> {
  await ft.screenshot({ tag: `airtable-replica-visual:${label}` }).catch(() => undefined);
}

export default async function airtableReplicaVisual(ft: FtGlobal): Promise<{ cases: number }> {
  // ══ Case 01: grid — toolbar + view bar + typed-cell grid from mock +
  // hover expand + tokens + density ══
  await openPage(ft, 'airtable-grid', '网格任务跟踪 · 电子表格网格');
  {
    const toolbar = ft.getByTestId('airtable-toolbar');
    await ft.expectWeb(toolbar).toBeVisible();
    await ft.expectWeb(ft.getByTestId('airtable-table-title')).toContainText('任务清单');

    const viewbar = ft.getByTestId('airtable-viewbar');
    await ft.expectWeb(viewbar).toBeVisible();
    await ft.expectWeb(ft.getByTestId('airtable-view-pill-grid')).toContainText('网格视图');
    await waitSemanticallyVisible(ft, 'airtable-hide-fields-trigger', 10000);
    await waitSemanticallyVisible(ft, 'airtable-rowheight-control', 10000);
    await ft.expectWeb(ft.getByTestId('airtable-rowheight-short')).toContainText('短');
    await ft.expectWeb(ft.getByTestId('airtable-rowheight-extra')).toContainText('超高');
    await waitSemanticallyVisible(ft, 'airtable-search-entry', 10000);
    await waitSemanticallyVisible(ft, 'airtable-filter-entry', 10000);

    const grid = ft.getByTestId('airtable-grid');
    await ft.expectWeb(grid).toBeVisible();
    const heads = [
      'autoNo', 'title', 'notes', 'category', 'tags', 'date', 'amount', 'score', 'progress', 'done',
      'attachments', 'owner', 'email', 'site', 'phone', 'duration', 'rating', 'barcode', 'createdAt', 'modifiedAt',
    ];
    for (const head of heads) {
      await ft.expectWeb(ft.getByTestId(`airtable-colhead-${head}`)).toBeVisible();
    }

    await ft.expectWeb(ft.getByTestId('airtable-rowno').first()).toHaveText('1');
    await ft.expectWeb(ft.getByTestId('airtable-cell-title').first()).toContainText('首页信息流卡片双列布局切换');
    {
      const titleCells = await ft.getByTestId('airtable-cell-title').count();
      if (titleCells !== 10) throw new Error(`airtable: first page should render 10 title cells, got ${titleCells}`);
    }

    await ft.expectWeb(ft.getByTestId('airtable-cell-category').first()).toBeVisible();
    {
      const chipBg = await styleOf(ft, 'airtable-cell-category', 'backgroundColor');
      if (chipBg === 'rgba(0, 0, 0, 0)') throw new Error('category chip bg must not be transparent');
    }
    await ft.expectWeb(ft.getByTestId('airtable-cell-tag').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('airtable-cell-date').first()).toContainText('2026年');
    await ft.expectWeb(ft.getByTestId('airtable-cell-amount').first()).toContainText('¥');
    await ft.expectWeb(ft.getByTestId('airtable-cell-progress').first()).toContainText('%');
    {
      const doneVisible = await ft.evaluate<number>(`Array.from(document.querySelectorAll('[data-testid="airtable-cell-done"]')).filter(function (el) { return el.checkVisibility && el.checkVisibility(); }).length`);
      if (doneVisible < 1) throw new Error('at least one visible done cell expected');
    }
    await ft.expectWeb(ft.getByTestId('airtable-cell-thumb').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('airtable-cell-avatar').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('airtable-cell-email').first()).toContainText('@');
    await ft.expectWeb(ft.getByTestId('airtable-cell-site').first()).toContainText('https://');
    await ft.expectWeb(ft.getByTestId('airtable-cell-duration').first()).toContainText(':');
    await ft.expectWeb(ft.getByTestId('airtable-cell-rating').first()).toContainText('★');
    await ft.expectWeb(ft.getByTestId('airtable-cell-barcode').first()).toContainText('AT-');
    {
      // 只读自动字段灰显（创建时间列）
      const color = await styleOf(ft, 'airtable-cell-created', 'color');
      if (color === 'rgb(51, 51, 51)') throw new Error('readonly created cell must not render the default #333 color');
    }

    {
      const shadow = await styleOf(ft, 'airtable-cell-title', 'boxShadow');
      if (!shadow.includes('inset')) throw new Error(`selected-cell sample must carry an inset box-shadow, got ${shadow}`);
    }

    // 行 hover 出展开入口（纯 CSS :hover → 计算透明度轮询断言）
    {
      const before = await revealOpacity(ft, 'airtable-row-expand');
      if (before !== '0') throw new Error(`row expand tools should start hidden (opacity 0), got ${before}`);
      await hoverTestId(ft, 'airtable-cell-title');
      await retryRevealOpacity(ft, 'airtable-row-expand', '1', 2000, 'row expand reveal on hover');
    }

    await waitSemanticallyVisible(ft, 'airtable-grid-new-row', 10000);
    const summary = ft.getByTestId('airtable-summary');
    await ft.expectWeb(summary).toBeVisible();
    await ft.expectWeb(ft.getByTestId('airtable-summary-count')).toHaveText('共 33 条记录');
    await ft.expectWeb(ft.getByTestId('airtable-summary-amount')).toContainText('¥');
    await ft.expectWeb(ft.getByTestId('airtable-summary-progress')).toContainText('%');
    await ft.expectWeb(summary).toContainText('已交付');
    {
      const doneText = await ft.getByTestId('airtable-summary-done').text();
      if (!/\d/.test(doneText)) throw new Error(`summary-done should contain a digit, got ${doneText}`);
    }
    await waitSemanticallyVisible(ft, 'airtable-summary-rating', 10000);

    // 令牌解析证明：--at-* 在 .at-root 子树可解析 + Short 档行高 ≈32px
    {
      const blue = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="airtable-grid-page"]')).getPropertyValue('--at-blue').trim()`);
      if (blue !== '#2d7ff9') throw new Error(`--at-blue should resolve to #2d7ff9, got ${blue}`);
      const rowShort = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="airtable-grid-page"]')).getPropertyValue('--at-row-short').trim()`);
      if (rowShort !== '32px') throw new Error(`--at-row-short should resolve to 32px, got ${rowShort}`);
      const fontSize = await styleOf(ft, 'airtable-grid-page', 'fontSize');
      if (fontSize !== '13px') throw new Error(`airtable page font-size should be 13px, got ${fontSize}`);
      const rowHeight = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="airtable-grid"] tbody [data-slot="table-row"]')).height`);
      if (parseInt(rowHeight, 10) > 34) throw new Error(`grid row height should be <= 34 (short tier), got ${rowHeight}`);
    }

    {
      const replicaText = await ft.getByTestId('airtable-page').text();
      if (replicaText.includes('Airtable')) throw new Error('replica subtree must not contain the "Airtable" brand name');
    }
    await ft.expectVisualSnapshot('case01-grid-initial', { maxDiffRatio: 0.0001 });
    await shoot(ft, '01-grid');
    await expectNoPageErrors(ft, 'airtable-visual:01-grid');
  }

  // ══ Case 02: grouped sample + row-height density samples + gap notes ══
  await openPage(ft, 'airtable-grid', '网格任务跟踪 · 电子表格网格');
  {
    const section = ft.getByTestId('airtable-group-section');
    await ft.expectWeb(section).toBeVisible();
    await ft.expectWeb(ft.getByTestId('airtable-group-note')).toContainText('已接线');
    await ft.expectWeb(ft.getByTestId('airtable-group-head')).toHaveCount(4);
    await ft.expectWeb(ft.getByTestId('airtable-group-chip').first()).toContainText('需求评审');
    {
      const counts = await ft.getByTestId('airtable-group-count').count();
      if (counts !== 4) throw new Error(`4 group-count nodes expected, got ${counts}`);
      let total = 0;
      for (let i = 0; i < 4; i += 1) {
        const raw = (await ft.getByTestId('airtable-group-count').nth(i).text()).trim();
        total += parseInt(raw, 10);
      }
      if (total !== 33) throw new Error(`group counts must sum to 33, got ${total}`);
    }
    await ft.expectWeb(ft.getByTestId('airtable-group-amount').first()).toContainText('¥');
    await ft.expectWeb(ft.getByTestId('airtable-group-summary').first()).toContainText('已交付');
    await ft.expectWeb(ft.getByTestId('airtable-group-row').first()).toBeVisible();
    {
      const groupRows = await ft.getByTestId('airtable-group-row').count();
      if (groupRows < 8) throw new Error(`group sample rows should be >= 8, got ${groupRows}`);
    }

    await ft.expectWeb(ft.getByTestId('airtable-density-note')).toContainText('G-E');
    const tierPx: Record<string, number> = { short: 32, medium: 48, tall: 80, extra: 160 };
    for (const [tier, px] of Object.entries(tierPx)) {
      const row = ft.getByTestId(`airtable-density-${tier}`);
      await ft.expectWeb(row).toBeVisible();
      const height = await styleOf(ft, `airtable-density-${tier}`, 'height');
      if (Math.abs(parseInt(height, 10) - px) > 2) {
        throw new Error(`density ${tier} row height should be ${px}±2px, got ${height}`);
      }
    }
    await ft.expectVisualSnapshot('case02-group-density', { maxDiffRatio: 0.0001 });
    await shoot(ft, '02-group-density');
    await expectNoPageErrors(ft, 'airtable-visual:02-group-density');
  }

  // ══ Case 03: column header menu dialog — trim-annotated items open from
  // typed headers ══
  await openPage(ft, 'airtable-grid', '网格任务跟踪 · 电子表格网格');
  {
    await ft.getByTestId('airtable-colhead-category').click();
    const menu = ft.getByTestId('airtable-column-menu');
    await ft.expectWeb(menu).toBeVisible();
    {
      const items = await ft.getByTestId('airtable-column-menu-item').count();
      if (items !== 8) throw new Error(`column menu should carry 8 items, got ${items}`);
    }
    await ft.expectWeb(menu).toContainText('隐藏字段');
    await ft.expectWeb(menu).toContainText('删除字段');
    await ft.expectWeb(ft.getByTestId('airtable-column-menu-type')).toContainText('单选');
    await ft.expectWeb(ft.getByTestId('airtable-column-menu-note')).toContainText('popover');
    await ft.keyboard.press('Escape');
    await ft.expectWeb(menu).toBeHidden();

    await ft.getByTestId('airtable-colhead-title').click();
    await ft.expectWeb(ft.getByTestId('airtable-column-menu-type')).toContainText('单行文本');
    await ft.keyboard.press('Escape');
    await shoot(ft, '03-column-menu');
    await expectNoPageErrors(ft, 'airtable-visual:03-column-menu');
  }

  // ══ Case 04: hide-fields drawer — search + toggle rows from mock +
  // primary-lock note ══
  await openPage(ft, 'airtable-grid', '网格任务跟踪 · 电子表格网格');
  {
    await ft.getByTestId('airtable-hide-fields-trigger').click();
    const drawer = ft.getByTestId('airtable-hide-fields-drawer');
    await ft.expectWeb(drawer).toBeVisible();
    await ft.expectWeb(ft.getByTestId('airtable-hide-fields-search')).toBeVisible();
    await ft.expectWeb(ft.getByTestId('airtable-hide-fields-hideall')).toBeVisible();
    await ft.expectWeb(ft.getByTestId('airtable-hide-fields-showall')).toBeVisible();
    await ft.expectWeb(ft.getByTestId('airtable-hide-fields-note')).toContainText('主字段不可隐藏');

    const rows = ft.getByTestId('airtable-field-row');
    await ft.expectWeb(rows.first()).toBeVisible();
    {
      const rowCount = await rows.count();
      if (rowCount !== 20) throw new Error(`20 field rows from mock expected, got ${rowCount}`);
    }
    await ft.expectWeb(ft.getByTestId('airtable-field-label').first()).toContainText('任务名称');
    await ft.expectWeb(ft.getByTestId('airtable-field-type').first()).toContainText('单行文本');
    await ft.expectWeb(ft.getByTestId('airtable-field-lock').first()).toContainText('主字段不可隐藏');
    await ft.expectWeb(ft.getByTestId('airtable-field-toggle')).toHaveCount(20);
    await ft.keyboard.press('Escape');
    await ft.expectWeb(drawer).toBeHidden();
    await shoot(ft, '04-hide-fields');
    await expectNoPageErrors(ft, 'airtable-visual:04-hide-fields');
  }

  // ══ Case 05: record modal — typed field sections from record endpoint +
  // prev/next nav shape ══
  await openPage(ft, 'airtable-grid', '网格任务跟踪 · 电子表格网格');
  {
    await hoverTestId(ft, 'airtable-cell-title');
    await ft.getByTestId('airtable-row-expand').first().click();
    const modal = ft.getByTestId('airtable-record-modal');
    await ft.expectWeb(modal).toBeVisible();

    await ft.expectWeb(ft.getByTestId('airtable-record-value-title')).toContainText('首页信息流卡片双列布局切换');
    await ft.expectWeb(ft.getByTestId('airtable-record-value-category')).toContainText('需求评审');
    await ft.expectWeb(ft.getByTestId('airtable-record-value-amount')).toContainText('¥');
    await ft.expectWeb(ft.getByTestId('airtable-record-avatar')).toBeVisible();
    await ft.expectWeb(ft.getByTestId('airtable-record-rating')).toContainText('★');
    await ft.expectWeb(ft.getByTestId('airtable-record-value-barcode')).toContainText('AT-');
    {
      const color = await styleOf(ft, 'airtable-record-value-created', 'color');
      if (color === 'rgb(51, 51, 51)') throw new Error('readonly record created field must be greyed');
    }

    await ft.expectWeb(ft.getByTestId('airtable-record-section-basic')).toContainText('基本信息');
    await ft.expectWeb(ft.getByTestId('airtable-record-section-numeric')).toContainText('数值与进度');
    await ft.expectWeb(ft.getByTestId('airtable-record-section-people')).toContainText('人员与联系');
    await ft.expectWeb(ft.getByTestId('airtable-record-section-system')).toContainText('系统字段');
    await ft.expectWeb(ft.getByTestId('airtable-record-kbd-note')).toContainText('G-B2');
    await ft.expectWeb(ft.getByTestId('airtable-record-prev')).toContainText('上一条');
    await ft.expectWeb(ft.getByTestId('airtable-record-next')).toContainText('下一条');
    // settle the row hover colour transition + dialog entrance before pixel capture
    await sleep(500);
    await ft.expectVisualSnapshot('case05-record-modal', { maxDiffRatio: 0.0001 });
    await ft.keyboard.press('Escape');
    await ft.expectWeb(modal).toBeHidden();
    await shoot(ft, '05-record-modal');
    await expectNoPageErrors(ft, 'airtable-visual:05-record-modal');
  }

  // ══ Case 06: overlay walkthrough — menu → drawer → modal in sequence,
  // grid zero regression ══
  await openPage(ft, 'airtable-grid', '网格任务跟踪 · 电子表格网格');
  {
    await ft.getByTestId('airtable-colhead-amount').click();
    await ft.expectWeb(ft.getByTestId('airtable-column-menu-type')).toContainText('货币');
    await ft.keyboard.press('Escape');

    await ft.getByTestId('airtable-hide-fields-trigger').click();
    await ft.expectWeb(ft.getByTestId('airtable-hide-fields-drawer')).toBeVisible();
    await ft.keyboard.press('Escape');

    await hoverTestId(ft, 'airtable-cell-title');
    await ft.getByTestId('airtable-row-expand').first().click();
    await ft.expectWeb(ft.getByTestId('airtable-record-modal')).toBeVisible();
    await ft.keyboard.press('Escape');
    await ft.expectWeb(ft.getByTestId('airtable-record-modal')).toBeHidden();

    await ft.expectWeb(ft.getByTestId('airtable-cell-title').first()).toContainText('首页信息流卡片双列布局切换');
    {
      const titleCells = await ft.getByTestId('airtable-cell-title').count();
      if (titleCells !== 10) throw new Error(`post-walkthrough grid must keep 10 title cells, got ${titleCells}`);
    }
    await expectNoPageErrors(ft, 'airtable-visual:06-walkthrough');
  }

  return { cases: 6 };
}
