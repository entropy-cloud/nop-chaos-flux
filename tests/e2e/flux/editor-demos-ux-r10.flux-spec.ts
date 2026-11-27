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
 * ux-r10 编辑器演示页治理程序化断言（wd1/wd2/ce1 + Phase 2 SCADA/Dashboard + Phase 3 PD-5）。
 * 全部程序化判据（文本/DOM/boundingBox），截图仅旁证不作为测试证明。
 *
 * Migrated from tests/e2e/editor-demos-ux-r10.spec.ts (E3 Wave 8, engine swap).
 *
 * Adaptations:
 * - Per-case isolation: bounce '/#/' + stability gate, then goto the route
 *   (reload is disabled in the flux-test engine; old spec relied on fresh
 *   page.goto per test).
 * - getByText(...).toBeHidden() has no driver equivalent → whole-page
 *   ft.evaluate innerText probe (innerText excludes hidden/collapsed text, so
 *   absence in innerText is the same "folded away" face as toBeHidden).
 *   TODO(migrate-debt): no driver "text hidden" assertion — evaluate reads.
 * - toHaveText(/…/) RegExp → toContainText literal fragments.
 * - page.dragAndDrop → CDP mouse press-drag (buttons=1 pressed state) from the
 *   palette item to the canvas center; toBeAttached → count()>0 poll.
 * - raw expect() on evaluate reads → if/throw with explicit messages.
 * - locator.evaluate scans → whole-page ft.evaluate string probes
 *   (TODO(migrate-debt): no driver locator.evaluate equivalent).
 *
 * Upgrades (strength above the old spec):
 * - sc2-palette-thumb: per-item pairing — EVERY palette item must contain its
 *   own shape thumb (old spec only checked aggregate count equality).
 * - every case group ends with kernel-tracked expectNoPageErrors.
  *
 * E5 T4 Wave 11 semantic rewrite: the five code-editor-* sample gates and the
 * dash-stat-revenue arrival gate travel the kernel semantic face (live probe 2026-11-28,
 * code-editor-readonly selfCid=10 / dash-stat-revenue selfCid=48 non-null — the sample
 * loop resolves by testid for all five editors). Adjudicated residuals with no kernel
 * semantic equivalent (Phase 3 terminal adjudication): the page-designer-root/canvas
 * gates (designer shell, probe anyDataCid=1), the .nop-word-editor-page /
 * scada-editor-canvas / bi-dashboard class-slot wrappers, the cm-content / toContainText
 * content faces, and the evaluate probe reads stay locator- or probe-based.
*/

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openRoute(ft: FtGlobal, route: string): Promise<void> {
  // goto to the same hash url is a no-op — bounce through '/#/' so the demo remounts
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(route);
}

/** Poll a whole-page evaluate probe until truthy (waitForFunction equivalent). */
async function pollProbe<T>(
  ft: FtGlobal,
  expression: string,
  isSatisfied: (value: T) => boolean,
  label: string,
  timeoutMs = 15_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last = await ft.evaluate<T>(expression);
  while (!isSatisfied(last)) {
    if (Date.now() >= deadline) {
      throw new Error(`${label}: condition never satisfied within ${timeoutMs}ms (last: ${JSON.stringify(last)})`);
    }
    await sleep(250);
    last = await ft.evaluate<T>(expression);
  }
  return last;
}

async function bodyTextExcludes(ft: FtGlobal, fragment: string, label: string): Promise<void> {
  const text = await ft.evaluate<string>('document.body.innerText');
  if (text.includes(fragment)) {
    throw new Error(`${label}: "${fragment}" must be hidden, but it is present in body innerText`);
  }
}

async function openWordEditor(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1600, 1000);
  await openRoute(ft, '/#/word-editor');
  await ft.expectWeb(ft.locator('.nop-word-editor-page')).toBeVisible({ timeoutMs: 30_000 });
  await sleep(2000);
}

