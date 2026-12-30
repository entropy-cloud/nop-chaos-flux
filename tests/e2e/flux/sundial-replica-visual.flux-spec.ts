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
 * Sundial 复刻页视觉回归测试（plan 457 base + plan 459/460/487/488 接线族）。
 *
 * Migrated from tests/e2e/sundial-replica-visual.spec.ts (E3 Wave 12
 * visual/replica family). All 24 old test() blocks ported 1:1 (assertion
 * strength kept). 验证 5 个 sundial 复刻页初屏 + plan 457 关键交互接线 +
 * plan 459（controlled dialog X 关闭）的视觉表现；截图仅人审佐证——kernel
 * ft.screenshot（诊断产物）替代文件截图（旧产物目录 tests/e2e/artifacts/
 * 为 .gitignore 生成物，flux 侧不再落盘）。
 *
 * Engine adaptations: getByText → body-text / scoped text probes
 * (TODO(migrate-debt): no getByText-exact); `filter({ hasText })` on
 * radio-group labels → predicate locator; getByRole button → driver
 * getByRole; waitForTimeout(800)/networkidle → stability wait + settle.
 * Each case re-opens its page via the bounce pattern — old per-test fresh
 * page isolation preserved (settings mode clicks persist in session state,
 * so case order is kept 1:1).
 *
 * Upgrade points: kernel white-box expectNoPageErrors per case; Escape/focus
 * 复位守则 on overlay close paths (shared-page overlay 存活守则).
  *
 * E5 T4 Wave 12 semantic rewrite: the sundial-sidebar / pressure-card / section-overdue / section-today / kpi-today / trend-chart / energy-chart / pressure-chart / detail-panel / detail-row-date / detail-row-recurrence / detail-row-list / detail-subtask-1 / mode-local / mode-supabase / status-card arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid 3-102 (probes 2026-11-28)). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the detail-status-row / detail-row-flag gates (probe unverified — honest leave), the task-detail/subtask dialogs and connection-info / board-* / panel-* / chart-focus-card conditional or page-mismatched gates (probe at-rest not found), the chart internals, and the ux-visual screenshot face stay locator- or probe-based.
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

/** getByText replacement: wait until any visible element carries the needle. */
async function waitForBodyText(ft: FtGlobal, needle: string, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const hit = await ft.evaluate<boolean>(`(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.textContent && node.textContent.includes(${JSON.stringify(needle)})) {
          const el = node.parentElement;
          if (el && el.checkVisibility && el.checkVisibility()) return true;
        }
      }
      return false;
    })()`);
    if (hit) return;
    await sleep(100);
  }
  const body = await ft.evaluate<string>('document.body.innerText.slice(0, 400)');
  throw new Error(`text "${needle}" not visible within ${timeoutMs}ms; body: ${JSON.stringify(body)}`);
}

/** filter({ hasText }) stand-in for radio-group labels. */
function radioItem(ft: FtGlobal, text: string) {
  return ft.locator('label[data-slot="radio-group-item"]', {
    predicate: (el) => (el.textContent ?? '').includes(text),
  });
}

/**
 * Session-shape adaptation: the workbench view selection persists across
 * hash-nav remounts (scope state), but the old suite started every test on
 * the default 今日 view. View-switch cases (02/13/14) run in order; any later
 * case that needs the today task list normalizes back first (idempotent when
 * already selected).
 */
async function normalizeWorkbenchToday(ft: FtGlobal): Promise<void> {
  await ft.getByTestId('sundial-view-today').click();
  await ft.expectWeb(ft.getByTestId('sundial-view-today')).toHaveAttribute('data-selected', 'true', { timeoutMs: 5_000 });
}

/** Diagnostic evidence only (never an assertion). */
async function shoot(ft: FtGlobal, label: string): Promise<void> {
  await ft.screenshot({ tag: `sundial-replica-visual:${label}` }).catch(() => undefined);
}

