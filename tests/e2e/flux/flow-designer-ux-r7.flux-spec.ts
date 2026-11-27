import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * ux-r7 Phase 1 程序化断言（FD-1/FD-2/FD-3/FD-4/FD-2b/FD-5）：
 * - fd1-minimap-fill：浅色主题 minimap 节点 computed style.fill 为可读非近黑值；
 * - fd2-selected-highlight：点击选中后节点卡片（nop-glass-card）出现可辨识描边/光晕；
 * - fd3-tabs-no-overlay：示例 tab 与工具栏无像素重叠；
 * - fd4-edge-label-contrast：边标签文字对底色 ≥ 4.5 对比度；
 * - fd2b-node-toolbar-clearance：节点工具栏不与其他节点相交；
 * - fd5-action-tree：终结节点卡片化 + 参数带字段名标注。
 * 断言面 = computed style / DOM 几何（截图仅旁证，不入判据）。
 *
 * Migrated from tests/e2e/flow-designer-ux-r7.spec.ts (E3 Wave 9).
 *
 * Adaptations (Wave 1–8 playbook):
 * - page.evaluate probes → whole-page ft.evaluate string probes (index
 *   arguments interpolated; TODO(migrate-debt): no driver locator.evaluate
 *   with arguments equivalent).
 * - waitForTimeout settles → sleep helper / stability gates.
 * - click({ force: true }) has no driver equivalent — plain CDP clicks (the
 *   reference-layout nodes are not occluded; the old force flag only bypassed
 *   Playwright's actionability wait).
 * - raw expect() → if/throw guards with the same thresholds.
 *
 * E5 T4 Wave 4 semantic rewrite: adjudicated zero-rewrite. The only arrival
 * gate is a react-flow__node toHaveCount(6) — flow-designer canvas pages have
 * no cid anchor (registered kernel gap ③) and count assertions are never
 * convertible. Residuals (Phase 3 terminal adjudication): the node click via
 * the react-flow__node locator (canvas internal), the minimap-fill /
 * selected-card / tabs-overlap / edge-label-contrast / toolbar-overlap /
 * action-tree reads are in-page string-eval computed-style and DOM-geometry
 * probes with no kernel semantic equivalent (migrate-debt-registered).
 *
 * Strength upgrades (above the old spec):
 * - fd1: the old spec only required >0 readable fills (its nodeCountOk helper
 *   checked merely that a `count` field existed); the migrated case requires
 *   at least 6 readable minimap fills — one per projected node.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openFlowDesigner(ft: FtGlobal, marker: string): Promise<void> {
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 45_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, marker);
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. gates and click targets are `.react-flow__node` internals (no cid anchor; clicks are real input by contract).
 */
export default async function flowDesignerUxR7(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1 (fd1-minimap-fill): minimap node fill is readable (not
  // near-black) in light mode ──
  await openFlowDesigner(ft, 'flow-designer-ux-r7:fd1-open');
  // 断言面 = computed fill（内联可能为 var() 原始串，须取解析值）
  const fills = await ft.evaluate<{ count: number; fills: string[] }>(`(function () {
    var minimap = document.querySelector('.react-flow__minimap');
    if (!minimap) return { count: -1, fills: ['minimap missing'] };
    var rects = Array.prototype.slice.call(minimap.querySelectorAll('svg rect'));
    var nodeRects = rects
      .map(function (rect) { return getComputedStyle(rect).fill; })
      .filter(function (fill) { return fill && fill !== 'none'; });
    return { count: nodeRects.length, fills: nodeRects.slice(0, 6) };
  })()`);
  if (fills.fills[0] === 'minimap missing') throw new Error('fd1: minimap missing');
  // strength upgrade: at least one readable fill per projected node (the old
  // spec only required > 0)
  if (fills.count < 6) {
    throw new Error(`fd1: minimap must render a fill per projected node, got ${fills.count}`);
  }
  for (const fill of fills.fills) {
    // 近黑判定：解析 rgb 通道，亮度阈值排除 rgba(15,23,42,*) 系近黑块
    const channels = fill.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!channels) throw new Error(`fd1: unparseable fill=${fill}`);
    const r = Number(channels[1]);
    const g = Number(channels[2]);
    const b = Number(channels[3]);
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (!(luminance > 60)) throw new Error(`fd1: fill=${fill} too dark (luminance ${luminance})`);
  }
  await expectNoPageErrors(ft, 'flow-designer-ux-r7:fd1-minimap-fill');

  // ── Case 2 (fd2-selected-highlight): clicking a node gives the glass card a
  // visible selected outline ──
  await openFlowDesigner(ft, 'flow-designer-ux-r7:fd2-open');
  await ft.locator('.react-flow__node').first().click();
  await sleep(200);
  const card = await ft.evaluate<{
    borderColor: string;
    boxShadow: string;
    baselineBorderColor: string;
    baselineBoxShadow: string;
  } | null>(`(function () {
    var selectedCard = document.querySelector(
      '.nop-designer-node[data-selected] [data-slot="designer-node-body"] .nop-glass-card');
    if (!selectedCard) return null;
    var unselectedCard = document.querySelector(
      '.nop-designer-node:not([data-selected]) [data-slot="designer-node-body"] .nop-glass-card');
    var cs = getComputedStyle(selectedCard);
    var baseline = unselectedCard ? getComputedStyle(unselectedCard) : null;
    return {
      borderColor: cs.borderColor,
      boxShadow: cs.boxShadow,
      baselineBorderColor: baseline ? baseline.borderColor : '',
      baselineBoxShadow: baseline ? baseline.boxShadow : '',
    };
  })()`);
  if (card === null) throw new Error('fd2: selected glass card not found');
  // 选中卡的描边或光晕必须与未选中基线有可观测差异（死选择器时两者相同）
  const borderDiffers = card.borderColor !== card.baselineBorderColor;
  const shadowDiffers =
    card.boxShadow !== card.baselineBoxShadow && card.boxShadow !== 'none' && card.boxShadow.length > 8;
  if (!(borderDiffers || shadowDiffers)) {
    throw new Error(`fd2: selected card must differ from the unselected baseline, got ${JSON.stringify(card)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-ux-r7:fd2-selected-highlight');

  // ── Case 3 (fd3-tabs-no-overlay): example tabs sit in the header flow, no
  // pixel overlap with the toolbar ──
  await openFlowDesigner(ft, 'flow-designer-ux-r7:fd3-open');
  const overlap = await ft.evaluate<{ error?: string; intersects: boolean; tabsTop: number; toolbarTop: number }>(
    `(function () {
      var tabs = document.querySelector('[role="tablist"]');
      if (tabs) tabs = tabs.closest('.flex');
      var toolbar = document.querySelector('[data-testid="designer-toolbar"]');
      if (!tabs || !toolbar) return { error: 'tabs or toolbar missing', intersects: true, tabsTop: -1, toolbarTop: -1 };
      var a = tabs.getBoundingClientRect();
      var b = toolbar.getBoundingClientRect();
      var intersects = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      return { intersects: intersects, tabsTop: a.top, toolbarTop: b.top };
    })()`,
  );
  if (overlap.error) throw new Error(`fd3: ${overlap.error}`);
  if (overlap.intersects) {
    throw new Error(`fd3: tabs must not overlap the toolbar, got ${JSON.stringify(overlap)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-ux-r7:fd3-tabs-no-overlay');

  // ── Case 4 (fd4-edge-label-contrast): edge label text >= 4.5 contrast on
  // its label background ──
  await openFlowDesigner(ft, 'flow-designer-ux-r7:fd4-open');
  const contrast = await ft.evaluate<{ error?: string; contrast: number }>(`(function () {
    var luminanceOf = function (rgbStr) {
      var m = rgbStr.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
      if (!m) return 255;
      return 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
    };
    var contrastRatio = function (l1, l2) {
      var hi = Math.max(l1, l2), lo = Math.min(l1, l2);
      return (hi + 0.05) / (lo + 0.05);
    };
    var labels = Array.prototype.slice.call(document.querySelectorAll('.fd-edge-label'));
    if (labels.length === 0) return { error: 'no edge labels rendered', contrast: 0 };
    var label = labels[0];
    var cs = getComputedStyle(label);
    // 底色：token --fd-edge-label-bg（fallback --surface-highlight）
    var bgVar = cs.getPropertyValue('--fd-edge-label-bg').trim();
    var bgResolve = bgVar.match(/rgba?\\(([^)]+)\\)/);
    if (!bgResolve) return { error: 'bg unparseable: ' + bgVar, contrast: 0 };
    var bgChannels = bgResolve[1].split(',').slice(0, 3);
    var fg = cs.color;
    return {
      contrast: contrastRatio(luminanceOf(fg), luminanceOf('rgb(' + bgChannels.join(',') + ')')),
    };
  })()`);
  if (contrast.error) throw new Error(`fd4: ${contrast.error}`);
  if (!(contrast.contrast >= 4.5)) {
    throw new Error(`fd4: edge label contrast=${contrast.contrast} must be >= 4.5`);
  }
  await expectNoPageErrors(ft, 'flow-designer-ux-r7:fd4-edge-label-contrast');

  // ── Case 5 (fd2b-node-toolbar-clearance): toolbar does not intersect any
  // other node in the reference layout ──
  await openFlowDesigner(ft, 'flow-designer-ux-r7:fd2b-open');
  const nodes = ft.locator('.react-flow__node');
  const count = await nodes.count();
  if (!(count > 2)) throw new Error(`fd2b: reference layout must project >2 nodes, got ${count}`);
  const violations: Array<{ node: string; overlap: number }> = [];
  for (let i = 0; i < count; i += 1) {
    await nodes.nth(i).click();
    await sleep(120);
    // TODO(migrate-debt): locator.evaluate(fn, arg) gap — the per-node toolbar
    // clearance probe runs as a whole-page eval with the index interpolated
    const result = await ft.evaluate<{ skip?: boolean; overlaps?: Array<{ id: string; px: number }> } | null>(
      `(function () {
        var index = ${i};
        var all = Array.prototype.slice.call(document.querySelectorAll('.react-flow__node'));
        var selected = all[index];
        if (!selected || !selected.classList.contains('selected')) return null;
        var toolbar = selected.querySelector('[data-slot="designer-node-toolbar"]');
        if (!toolbar) return { skip: true };
        var tb = toolbar.getBoundingClientRect();
        var overlaps = [];
        for (var j = 0; j < all.length; j++) {
          if (j === index) continue;
          var r = all[j].getBoundingClientRect();
          var px = Math.min(tb.right, r.right) - Math.max(tb.left, r.left);
          var py = Math.min(tb.bottom, r.bottom) - Math.max(tb.top, r.top);
          if (px > 0 && py > 0) overlaps.push({ id: all[j].getAttribute('data-id') || String(j), px: Math.round(px * py) });
        }
        return { overlaps: overlaps };
      })()`,
    );
    if (result && !result.skip && result.overlaps) {
      for (const v of result.overlaps) violations.push({ node: v.id, overlap: v.px });
    }
  }
  if (violations.length !== 0) {
    throw new Error(`fd2b: node toolbar must not intersect other nodes, got ${JSON.stringify(violations)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-ux-r7:fd2b-node-toolbar-clearance');

  // ── Case 6 (fd5-action-tree): terminal node renders as a card with identity
  // color; params carry field labels ──
  await openFlowDesigner(ft, 'flow-designer-ux-r7:fd5-open');
  await ft.getByRole('tab', { name: /Action/ }).click();
  await sleep(1_000);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await sleep(500);
  const report = await ft.evaluate<{
    error?: string;
    cardBg: string;
    borderColor: string;
    headerBg: string | null;
    labeledMetas: string[];
    bareMetas: string[];
  }>(`(function () {
    var end = document.querySelector('[data-slot="af-node"][data-node-variant="end"]');
    if (!end) return { error: 'end node card missing', cardBg: '', borderColor: '', headerBg: null, labeledMetas: [], bareMetas: [] };
    var cs = getComputedStyle(end);
    var header = end.querySelector('[data-slot="af-node-header"]');
    var metas = Array.prototype.slice.call(document.querySelectorAll('[data-slot="af-node-meta"]')).map(function (el) { return el.textContent || ''; });
    return {
      cardBg: cs.backgroundColor,
      borderColor: cs.borderColor,
      headerBg: header ? getComputedStyle(header).backgroundColor : null,
      labeledMetas: metas.filter(function (text) { return /^(when|timeout):/.test(text.trim()); }),
      bareMetas: metas.filter(function (text) { return !/^(when|timeout):/.test(text.trim()) && text.trim().length > 0; }),
    };
  })()`);
  if (report.error) throw new Error(`fd5: ${report.error}`);
  // 结束节点卡片化：非透明卡面 + 终结红 header
  if (report.cardBg === 'rgba(0, 0, 0, 0)') throw new Error('fd5: end node card must be non-transparent');
  if (report.headerBg !== 'rgb(239, 68, 68)') {
    throw new Error(`fd5: end node header must be terminal red rgb(239, 68, 68), got ${report.headerBg}`);
  }
  // 参数带字段名标注（无裸值）
  if (!(report.labeledMetas.length > 0)) throw new Error('fd5: params must carry when:/timeout: field labels');
  if (report.bareMetas.length !== 0) {
    throw new Error(`fd5: no bare meta values allowed, got ${JSON.stringify(report.bareMetas)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-ux-r7:fd5-action-tree');

  return { cases: 6 };
}
