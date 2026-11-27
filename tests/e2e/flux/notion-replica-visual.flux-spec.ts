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
 * Notion 风格多视图数据库复刻页初屏结构测试（plan 2026-08-30-0040-2 P5a）。
 *
 * Migrated from tests/e2e/notion-replica-visual.spec.ts (E3 Wave 12
 * visual/replica family). All 6 old test() blocks ported 1:1 (assertion
 * strength kept). 覆盖 notion-database 单页：视图 tab 条 + table/board/
 * gallery/calendar/list 五视图分支 + View settings 抽屉 + 记录展开 peek
 * 双形态 + 列头菜单 / 新建视图 / 搜索 / 新建记录静态浮层。pass/fail 全部
 * 程序化断言；截图仅人审佐证——kernel ft.screenshot（诊断产物）替代文件
 * 截图。
 *
 * Engine adaptations: getByText(exact) → trimmed-text predicate locator
 * (TODO(migrate-debt): no getByText-exact); `:visible` counts →
 * checkVisibility() evaluate probes; locator.evaluate → whole-page
 * ft.evaluate probes; hasText filter → predicate locator; networkidle +
 * waitForTimeout(800) → stability wait + settle. View-tab switches are
 * session-scope persistent state — case order kept 1:1 with per-case bounce
 * remount (the default active view is table on every fresh mount).
 *
 * Upgrade points: kernel white-box expectNoPageErrors per case; hover-reveal
 * probes keep the before('0')/after('1') transition proof with explicit
 * deadline loops.
  *
 * E5 T4 Wave 13 semantic rewrite: the notion-new-view-trigger / viewbar-more / search-entry / settings-trigger / new-record-trigger / table-new-row / gallery-new / list-new-row arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid 16-98 (probes 2026-11-28)). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the prop-head dynamic loop and the cell-/gallery-/cal-event/list-title .first() gates (repeated or dynamic testids — downgrade), the search-dialog / record-input-title / settings-display / settings-filter-builder / peek-* conditional-mount gates (probe at-rest not found — honest leave), and the ux-visual screenshot face stay locator- or probe-based.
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

/** getByText(exact) stand-in scoped to the view tab bar. */
async function openViewTab(ft: FtGlobal, tabTitle: string, branchTestId: string): Promise<void> {
  await ft
    .locator('[data-testid="notion-view-tabs"] [role="tab"], [data-testid="notion-view-tabs"] button', {
      predicate: (el) => (el.textContent ?? '').trim() === tabTitle,
    })
    .first()
    .click();
  await ft.expectWeb(ft.getByTestId(branchTestId)).toBeVisible();
}

