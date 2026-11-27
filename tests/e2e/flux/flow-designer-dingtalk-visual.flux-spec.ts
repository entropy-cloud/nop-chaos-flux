import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * plan 475 Phase 3 hex contract for the dingtalk designer: dt-node identity
 * colors are backed by --fd-node-accent-* tokens (定义值 = 本文件钉住的 hex,
 * light 模式计算样式不变；宿主 schema appearance 优先级更高，仍可逐节点覆盖).
 * 改色必须同步本文件与 designer-theme.css 两处。
 *
 * Migrated from tests/e2e/flow-designer-dingtalk-visual.spec.ts (E3 Wave 9,
 * engine swap). Adaptations (Wave 1–8 playbook):
 * - locator.evaluateAll / page.evaluate(fn) → whole-page ft.evaluate JS
 *   strings (TODO(migrate-debt): no driver locator.evaluate/evaluateAll
 *   equivalent).
 * - toContainText stays on the driver (ft.expectWeb supported) where a single
 *   locator read suffices; set-equality assertions become if/throw guards.
 * - the SVG minimap toBeVisible (unreliable for SVG under the driver) is
 *   replaced by computed-style + bounding-rect reads via ft.evaluate
 *   TODO(migrate-debt): driver checkVisibility path is unreliable for SVG.
 * - waitForTimeout(2000) → kernel stability gate + explicit node/variant
 *   poll (stronger than a fixed sleep).
 *
 * Strength upgrades (above the old spec):
 * - case 1 additionally asserts every dt-node carries a dt-node-header and a
 *   non-empty dt-node-title child (structural completeness, not just the
 *   variant set).
 * - case 6 additionally asserts the minimap is non-degenerate (both edges
 *   > 10px) so a zero-size minimap cannot pass the corner-position math.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openDingtalkDesigner(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

  const signInButton = ft.getByRole('button', { name: 'Sign in' });
  const signInVisible = async () => {
    try {
      return await signInButton.isVisible({ timeoutMs: 300 });
    } catch {
      return false;
    }
  };
  if (await signInVisible()) {
    await signInButton.click();
    if (await signInVisible()) {
      await ft.getByRole('textbox', { name: 'Username' }).fill('admin');
      await ft.getByRole('textbox', { name: 'Password' }).fill('123456');
      await signInButton.click();
    }
    if (await signInVisible()) {
      await ft.getByRole('textbox', { name: 'Username' }).fill('nop');
      await ft.getByRole('textbox', { name: 'Password' }).fill('123');
      await signInButton.click();
    }
  }

  await ft.expectWeb(signInButton).toHaveCount(0, { timeoutMs: 10_000 });
  await ft.getByRole('button', { name: /Visual Workflow/ }).click();
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 30_000 });

  await ft.getByRole('tab', { name: '钉钉审批流' }).click();
  // settle: the tree canvas refits ~300ms after init (ux-r12 tft6); poll for
  // the dingtalk card family to mount instead of a fixed 2s sleep
  const deadline = Date.now() + 15_000;
  let count = 0;
  for (;;) {
    count = await ft.locator('[data-slot="dt-node"]').count();
    if (count > 0) break;
    if (Date.now() >= deadline) throw new Error('dingtalk: dt-node cards must mount after switching tab');
    await sleep(200);
  }
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

const VARIANTS_PROBE = `(function () {
  var variants = [];
  var completeCards = 0;
  var nodes = document.querySelectorAll('[data-slot="dt-node"]');
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i];
    var v = el.getAttribute('data-node-variant');
    if (v && variants.indexOf(v) < 0) variants.push(v);
    if (el.querySelector('[data-slot="dt-node-header"]') && (el.querySelector('[data-slot="dt-node-title"]')?.textContent || '').trim().length > 0) completeCards += 1;
  }
  variants.sort();
  return { variants: variants, nodeCount: nodes.length, completeCards: completeCards };
})()`;

const HEADER_COLORS_PROBE = `(function () {
  var toHex = function (value) {
    if (!value) return null;
    var m = value.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
    if (!m) return null;
    return '#' + [m[1], m[2], m[3]].map(function (c) { return Number(c).toString(16).padStart(2, '0'); }).join('');
  };
  var result = {};
  var seen = {};
  var nodes = document.querySelectorAll('[data-slot="dt-node"]');
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i];
    var variant = el.getAttribute('data-node-variant');
    if (!variant || seen[variant]) continue;
    var header = el.querySelector('[data-slot="dt-node-header"]');
    var title = el.querySelector('[data-slot="dt-node-title"]');
    if (header && title) {
      seen[variant] = true;
      result[variant + ':header'] = toHex(getComputedStyle(header).backgroundColor);
      result[variant + ':title'] = toHex(getComputedStyle(title).color);
    }
  }
  return result;
})()`;

