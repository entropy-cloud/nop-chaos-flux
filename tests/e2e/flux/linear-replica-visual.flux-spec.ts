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
 * Linear 风格 issue tracker 复刻页初屏结构测试（plan 2026-08-29-1819-2 P4a）。
 *
 * Migrated from tests/e2e/linear-replica-visual.spec.ts (E3 Wave 12
 * visual/replica family). All 6 old test() blocks ported 1:1 (assertion
 * strength kept). 覆盖 linear-issues / linear-board / linear-inbox /
 * linear-detail / linear-projects / linear-settings 六张复刻页的初屏结构
 * 断言。pass/fail 全部程序化断言；截图仅人审佐证——kernel ft.screenshot
 * （诊断产物）替代文件截图。
 *
 * Engine adaptations: locator.evaluate → whole-page ft.evaluate probes
 * (TODO(migrate-debt): no locator.evaluate — computed style / token reads run
 * as document-scoped evaluate strings); `filter({ hasText })` → predicate
 * locators / evaluate counting probes; allInnerTexts → evaluate array
 * collect; `xpath=..` parent → parentElement probe; networkidle +
 * waitForTimeout(800) → stability wait + settle.
 *
 * Upgrade points: kernel white-box expectNoPageErrors per case; the board
 * column-count ladder (7/7/8/9/3 mock 分布) stays an exact multi-assert via
 * one evaluate collect (same strength as the four hasText filters).
  *
 * E5 T4 Wave 13 semantic rewrite: the linear-board-sidebar / settings-subnav / icon-row / workspace-name / workspace-slug / workspace-desc / switch-digest / switch-kbd / switch-quiet arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid 3-44 (probes 2026-11-28)). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the label-pill / prio / display-grouping .first() gates (repeated testids — downgrade) and the cmdk-input conditional-mount gate (probe at-rest not found — honest leave), plus the ux-visual screenshot face stay locator- or probe-based.
