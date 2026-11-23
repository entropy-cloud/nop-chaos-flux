import { test, expect, type Page } from '@playwright/test';
import { getComputedStyleValue, expectCssVarResolves } from './helpers/visual-assert.js';

// plan 479 Phase 3：定位全面 testid 化（消中文按钮/srcdoc 模板名字面量）+
// 画布视觉断言（选中 outline / 手柄边框 / 吸附辅助线 / 标尺定位 / light-dark 双态计算样式）。

const PX_PER_MM = 3.7795;

async function openPreview(page: Page) {
  await page.getByTestId('print-designer-preview').click();
  await expect(page.getByTestId('print-preview')).toBeVisible();
}

/** 当前模板名（demo 页 data-template-name 钩子）：srcdoc title / 导出文件名断言走动态值。 */
async function currentTemplateName(page: Page): Promise<string> {
  const name = await page.getByTestId('print-demo-actions').getAttribute('data-template-name');
  expect(name, 'demo page must expose the active template name').toBeTruthy();
  return name as string;
}

/** 从纸面 DOM 几何反推当前 zoom（widthPx = mmToPx(210) × zoom）。 */
async function paperZoom(page: Page): Promise<number> {
  return page.locator('.nop-print-paper').evaluate((paper) => {
    const widthMm = Number((paper as HTMLElement).style.width.replace('px', ''));
    return widthMm / (210 * 3.7795);
  });
}

