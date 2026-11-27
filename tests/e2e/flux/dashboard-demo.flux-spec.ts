import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. Live probe 2026-11-28:
 * left/right-panel-expanded are ancestor-only (closestCid=3, selfCid null)
 * and the -collapsed variants mount conditionally — per the Wave 8 rule
 * ancestor-only conversion to mounted semantics is a strength downgrade AND
 * mounted state cannot distinguish the expanded/collapsed variants (same
 * adjudication as Wave 8 scada-editor-panel-collapse); the collapse/expand/
 * undo sites are click handles (real-input channel). Phase 3 terminal
 * adjudication.
 */

/**
 * dashboard-demo 专属断言（plan 482 A1/A2/A5 + plan 538 side panel collapse）：
 * - 双视口几何：运行态面板 px 随实测容器宽缩放、网格比例不变（A1 程序化判据）
 * - 编辑态 Arrow 键移动 1 格 + 单 undo 步还原（A2）
 * - light/dark 面板 chrome 计算样式（A5）
 * - palette/inspector 折叠 + rail 还原（plan 538）
 * 全部程序化判据（2026-08-28 快照政策），零截图。
 *
 * Migrated from tests/e2e/dashboard-demo.spec.ts (E3 Wave 7).
 *
 * Migration notes:
 * - Viewport: the old spec pinned 1600x900 and the A1 case itself flips to
 *   1000x900; those sizes are load-bearing for the geometry contract
 *   (canvasWidth measured < 1200), so they are kept instead of the default
 *   1280x800 desktop pin.
 * - locator.evaluate(el => parseFloat(el.style.left)) → whole-page ft.evaluate
 *   (TODO(migrate-debt): no element-scoped evaluate in the driver).
 * - getComputedStyleValue helper → ft.evaluate getComputedStyle read.
 * - expect.poll → explicit inline poll loops (strength preserved: same
 *   convergence semantics on the CSS-transition canvas width).
 * - panel.press('ArrowRight') → click + ft.keyboard.press (synthetic channel;
 *   arrow keys carry no value-tracker text, so the React tracker issue does
 *   not apply).
 * - Isolation: per-case resetRoute `/#/` bounce; the editor remounts fresh.
 */

const PREVIEW = '[data-slot="dashboard-editor-preview"]';
const PANEL_EDITOR = (id: string) =>
  `[data-slot="dashboard-editor-panel"][data-panel-id="${id}"]`;

async function resetRoute(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="dashboard-editor-panel"]').first()).not.toBeVisible();
}

async function openDashboardDemo(ft: FtGlobal): Promise<void> {
  await resetRoute(ft);
  await ft.setViewportSize(1600, 900);
  await ft.goto('/#/dashboard-demo');
  // 30s: vite dev cold-compiles a heavy route chunk (map-demo parity).
  await ft.expectWeb(ft.getByRole('heading', { name: 'dashboard-editor 演示页', level: 1 })).toBeVisible({
    timeoutMs: 30_000,
  });
  await ft.expectWeb(ft.locator('[data-slot="dashboard-editor-panel"]')).toHaveCount(4, {
    timeoutMs: 30_000,
  });
}

async function enterPreview(ft: FtGlobal): Promise<void> {
  await ft.getByTestId('editor-mode-toggle').click();
  await ft.expectWeb(ft.locator(`${PREVIEW} .nop-dashboard`)).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(ft.locator(`${PREVIEW} [data-slot="dashboard-panel"]`)).toHaveCount(4, {
    timeoutMs: 10_000,
  });
}

interface PanelGeometry {
  left: number;
  top: number;
  width: number;
}

interface PreviewGeometry {
  canvasWidth: number;
  panels: Record<string, PanelGeometry>;
}

/** Whole-page read of the preview geometry (old page.evaluate body verbatim). */
async function readPreviewGeometry(ft: FtGlobal): Promise<PreviewGeometry> {
  // TODO(migrate-debt): element-scoped evaluate — whole-page read.
  const raw = await ft.evaluate(
    `(() => {
      const preview = document.querySelector('${PREVIEW}');
      const canvas = preview?.querySelector('[data-slot="dashboard-canvas"]');
      const panels = Array.from(preview?.querySelectorAll('[data-slot="dashboard-panel"]') ?? []);
      const entries = panels.map((panel) => {
        const id = panel.getAttribute('data-panel-id') ?? '';
        const rect = {
          left: parseFloat(panel.style.left),
          top: parseFloat(panel.style.top),
          width: parseFloat(panel.style.width),
        };
        return [id, rect];
      });
      return {
        canvasWidth: canvas ? canvas.getBoundingClientRect().width : 0,
        panels: Object.fromEntries(entries),
      };
    })()`,
  );
  return raw as PreviewGeometry;
}

/** Read a panel editor's style.left px via whole-page evaluate. */
async function readPanelLeft(ft: FtGlobal, selector: string): Promise<number> {
  const v = await ft.evaluate(
    `(() => { const el = document.querySelector(${JSON.stringify(selector)}); return el ? parseFloat(el.style.left) : NaN; })()`,
  );
  return Number(v);
}

