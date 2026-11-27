import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * print designer playground (missing-components L0.4 / plan 502 / P3+P5).
 *
 * Migrated from tests/e2e/print-designer.spec.ts (E3 Wave 12 download
 * family). Engine adaptations:
 * - reload disabled → bounce pattern (goto '#/' → goto target) per case;
 *   the old beforeEach (goto + demo visible, 90s cold-compile budget) folds
 *   into an `openDesigner` helper.
 * - `page.waitForEvent('download')` → `ft.waitForDownload` bridge (导出 PDF
 *   suggestedFilename asserted verbatim: 'A4 出库单.pdf').
 * - frameLocator + evaluateAll → whole-document ft.evaluate probes through
 *   the same-origin srcdoc iframe's contentDocument.
 *   TODO(migrate-debt): frameLocator/evaluateAll substitution — the row-height
 *   closure and tfoot aggregate probes run via contentDocument evaluate, not
 *   a first-class frame locator (driver has none).
 * - toBeVisible inside the iframe → computed-style + bounding-rect probe.
 *
 * Upgrade points: kernel white-box expectNoPageErrors per case; export-PDF
 * filename asserted through the real CDP download bridge; preview srcdoc
 * assertions unchanged in strength (field bindings + pagination artifacts).
 */

const FRAME = '[data-testid="print-preview-frame"]';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openDesigner(ft: FtGlobal, template: 'a4' | 'receipt' = 'a4'): Promise<void> {
  // vite dev 冷启动按需编译整图，首次可达 30s+，初始可见性放宽（旧 90s 预算保留）
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/print-designer');
  await ft.expectWeb(ft.getByTestId('print-designer-demo')).toBeVisible({ timeoutMs: 90_000 });
  // Session-shape adaptation (single-document run): template useState persists
  // across hash-route remounts on this backend (80mm receipt leaked into a
  // later case's export filename), so every open normalizes the template
  // explicitly (the A4 button click is idempotent when already active).
  await clickButtonByLabel(ft, template === 'a4' ? 'A4 出库单' : '80mm 小票');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

/** Find a toolbar/demo button by exact trimmed label and click it. */
async function clickButtonByLabel(ft: FtGlobal, label: string, scopeExpr = 'document'): Promise<void> {
  const clicked = await ft.evaluate(`(() => {
    const root = ${scopeExpr};
    const buttons = root.querySelectorAll('button');
    for (const b of buttons) {
      if ((b.textContent ?? '').trim() === ${JSON.stringify(label)}) {
        b.click();
        return true;
      }
    }
    return false;
  })()`);
  if (!clicked) throw new Error(`button with exact label ${JSON.stringify(label)} not found`);
}

/** Read the preview iframe's srcdoc attribute. */
async function previewSrcdoc(ft: FtGlobal): Promise<string> {
  const frame = ft.locator(FRAME);
  await ft.expectWeb(frame).toBeVisible({ timeoutMs: 15_000 });
  return await frame.attr('srcdoc') ?? '';
}

/** toBeVisible equivalent inside the same-origin srcdoc iframe (computed style + rect). */
async function expectVisibleInFrame(ft: FtGlobal, selector: string, label: string): Promise<void> {
  const deadline = Date.now() + 15_000;
  for (;;) {
    const state = await ft.evaluate(`(() => {
      const doc = document.querySelector(${JSON.stringify(FRAME)})?.contentDocument;
      if (!doc) return { found: false, visible: false };
      const el = doc.querySelector(${JSON.stringify(selector)});
      if (!el) return { found: false, visible: false };
      const style = doc.defaultView.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const visible = style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      return { found: true, visible };
    })()`);
    const parsed = state as { found: boolean; visible: boolean };
    if (parsed.found && parsed.visible) return;
    if (Date.now() > deadline) {
      throw new Error(`element ${JSON.stringify(selector)} (${label}) not visible in preview frame, state ${JSON.stringify(parsed)}`);
    }
    await sleep(200);
  }
}


/**
 * E5 T4 Wave 8 semantic rewrite adjudication: zero converted sites in this
 * spec. the print-designer-demo root is a page-level wrapper (probe: no data-cid ancestor); print-preview is conditional (probe: timedOut pre-interaction); canvas/palette faces are data-element-id/data-palette-type designer-contract reads. Phase 3 terminal adjudication.
 */

export default async function printDesigner(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: route loads the full designer shell ──
  await openDesigner(ft);
  for (const testid of ['print-designer', 'print-toolbar', 'print-palette', 'print-designer-canvas', 'print-inspector']) {
    await ft.expectWeb(ft.getByTestId(testid)).toBeVisible({ timeoutMs: 30_000 });
  }
  // A4 出库单示例：表格 + 二维码元素已在画布上
  await ft.expectWeb(ft.locator('[data-testid="print-designer-canvas"] [data-element-id="items"]')).toBeVisible({ timeoutMs: 30_000 });
  await expectNoPageErrors(ft, 'print-designer:shell');

  // ── Case 2: palette click adds an element to the canvas ──
  await openDesigner(ft);
  {
    const canvas = ft.locator('[data-testid="print-designer-canvas"]');
    const before = await canvas.locator('.nop-print-element').count();
    await ft.locator('[data-testid="print-palette"] [data-palette-type="text"]').click();
    await ft.expectWeb(canvas.locator('.nop-print-element')).toHaveCount(before + 1, { timeoutMs: 15_000 });
    await expectNoPageErrors(ft, 'print-designer:palette-add');
  }

  // ── Case 3: preview renders paginated same-source output with bound values
  // and page count ──
  await openDesigner(ft);
  {
    await clickButtonByLabel(ft, '预览');
    await ft.expectWeb(ft.getByTestId('print-preview')).toBeVisible({ timeoutMs: 15_000 });
    const srcdoc = await previewSrcdoc(ft);
    for (const needle of ['出库单', 'CK-2026-0901', '货物-40', 'fmt-page']) {
      if (!srcdoc.includes(needle)) throw new Error(`preview srcdoc should contain ${JSON.stringify(needle)}`);
    }
    const pageCountText = await ft.getByTestId('print-preview-page-count').text();
    const pageCount = Number(String(pageCountText).trim());
    if (!(pageCount >= 2)) throw new Error(`preview page count should be >= 2 (40 行 × 7mm 跨页), got ${pageCount}`);
    await expectNoPageErrors(ft, 'print-designer:preview-bound-values');
  }

  // ── Case 4: barcode renders as a real svg element in the preview (P3) ──
  await openDesigner(ft, 'receipt');
  {
    await clickButtonByLabel(ft, '预览');
    const srcdoc = await previewSrcdoc(ft);
    // 真机浏览器中 jsbarcode 渲染 CODE128 → 内嵌 svg；happy-dom 降级空串时此断言必红
    if (!srcdoc.includes('<svg')) throw new Error('preview srcdoc should contain an inline <svg (jsbarcode CODE128)');
    if (!srcdoc.includes('收银小票')) throw new Error('preview srcdoc should contain 收银小票');
    await expectNoPageErrors(ft, 'print-designer:barcode-svg');
  }

  // ── Case 5: export button triggers a pdf download ──
  await openDesigner(ft);
  {
    const download = await ft.waitForDownload(async () => {
      await clickButtonByLabel(ft, '导出 PDF');
    });
    if (download.suggestedFilename !== 'A4 出库单.pdf') {
      throw new Error(`export PDF suggestedFilename should be "A4 出库单.pdf", got ${JSON.stringify(download.suggestedFilename)}`);
    }
    await expectNoPageErrors(ft, 'print-designer:export-pdf');
  }

  // ── Case 6: print button is present without opening a print dialog ──
  await openDesigner(ft);
  {
    const present = await ft.evaluate(`(() => {
      const actions = document.querySelector('[data-testid="print-demo-actions"]');
      if (!actions) return false;
      return Array.from(actions.querySelectorAll('button')).some((b) => (b.textContent ?? '').trim() === '打印');
    })()`);
    if (present !== true) throw new Error('exact 打印 button must exist inside print-demo-actions');
    // 且未顺带打开打印对话框（无 data-print-frame 提前挂载）
    const frames = await ft.evaluate('document.querySelectorAll("iframe[data-print-frame]").length');
    if (frames !== 0) throw new Error(`no print frame should exist before clicking 打印, got ${frames}`);
    await expectNoPageErrors(ft, 'print-designer:print-button-present');
  }

  // ── Case 7: print button mounts the hidden print frame with bound data
  // (missing-components L0.4 / plan 502 Phase 4) ──
  await openDesigner(ft);
  {
    await clickButtonByLabel(ft, '打印', `document.querySelector('[data-testid="print-demo-actions"]')`);
    const frameExpr = 'document.querySelectorAll("iframe[data-print-frame]").length';
    const deadline = Date.now() + 15_000;
    for (;;) {
      const count = await ft.evaluate(frameExpr);
      if (count === 1) break;
      if (Date.now() > deadline) throw new Error(`hidden print frame should mount exactly once, got ${count}`);
      await sleep(200);
    }
    const srcdoc = await ft.evaluate(`document.querySelector("iframe[data-print-frame]")?.getAttribute("srcdoc") ?? ""`);
    for (const needle of ['出库单', 'CK-2026-0901', 'fmt-page']) {
      if (!String(srcdoc).includes(needle)) throw new Error(`print frame srcdoc should contain ${JSON.stringify(needle)}`);
    }
    await ft.expectWeb(ft.getByTestId('print-demo-output')).toHaveText('已发送到打印机对话框', { timeoutMs: 10_000 });
    await expectNoPageErrors(ft, 'print-designer:print-frame');
  }

  // ── Case 8 (P5): rendered table rows stay inside their slice frames
  // (row-height closure, real Chromium layout) ──
  await openDesigner(ft);
  {
    await clickButtonByLabel(ft, '预览');
    await expectVisibleInFrame(ft, '.fmt-page', 'first paginated page');
    // D21-04 数值闭合：每个 tr 的渲染高度 ≤ 排版行高 7mm 换算 px + 20% 容差
    // （7mm ≈ 26.46px，容差后 ≈31.75px；真实 Chromium 布局）
    const overflow = await ft.evaluate(`(() => {
      const doc = document.querySelector(${JSON.stringify(FRAME)})?.contentDocument;
      if (!doc) return -1;
      const rows = doc.querySelectorAll('tbody tr');
      let bad = 0;
      for (const row of rows) {
        if (row.getBoundingClientRect().height > 7 * (96 / 25.4) * 1.2) bad += 1;
      }
      return bad;
    })()`);
    if (overflow !== 0) throw new Error(`every tbody tr must fit its 7mm slice frame, ${overflow} rows overflow`);
    await expectNoPageErrors(ft, 'print-designer:row-height-closure');
  }

  // ── Case 9 (P5): aggregate row and page number are visible in the
  // paginated output ──
  await openDesigner(ft);
  {
    await clickButtonByLabel(ft, '预览');
    // D21-03：聚合行落在 frame 内（末页 tfoot .fmt-aggregate 可见）
    await expectVisibleInFrame(ft, 'tfoot .fmt-aggregate', 'aggregate row');
    // pageNumber 已按页解析为文本（页脚 region），HTML 中不存在 'pageNumber' 字面量
    const srcdoc = await previewSrcdoc(ft);
    if (!srcdoc.includes('>1/2<')) throw new Error('paginated srcdoc should carry the per-page token >1/2<');
    await expectNoPageErrors(ft, 'print-designer:aggregate-and-page-number');
  }

  return { cases: 9 };
}