test.describe('print designer playground', () => {
  test.beforeEach(async ({ page }) => {
    // vite dev 冷启动按需编译整图，首次可达 30s+，初始可见性放宽
    await page.goto('/#/print-designer', { waitUntil: 'commit' });
    await expect(page.getByTestId('print-designer-demo')).toBeVisible({ timeout: 90000 });
  });

  test('route loads the full designer shell', async ({ page }) => {
    await expect(page.getByTestId('print-designer')).toBeVisible();
    await expect(page.getByTestId('print-toolbar')).toBeVisible();
    await expect(page.getByTestId('print-palette')).toBeVisible();
    await expect(page.getByTestId('print-designer-canvas')).toBeVisible();
    await expect(page.getByTestId('print-inspector')).toBeVisible();
    // A4 出库单示例：表格 + 二维码元素已在画布上
    const canvas = page.getByTestId('print-designer-canvas');
    await expect(canvas.locator('[data-element-id="items"]')).toBeVisible();
  });

  test('palette click adds an element to the canvas', async ({ page }) => {
    const canvas = page.getByTestId('print-designer-canvas');
    const before = await canvas.locator('.nop-print-element').count();
    await page.getByTestId('print-palette').locator('[data-palette-type="text"]').click();
    await expect(canvas.locator('.nop-print-element')).toHaveCount(before + 1);
  });

  test('preview renders paginated same-source output with bound values and page count', async ({ page }) => {
    await openPreview(page);
    const frame = page.getByTestId('print-preview-frame');
    const srcdoc = await frame.getAttribute('srcdoc');
    expect(srcdoc).toContain(await currentTemplateName(page)); // 模板名 → <title>（动态钩子，消中文字面量）
    expect(srcdoc).toContain('CK-2026-0901'); // field 绑定（orderNo）
    expect(srcdoc).toContain('货物-40'); // 表格最后一行（40 行数据）
    expect(srcdoc).toContain('fmt-page');
    const pageCount = Number(await page.getByTestId('print-preview-page-count').textContent());
    expect(pageCount).toBeGreaterThanOrEqual(2); // 40 行 × 7mm 跨页
  });

  test('barcode renders as a real svg element in the preview (P3 handover)', async ({ page }) => {
    await page.getByTestId('print-demo-template-receipt').click();
    await openPreview(page);
    const frame = page.getByTestId('print-preview-frame');
    const srcdoc = await frame.getAttribute('srcdoc');
    // 真机浏览器中 jsbarcode 渲染 CODE128 → 内嵌 svg；happy-dom 降级空串时此断言必红
    expect(srcdoc).toContain('<svg');
    expect(srcdoc).toContain(await currentTemplateName(page));
  });

  test('export button triggers a pdf download', async ({ page }) => {
    const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
    await page.getByTestId('print-demo-export-pdf').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(`${await currentTemplateName(page)}.pdf`);
  });

  test('print button is present without opening a print dialog', async ({ page }) => {
    await expect(page.getByTestId('print-demo-print')).toBeVisible();
  });

  // missing-components L0.4（plan 502 Phase 4）：浏览器打印链程序化断言——
  // 点击「打印」→ printPrintTemplate 挂载隐藏 iframe[data-print-frame] 并写入
  // 分页 srcdoc（含绑定数据）→ demo 状态行确认链路完成。
  test('print button mounts the hidden print frame with bound data', async ({ page }) => {
    await page
      .locator('[data-testid="print-demo-actions"]')
      .getByRole('button', { name: '打印', exact: true })
      .click();
    const printFrame = page.locator('iframe[data-print-frame]');
    await expect(printFrame).toHaveCount(1);
    const srcdoc = await printFrame.getAttribute('srcdoc');
    expect(srcdoc).toContain('出库单');
    expect(srcdoc).toContain('CK-2026-0901'); // field 绑定（orderNo）
    expect(srcdoc).toContain('fmt-page'); // 分页产物
    await expect(page.getByTestId('print-demo-output')).toHaveText('已发送到打印机对话框');
  });

  test('P5: rendered table rows stay inside their slice frames (row-height closure)', async ({ page }) => {
    await openPreview(page);
    const frame = page.getByTestId('print-preview-frame');
    await expect(frame).toBeVisible();
    const frameLocator = page.frameLocator('[data-testid="print-preview-frame"]');
    await expect(frameLocator.locator('.fmt-page').first()).toBeVisible();
    // D21-04 数值闭合：每个 tr 的渲染高度 ≤ 排版行高 7mm 换算 px + 20% 容差（真实 Chromium 布局）
    const overflow = await frameLocator.locator('tbody tr').evaluateAll((rows) =>
      rows.filter((row) => {
        const rect = row.getBoundingClientRect();
        return rect.height > 7 * (96 / 25.4) * 1.2; // 7mm ≈ 26.46px，容差后 ≈31.75px
      }).length,
    );
    expect(overflow).toBe(0);
  });

  test('P5: aggregate row and page number are visible in the paginated output', async ({ page }) => {
    await openPreview(page);
    const frame = page.getByTestId('print-preview-frame');
    await expect(frame).toBeVisible();
    const frameLocator = page.frameLocator('[data-testid="print-preview-frame"]');
    // D21-03：聚合行落在 frame 内（末页 tfoot 数量 = 页数至少 1，且金额列含聚合文本）
    await expect(frameLocator.locator('tfoot .fmt-aggregate').first()).toBeVisible();
    // pageNumber 元素：页码 token 已按页注入
    const srcdoc = await frame.getAttribute('srcdoc');
    // pageNumber 已按页解析为文本（页脚 region），HTML 中不存在 'pageNumber' 字面量
    expect(srcdoc).toContain('>1/2<');
  });

  test('selection outline and resize handle border render via the primary token (computed styles)', async ({ page }) => {
    const canvas = page.getByTestId('print-designer-canvas');
    const element = canvas.locator('[data-element-id="items"]');
    await element.click();
    await expect(element).toHaveClass(/nop-print-element-selected/);

    await expect(element).toHaveCSS('outline-style', 'solid');
    const outlineColor = await getComputedStyleValue(element, 'outline-color');
    expect(outlineColor, 'selection outline must be painted (not transparent)').not.toBe('rgba(0, 0, 0, 0)');

    const handle = element.locator('[data-resize-handle="se"]');
    await expect(handle).toBeVisible();
    await expect(handle).toHaveCSS('border-top-width', '1px');
    const handleBorderColor = await getComputedStyleValue(handle, 'border-top-color');
    expect(handleBorderColor, 'resize handle border rides the same --primary channel as the outline').toBe(outlineColor);
  });

  test('dragging an element reveals snap guide lines; pointerup clears them', async ({ page }) => {
    const canvas = page.getByTestId('print-designer-canvas');
    // palette 新增 text 元素：默认落位区域坐标 (10,10)，10mm 网格吸附
    await page.getByTestId('print-palette').locator('[data-palette-type="text"]').click();
    const element = canvas.locator('.nop-print-element').last();
    await expect(element).toBeVisible();

    const zoom = await paperZoom(page);
    const gridPx = 10 * PX_PER_MM * zoom;
    const box = await element.boundingBox();
    const startX = box!.x + box!.width / 2;
    const startY = box!.y + box!.height / 2;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    // 平移约一个网格 + 2px：落点距 20mm 吸附候选 ~2px < 3px 阈值 → 垂直辅助线出现
    await page.mouse.move(startX + gridPx + 2, startY, { steps: 8 });
    const snapLine = canvas.locator('.nop-print-snap-line-v').first();
    await expect(snapLine).toBeVisible();
    await expect(snapLine).toHaveCSS('pointer-events', 'none');

    await page.mouse.up();
    await expect(canvas.locator('.nop-print-snap-line')).toHaveCount(0);
  });

  test('ruler ticks position at 10mm paper intervals (computed geometry)', async ({ page }) => {
    const canvas = page.getByTestId('print-designer-canvas');
    const rulerTop = canvas.locator('.nop-print-canvas-ruler-top');
    const rulerLeft = canvas.locator('.nop-print-canvas-ruler-left');
    await expect(rulerTop).toBeVisible();
    await expect(rulerLeft).toBeVisible();
    await expect(rulerTop).toHaveCSS('height', '20px');
    await expect(rulerLeft).toHaveCSS('width', '20px');

    const zoom = await paperZoom(page);
    const ticks = rulerTop.locator('.nop-print-canvas-ruler-tick');
    expect(await ticks.first().textContent()).toBe('0');
    for (const [index, mm] of [[1, 10], [2, 20]] as const) {
      const offsetPx = parseFloat(await ticks.nth(index).evaluate((tick) => (tick as HTMLElement).style.left));
      expect(offsetPx).toBeCloseTo(mm * PX_PER_MM * zoom, 0);
    }
    // 左标尺纵向同法
    const leftTicks = rulerLeft.locator('.nop-print-canvas-ruler-tick');
    const secondTopPx = parseFloat(await leftTicks.nth(1).evaluate((tick) => (tick as HTMLElement).style.top));
    expect(secondTopPx).toBeCloseTo(10 * PX_PER_MM * zoom, 0);
  });

  test('canvas environment tokens flip in dark mode while the paper keeps its ink-white semantic', async ({ page }) => {
    const canvas = page.getByTestId('print-designer-canvas');
    const paper = canvas.locator('.nop-print-paper');
    const element = canvas.locator('[data-element-id="items"]');
    await element.click();
    await expect(element).toHaveClass(/nop-print-element-selected/);

    // light 基准（令牌定义锁定，--ss-* 先例同法）
    expect(await getComputedStyleValue(paper, '--print-canvas-grid')).toBe('rgba(0, 0, 0, 0.06)');
    expect(await getComputedStyleValue(paper, 'background-image')).toContain('rgba(0, 0, 0, 0.06)');
    const lightPaperBg = await getComputedStyleValue(paper, 'background-color');
    const lightOutline = await getComputedStyleValue(element, 'outline-color');
    const handle = element.locator('[data-resize-handle="se"]');
    const lightHandleBorder = await getComputedStyleValue(handle, 'border-top-color');

    await page.evaluate(() => document.documentElement.setAttribute('data-mode', 'dark'));
    await page.waitForTimeout(80);

    // dark 变体：网格线通道翻转；纸面兜底维持 #ffffff（墨水语义契约，css 头注释）
    expect(await getComputedStyleValue(paper, '--print-canvas-grid')).toBe('rgba(15, 23, 42, 0.18)');
    expect(await getComputedStyleValue(paper, 'background-image')).toContain('rgba(15, 23, 42, 0.18)');
    expect(await getComputedStyleValue(paper, 'background-color')).toBe(lightPaperBg);
    expect(await getComputedStyleValue(paper, 'background-color')).toBe('rgb(255, 255, 255)');
    await expectCssVarResolves(page, '--print-canvas-paper');

    // chrome 面随主题翻转：选中 outline 与手柄边框同走 --primary
    const darkOutline = await getComputedStyleValue(element, 'outline-color');
    expect(darkOutline, 'selection outline must flip in dark mode').not.toBe(lightOutline);
    const darkHandleBorder = await getComputedStyleValue(handle, 'border-top-color');
    expect(darkHandleBorder, 'resize handle border flips with the same channel').toBe(darkOutline);
    expect(darkHandleBorder).not.toBe(lightHandleBorder);

    await page.evaluate(() => document.documentElement.setAttribute('data-mode', 'light'));
    await page.waitForTimeout(80);
    expect(await getComputedStyleValue(paper, '--print-canvas-grid')).toBe('rgba(0, 0, 0, 0.06)');
  });
});