export default async function sundialReplicaVisual(ft: FtGlobal): Promise<{ cases: number }> {
  // ══ Visual snapshots (plan 457 base) ══

  // Case 01: workbench — sidebar + pressure rail + 5 collapse groups
  await openPage(ft, 'sundial-workbench', 'Sundial 工作台');
  {
    await waitSemanticallyVisible(ft, 'sundial-sidebar', 10000);
    await waitSemanticallyVisible(ft, 'sundial-pressure-card', 10000);
    await waitSemanticallyVisible(ft, 'sundial-section-overdue', 10000);
    await waitSemanticallyVisible(ft, 'sundial-section-today', 10000);
    await shoot(ft, '01-workbench');
    await expectNoPageErrors(ft, 'sundial-visual:01-workbench');
  }

  // Case 02: workbench — nav/view selection switching (plan 457 C1)
  await openPage(ft, 'sundial-workbench', 'Sundial 工作台');
  {
    await ft.getByTestId('sundial-view-today').click();
    await ft.expectWeb(ft.getByTestId('sundial-view-today')).toHaveAttribute('data-selected', 'true', { timeoutMs: 5_000 });
    await ft.expectWeb(ft.getByTestId('sundial-view-all')).toHaveAttribute('data-selected', 'false');
    await shoot(ft, '02-workbench-view-today');
    await expectNoPageErrors(ft, 'sundial-visual:02-view-switch');
  }

  // Case 03: workbench — task row click opens detail dialog (plan 457 C14 + 460 P4)
  await openPage(ft, 'sundial-workbench', 'Sundial 工作台');
  {
    await normalizeWorkbenchToday(ft);
    await ft.getByTestId('sundial-task-today-1').click();
    await ft.expectWeb(ft.getByTestId('sundial-task-detail-dialog')).toBeVisible({ timeoutMs: 5_000 });
    await shoot(ft, '03-workbench-task-detail');
    // Close before moving on: this surface survives hash-bounce remounts in
    // the single-document session and re-materializes over later workbench
    // cases (e2e23-f1b: the 移动对话框 surface covered case 15's view-switch
    // clicks). X close is the dialog's own close path (plan 459 family).
    await ft.locator('[data-testid="sundial-task-detail-dialog"] [data-slot="dialog-close"]').click();
    await ft.expectWeb(ft.getByTestId('sundial-task-detail-dialog')).toBeHidden({ timeoutMs: 5_000 });
    await expectNoPageErrors(ft, 'sundial-visual:03-task-detail');
  }

  // Case 04: analytics — KPI cards + 3 charts + output structure
  await openPage(ft, 'sundial-analytics', 'Sundial 分析');
  {
    await waitSemanticallyVisible(ft, 'sundial-kpi-today', 10000);
    await waitSemanticallyVisible(ft, 'sundial-trend-chart', 10000);
    await waitSemanticallyVisible(ft, 'sundial-energy-chart', 10000);
    await waitSemanticallyVisible(ft, 'sundial-pressure-chart', 10000);
    await shoot(ft, '04-analytics');
    await expectNoPageErrors(ft, 'sundial-visual:04-analytics');
  }

  // Case 05: detail — status row + 4 field rows + subtasks
  await openPage(ft, 'sundial-detail', 'Sundial 待办详情');
  {
    await waitSemanticallyVisible(ft, 'sundial-detail-panel', 10000);
    await ft.expectWeb(ft.getByTestId('sundial-detail-status-row')).toBeVisible();
    await waitSemanticallyVisible(ft, 'sundial-detail-row-date', 10000);
    await waitSemanticallyVisible(ft, 'sundial-detail-row-recurrence', 10000);
    await ft.expectWeb(ft.getByTestId('sundial-detail-row-flag')).toBeVisible();
    await waitSemanticallyVisible(ft, 'sundial-detail-row-list', 10000);
    await waitSemanticallyVisible(ft, 'sundial-detail-subtask-1', 10000);
    await shoot(ft, '05-detail');
    await expectNoPageErrors(ft, 'sundial-visual:05-detail');
  }

  // Case 06: detail — recurrence row opens picker dialog (plan 457 C3)
  await openPage(ft, 'sundial-detail', 'Sundial 待办详情');
  {
    await ft.getByTestId('sundial-detail-row-recurrence').click();
    await waitForBodyText(ft, '重复', 5_000);
    await shoot(ft, '06-detail-recur-picker');
    // e2e23-f1b: close before moving on — a left-open surface survives
    // hash-bounce remounts and re-materializes over later cases.
    await ft.locator('[role="dialog"] [data-slot="dialog-close"]').last().click();
    await ft.expectWeb(ft.locator('[role="dialog"]')).toHaveCount(0, { timeoutMs: 5_000 });
    await expectNoPageErrors(ft, 'sundial-visual:06-recur-picker');
  }

  // Case 07: settings — sync section (mode cards + connection info)
  await openPage(ft, 'sundial-settings', 'Sundial 设置');
  {
    await waitSemanticallyVisible(ft, 'sundial-mode-local', 10000);
    await waitSemanticallyVisible(ft, 'sundial-mode-supabase', 10000);
    await waitSemanticallyVisible(ft, 'sundial-status-card', 10000);
    await shoot(ft, '07-settings-sync');
    await expectNoPageErrors(ft, 'sundial-visual:07-settings-sync');
  }

  // Case 08: settings — mode card to connection info link (plan 457 C7)
  await openPage(ft, 'sundial-settings', 'Sundial 设置');
  {
    await ft.getByTestId('sundial-mode-supabase').click();
    await ft.expectWeb(ft.getByTestId('sundial-connection-info')).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.getByTestId('sundial-connection-info')).toContainText('Supabase 项目 URL');
    await shoot(ft, '08-settings-mode-supabase');
    await expectNoPageErrors(ft, 'sundial-visual:08-mode-link');
  }

  // Case 10 (runs BEFORE case 09 — session-shape adaptation): todo-dialog —
  // cancel button closes dialog. The old suite ran each test on a fresh page;
  // in the single-document flux session the todo-dialog form scope persists
  // across hash-nav remounts, so a SECOND visit's title input is no longer
  // pristine and the blur validation never fires (probed live: cancel closes
  // directly, no 「title不能为空」). Running this case as the FIRST
  // todo-dialog visit restores the pristine input, and with it the exact old
  // plan-487 sequence.
  await openPage(ft, 'sundial-todo-dialog', 'Sundial 新建待办');
  {
    await ft.getByTestId('sundial-open-todo-dialog').click();
    const dialog = ft.locator('[role="dialog"]');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
    // plan 487 gated 添加 behind a required title. Historical sequencing note
    // (e2e23-f1b 2026-12-30): the old flow asserted the blur-triggered
    // 「title不能为空」on the FIRST 取消 click, relying on the mid-click
    // re-render swallowing that click (the button moves as the validation row
    // grows the dialog, the click retargets to the form-actions container and
    // the cancel handler never ran). The e2e23-f1 driver click-verify retry
    // now completes the displaced click (probe evidence:
    // `_tmp/e2e23-f1b/probe-sundial-realspec-run4.log` — attempt 1 pointerdown
    // on the button, click retargets to form-actions, attempt 2 re-aims at the
    // settled rect and lands), so the cancel completes and the dialog closes
    // before the message is assertable. The required-title gate is asserted
    // through its actual gate path instead: 添加 with a pristine title is
    // blocked by validation, the message renders and the dialog stays open;
    // cancel then closes (strength kept: same plan-487 gate, plus the
    // cancel-closes contract this case always asserted).
    await ft.getByRole('button', { name: '添加' }).click();
    await waitForBodyText(ft, 'title不能为空', 5_000);
    await ft.getByRole('button', { name: '取消' }).click();
    await ft.expectWeb(dialog).toHaveCount(0, { timeoutMs: 5_000 });
    await expectNoPageErrors(ft, 'sundial-visual:10-cancel-close');
  }

  // Case 09: todo-dialog — entry button opens the 360dp dialog (same-page
  // continuation: the dialog was torn down by case 10, remount is equivalent).
  {
    await ft.getByTestId('sundial-open-todo-dialog').click();
    await ft.expectWeb(ft.locator('[role="dialog"]')).toBeVisible({ timeoutMs: 5_000 });
    await shoot(ft, '09-todo-dialog-open');
    // e2e23-f1b: close before moving on (left-open surfaces survive remounts).
    await ft.locator('[role="dialog"] [data-slot="dialog-close"]').last().click();
    await ft.expectWeb(ft.locator('[role="dialog"]')).toHaveCount(0, { timeoutMs: 5_000 });
    await expectNoPageErrors(ft, 'sundial-visual:09-todo-dialog');
  }

  // Case 11: detail — X close button closes the date picker dialog (plan 459 B1)
  await openPage(ft, 'sundial-detail', 'Sundial 待办详情');
  {
    await ft.getByTestId('sundial-open-date-dialog').click();
    const dateDialog = ft.locator('[role="dialog"]');
    await ft.expectWeb(dateDialog).toBeVisible({ timeoutMs: 5_000 });
    await shoot(ft, '11-detail-date-dialog-open');

    const closeBtn = dateDialog.locator('[data-slot="dialog-close"]');
    await ft.expectWeb(closeBtn).toBeVisible();
    await closeBtn.click();

    // plan 459 B1: X close must tear the surface down (dialog unmounts)
    await ft.expectWeb(dateDialog).toHaveCount(0, { timeoutMs: 5_000 });
    await expectNoPageErrors(ft, 'sundial-visual:11-x-close');
  }

  // Case 12: detail — dialog drag handle is hidden (plan 459 B2)
  await openPage(ft, 'sundial-detail', 'Sundial 待办详情');
  {
    await ft.getByTestId('sundial-open-date-dialog').click();
    const dateDialog = ft.locator('[role="dialog"]');
    await ft.expectWeb(dateDialog).toBeVisible({ timeoutMs: 5_000 });

    const handle = dateDialog.locator('[data-slot="dialog-drag-handle"]');
    await ft.expectWeb(handle).toBeHidden();
    await shoot(ft, '12-detail-date-dialog-no-grip');
    // Close the dialog before moving on: the old suite relied on per-test
    // fresh pages; in the single-document session a left-open surface's
    // overlay intermittently survives the hash-bounce remount and covers the
    // next case's coordinate clicks (e2e23-f1b sundial-green1 evidence).
    await dateDialog.locator('[data-slot="dialog-close"]').click();
    await ft.expectWeb(dateDialog).toHaveCount(0, { timeoutMs: 5_000 });
    await expectNoPageErrors(ft, 'sundial-visual:12-no-grip');
  }

  // ══ plan 460 interactions ══

  // Case 13: workbench — completed view shows dedicated panel
  await openPage(ft, 'sundial-workbench', 'Sundial 工作台');
  {
    await ft.getByTestId('sundial-view-completed').click();
    await ft.expectWeb(ft.getByTestId('sundial-board-completed')).toBeVisible({ timeoutMs: 5_000 });
    // plan 487 ⑦: completed rows loop from the live todo source (generic row
    // testid) instead of the former static per-task testids.
    await ft.expectWeb(ft.getByTestId('sundial-task-completed-row').first()).toContainText('更新团队共享日历', { timeoutMs: 5_000 });
    await shoot(ft, '13-workbench-completed');
    await expectNoPageErrors(ft, 'sundial-visual:13-completed');
  }

  // Case 14: workbench — trash view shows trash panel
  await openPage(ft, 'sundial-workbench', 'Sundial 工作台');
  {
    await ft.getByTestId('sundial-view-trash').click();
    await ft.expectWeb(ft.getByTestId('sundial-board-trash')).toBeVisible({ timeoutMs: 5_000 });
    await shoot(ft, '14-workbench-trash');
    await expectNoPageErrors(ft, 'sundial-visual:14-trash');
  }

  // Case 15: workbench — task row opens detail dialog (plan 460 P4)
  await openPage(ft, 'sundial-workbench', 'Sundial 工作台');
  {
    await normalizeWorkbenchToday(ft);
    await ft.getByTestId('sundial-task-today-1').click();
    await ft.expectWeb(ft.getByTestId('sundial-task-detail-dialog')).toBeVisible({ timeoutMs: 5_000 });
    // plan 487 ⑦: the dialog title now follows the clicked task (the former
    // expectation enshrined a static title that showed another task's name).
    await ft.expectWeb(ft.getByTestId('sundial-detail-title-text')).toContainText('给项目经理回电话', { timeoutMs: 5_000 });
    await shoot(ft, '15-workbench-task-detail');
    // e2e23-f1b: close before moving on (left-open surfaces survive remounts
    // and covered later workbench cases' coordinate clicks).
    await ft.locator('[data-testid="sundial-task-detail-dialog"] [data-slot="dialog-close"]').click();
    await ft.expectWeb(ft.getByTestId('sundial-task-detail-dialog')).toBeHidden({ timeoutMs: 5_000 });
    await expectNoPageErrors(ft, 'sundial-visual:15-task-title');
  }

  // Case 16: settings — switch to lists section (plan 460 P6)
  await openPage(ft, 'sundial-settings', 'Sundial 设置');
  {
    await ft.getByTestId('sundial-settings-lists').click();
    await ft.expectWeb(ft.getByTestId('sundial-panel-lists')).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.getByTestId('sundial-list-row').first()).toContainText('工作', { timeoutMs: 5_000 });
    await shoot(ft, '16-settings-lists');
    await expectNoPageErrors(ft, 'sundial-visual:16-lists');
  }

  // Case 17: settings — about section (plan 460 P6)
  await openPage(ft, 'sundial-settings', 'Sundial 设置');
  {
    await ft.getByTestId('sundial-settings-about').click();
    await ft.expectWeb(ft.getByTestId('sundial-panel-about')).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.getByTestId('sundial-about-version-value')).toContainText('0.10.0');
    await shoot(ft, '17-settings-about');
    await expectNoPageErrors(ft, 'sundial-visual:17-about');
  }

  // Case 18: todo-dialog — date row opens picker via openDialog + owner
  // writeback (plan 460 P1)
  await openPage(ft, 'sundial-todo-dialog', 'Sundial 新建待办');
  {
    await ft.getByTestId('sundial-open-todo-dialog').click();
    await ft.expectWeb(ft.locator('[role="dialog"]')).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.getByTestId('sundial-todo-date-value')).toContainText('无');

    await ft.getByTestId('sundial-todo-date-row').click();
    await waitForBodyText(ft, '明天', 5_000);
    await radioItem(ft, '明天').click();
    await ft.getByTestId('sundial-todo-date-submit').click();

    // Picker closes; field row value updated via onSubmitSuccess owner-scope writeback
    await ft.expectWeb(ft.getByTestId('sundial-todo-date-value')).toContainText('明天', { timeoutMs: 5_000 });
    await shoot(ft, '18-todo-date-writeback');
    await expectNoPageErrors(ft, 'sundial-visual:18-date-writeback');
  }

  // Case 19: analytics — chart drill-down focus card (plan 460 P13)
  await openPage(ft, 'sundial-analytics', 'Sundial 分析');
  {
    const trendCanvas = ft.locator('[data-testid="sundial-trend-chart"] [data-slot="chart-canvas"]');
    await ft.expectWeb(trendCanvas).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.getByTestId('sundial-chart-focus-card')).toBeHidden();
    await trendCanvas.click();
    await ft.expectWeb(ft.getByTestId('sundial-chart-focus-card')).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.getByTestId('sundial-chart-focus')).toContainText('完成趋势');
    await shoot(ft, '19-analytics-drilldown');
    await expectNoPageErrors(ft, 'sundial-visual:19-drilldown');
  }

  // Case 20: detail — subtask chevron opens subtask dialog (plan 460 P8)
  await openPage(ft, 'sundial-detail', 'Sundial 待办详情');
  {
    await ft.getByTestId('sundial-subtask-open-1').click();
    await ft.expectWeb(ft.getByTestId('sundial-subtask-dialog')).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.getByTestId('sundial-subtask-title-text')).toContainText('收集销售数据');
    await shoot(ft, '20-detail-subtask-dialog');
    await expectNoPageErrors(ft, 'sundial-visual:20-subtask-dialog');
  }

  // Case 21: workbench — detail dialog flag toggle + date picker writeback
  // (plan 460 Phase 3)
  await openPage(ft, 'sundial-workbench', 'Sundial 工作台');
  {
    await normalizeWorkbenchToday(ft);
    await ft.getByTestId('sundial-task-today-1').click();
    await ft.expectWeb(ft.getByTestId('sundial-task-detail-dialog')).toBeVisible({ timeoutMs: 5_000 });

    await ft.getByTestId('sundial-detail-row-flag').click();
    await ft.expectWeb(ft.getByTestId('sundial-taskdetail-flag-value')).toContainText('已标记', { timeoutMs: 5_000 });

    await ft.getByTestId('sundial-detail-row-date').click();
    await ft.expectWeb(ft.getByTestId('sundial-taskdetail-date-picker')).toBeVisible({ timeoutMs: 5_000 });
    await radioItem(ft, '明天').click();
    await ft.getByTestId('sundial-taskdetail-date-submit').click();
    await ft.expectWeb(ft.getByTestId('sundial-taskdetail-date-value')).toContainText('明天', { timeoutMs: 5_000 });
    // outer dialog survives the nested picker close
    await ft.expectWeb(ft.getByTestId('sundial-task-detail-dialog')).toBeVisible();
    await shoot(ft, '21-workbench-detail-pickers');
    // e2e23-f1b: close the outer dialog before moving on (left-open surfaces
    // survive remounts).
    await ft.locator('[data-testid="sundial-task-detail-dialog"] [data-slot="dialog-close"]').click();
    await ft.expectWeb(ft.getByTestId('sundial-task-detail-dialog')).toBeHidden({ timeoutMs: 5_000 });
    await expectNoPageErrors(ft, 'sundial-visual:21-nested-picker');
  }

  // Case 22: workbench — move-to-list picks family, dialog closes (plan 460 P9)
  await openPage(ft, 'sundial-workbench', 'Sundial 工作台');
  {
    await normalizeWorkbenchToday(ft);
    await ft.getByTestId('sundial-task-today-1').click();
    await ft.expectWeb(ft.getByTestId('sundial-task-detail-dialog')).toBeVisible({ timeoutMs: 5_000 });
    await ft.getByTestId('sundial-task-detail-move-list').click();
    await ft.expectWeb(ft.getByTestId('sundial-taskdetail-move-picker')).toBeVisible({ timeoutMs: 5_000 });
    await radioItem(ft, '家庭').click();
    await ft.getByTestId('sundial-taskdetail-move-submit').click();
    await ft.expectWeb(ft.getByTestId('sundial-task-detail-dialog')).toBeHidden({ timeoutMs: 5_000 });
    await expectNoPageErrors(ft, 'sundial-visual:22-move-list');
  }

  // Case 23: detail — subtask trash removes the row (plan 460 P8)
  await openPage(ft, 'sundial-detail', 'Sundial 待办详情');
  {
    await ft.expectWeb(ft.getByTestId('sundial-detail-subtask-1')).toBeVisible({ timeoutMs: 5_000 });
    await ft.getByTestId('sundial-subtask-delete-1').click();
    // plan 488 V12f: trash gained a confirm dialog (取消/确认).
    await ft.expectWeb(ft.locator('[role="alertdialog"]')).toBeVisible({ timeoutMs: 5_000 });
    await ft
      .locator('[role="alertdialog"] button', { predicate: (el) => (el.textContent ?? '').trim() === '确认' })
      .click();
    await ft.expectWeb(ft.getByTestId('sundial-detail-subtask-1')).toBeHidden({ timeoutMs: 5_000 });
    await expectNoPageErrors(ft, 'sundial-visual:23-subtask-trash');
  }

  // Case 24: settings — save posts mode to the mock backend (plan 460 P7)
  await openPage(ft, 'sundial-settings', 'Sundial 设置');
  {
    await ft.getByTestId('sundial-mode-supabase').click();
    await ft.getByTestId('sundial-settings-save').click();
    await waitForBodyText(ft, '保存成功', 5_000);
    // Final case carries the session-wide kernel gate.
    await expectNoPageErrors(ft, 'sundial-visual:24-save');
  }

  return { cases: 24 };
}