/** reveal-group opacity probe: walk ancestors for the notion reveal classes. */
async function revealOpacity(ft: FtGlobal, testId: string): Promise<string> {
  return ft.evaluate<string>(`(() => {
    const el = document.querySelector('[data-testid=${JSON.stringify(testId)}]');
    if (!el) return 'unknown';
    let cur = el;
    while (cur) {
      if (cur.classList && (cur.classList.contains('nt-row-tools') || cur.classList.contains('nt-card-tools') || cur.classList.contains('nt-cal-add'))) {
        return getComputedStyle(cur).opacity;
      }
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
  if (!box) throw new Error(`notion-visual: cannot hover ${testId} (no bounding box)`);
  await ft.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
}

/** Diagnostic evidence only (never an assertion). */
async function shoot(ft: FtGlobal, label: string): Promise<void> {
  await ft.screenshot({ tag: `notion-replica-visual:${label}` }).catch(() => undefined);
}

export default async function notionReplicaVisual(ft: FtGlobal): Promise<{ cases: number }> {
  // ══ Case 01: database — title bar + view tab bar + table view typed cells
  // from mock + hover controls + tokens ══
  await openPage(ft, 'notion-database', '多视图数据库 · 产品需求库');
  {
    const titlebar = ft.getByTestId('notion-titlebar');
    await ft.expectWeb(titlebar).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-db-title')).toContainText('产品需求库');
    await ft.expectWeb(ft.getByTestId('notion-db-icon')).toContainText('📚');

    const tabs = ft.getByTestId('notion-view-tabs');
    await ft.expectWeb(tabs).toBeVisible();
    for (const tab of ['全部记录', '状态看板', '封面墙', '排期月历', '进行清单']) {
      const hit = await ft.evaluate<boolean>(`(() => {
        const root = document.querySelector('[data-testid="notion-view-tabs"]');
        if (!root) return false;
        return Array.from(root.querySelectorAll('*')).some(function (el) {
          return (el.textContent || '').trim() === ${JSON.stringify(tab)} && (!el.checkVisibility || el.checkVisibility());
        });
      })()`);
      if (!hit) throw new Error(`view tab ${tab} should be visible`);
    }
    await waitSemanticallyVisible(ft, 'notion-new-view-trigger', 10_000);
    await waitSemanticallyVisible(ft, 'notion-viewbar-more', 10_000);
    await waitSemanticallyVisible(ft, 'notion-search-entry', 10_000);
    await waitSemanticallyVisible(ft, 'notion-settings-trigger', 10_000);
    await waitSemanticallyVisible(ft, 'notion-new-record-trigger', 10_000);
    await ft.expectWeb(ft.getByTestId('notion-tab-display-note')).toContainText('图标+名称');

    const viewTable = ft.getByTestId('notion-views-table');
    await ft.expectWeb(viewTable).toBeVisible();
    for (const head of ['title', 'category', 'status', 'person', 'number', 'tags', 'date', 'done', 'url']) {
      await ft.expectWeb(ft.getByTestId(`notion-prop-head-${head}`)).toBeVisible();
    }

    const table = ft.getByTestId('notion-table');
    await ft.expectWeb(table).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-row-title').first()).toContainText('首页信息流卡片支持双列布局切换');
    {
      const rowCount = await ft.getByTestId('notion-row-title').count();
      if (rowCount !== 10) throw new Error(`table view first page should render 10 rows, got ${rowCount}`);
    }
    await ft.expectWeb(ft.getByTestId('notion-cell-category').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-cell-status').first()).toContainText('进行中');
    await ft.expectWeb(ft.getByTestId('notion-cell-person').first()).toContainText('文');
    await ft.expectWeb(ft.getByTestId('notion-cell-number').first()).toContainText('1');
    await ft.expectWeb(ft.getByTestId('notion-cell-tag').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-cell-date').first()).toContainText('2026-');
    await ft.expectWeb(ft.getByTestId('notion-cell-url').first()).toContainText('https://wiki.demo');
    {
      // checkbox 双态样本：每行恰好一个可见态（选中蓝底 / 未选空框）
      const doneVisible = await ft.evaluate<number>(`Array.from(document.querySelectorAll('[data-testid="notion-cell-done"]')).filter(function (el) { return el.checkVisibility && el.checkVisibility(); }).length`);
      if (doneVisible !== 10) throw new Error(`10 visible done cells expected, got ${doneVisible}`);
    }
    {
      const firstDoneText = await ft.evaluate<string>(`(() => {
        const el = Array.from(document.querySelectorAll('[data-testid="notion-cell-done"]')).find(function (e) { return e.checkVisibility && e.checkVisibility(); });
        return el ? (el.textContent || '') : '__none__';
      })()`);
      if (!firstDoneText.includes('✓')) throw new Error(`first visible done cell should carry ✓, got ${firstDoneText}`);
    }
    {
      const chipBg = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="notion-cell-category"]')).backgroundColor`);
      if (chipBg === 'rgba(0, 0, 0, 0)') throw new Error('category chip pastel pill bg must not be transparent');
    }

    // 行 hover 出 OPEN + ⋮⋮ 把手（纯 CSS :hover → 计算透明度轮询断言）
    {
      const before = await revealOpacity(ft, 'notion-row-open');
      if (before !== '0') throw new Error(`row tools should start hidden (opacity 0), got ${before}`);
      await hoverTestId(ft, 'notion-row-title');
      await retryRevealOpacity(ft, 'notion-row-open', '1', 2000, 'row tools reveal on hover');
    }

    {
      const rowHeight = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="notion-table"] tbody [data-slot="table-row"]')).height`);
      if (parseInt(rowHeight, 10) > 34) throw new Error(`high-density row height should be <= 34px, got ${rowHeight}`);
    }

    await waitSemanticallyVisible(ft, 'notion-table-new-row', 10_000);

    {
      const blue = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="notion-database-page"]')).getPropertyValue('--nt-blue').trim()`);
      if (blue !== '#2383e2') throw new Error(`--nt-blue should resolve to #2383e2, got ${blue}`);
      const text = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="notion-database-page"]')).getPropertyValue('--nt-text').trim()`);
      if (text !== '#37352f') throw new Error(`--nt-text should resolve to #37352f, got ${text}`);
      const redIcon = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="notion-database-page"]')).getPropertyValue('--nt-c-red-icon').trim()`);
      if (redIcon !== '#d44c47') throw new Error(`--nt-c-red-icon should resolve to #d44c47, got ${redIcon}`);
      const bg = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="notion-database-page"]')).backgroundColor`);
      if (!/255, 255, 255/.test(bg)) throw new Error(`page canvas should be white, got ${bg}`);
    }

    {
      const replicaText = await ft.getByTestId('notion-page').text();
      if (replicaText.includes('Notion')) throw new Error('replica subtree must not contain the "Notion" brand name');
    }
    await shoot(ft, '01-table-view');
    await expectNoPageErrors(ft, 'notion-visual:01-table-view');
  }

  // ══ Case 02: table — settings drawer sections + column header menu +
  // search + new dialogs ══
  await openPage(ft, 'notion-database', '多视图数据库 · 产品需求库');
  {
    await ft.getByTestId('notion-settings-trigger').click();
    const drawer = ft.getByTestId('notion-settings-drawer');
    await ft.expectWeb(drawer).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-settings-layout')).toContainText('布局');
    await ft.expectWeb(ft.getByTestId('notion-settings-display').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-settings-props')).toContainText('属性可见性');
    await ft.expectWeb(ft.getByTestId('notion-settings-filter')).toContainText('筛选');
    await ft.expectWeb(ft.getByTestId('notion-settings-filter-builder')).toBeVisible();
    // P5b 接线后注记：筛选经会话配置服务端预应用（替代 P5a「不生效」静态注记）
    await ft.expectWeb(ft.getByTestId('notion-settings-filter-note')).toContainText('已接线');
    await ft.expectWeb(ft.getByTestId('notion-settings-sort')).toContainText('排序');
    await ft.expectWeb(ft.getByTestId('notion-settings-group-section')).toContainText('分组');
    await ft.expectWeb(ft.getByTestId('notion-settings-cond')).toContainText('条件配色');
    // 当前视图配置集（G-C 数据载体，visible 分支按 activeView 命中 table）
    {
      const visibleItem = await ft.evaluate<number>(`Array.from(document.querySelectorAll('[data-testid="notion-settings-viewconfig-item"]')).filter(function (el) { return el.checkVisibility && el.checkVisibility(); }).length`);
      if (visibleItem < 1) throw new Error('visible viewconfig item expected');
      const name = await ft.evaluate<string>(`(() => { const el = Array.from(document.querySelectorAll('[data-testid="notion-settings-viewconfig-name"]')).find(function (e) { return e.checkVisibility && e.checkVisibility(); }); return el ? (el.textContent || '') : '__none__'; })()`);
      if (!name.includes('全部记录')) throw new Error(`visible viewconfig name should be 全部记录, got ${name}`);
      const filter = await ft.evaluate<string>(`(() => { const el = Array.from(document.querySelectorAll('[data-testid="notion-settings-viewconfig-filter"]')).find(function (e) { return e.checkVisibility && e.checkVisibility(); }); return el ? (el.textContent || '') : '__none__'; })()`);
      if (!filter.includes('is-not')) throw new Error(`visible viewconfig filter should be is-not, got ${filter}`);
    }
    await ft.keyboard.press('Escape');
    await ft.expectWeb(drawer).toBeHidden();

    // 列头菜单（I7 静态条目）
    await ft.getByTestId('notion-prop-head-status').click();
    const columnMenu = ft.getByTestId('notion-column-menu');
    await ft.expectWeb(columnMenu).toBeVisible();
    {
      const items = await ft.getByTestId('notion-column-menu-item').count();
      if (items < 8) throw new Error(`column menu should carry >= 8 items, got ${items}`);
    }
    await ft.expectWeb(columnMenu).toContainText('冻结');
    await ft.keyboard.press('Escape');
    await ft.expectWeb(columnMenu).toBeHidden();

    // 搜索入口形态（I5 静态）
    await ft.getByTestId('notion-search-entry').click();
    await ft.expectWeb(ft.getByTestId('notion-search-dialog')).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-search-input')).toBeVisible();
    await ft.keyboard.press('Escape');

    // 新建视图菜单（I2 静态：类型清单 + 裁剪注记）
    await ft.getByTestId('notion-new-view-trigger').click();
    const newView = ft.getByTestId('notion-new-view-dialog');
    await ft.expectWeb(newView).toBeVisible();
    {
      const options = await ft.getByTestId('notion-new-view-option').count();
      if (options !== 7) throw new Error(`new-view dialog should list 7 options, got ${options}`);
    }
    await ft.expectWeb(newView).toContainText('付费功能，不在复刻清单');
    await ft.keyboard.press('Escape');

    // 新建记录（I8 静态表单）
    await ft.getByTestId('notion-new-record-trigger').click();
    const recordDialog = ft.getByTestId('notion-record-dialog');
    await ft.expectWeb(recordDialog).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-record-input-title')).toBeVisible();
    await ft.keyboard.press('Escape');
    await shoot(ft, '02-table-overlays');
    await expectNoPageErrors(ft, 'notion-visual:02-table-overlays');
  }

  // ══ Case 03: board + gallery branches — tab switching, grouped columns
  // with counts, cards with covers ══
  await openPage(ft, 'notion-database', '多视图数据库 · 产品需求库');
  {
    await openViewTab(ft, '状态看板', 'notion-views-board');
    const boardKanban = ft.getByTestId('notion-board-kanban');
    await ft.expectWeb(boardKanban).toBeVisible();
    // 分组列集与列头计数来自 mock（未开始/进行中/评审中/已完成）
    await ft.expectWeb(ft.locator('[data-slot="kanban-column-header"]')).toHaveCount(4);
    await ft.expectWeb(ft.locator('[data-slot="kanban-column-header"]').first()).toContainText('未开始');
    {
      const doneHeader = await ft.evaluate<boolean>(`Array.from(document.querySelectorAll('[data-slot="kanban-column-header"]')).some(function (el) { return (el.textContent || '').includes('已完成'); })`);
      if (!doneHeader) throw new Error('已完成 kanban header expected');
    }
    // 聚合静态条（Count/Percent 来自 mock 预计算）
    await ft.expectWeb(ft.getByTestId('notion-board-aggregate')).toHaveCount(4);
    await ft.expectWeb(ft.getByTestId('notion-board-aggregate').first()).toContainText('Count');
    // P5b 接线后注记：拖拽已接线（替代 P5a「draggable: false」静态注记）
    await ft.expectWeb(ft.getByTestId('notion-board-dnd-note')).toContainText('拖拽已接线');

    // 切到 gallery 分支（board 分支保持挂载、table 分支不回归）
    await openViewTab(ft, '封面墙', 'notion-views-gallery');
    await ft.expectWeb(ft.getByTestId('notion-gallery-card').first()).toBeVisible();
    {
      const cards = await ft.getByTestId('notion-gallery-card').count();
      if (cards < 8) throw new Error(`gallery cards should be >= 8, got ${cards}`);
    }
    await ft.expectWeb(ft.getByTestId('notion-gallery-cover').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-gallery-title').first()).toContainText('双列布局');
    await waitSemanticallyVisible(ft, 'notion-gallery-new', 10_000);
    // hover 出控制条（纯 CSS :hover → 计算透明度轮询断言）
    {
      const before = await revealOpacity(ft, 'notion-gallery-open');
      if (before !== '0') throw new Error(`gallery tools should start hidden (opacity 0), got ${before}`);
      await hoverTestId(ft, 'notion-gallery-card');
      await retryRevealOpacity(ft, 'notion-gallery-open', '1', 2000, 'gallery tools reveal on hover');
    }

    // table 视图零回归：切回后记录行仍在
    await openViewTab(ft, '全部记录', 'notion-views-table');
    await ft.expectWeb(ft.getByTestId('notion-row-title').first()).toContainText('首页信息流');
    await shoot(ft, '03-board-gallery');
    await expectNoPageErrors(ft, 'notion-visual:03-board-gallery');
  }

  // ══ Case 04: calendar + list branches — self-drawn month grid, today
  // marker, list rows ══
  await openPage(ft, 'notion-database', '多视图数据库 · 产品需求库');
  {
    await openViewTab(ft, '排期月历', 'notion-views-calendar');
    await ft.expectWeb(ft.getByTestId('notion-cal-month')).toContainText('2026年8月');
    {
      const heads = await ft.getByTestId('notion-cal-head').count();
      if (heads !== 7) throw new Error(`calendar should render 7 day heads, got ${heads}`);
      const days = await ft.getByTestId('notion-cal-day').count();
      if (days !== 42) throw new Error(`calendar should render 42 day cells (六周), got ${days}`);
      const today = await ft.getByTestId('notion-cal-today').count();
      if (today !== 1) throw new Error(`exactly one today marker expected, got ${today}`);
    }
    await ft.expectWeb(ft.getByTestId('notion-cal-event').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-cal-note')).toContainText('自绘');

    await openViewTab(ft, '进行清单', 'notion-views-list');
    const listRows = ft.getByTestId('notion-list-row');
    await ft.expectWeb(listRows.first()).toBeVisible();
    {
      const rows = await listRows.count();
      if (rows < 10) throw new Error(`list rows should be >= 10, got ${rows}`);
    }
    await ft.expectWeb(ft.getByTestId('notion-list-title').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-list-category').first()).toBeVisible();
    await waitSemanticallyVisible(ft, 'notion-list-new-row', 10_000);
    await shoot(ft, '04-calendar-list');
    await expectNoPageErrors(ft, 'notion-visual:04-calendar-list');
  }

  // ══ Case 05: peek dual forms — side drawer (table/list/board) + center
  // dialog (gallery/calendar) with typed property rows ══
  await openPage(ft, 'notion-database', '多视图数据库 · 产品需求库');
  {
    // side peek（table 语境 → 右抽屉）
    await hoverTestId(ft, 'notion-row-title');
    // hover-reveal 控件 driver locator click 可见性门禁不达（祖先组 opacity
    // 过渡帧）——悬停后 evaluate 直点（antdpro-interactions 先例）。
    {
      const clicked = await ft.evaluate<boolean>(`(() => {
        const el = document.querySelector('[data-testid="notion-row-open"]');
        if (!el) return false;
        el.click();
        return true;
      })()`);
      if (!clicked) throw new Error('notion-visual: row-open not found after hover');
    }
    const sidePeek = ft.getByTestId('notion-peek-side');
    await ft.expectWeb(sidePeek).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-peek-title')).toContainText('首页信息流卡片支持双列布局切换');
    {
      const props = await ft.getByTestId('notion-peek-prop').count();
      if (props < 12) throw new Error(`peek property rows should be >= 12, got ${props}`);
    }
    await ft.expectWeb(ft.getByTestId('notion-peek-props')).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-peek-blocks-note')).toContainText('自由块区');
    await ft.keyboard.press('Escape');
    await ft.expectWeb(sidePeek).toBeHidden();

    // center peek（gallery 语境 → 居中弹窗）
    await openViewTab(ft, '封面墙', 'notion-views-gallery');
    await hoverTestId(ft, 'notion-gallery-card');
    await ft.getByTestId('notion-gallery-open').first().click();
    const centerPeek = ft.getByTestId('notion-peek-center');
    await ft.expectWeb(centerPeek).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-peek-title')).toBeVisible();
    await ft.expectWeb(ft.getByTestId('notion-peek-status')).toBeVisible();
    await ft.keyboard.press('Escape');
    await ft.expectWeb(centerPeek).toBeHidden();

    // calendar 落格卡 → center peek（calendar 语境默认态裁定）
    await openViewTab(ft, '排期月历', 'notion-views-calendar');
    await ft.getByTestId('notion-cal-event').first().click();
    await ft.expectWeb(ft.getByTestId('notion-peek-center')).toBeVisible();
    await ft.keyboard.press('Escape');

    // list 行 → side peek（list 语境默认态裁定）
    await openViewTab(ft, '进行清单', 'notion-views-list');
    await ft.getByTestId('notion-list-row').first().click();
    await ft.expectWeb(ft.getByTestId('notion-peek-side')).toBeVisible();
    await ft.keyboard.press('Escape');
    await shoot(ft, '05-peek');
    await expectNoPageErrors(ft, 'notion-visual:05-peek');
  }

  // ══ Case 06: five-view walkthrough — every tab branch reachable in
  // sequence with data intact ══
  await openPage(ft, 'notion-database', '多视图数据库 · 产品需求库');
  {
    for (const [tabTitle, branchTestId] of [
      ['状态看板', 'notion-views-board'],
      ['封面墙', 'notion-views-gallery'],
      ['排期月历', 'notion-views-calendar'],
      ['进行清单', 'notion-views-list'],
      ['全部记录', 'notion-views-table'],
    ] as const) {
      await openViewTab(ft, tabTitle, branchTestId);
    }
    await ft.expectWeb(ft.getByTestId('notion-row-title').first()).toContainText('首页信息流');
    {
      const rowCount = await ft.getByTestId('notion-row-title').count();
      if (rowCount !== 10) throw new Error(`post-walkthrough table must keep 10 rows, got ${rowCount}`);
    }
    await expectNoPageErrors(ft, 'notion-visual:06-walkthrough');
  }

  return { cases: 6 };
}