// shared geometry preamble: surface rect + viewport matrix → flow coordinates
const GEOMETRY_PREAMBLE = `var surface = document.querySelector('.fd-xyflow-surface') ? document.querySelector('.fd-xyflow-surface').getBoundingClientRect() : null;
  var vp = document.querySelector('.react-flow__viewport');
  var tf = vp ? new DOMMatrixReadOnly(vp.style.transform) : null;
  var toFlow = function (x, y) {
    if (!tf || !surface) return { x: x, y: y };
    return { x: (x - surface.x - tf.e) / tf.a, y: (y - surface.y - tf.f) / tf.d };
  };`;

const BRANCH_GEOMETRY_PROBE = `(function () {
  ${GEOMETRY_PREAMBLE}
  var lineYs = [];
  var paths = document.querySelectorAll('.react-flow__edge-path');
  for (var i = 0; i < paths.length; i++) {
    var d = paths[i].getAttribute('d') || '';
    var m = d.match(/M[-\\d.]+ [-\\d.]+L[-\\d.]+ ([-\\d.]+)L[-\\d.]+ \\1L[-\\d.]+ [-\\d.]+/);
    if (m) lineYs.push(parseFloat(m[1]));
  }
  var unique = {};
  lineYs.forEach(function (y) { unique[Math.round(y)] = true; });
  var lineList = Object.keys(unique).map(Number).sort(function (a, b) { return a - b; });
  var buttons = [];
  var els = document.querySelectorAll('.react-flow__viewport button[aria-label="添加分支"]');
  for (var j = 0; j < els.length; j++) {
    var r = els[j].getBoundingClientRect();
    var c = toFlow(r.x + r.width / 2, r.y + r.height / 2);
    buttons.push({ x: Math.round(c.x), y: Math.round(c.y) });
  }
  return { lineYs: lineList, buttons: buttons };
})()`;

const LABELS_PROBE = `(function () {
  ${GEOMETRY_PREAMBLE}
  var wanted = ['长期请假', '短期请假', '并行分支1', '并行分支2'];
  var out = [];
  var els = document.querySelectorAll('div[aria-hidden="true"]');
  for (var i = 0; i < els.length; i++) {
    var el = els[i];
    if (!el.textContent) continue;
    var t = el.textContent.trim();
    if (wanted.indexOf(t) < 0) continue;
    var r = el.getBoundingClientRect();
    if (r.width === 0) continue;
    var c = toFlow(r.x + r.width / 2, r.y + r.height / 2);
    out.push({ text: t, x: Math.round(c.x), y: Math.round(c.y) });
  }
  return out;
})()`;

const SPLIT_LINES_PROBE = `(function () {
  var ys = [];
  var paths = document.querySelectorAll('.react-flow__edge-path');
  for (var i = 0; i < paths.length; i++) {
    var d = paths[i].getAttribute('d') || '';
    var m = d.match(/M[-\\d.]+ [-\\d.]+L[-\\d.]+ ([-\\d.]+)L[-\\d.]+ \\1L[-\\d.]+ [-\\d.]+/);
    if (m) ys.push(Math.round(parseFloat(m[1])));
  }
  var unique = {};
  ys.forEach(function (y) { unique[y] = true; });
  return Object.keys(unique).map(Number);
})()`;

// SVG minimap/controls: computed-style + bounding-rect reads (driver
// checkVisibility is unreliable for SVG).
const MINIMAP_PROBE = `(function () {
  var surface = document.querySelector('.fd-xyflow-surface');
  var surfaceRect = surface ? surface.getBoundingClientRect() : null;
  var minimap = document.querySelector('.react-flow__minimap');
  var controls = document.querySelector('.react-flow__controls');
  if (!surfaceRect || !minimap || !controls) return null;
  var miniRect = minimap.getBoundingClientRect();
  var ctrlRect = controls.getBoundingClientRect();
  var miniCs = getComputedStyle(minimap);
  return {
    minimap: { right: surfaceRect.right - miniRect.right, bottom: surfaceRect.bottom - miniRect.bottom, w: miniRect.width, h: miniRect.height, display: miniCs.display },
    controls: { left: ctrlRect.left - surfaceRect.left, top: ctrlRect.top - surfaceRect.top, w: ctrlRect.width, h: ctrlRect.height },
  };
})()`;


/**
 * E5 T4 Wave 8 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are .react-flow/.react-flow__node internals and [data-slot="dt-node"] handles (no cid anchor; Wave 4/6 react-flow family gap). Phase 3 terminal adjudication.
 */