async function openCodeEditor(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1600, 1200);
  await openRoute(ft, '/#/code-editor');
  await ft.expectWeb(ft.locator('.nop-code-editor').first()).toBeVisible({ timeoutMs: 30_000 });
  await sleep(1500);
}

async function openScadaEditorDemo(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1600, 1100);
  await openRoute(ft, '/#/scada-editor-demo');
  await ft.expectWeb(ft.locator('[data-slot="scada-editor-canvas"]')).toBeVisible({ timeoutMs: 30_000 });
  await sleep(1500);
}

async function openDashboardDemo(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1600, 1100);
  await openRoute(ft, '/#/dashboard-demo');
  await ft.expectWeb(ft.locator('[data-testid="bi-dashboard"]')).toBeVisible({ timeoutMs: 30_000 });
  await sleep(1200);
}

async function openPageDesigner(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1600, 900);
  await openRoute(ft, '/#/page-designer');
  await ft.expectWeb(ft.getByTestId('page-designer-root')).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(ft.getByTestId('page-designer-canvas')).toBeVisible({ timeoutMs: 30_000 });
}

/**
 * Palette → canvas drop. The palette is an HTML5 drag source (draggable +
 * dataTransfer), which CDP mouse input cannot drive — dispatch the synthetic
 * DragEvent sequence (dragstart on the item, dragover/drop on the canvas)
 * sharing one DataTransfer, mirroring page.dragAndDrop semantics.
 * TODO(migrate-debt): driver has no drag-and-drop primitive.
 */
async function dragPaletteItemToCanvas(ft: FtGlobal, paletteItem: string): Promise<void> {
  const canvasBox = await ft.getByTestId('page-designer-canvas').boundingBox({ timeoutMs: 10_000 });
  const toX = canvasBox.x + canvasBox.width / 2;
  const toY = canvasBox.y + canvasBox.height / 3;
  const dropped = await ft.evaluate<boolean>(`(function () {
    var item = document.querySelector('${paletteItem}');
    var canvas = document.querySelector('[data-testid="page-designer-canvas"]');
    if (!item || !canvas) return false;
    var dt = new DataTransfer();
    var itemRect = item.getBoundingClientRect();
    function drag(type, target, x, y) {
      target.dispatchEvent(new DragEvent(type, {
        bubbles: true, cancelable: true, composed: true,
        clientX: x, clientY: y, button: 0, buttons: 1, dataTransfer: dt
      }));
    }
    drag('dragstart', item, itemRect.left + itemRect.width / 2, itemRect.top + itemRect.height / 2);
    drag('dragenter', canvas, ${toX}, ${toY});
    drag('dragover', canvas, ${toX}, ${toY});
    drag('drop', canvas, ${toX}, ${toY});
    drag('dragend', item, ${toX}, ${toY});
    return true;
  })()`);
  if (!dropped) throw new Error(`palette drag: ${paletteItem} or page-designer canvas not mounted`);
  await sleep(300);
}