*/

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openPage(ft: FtGlobal, pageId: string, label: string): Promise<void> {
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(`/#/complex-pages/${pageId}`);
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText(label, { timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await sleep(800);
}

async function styleOfSelector(ft: FtGlobal, selector: string, prop: string): Promise<string> {
  return ft.evaluate<string>(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return '__missing__';
    return getComputedStyle(el).${prop};
  })()`);
}

/** Diagnostic evidence only (never an assertion). */
async function shoot(ft: FtGlobal, label: string): Promise<void> {
  await ft.screenshot({ tag: `linear-replica-visual:${label}` }).catch(() => undefined);
}

export default async function linearReplicaVisual(ft: FtGlobal): Promise<{ cases: number }> {
  // ══ Case 01: issues — three-pane skeleton + high-density rows from mock +
  // bulk bar + overlays + tokens ══
  await openPage(ft, 'linear-issues', '问题追踪 · 列表视图');
  {
    const sidebar = ft.getByTestId('linear-issues-sidebar');
    await ft.expectWeb(sidebar).toBeVisible();
    await ft.expectWeb(sidebar).toContainText('问题工作台');
    await ft.expectWeb(ft.getByTestId('linear-issues-nav')).toContainText('收件箱');
    await ft.expectWeb(ft.getByTestId('linear-issues-nav')).toContainText('活跃问题');
    await ft.expectWeb(ft.getByTestId('linear-issues-fav-group')).toContainText('平台重构');

    const topbar = ft.getByTestId('linear-issues-topbar');
    await ft.expectWeb(topbar).toBeVisible();
    await ft.expectWeb(ft.getByTestId('linear-issues-tab-list')).toContainText('列表');
    await ft.expectWeb(ft.getByTestId('linear-issues-tab-board')).toContainText('看板');
    await ft.expectWeb(ft.getByTestId('linear-issues-filter-entry')).toContainText('筛选');
    await ft.expectWeb(ft.getByTestId('linear-issues-display-trigger')).toContainText('显示');

    const table = ft.getByTestId('linear-issues-table');
    await ft.expectWeb(table).toBeVisible();
    await ft.expectWeb(ft.getByTestId('linear-issues-row-key').first()).toContainText('ENG-101');
    await ft.expectWeb(ft.getByTestId('linear-issues-row-title').first()).toContainText('工作区切换器在多团队视图下出现重复条目');
    {
      const rows = await ft.getByTestId('linear-issues-row-key').count();
      if (rows !== 10) throw new Error(`first page should render 10 issue rows, got ${rows}`);
    }
    await ft.expectWeb(ft.getByTestId('linear-issues-label-pill').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('linear-issues-prio').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('linear-issues-assignee').first()).toContainText('林');
    await ft.expectWeb(ft.getByTestId('linear-issues-due').nth(1)).toContainText('2026-09');
    await ft.expectWeb(table).toContainText('进行中');
    await ft.expectWeb(table).toContainText('已完成');

    // 内建选择列（P4b 接线：scope 契约选择集，初始零选中）+ 行 hover 形态
    {
      const selectColumns = await table.locator('[data-slot="table-select-column"]').count();
      if (selectColumns !== 1) throw new Error(`one table-select-column expected, got ${selectColumns}`);
      const selectColumnBoxes = await table.locator('[data-slot="table-select-column"] [data-slot="checkbox"]').count();
      if (selectColumnBoxes !== 1) throw new Error(`header select checkbox expected, got ${selectColumnBoxes}`);
      const selectCells = await table.locator('[data-slot="table-select-cell"]').count();
      if (selectCells !== 10) throw new Error(`10 select cells expected, got ${selectCells}`);
    }
    await ft.expectWeb(table.locator('[data-slot="table-select-cell"]').first()).toBeVisible();

    // 底部批量操作栏动态形态（ux-r12b cp8 契约：selection-gated）
    const bulkBar = ft.getByTestId('linear-issues-bulk-bar');
    await ft.expectWeb(bulkBar).toBeHidden();
    await table.locator('[data-slot="table-select-cell"] [data-slot="checkbox"]').first().click();
    await ft.expectWeb(bulkBar).toBeVisible();
    await ft.expectWeb(ft.getByTestId('linear-issues-bulk-count')).toContainText('已选 1 项');
    await ft.expectWeb(ft.getByTestId('linear-issues-bulk-status')).toContainText('状态');
    await ft.expectWeb(ft.getByTestId('linear-issues-bulk-priority')).toContainText('优先级');
    await ft.expectWeb(ft.getByTestId('linear-issues-bulk-assignee')).toContainText('指派');
    await ft.expectWeb(ft.getByTestId('linear-issues-bulk-label')).toContainText('标签');

    // Display Options 抽屉（drawer 载体 + Grouping/Ordering + Manual 前置说明）
    await ft.getByTestId('linear-issues-display-trigger').click();
    const drawer = ft.getByTestId('linear-issues-display-drawer');
    await ft.expectWeb(drawer).toBeVisible();
    await ft.expectWeb(drawer).toContainText('分组');
    await ft.expectWeb(drawer).toContainText('排序');
    await ft.expectWeb(ft.getByTestId('linear-issues-display-grouping').first()).toBeVisible();
    await ft.expectWeb(ft.getByTestId('linear-issues-display-manual-note')).toContainText('手动排序');
    await ft.keyboard.press('Escape');
    await ft.expectWeb(drawer).toBeHidden();

    // ⌘K 壳（dialog 载体 + 搜索输入 + 命令清单来自 Linear__commands + 分组标签）
    await ft.getByTestId('linear-issues-cmdk-trigger').click();
    const cmdk = ft.getByTestId('linear-issues-cmdk');
    await ft.expectWeb(cmdk).toBeVisible();
    await ft.expectWeb(ft.getByTestId('linear-issues-cmdk-input')).toBeVisible();
    await ft.expectWeb(cmdk).toContainText('跳转');
    await ft.expectWeb(cmdk).toContainText('动作');
    await ft.expectWeb(cmdk).toContainText('搜索');
    {
      const items = await ft.getByTestId('linear-issues-cmdk-item').count();
      if (items < 12) throw new Error(`cmdk items should be >= 12, got ${items}`);
      const kbds = await ft.getByTestId('linear-issues-cmdk-kbd').count();
      if (kbds < 8) throw new Error(`cmdk kbd hints should be >= 8, got ${kbds}`);
    }
    await ft.expectWeb(cmdk).toContainText('打开收件箱');
    await ft.keyboard.press('Escape');
    await ft.expectWeb(cmdk).toBeHidden();

    // peek 浮层（行级 dialog：数据经 Linear__issue 按行加载）
    await ft.getByTestId('linear-issues-peek-trigger').nth(4).click();
    const peek = ft.getByTestId('linear-issues-peek');
    await ft.expectWeb(peek).toBeVisible();
    await ft.expectWeb(ft.getByTestId('linear-issues-peek-key')).toContainText('ENG-105');
    await ft.expectWeb(ft.getByTestId('linear-issues-peek-title')).toContainText('命令面板搜索结果缺少最近访问分组');
    await ft.expectWeb(ft.getByTestId('linear-issues-peek-status')).toContainText('待办');
    await ft.expectWeb(ft.getByTestId('linear-issues-peek-desc')).toContainText('复现路径');
    await ft.expectWeb(ft.getByTestId('linear-issues-peek-props')).toContainText('优先级');
    await ft.expectWeb(ft.getByTestId('linear-issues-peek-props')).toContainText('周砚秋');
    await ft.keyboard.press('Escape');
    await ft.expectWeb(peek).toBeHidden();

    // 令牌解析证明（Phase 1 @import 生效）：--ln-* 在 .ln-root 子树可解析
    {
      const brand = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="linear-issues-page"]')).getPropertyValue('--ln-brand').trim()`);
      if (brand !== '#5e6ad2') throw new Error(`--ln-brand should resolve to #5e6ad2, got ${brand}`);
      const bg = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="linear-issues-page"]')).getPropertyValue('--ln-bg').trim()`);
      if (bg !== '#08090a') throw new Error(`--ln-bg should resolve to #08090a, got ${bg}`);
      const radius = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="linear-issues-page"]')).getPropertyValue('--ln-radius').trim()`);
      if (radius !== '6px') throw new Error(`--ln-radius should resolve to 6px, got ${radius}`);
      const canvas = await styleOfSelector(ft, '[data-testid="linear-issues-page"]', 'backgroundColor');
      if (!/8, 9, 10/.test(canvas)) throw new Error(`dark canvas should paint rgb(8, 9, 10)-family, got ${canvas}`);
    }

    {
      const replicaText = await ft.getByTestId('linear-issues-main').text();
      if (replicaText.includes('Linear')) throw new Error('replica subtree must not contain the "Linear" brand name');
    }

    await shoot(ft, '01-issues');
    await expectNoPageErrors(ft, 'linear-visual:01-issues');
  }

  // ══ Case 02: board — status columns + column counts + card fields from
  // mock + tokens ══
  await openPage(ft, 'linear-board', '问题追踪 · 看板视图');
  {
    await waitSemanticallyVisible(ft, 'linear-board-sidebar', 10_000);
    await ft.expectWeb(ft.getByTestId('linear-board-tab-board')).toContainText('看板');
    await ft.expectWeb(ft.getByTestId('linear-board-tab-list')).toContainText('列表');

    const kanban = ft.getByTestId('linear-board-kanban');
    await ft.expectWeb(kanban).toBeVisible();
    for (const title of ['待定', '待办', '进行中', '已完成', '已取消']) {
      await ft.expectWeb(kanban).toContainText(title);
    }
    // 列头计数徽章：状态分布 mock 断言值（backlog 7 / todo 8 / in_progress 7 /
    // done 9 / cancelled 3）——与旧 hasText 过滤四断言同强度的精确分布对账
    {
      const counts = await ft.evaluate<string[]>(`(() => {
        const nodes = document.querySelectorAll('[data-testid="linear-board-kanban"] [data-slot="kanban-column-header"] > span + span');
        return Array.from(nodes).map(function (el) { return (el.textContent || '').trim(); });
      })()`);
      if (counts.length !== 5) throw new Error(`5 column count badges expected, got ${counts.length} (${JSON.stringify(counts)})`);
      const tally = (v: string) => counts.filter((c) => c === v).length;
      if (tally('7') !== 2) throw new Error(`two columns with count 7 expected, got ${JSON.stringify(counts)}`);
      if (tally('8') !== 1) throw new Error(`one column with count 8 expected, got ${JSON.stringify(counts)}`);
      if (tally('9') !== 1) throw new Error(`one column with count 9 expected, got ${JSON.stringify(counts)}`);
      if (tally('3') !== 1) throw new Error(`one column with count 3 expected, got ${JSON.stringify(counts)}`);
    }

    const cards = kanban.locator('[data-slot="kanban-card"]');
    {
      const cardCount = await cards.count();
      if (cardCount !== 34) throw new Error(`34 kanban cards expected, got ${cardCount}`);
    }
    const firstCard = cards.first();
    await ft.expectWeb(firstCard).toContainText('ENG-');
    await ft.expectWeb(firstCard).toContainText('估算');
    await ft.expectWeb(kanban).toContainText('工作区切换器在多团队视图下出现重复条目');
    await ft.expectWeb(firstCard.locator('.nop-kanban-card-member').first()).toBeVisible();
    await ft.expectWeb(firstCard.locator('.nop-kanban-card-member').first()).toContainText('苏');
    const colorDot = firstCard.locator('.nop-kanban-card-color-dot');
    await ft.expectWeb(colorDot).toBeVisible();

    // 卡片暗色形态抽查：--ln-* 令牌 + 卡片背景为面板色（dark 令牌）
    {
      const panel = await ft.evaluate<string>(`getComputedStyle(document.querySelector('[data-testid="linear-board-page"]')).getPropertyValue('--ln-bg-panel').trim()`);
      if (panel !== '#0f1011') throw new Error(`--ln-bg-panel should resolve to #0f1011, got ${panel}`);
      const cardBg = await styleOfSelector(ft, '[data-testid="linear-board-kanban"] [data-slot="kanban-card"]', 'backgroundColor');
      if (!/15, 16, 17/.test(cardBg)) throw new Error(`card bg should be the dark panel rgb channel, got ${cardBg}`);
    }

    // P4b Phase 3 拖拽接线能力保留，但调试注记文案已从产品面移除（2026-11-12 审计）
    {
      const dndNotes = await ft.getByTestId('linear-board-dnd-note').count();
      if (dndNotes !== 0) throw new Error(`dnd debug note must stay removed, got ${dndNotes}`);
    }

    {
      const replicaText = await ft.getByTestId('linear-board-main').text();
      if (replicaText.includes('Linear')) throw new Error('replica subtree must not contain the "Linear" brand name');
    }

    await shoot(ft, '02-board');
    await expectNoPageErrors(ft, 'linear-visual:02-board');
  }

  // ══ Case 03: inbox — grouped notification stream + unread samples +
  // per-item and bulk actions ══
  await openPage(ft, 'linear-inbox', '问题追踪 · 收件箱');
  {
    await ft.expectWeb(ft.getByTestId('linear-inbox-title')).toContainText('收件箱');
    await ft.expectWeb(ft.getByTestId('linear-inbox-unread-pill')).toContainText('3 条未读');
    await ft.expectWeb(ft.getByTestId('linear-inbox-bulk-read')).toContainText('全部标为已读');
    // plan 646 (0d49373c8) 将该按钮从「归档所选」改为「全部归档」归档语义
    //（ids:[] 全量 + confirmText 确认门），测试期望随页面语义更新。
    await ft.expectWeb(ft.getByTestId('linear-inbox-bulk-archive')).toContainText('全部归档');
    await ft.expectWeb(ft.getByTestId('linear-inbox-nav-unread')).toContainText('3');

    await ft.expectWeb(ft.getByTestId('linear-inbox-group-block')).toHaveCount(3);
    await ft.expectWeb(ft.getByTestId('linear-inbox-group-label').nth(0)).toContainText('今天');
    await ft.expectWeb(ft.getByTestId('linear-inbox-group-label').nth(1)).toContainText('本周');
    await ft.expectWeb(ft.getByTestId('linear-inbox-group-label').nth(2)).toContainText('更早');

    const items = ft.getByTestId('linear-inbox-item');
    await ft.expectWeb(items).toHaveCount(9);
    await ft.expectWeb(ft.getByTestId('linear-inbox-item-dot')).toHaveCount(3);
    await ft.expectWeb(ft.getByTestId('linear-inbox-item-kind').first()).toContainText('指派了问题');
    await ft.expectWeb(ft.getByTestId('linear-inbox-item-title').first()).toContainText('沈亦舟');
    await ft.expectWeb(ft.getByTestId('linear-inbox-item-excerpt').first()).toContainText('筛选条件');
    await ft.expectWeb(ft.getByTestId('linear-inbox-item-time').first()).toContainText('14:20');
    await ft.expectWeb(ft.getByTestId('linear-inbox-item-archive').first()).toContainText('已读归档');

    {
      // 未读点形态抽查：品牌紫圆点
      const dotBg = await styleOfSelector(ft, '[data-testid="linear-inbox-item-dot"]', 'backgroundColor');
      if (!/94, 106, 210/.test(dotBg)) throw new Error(`unread dot should render the brand purple rgb channel, got ${dotBg}`);
    }

    {
      const replicaText = await ft.getByTestId('linear-inbox-main').text();
      if (replicaText.includes('Linear')) throw new Error('replica subtree must not contain the "Linear" brand name');
    }

    await shoot(ft, '03-inbox');
    await expectNoPageErrors(ft, 'linear-visual:03-inbox');
  }

  // ══ Case 04: detail — six sections from mock: title / description /
  // sub-issues / relations / activity / props ══
  await openPage(ft, 'linear-detail', '问题追踪 · 问题详情');
  {
    await ft.expectWeb(ft.getByTestId('linear-detail-key')).toContainText('ENG-105');
    await ft.expectWeb(ft.getByTestId('linear-detail-status')).toContainText('待办');
    await ft.expectWeb(ft.getByTestId('linear-detail-title')).toContainText('命令面板搜索结果缺少最近访问分组');

    const desc = ft.getByTestId('linear-detail-description');
    await ft.expectWeb(desc).toBeVisible();
    await ft.expectWeb(ft.getByTestId('linear-detail-desc-block').first()).toContainText('例行巡检');
    {
      const blocks = await ft.getByTestId('linear-detail-desc-block').count();
      if (blocks < 3) throw new Error(`desc blocks should be >= 3, got ${blocks}`);
    }

    await ft.expectWeb(ft.getByTestId('linear-detail-sub-issue')).toHaveCount(3);
    await ft.expectWeb(ft.getByTestId('linear-detail-sub-issue').first()).toContainText('ENG-108');

    await ft.expectWeb(ft.getByTestId('linear-detail-relation')).toHaveCount(2);
    await ft.expectWeb(ft.getByTestId('linear-detail-relation-type').first()).toContainText('阻塞');

    {
      const activity = await ft.getByTestId('linear-detail-activity-item').count();
      if (activity !== 4) throw new Error(`4 activity timeline entries expected, got ${activity}`);
    }
    await ft.expectWeb(ft.getByTestId('linear-detail-activity-text').first()).toContainText('登记问题');

    const props = ft.getByTestId('linear-detail-props');
    await ft.expectWeb(props).toBeVisible();
    await ft.expectWeb(ft.getByTestId('linear-detail-prop-status')).toContainText('待办');
    await ft.expectWeb(ft.getByTestId('linear-detail-prop-priority')).toContainText('低');
    await ft.expectWeb(ft.getByTestId('linear-detail-prop-assignee')).toContainText('周砚秋');
    await ft.expectWeb(ft.getByTestId('linear-detail-prop-cycle')).toContainText('周期 24');
    await ft.expectWeb(ft.getByTestId('linear-detail-prop-project')).toContainText('移动端体验');
    await ft.expectWeb(ft.getByTestId('linear-detail-prop-estimate')).toContainText('估算');
    await ft.expectWeb(ft.getByTestId('linear-detail-prop-due')).toContainText('2026-09');

    await ft.expectWeb(props).toContainText('优先级');

    {
      const replicaText = await ft.getByTestId('linear-detail-main').text();
      if (replicaText.includes('Linear')) throw new Error('replica subtree must not contain the "Linear" brand name');
    }

    await shoot(ft, '04-detail');
    await expectNoPageErrors(ft, 'linear-visual:04-detail');
  }

  // ══ Case 05: projects — project cards with progress + cycle overview rows
  // from mock ══
  await openPage(ft, 'linear-projects', '问题追踪 · 项目周期');
  {
    await ft.expectWeb(ft.getByTestId('linear-projects-title')).toContainText('项目与周期');
    await ft.expectWeb(ft.getByTestId('linear-projects-count')).toContainText('3 个项目');

    await ft.expectWeb(ft.getByTestId('linear-projects-card')).toHaveCount(3);
    await ft.expectWeb(ft.getByTestId('linear-projects-card-name').first()).toContainText('平台重构');
    await ft.expectWeb(ft.getByTestId('linear-projects-card-status').first()).toContainText('进行中');
    await ft.expectWeb(ft.getByTestId('linear-projects-card-lead').first()).toContainText('沈');
    await ft.expectWeb(ft.getByTestId('linear-projects-card-summary').first()).toContainText('分层重构');
    await ft.expectWeb(ft.getByTestId('linear-projects-card-progress').first()).toContainText('62%');

    // 进度条填充宽度来自 mock（62% 平台重构）
    {
      const widths = await ft.evaluate<{ fill: number; track: number }>(`(() => {
        const fill = document.querySelector('[data-testid="linear-projects-card-progress-fill"]');
        if (!fill) return null;
        const track = fill.parentElement;
        return {
          fill: fill.getBoundingClientRect().width,
          track: track ? track.getBoundingClientRect().width : 0,
        };
      })()`);
      if (!widths) throw new Error('progress fill element missing');
      const style = await styleOfSelector(ft, '[data-testid="linear-projects-card-progress-fill"]', 'width');
      if (!/px$/.test(style)) throw new Error(`fill width should be px-resolved, got ${style}`);
      const ratio = widths.fill / widths.track;
      if (!(ratio > 0.5)) throw new Error(`fill ratio should be > 0.5 (62%), got ${ratio}`);
      if (!(ratio < 0.75)) throw new Error(`fill ratio should be < 0.75 (62%), got ${ratio}`);
    }

    // 周期概览行：周期名/时间窗/进度/状态 pill（活跃/即将开始/已完成三态样本）
    {
      const cycles = await ft.getByTestId('linear-projects-cycle').count();
      if (cycles !== 7) throw new Error(`7 cycle rows expected, got ${cycles}`);
    }
    await ft.expectWeb(ft.getByTestId('linear-projects-cycle-name').first()).toContainText('周期 23');
    await ft.expectWeb(ft.getByTestId('linear-projects-cycle-window').first()).toContainText('8月4日');
    await ft.expectWeb(ft.getByTestId('linear-projects-cycle-progress').first()).toContainText('100%');
    await ft.expectWeb(ft.getByTestId('linear-projects-cycle-status').first()).toContainText('已完成');
    {
      const statusTexts = await ft.evaluate<string[]>(`(() => {
        const nodes = document.querySelectorAll('[data-testid="linear-projects-cycle-status"]');
        return Array.from(nodes).map(function (el) { return (el.textContent || '').trim(); });
      })()`);
      if (!statusTexts.includes('活跃')) throw new Error(`cycle statuses must include 活跃, got ${JSON.stringify(statusTexts)}`);
      if (!statusTexts.includes('即将开始')) throw new Error(`cycle statuses must include 即将开始, got ${JSON.stringify(statusTexts)}`);
      if (!statusTexts.includes('已完成')) throw new Error(`cycle statuses must include 已完成, got ${JSON.stringify(statusTexts)}`);
    }

    // 品牌紫进度条（--ln-brand 令牌抽查）
    {
      const fillBg = await styleOfSelector(ft, '[data-testid="linear-projects-card-progress-fill"]', 'backgroundColor');
      if (!/94, 106, 210/.test(fillBg)) throw new Error(`progress fill should render brand purple rgb channel, got ${fillBg}`);
    }

    {
      const replicaText = await ft.getByTestId('linear-projects-main').text();
      if (replicaText.includes('Linear')) throw new Error('replica subtree must not contain the "Linear" brand name');
    }

    await shoot(ft, '05-projects');
    await expectNoPageErrors(ft, 'linear-visual:05-projects');
  }

  // ══ Case 06: settings — sub-nav + tabbed form sections + preference
  // switches (static, no submit) ══
  await openPage(ft, 'linear-settings', '问题追踪 · 设置');
  {
    await waitSemanticallyVisible(ft, 'linear-settings-subnav', 10_000);
    await ft.expectWeb(ft.getByTestId('linear-settings-nav-workspace')).toContainText('工作区');
    await ft.expectWeb(ft.getByTestId('linear-settings-nav-preferences')).toContainText('偏好');
    await ft.expectWeb(ft.getByTestId('linear-settings-nav-notifications')).toContainText('通知');
    await ft.expectWeb(ft.getByTestId('linear-settings-nav-members')).toContainText('成员');

    const tabs = ft.getByTestId('linear-settings-tabs');
    await ft.expectWeb(tabs).toBeVisible();
    await ft.expectWeb(tabs).toContainText('常规');
    await ft.expectWeb(tabs).toContainText('外观');
    await ft.expectWeb(tabs).toContainText('工作流');
    {
      const activeText = await ft.evaluate<string>(`(() => {
        const el = document.querySelector('[data-testid="linear-settings-tabs"] [role="tab"][data-active]');
        return el ? (el.textContent || '').trim() : '__none__';
      })()`);
      if (!activeText.includes('常规')) throw new Error(`default active tab should be 常规, got ${activeText}`);
    }

    await ft.expectWeb(ft.getByTestId('linear-settings-fieldset-workspace')).toContainText('工作区信息');
    await waitSemanticallyVisible(ft, 'linear-settings-icon-row', 10_000);
    await waitSemanticallyVisible(ft, 'linear-settings-workspace-name', 10_000);
    await waitSemanticallyVisible(ft, 'linear-settings-workspace-slug', 10_000);
    await waitSemanticallyVisible(ft, 'linear-settings-workspace-desc', 10_000);

    await ft.expectWeb(ft.getByTestId('linear-settings-fieldset-preferences')).toContainText('偏好开关');
    await waitSemanticallyVisible(ft, 'linear-settings-switch-digest', 10_000);
    await waitSemanticallyVisible(ft, 'linear-settings-switch-kbd', 10_000);
    await waitSemanticallyVisible(ft, 'linear-settings-switch-quiet', 10_000);
    await ft.expectWeb(ft.getByTestId('linear-settings-static-note')).toContainText('零写提交');

    {
      const replicaText = await ft.getByTestId('linear-settings-main').text();
      if (replicaText.includes('Linear')) throw new Error('replica subtree must not contain the "Linear" brand name');
    }

    await shoot(ft, '06-settings');
    await expectNoPageErrors(ft, 'linear-visual:06-settings');
  }

  return { cases: 6 };
}