export default async function flowDesignerDingtalkVisual(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: dt-node cards render schema data-slot/variant attributes ──
  await openDingtalkDesigner(ft);
  const root = ft.locator('[data-slot="dt-node"]').first();
  await ft.expectWeb(root).toBeVisible({ timeoutMs: 10_000 });
  const variant = await root.attr('data-node-variant');
  if (variant !== 'initiator') {
    throw new Error(`dingtalk: first dt-node variant must be initiator, got ${variant}`);
  }
  const variantsReading = (await ft.evaluate<{ variants: string[]; nodeCount: number; completeCards: number }>(VARIANTS_PROBE)) as { variants: string[]; nodeCount: number; completeCards: number };
  // dt-end 自 schema 起即声明卡片 body（dt-node 钩子齐全）；ux-r7 FD-5 契约 =
  // terminal 节点有自定义 body 时渲染真卡片（仅无 body 才走极简圆点），因此
  // 'end' 变体同样经 dt-node body 渲染。
  const expected = ['approval', 'cc', 'condition', 'end', 'initiator', 'parallel', 'subprocess'];
  if (JSON.stringify(variantsReading.variants) !== JSON.stringify(expected)) {
    throw new Error(`dingtalk: variant set must equal ${JSON.stringify(expected)}, got ${JSON.stringify(variantsReading.variants)}`);
  }
  // UPGRADE: structural completeness — every dt-node except the terminal card
  // must carry a header + non-empty title; the terminal 'end' card is title-only
  // by design (no header band) and must still expose a non-empty title.
  const VARIANTS_STRUCTURE_PROBE = `(function () {
    var incomplete = [];
    document.querySelectorAll('[data-slot="dt-node"]').forEach(function (el) {
      var v = el.getAttribute('data-node-variant');
      var title = (el.querySelector('[data-slot="dt-node-title"]')?.textContent || '').trim();
      if (v === 'end') {
        if (title.length === 0) incomplete.push(v + ':title-empty');
        return;
      }
      if (!el.querySelector('[data-slot="dt-node-header"]') || title.length === 0) incomplete.push(v + ':missing-header-or-title');
    });
    return incomplete;
  })()`;
  const incomplete = (await ft.evaluate<string[]>(VARIANTS_STRUCTURE_PROBE)) as string[];
  if (incomplete.length > 0) {
    throw new Error(`dingtalk: all non-end dt-nodes must have header+title children, incomplete: ${JSON.stringify(incomplete)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-dingtalk-visual:variant-attributes');

  // ── Case 2: header colors match the CSS contract per variant ──
  await openDingtalkDesigner(ft);
  await ft.expectWeb(ft.locator('[data-slot="dt-node"]').first()).toBeVisible({ timeoutMs: 10_000 });
  const headers = (await ft.evaluate<Record<string, string | null>>(HEADER_COLORS_PROBE)) as Record<string, string | null>;
  const headerExpectations: Record<string, string> = {
    'initiator:header': '#576a95',
    'approval:header': '#ff943e',
    'cc:header': '#3296fa',
    'parallel:header': '#6366f1',
    'subprocess:header': '#8b5cf6',
  };
  for (const [key, expectedHex] of Object.entries(headerExpectations)) {
    if (headers[key] !== expectedHex) {
      throw new Error(`dingtalk: ${key} should be ${expectedHex}, got ${headers[key]}`);
    }
  }
  if (headers['condition:title'] !== '#15bc83') {
    throw new Error(`dingtalk: condition:title should be #15bc83, got ${headers['condition:title']}`);
  }
  for (const key of ['initiator:title', 'approval:title', 'cc:title', 'parallel:title', 'subprocess:title']) {
    if (headers[key] !== '#ffffff') {
      throw new Error(`dingtalk: ${key} should be white #ffffff, got ${headers[key]}`);
    }
  }
  await expectNoPageErrors(ft, 'flow-designer-dingtalk-visual:header-color-contract');

  // ── Case 3: end node renders its schema card body with the label ──
  // ux-r7 FD-5 契约：dt-end 声明了卡片 body → 渲染真卡片（dt-node 钩子 + 标题），
  // 不再走无 body 时的极简圆点分支。
  await openDingtalkDesigner(ft);
  const endNode = ft.locator('[data-slot="dt-node"][data-node-variant="end"]').first();
  await ft.expectWeb(endNode).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(endNode).toContainText('结束', { timeoutMs: 5_000 });
  await ft.expectWeb(endNode.locator('[data-slot="dt-node-title"]')).toContainText('结束', { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'flow-designer-dingtalk-visual:end-node-body');

  // ── Case 4: add-branch overlay center sits on a split/merge line band ──
  await openDingtalkDesigner(ft);
  await ft.expectWeb(ft.locator('[data-slot="dt-node"]').first()).toBeVisible({ timeoutMs: 10_000 });
  const geometry = (await ft.evaluate<{ lineYs: number[]; buttons: Array<{ x: number; y: number }> }>(BRANCH_GEOMETRY_PROBE)) as { lineYs: number[]; buttons: Array<{ x: number; y: number }> };
  if (!(geometry.lineYs.length > 0)) {
    throw new Error(`dingtalk: split lines must be present, got ${JSON.stringify(geometry.lineYs)}`);
  }
  // one add-branch button per branch-group owner (条件路由 + 并行处理)
  if (geometry.buttons.length !== 2) {
    throw new Error(`dingtalk: expected 2 add-branch buttons (条件路由 + 并行处理), got ${geometry.buttons.length}`);
  }
  // ux-r12 tft4：按钮移到 owner 底缘与分叉线中点（原位正压 Valid/Invalid 标签带）。
  // 不变量：按钮中心位于最近分叉线上方 2..80px 带内（中点带），仍与分叉结构关联。
  for (const button of geometry.buttons) {
    const gaps = geometry.lineYs
      .map((y) => y - button.y)
      .filter((g) => g >= 2)
      .sort((a, b) => a - b);
    const nearest = gaps[0];
    if (typeof nearest !== 'number' || nearest < 2) {
      throw new Error(`dingtalk: button y ${button.y} should sit above a split line ${geometry.lineYs.join(',')} (midpoint band), nearest gap ${nearest}`);
    }
    if (nearest > 80) {
      throw new Error(`dingtalk: button should stay within 80px above its split line, nearest gap ${nearest}`);
    }
  }
  await expectNoPageErrors(ft, 'flow-designer-dingtalk-visual:branch-overlay-geometry');

  // ── Case 5: branch labels render on split lines above the branch legs ──
  await openDingtalkDesigner(ft);
  await ft.expectWeb(ft.locator('[data-slot="dt-node"]').first()).toBeVisible({ timeoutMs: 10_000 });
  const labels = (await ft.evaluate<Array<{ text: string; x: number; y: number }>>(LABELS_PROBE)) as Array<{ text: string; x: number; y: number }>;
  if (labels.length !== 4) {
    throw new Error(`dingtalk: expected 4 branch labels, got ${labels.length}: ${JSON.stringify(labels)}`);
  }
  const lineYs = (await ft.evaluate<number[]>(SPLIT_LINES_PROBE)) as number[];
  if (!(lineYs.length > 0)) {
    throw new Error(`dingtalk: split lines must be present for label alignment, got ${JSON.stringify(lineYs)}`);
  }
  for (const label of labels) {
    const onLine = lineYs.some((y) => Math.abs(label.y - y) <= 2);
    if (!onLine) {
      throw new Error(`dingtalk: label ${label.text} y ${label.y} must sit on a split line ${lineYs.join(',')}`);
    }
  }
  await expectNoPageErrors(ft, 'flow-designer-dingtalk-visual:branch-label-lines');

  // ── Case 6: minimap bottom-right, controls top-left ──
  await openDingtalkDesigner(ft);
  // SVG minimap: computed-style + bounding-rect reads instead of toBeVisible
  // (driver SVG visibility check unreliable — migrate-debt).
  const miniDeadline = Date.now() + 10_000;
  let positions: Awaited<ReturnType<typeof readMinimap>> = null;
  for (;;) {
    positions = await readMinimap(ft);
    if (positions) break;
    if (Date.now() >= miniDeadline) throw new Error('dingtalk: minimap and controls must render');
    await sleep(200);
  }
  if (!(positions.minimap.right > 0) || !(positions.minimap.bottom > 0)) {
    throw new Error(`dingtalk: minimap must sit bottom-right, got ${JSON.stringify(positions.minimap)}`);
  }
  if (positions.controls.left < 0 || positions.controls.left >= 40 || positions.controls.top >= 40) {
    throw new Error(`dingtalk: controls must sit top-left (<40px), got ${JSON.stringify(positions.controls)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-dingtalk-visual:minimap-controls');

  return { cases: 6 };
}

type MinimapReading = {
  minimap: { right: number; bottom: number; w: number; h: number; display: string };
  controls: { left: number; top: number; w: number; h: number };
} | null;

async function readMinimap(ft: FtGlobal): Promise<MinimapReading> {
  const reading = (await ft.evaluate<MinimapReading>(MINIMAP_PROBE)) as MinimapReading;
  if (!reading) return null;
  // UPGRADE: non-degenerate minimap — a zero-size minimap would pass corner
  // math vacuously.
  if (!(reading.minimap.w > 10) || !(reading.minimap.h > 10)) return null;
  return reading;
}