export default async function editorDemosUxR10(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Case 1 (wd1-content): word editor seeds a multi-level document ──
  await openWordEditor(ft);

  const previewText = await pollProbe<string>(
    ft,
    `(document.querySelector('[data-testid="word-editor-saved-preview"]') || {}).textContent || ''`,
    (text) => text.includes('产品发布计划') && !text.includes('无文档数据') && !text.includes('No document data'),
    'word-editor saved preview must carry the seeded document',
  );
  if (!previewText.includes('产品发布计划')) throw new Error('unreachable');

  // 大纲面板出现多级标题条目（canvas 内文字不可 DOM 断言，大纲是程序化表面）
  await pollProbe<boolean>(
    ft,
    `(function () {
      var page = document.querySelector('.nop-word-editor-page');
      if (!page) return false;
      var walker = document.createTreeWalker(page, NodeFilter.SHOW_ELEMENT);
      while (walker.nextNode()) {
        var el = walker.currentNode;
        if ((el.textContent || '').trim() === '一、发布范围') return true;
      }
      return false;
    })()`,
    (ok) => ok === true,
    'word-editor outline must expose the level-1 entry 一、发布范围',
  );

  // 无孤立残角字符出现在 DOM 文本层（canvas 边距角标为上游标准装饰，不在断言范围）
  const pageText = await ft.evaluate<string>(`(document.querySelector('.nop-word-editor-page') || {}).textContent || ''`);
  if (pageText.includes('└')) throw new Error('word editor DOM text layer must not contain stray └ corner glyphs');
  await expectNoPageErrors(ft, 'editor-demos-ux-r10:wd1-content');

  // ── Case 2 (ce1-samples): every feature editor ships representative sample code ──
  await openCodeEditor(ft);

  const samples: Array<[string, string]> = [
    // expression 编辑器开启 showFriendlyNames，data.age 显示为 Age——断言字面量片段
    ['code-editor-expression', 'Adult: '],
    ['code-editor-template', 'Hello {UPPER'],
    ['code-editor-sql', 'LEFT JOIN orders'],
    ['code-editor-sql-enhanced', 'INNER JOIN orders'],
    ['code-editor-json', '"server"'],
    ['code-editor-javascript', 'function formatPrice'],
    ['code-editor-css', '.kpi-card'],
    ['code-editor-readonly', 'Hello, World!'],
  ];
  for (const [testid, fragment] of samples) {
    await waitSemanticallyVisible(ft, testid, 15_000);
    await ft.expectWeb(ft.getByTestId(testid).locator('.cm-content')).toContainText(fragment, { timeoutMs: 15_000 });
  }
  await expectNoPageErrors(ft, 'editor-demos-ux-r10:ce1-samples');

  // ── Case 3 (ce1-geometry): sql editors keep configured height with line numbers ──
  await openCodeEditor(ft);

  for (const [testid, minHeight] of [
    ['code-editor-sql', 240],
    ['code-editor-sql-enhanced', 340],
  ] as const) {
    const editor = ft.getByTestId(testid).locator('.nop-code-editor');
    await ft.expectWeb(editor).toBeVisible({ timeoutMs: 10_000 });
    const box = await editor.boundingBox();
    if ((box?.height ?? 0) < minHeight) {
      throw new Error(`${testid} height must be >= ${minHeight}, got ${box?.height}`);
    }
    await ft.expectWeb(editor.locator('.cm-lineNumbers').first()).toBeVisible({ timeoutMs: 10_000 });
  }
  await expectNoPageErrors(ft, 'editor-demos-ux-r10:ce1-geometry');

  // ── Case 4 (sc3-productized): dev wall folded, live binding demo intact ──
  await openScadaEditorDemo(ft);

  // G-4 开发说明下墙：折叠后默认不可见（details 语义，展开仍可达）
  await bodyTextExcludes(ft, 'commitPolicy 缺省为 manual', 'scada dev wall note 1');
  await bodyTextExcludes(ft, '编辑器完整能力演示', 'scada dev wall note 2');

  // live 绑定演示在位：导出 working copy 应携带 demo-live-text 的 tank_level 绑定
  // ux-r10 复审：调试输出区收进「开发者」开关——断言前先打开。
  await ft.getByTestId('editor-btn-devtools').click();
  await ft.getByTestId('editor-btn-export').click();
  const exportOut = ft.getByTestId('editor-output-export');
  await ft.expectWeb(exportOut).toContainText('tank_level', { timeoutMs: 10_000 });
  await ft.expectWeb(exportOut).toContainText('bindings', { timeoutMs: 10_000 });

  // preview 切换可达（双态隔离语义未破坏；状态栏模式文本翻转）
  await ft.getByTestId('editor-mode-preview').click();
  await ft.expectWeb(ft.locator('[data-slot="scada-editor-status-bar"]')).toContainText('preview', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'editor-demos-ux-r10:sc3-productized');

  // ── Case 5 (sc1-toolbar-groups): toolbox buttons sit in bounded group containers ──
  await openScadaEditorDemo(ft);

  const groupScan = await pollProbe<{ groups: number; emptyGroups: number }>(
    ft,
    `(function () {
      var groups = Array.from(document.querySelectorAll('[data-slot="scada-editor-toolbox-group"]'));
      return {
        groups: groups.length,
        emptyGroups: groups.filter(function (g) { return g.querySelector('button') === null; }).length
      };
    })()`,
    (scan) => scan.groups >= 8,
    'scada toolbox group containers',
  );
  if (groupScan.emptyGroups !== 0) {
    throw new Error(`every toolbox group must contain at least one button (${groupScan.emptyGroups} empty groups of ${groupScan.groups})`);
  }
  await expectNoPageErrors(ft, 'editor-demos-ux-r10:sc1-toolbar-groups');

  // ── Case 6 (sc2-palette-thumb): every palette item carries a shape preview node ──
  await openScadaEditorDemo(ft);

  const palette = ft.locator('[data-slot="scada-editor-palette"]');
  // plan 531 (da067c238) added group-collapse buttons into the palette aside;
  // count symbol items only, otherwise the 7 group headers inflate itemCount
  // and the "one thumb per item" pairing fails (44 buttons vs 37 thumbs).
  const itemCount = await palette.locator('[data-palette-item]').count();
  if (itemCount < 20) throw new Error(`palette items must be >= 20, got ${itemCount}`);
  const thumbs = palette.locator('[data-slot="scada-palette-thumb"]');
  await ft.expectWeb(thumbs).toHaveCount(itemCount, { timeoutMs: 10_000 });
  // 缩略图是真实形状 SVG（非空占位）
  const thumbSvgCount = await thumbs.first().locator('svg').count();
  if (!(thumbSvgCount > 0)) throw new Error('palette thumbs must carry a real shape svg');

  // UPGRADE: per-item pairing — every palette item contains its own thumb
  // (the old spec only compared aggregate counts, which can pass with one item
  // owning two thumbs and another owning none).
  const pairing = await ft.evaluate<{ paired: number; unpaired: number }>(`(function () {
    var items = Array.from(document.querySelectorAll('[data-slot="scada-editor-palette"] [data-palette-item]'));
    var unpaired = items.filter(function (it) { return it.querySelector('[data-slot="scada-palette-thumb"]') === null; }).length;
    return { paired: items.length - unpaired, unpaired: unpaired };
  })()`);
  if (pairing.unpaired !== 0) {
    throw new Error(`every palette item must carry its own thumb (${pairing.unpaired} of ${pairing.paired + pairing.unpaired} unpaired)`);
  }
  await expectNoPageErrors(ft, 'editor-demos-ux-r10:sc2-palette-thumb');

  // ── Case 7 (db4-editor-clean): dashboard editor header productized ──
  await openDashboardDemo(ft);

  // G-4 开发说明下墙
  await bodyTextExcludes(ft, 'WorkbenchShell 三段式外壳', 'dashboard dev wall note');

  // 通栏巨型返回按钮收敛：约束宽度（页面底部常规 host Button 不受影响）
  const back = ft.getByTestId('dashboard-back');
  await ft.expectWeb(back).toBeVisible({ timeoutMs: 10_000 });
  const backBox = await back.boundingBox();
  if ((backBox?.width ?? 0) > 320) {
    throw new Error(`schema back button width must be <= 320, got ${backBox?.width}`);
  }
  await expectNoPageErrors(ft, 'editor-demos-ux-r10:db4-editor-clean');

  // ── Case 8 (db4-kpi-format): dashboard editor KPI values carry thousand separators ──
  await openDashboardDemo(ft);

  await ft.getByTestId('editor-mode-toggle').click();
  const values = ft.locator('[data-slot="stat-tile-value"]');
  await ft.expectWeb(values).toHaveCount(2, { timeoutMs: 15_000 });
  await ft.expectWeb(values.nth(0)).toContainText('1,284,300', { timeoutMs: 15_000 });
  await ft.expectWeb(values.nth(1)).toContainText('8,642', { timeoutMs: 15_000 });
  await expectNoPageErrors(ft, 'editor-demos-ux-r10:db4-kpi-format');

  // ── Case 9 (op2-kpi-format): ops big-screen KPI readable, seeded, header productized ──
  await ft.setViewportSize(1600, 1100);
  await openRoute(ft, '/#/complex-pages/dashboard');
  await waitSemanticallyVisible(ft, 'dash-stat-revenue', 30_000);

  // KPI 千分位：断言既钉确定性种子值也锚千分位+一位小数格式契约。
  await ft.expectWeb(ft.getByTestId('dash-stat-revenue')).toContainText('106,995.3', { timeoutMs: 15_000 });
  // 今日订单种子修复：不再为 0
  const today = await ft.getByTestId('dash-stat-today').text();
  if ((today ?? '').includes('今日订单0')) throw new Error(`today orders must be seeded, got "${today}"`);
  // 页头实现标签 chip 下墙
  await bodyTextExcludes(ft, 'data-source 并行', 'ops header chip 1');
  await bodyTextExcludes(ft, 'chart（area/pie/bar）', 'ops header chip 2');
  await expectNoPageErrors(ft, 'editor-demos-ux-r10:op2-kpi-format');

  // ── Case 10 (pd5-inspector-copy): form inspector carries product copy ──
  await openPageDesigner(ft);

  // 拖入 form 节点并选中 → inspector 展示 propContracts 结构化字段
  await dragPaletteItemToCanvas(ft, '[data-palette-item="form"]');
  const formAnchor = ft.locator('.nop-form').first();
  await ft.expectWeb(formAnchor).toHaveCount(1, { timeoutMs: 15_000 });
  await formAnchor.click();

  await ft.expectWeb(ft.locator('[data-inspector-field="statusPath"]')).toBeVisible({ timeoutMs: 15_000 });

  // description 渲染在字段容器的兄弟 <p> 上——断言域取整个 inspector 面板文本
  const inspectorCopy = await pollProbe<string>(
    ft,
    `(document.querySelector('[data-testid="page-designer-inspector"]') || {}).textContent || ''`,
    (text) => text.includes('Status Path'),
    'page-designer inspector must expose Status Path',
  );
  if (inspectorCopy.includes('Dynamic rerouting') || inspectorCopy.includes('replacement disposal')) {
    throw new Error('PD-5: inspector must not surface runtime mechanics copy');
  }
  if (!inspectorCopy.includes('status summary') || !inspectorCopy.includes('snapshot of the current form values')) {
    throw new Error('PD-5: productized statusPath description fragments must be present');
  }
  await expectNoPageErrors(ft, 'editor-demos-ux-r10:pd5-inspector-copy');

  // ── Case 11 (pd5-fieldset-contract): fieldset exposes structured inspector fields ──
  await openPageDesigner(ft);

  await dragPaletteItemToCanvas(ft, '[data-palette-item="fieldset"]');
  const fieldsetAnchor = ft.locator('.nop-fieldset').first();
  await ft.expectWeb(fieldsetAnchor).toHaveCount(1, { timeoutMs: 15_000 });
  await fieldsetAnchor.click();

  // propContracts 补齐裁定：fieldset 出结构化字段编辑面（title 文本域），非原始 JSON 兜底
  await ft.expectWeb(ft.locator('[data-inspector-field="title"]')).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('[data-inspector-field="collapsible"]')).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'editor-demos-ux-r10:pd5-fieldset-contract');

  return { cases: 11 };
}