async function pollUntil(
  fn: () => Promise<boolean>,
  timeoutMs: number,
  message: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown = null;
  while (Date.now() < deadline) {
    try {
      if (await fn()) return;
    } catch (e) {
      lastError = e;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(
    `${message} (timeout after ${timeoutMs}ms${lastError ? `; last error: ${String(lastError)}` : ''})`,
  );
}

async function mismatchPx(ft: FtGlobal): Promise<number> {
  const g = await readPreviewGeometry(ft);
  const cw = (g.canvasWidth - 11 * 8) / 12;
  // ux-r10 勘误：R1 起 table-orders 为 x:0 w:12（通栏表），按现行默认修正。
  const expected: Record<string, number> = {
    'kpi-revenue': 3 * cw + 2 * 8,
    'kpi-orders': 3 * cw + 2 * 8,
    'chart-sales': 6 * cw + 5 * 8,
    'table-orders': 12 * cw + 11 * 8,
  };
  return Math.max(
    ...Object.entries(expected).map(([id, v]) => Math.abs((g.panels[id]?.width ?? 0) - v)),
  );
}

const ratioAt = (g: PreviewGeometry): number =>
  (g.panels['kpi-orders']!.left - g.panels['kpi-revenue']!.left) /
  (g.panels['chart-sales']!.left - g.panels['kpi-revenue']!.left);

export default async function dashboardDemo(ft: FtGlobal): Promise<{ cases: number }> {
  // -----------------------------------------------------------------------
  // Case 1 (A1): panels rescale with the measured container across viewports,
  // grid ratio invariant.
  // -----------------------------------------------------------------------
  await openDashboardDemo(ft);
  await enterPreview(ft);

  // 面板 px 与实测容器宽的一致性差（panelToPixels 契约自实测 canvasWidth 复算）。
  // shell 容器宽可能带 CSS 过渡，用轮询等一致性收敛而非单帧快照。
  await pollUntil(
    async () => (await mismatchPx(ft)) < 1,
    15_000,
    'panels settle on the measured canvas width',
  );

  const wide = await readPreviewGeometry(ft);
  if (!(wide.canvasWidth > 0)) throw new Error('canvasWidth must be positive at the wide viewport');
  // A1 判据：容器实测宽 ≠ 旧硬编码 1200，面板几何自实测宽复算成立（上方 poll 已钉）
  if (wide.canvasWidth >= 1200) {
    throw new Error(`wide canvasWidth should be below the legacy hardcoded 1200, got ${wide.canvasWidth}`);
  }

  await ft.setViewportSize(1000, 900);
  await pollUntil(
    async () => (await readPreviewGeometry(ft)).canvasWidth !== wide.canvasWidth,
    15_000,
    'canvas width should change after narrowing the viewport',
  );
  await pollUntil(
    async () => (await mismatchPx(ft)) < 1,
    15_000,
    'panels resettle on the narrowed canvas width',
  );

  const narrow = await readPreviewGeometry(ft);
  if (!(narrow.canvasWidth > 0)) throw new Error('narrow canvasWidth must be positive');
  if (narrow.canvasWidth === wide.canvasWidth) {
    throw new Error('narrow canvasWidth must differ from the wide one');
  }
  if (narrow.canvasWidth >= 1200) {
    throw new Error(`narrow canvasWidth should stay below 1200, got ${narrow.canvasWidth}`);
  }

  // 网格比例不变：left 差值比 = 3 : 6，与视口无关（gap 项在差值中消去）。
  const closeTo = (v: number, target: number, eps: number) => Math.abs(v - target) <= eps;
  const ratioWide = ratioAt(wide);
  const ratioNarrow = ratioAt(narrow);
  if (!closeTo(ratioWide, 0.5, 1e-3)) {
    throw new Error(`wide grid ratio should be ~0.5, got ${ratioWide}`);
  }
  if (!closeTo(ratioNarrow, 0.5, 1e-3)) {
    throw new Error(`narrow grid ratio should be ~0.5, got ${ratioNarrow}`);
  }

  await expectNoPageErrors(ft, 'dashboard-demo:adaptive-geometry');

  // -----------------------------------------------------------------------
  // Case 2 (A2a): ArrowRight moves the selected panel one grid cell, one undo
  // step restores it.
  // -----------------------------------------------------------------------
  await openDashboardDemo(ft);
  const panelSel = PANEL_EDITOR('kpi-revenue');
  const ordersSel = PANEL_EDITOR('kpi-orders');

  // stride = 同行相邻面板 left 差（跨 3 列），由 live DOM 推导，不假设容器宽
  const threeColSpan = (await readPanelLeft(ft, ordersSel)) - (await readPanelLeft(ft, panelSel));
  const leftBefore = await readPanelLeft(ft, panelSel);

  await ft.locator(panelSel).click();
  await ft.expectWeb(ft.locator(panelSel)).toHaveAttribute('data-selected', 'true');
  // Synthetic clicks do not move DOM focus; the panel is tabIndex=0, so focus
  // it explicitly before dispatching the arrow key (keydown lands on the
  // focused element).
  await ft.evaluate(`document.querySelector(${JSON.stringify(panelSel)}).focus()`);
  await ft.keyboard.press('ArrowRight');

  const leftAfter = await readPanelLeft(ft, panelSel);
  if (Math.abs(leftAfter - leftBefore - threeColSpan / 3) > 0.5) {
    throw new Error(
      `ArrowRight should move one 1-col cell (stride/3): before=${leftBefore} after=${leftAfter} stride=${threeColSpan}`,
    );
  }

  // 单次按键 = 单 undo 步：一次 undo 精确还原，undo 栈随之清空（按钮回到 disabled）
  await ft.getByTestId('editor-undo').click();
  await pollUntil(
    async () => closeTo(await readPanelLeft(ft, panelSel), leftBefore, 1e-3),
    10_000,
    'one undo step should restore the panel left position',
  );
  const disabledAttr = await ft.getByTestId('editor-undo').attr('disabled');
  if (disabledAttr !== '') {
    throw new Error(`undo button should return to disabled after the stack drains, attr=${JSON.stringify(disabledAttr)}`);
  }

  await expectNoPageErrors(ft, 'dashboard-demo:arrow-undo');

  // -----------------------------------------------------------------------
  // Case 3 (A2b): ArrowLeft clamps at the canvas origin.
  // -----------------------------------------------------------------------
  await openDashboardDemo(ft);
  await ft.locator(panelSel).click();
  await ft.expectWeb(ft.locator(panelSel)).toHaveAttribute('data-selected', 'true');
  await ft.evaluate(`document.querySelector(${JSON.stringify(panelSel)}).focus()`);

  await ft.keyboard.press('ArrowLeft');
  const leftClamped = await readPanelLeft(ft, panelSel);
  if (leftClamped !== 0) {
    throw new Error(`ArrowLeft should clamp kpi-revenue at origin, got left=${leftClamped}`);
  }
  await expectNoPageErrors(ft, 'dashboard-demo:arrow-clamp');

  // -----------------------------------------------------------------------
  // Case 4 (A5): panel chrome computed styles respond to the data-mode flip.
  // -----------------------------------------------------------------------
  await openDashboardDemo(ft);
  await enterPreview(ft);

  const previewPanelSel = `${PREVIEW} [data-slot="dashboard-panel"][data-panel-id="kpi-revenue"]`;
  const readChrome = async (): Promise<{ border: string; background: string }> => {
    // TODO(migrate-debt): element-scoped evaluate — whole-page getComputedStyle read.
    const v = await ft.evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(previewPanelSel)}); if (!el) return null; const cs = getComputedStyle(el); return { border: cs.borderTopColor, background: cs.backgroundColor }; })()`,
    );
    if (!v) throw new Error('preview panel kpi-revenue not found for chrome read');
    return v as { border: string; background: string };
  };

  const light = await readChrome();

  await ft.locator('[aria-label="模式"]').selectOption('dark');
  await ft.expectWeb(ft.locator('html')).toHaveAttribute('data-mode', 'dark', { timeoutMs: 5_000 });

  const dark = await readChrome();
  if (dark.border === light.border) {
    throw new Error(`panel border-top-color should change in dark mode (both=${light.border})`);
  }
  if (dark.background === light.background) {
    throw new Error(`panel background-color should change in dark mode (both=${light.background})`);
  }

  await expectNoPageErrors(ft, 'dashboard-demo:dark-chrome');

  // -----------------------------------------------------------------------
  // Case 5 (plan 538): palette/inspector header buttons collapse both sides,
  // rails restore them.
  // -----------------------------------------------------------------------
  await openDashboardDemo(ft);

  await ft.expectWeb(ft.getByTestId('left-panel-expanded')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('right-panel-expanded')).toBeVisible({ timeoutMs: 10_000 });

  await ft.getByTestId('collapse-palette').click();
  await ft.expectWeb(ft.getByTestId('left-panel-collapsed')).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.getByTestId('left-panel-expanded')).toHaveCount(0, { timeoutMs: 5_000 });

  await ft.getByTestId('collapse-inspector').click();
  await ft.expectWeb(ft.getByTestId('right-panel-collapsed')).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.getByTestId('right-panel-expanded')).toHaveCount(0, { timeoutMs: 5_000 });

  await ft.getByTestId('expand-left-panel').click();
  await ft.expectWeb(ft.getByTestId('left-panel-expanded')).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.getByTestId('left-panel-collapsed')).toHaveCount(0, { timeoutMs: 5_000 });

  await ft.getByTestId('expand-right-panel').click();
  await ft.expectWeb(ft.getByTestId('right-panel-expanded')).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.getByTestId('right-panel-collapsed')).toHaveCount(0, { timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'dashboard-demo:side-panel-collapse');

  return { cases: 5 };
}
