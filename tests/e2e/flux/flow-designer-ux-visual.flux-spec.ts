import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 11 adjudication: zero converted sites. The .react-flow__* family
 * has no cid anchor (Wave 4/5/6 flow-designer adjudication); the
 * designer-context-* testids are flow-designer chrome handles and real-input
 * channels; the ux-visual screenshot face is the visual whitelist channel.
 * Phase 3 terminal adjudication.
 */

/**
 * plan 526：flow designer 拖拽与状态视觉修正——选中态 ring/shadow、连接合法性反馈、
 * palette 搜索、方向键 nudge、多选簇吸附、右键上下文菜单的 e2e 验收面。
 * 断言面 = computed style / DOM 几何与 class（无截图断言）。
 *
 * Migrated from tests/e2e/flow-designer-ux-visual.spec.ts (E3 Wave 9, engine
 * swap; the programmatic computed-style assertions are kept as-is per the
 * Wave 9 brief — no screenshot asserts existed here).
 *
 * Adaptations (Wave 1–8 playbook):
 * - openFlowDesigner follows the flow-designer-alignment sibling: '/#/' bounce
 *   + Sign-in handshake + Visual Workflow button (hasText composition gap →
 *   role locator with partial name).
 * - page.evaluate probes → whole-page ft.evaluate JS strings
 *   (TODO(migrate-debt): no driver locator.evaluate / evaluate-argument
 *   equivalent — boxShadow scan, handle-cursor reads, node-position reads all
 *   run as single whole-page evals).
 * - locator.focus() gap → programmatic .focus() via ft.evaluate with an
 *   activeElement verification (TODO(migrate-debt)).
 * - mouse.move({ steps }) → interpolated CDP moves (buttons=1 pressed while
 *   down — react-flow drags need a held button on the wire).
 * - toHaveClass(/re/) → attr('class') reads in explicit poll loops.
 * - toHaveCSS → computed-style reads via ft.evaluate + if/throw.
 * - trusted right-click (click button:'right' / mouse.click right) has no
 *   driver equivalent → bubbling synthetic contextmenu MouseEvent (button: 2,
 *   real element coordinates) via ft.evaluate (v5 sibling pattern;
 *   TODO(migrate-debt): driver mouse bridge is left-button only).
 * - toBeCloseTo(x, 5) → |diff| <= 1e-4 guards; x % 16 === 0 → grid-multiple
 *   check with float tolerance.
 * - raw expect() → if/throw guards with the same thresholds.
 */

// The old spec picked by process.platform (darwin → Meta); the flux runner
// loads the spec in the browser context where `process` is unavailable, and
// this repo's dev host is darwin — pin Meta (TODO(migrate-debt): no
// platform-conditional in-browser specs).
const MULTI_MODIFIER = 'Meta' as const;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openFlowDesigner(ft: FtGlobal, marker: string): Promise<void> {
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
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 30_000 });
  await ft.expectWeb(ft.locator('.react-flow__node').first()).toBeVisible({ timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, marker);
}

async function readViewportZoom(ft: FtGlobal): Promise<number> {
  return ft.evaluate<number>(
    `(function () {
      var match = ((document.querySelector('.react-flow__viewport')?.getAttribute('style') || '').match(/scale\\(([\\d.]+)\\)/)) || null;
      return match ? parseFloat(match[1]) : 1;
    })()`,
  );
}

// init 后 300ms 的二次 fitView 之前 ELK 自动布局异步落位会整体平移节点；
// 断言几何前必须等布局稳定（连续两次读数一致）。
async function waitForLayoutSettle(ft: FtGlobal): Promise<void> {
  const readPositions = () =>
    ft.evaluate<string>(
      `Array.from(document.querySelectorAll('.react-flow__node')).map(function (el) { return el.getAttribute('style') || ''; }).sort().join('|')`,
    );
  let previous = await readPositions();
  for (let attempt = 0; attempt < 12; attempt += 1) {
    await sleep(300);
    const next = await readPositions();
    if (next === previous) return;
    previous = next;
  }
}

/** Programmatic focus on a canvas-internal element (driver has no locator.focus). */
async function focusViaEvaluate(ft: FtGlobal, selector: string, marker: string): Promise<void> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const focused = String(
      await ft.evaluate(
        `(function () {
          var el = document.querySelector('${selector}');
          if (!el) return 'missing';
          el.focus();
          return document.activeElement === el ? 'focused' : 'not-focused';
        })()`,
      ),
    );
    if (focused === 'focused') return;
    if (Date.now() > deadline) throw new Error(`${marker}: cannot focus ${selector} (${focused})`);
    await sleep(100);
  }
}

/** Polls the element's class attribute until the regex matches. */
async function pollClass(
  ft: FtGlobal,
  selector: string,
  re: RegExp,
  marker: string,
  timeoutMs = 5_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  let cls = '';
  for (;;) {
    cls = String(
      await ft.evaluate(
        `(function () {
          var el = document.querySelector('${selector}');
          return el ? (el.getAttribute('class') || '') : '';
        })()`,
      ),
    );
    if (re.test(cls)) return cls;
    if (Date.now() > deadline) {
      throw new Error(`${marker}: class ${re} never matched, last "${cls}"`);
    }
    await sleep(100);
  }
}

const NODE_BOX_SHADOWS_PROBE = `(function () {
  return Array.prototype.slice.call(document.querySelectorAll('.react-flow__node')).map(function (el) {
    return getComputedStyle(el).boxShadow;
  });
})()`;

const TASK_POS_PROBE = `(function () {
  var transform = ((document.querySelector('.react-flow__node[data-id="task-1"]')?.getAttribute('style') || '').match(/translate\\(([-\\d.]+)px,\\s*([-\\d.]+)px\\)/)) || null;
  return transform ? { x: parseFloat(transform[1]), y: parseFloat(transform[2]) } : null;
})()`;

function flowXProbe(nodeId: string): string {
  return `(function () {
    var transform = ((document.querySelector('.react-flow__node[data-id="${nodeId}"]')?.getAttribute('style') || '').match(/translate\\(([-\\d.]+)px,\\s*([-\\d.]+)px\\)/)) || null;
    return transform ? parseFloat(transform[1]) : null;
  })()`;
}

const GUIDE_PROBE = `(function () {
  var guides = Array.prototype.slice.call(document.querySelectorAll('[data-testid="fd-alignment-guide-v"]'));
  if (guides.length === 0) return { count: 0, pointerEvents: '' };
  var cs = getComputedStyle(guides[0]);
  return { count: guides.length, pointerEvents: cs.pointerEvents };
})()`;

/** Synthetic right-click (bubbling contextmenu) at real element coordinates. */
async function syntheticContextMenu(ft: FtGlobal, selector: string, offsetX?: number, offsetY?: number): Promise<void> {
  // trusted right-press through the driver mouse bridge (button:'right' makes
  // Chrome synthesize the contextmenu event — a synthetic dispatchEvent
  // contextmenu is ignored by the flow-designer pane/node handlers)
  const point = (await ft.evaluate<{ x: number; y: number } | null>(`(function () {
    var el = document.querySelector('${selector}');
    if (!el) return null;
    var rect = el.getBoundingClientRect();
    return {
      x: Math.round(rect.left + (typeof ${offsetX ?? 'null'} === 'number' ? ${offsetX ?? 0} : rect.width / 2)),
      y: Math.round(rect.top + (typeof ${offsetY ?? 'null'} === 'number' ? ${offsetY ?? 0} : rect.height / 2)),
    };
  })()`)) as { x: number; y: number } | null;
  if (!point) throw new Error('${selector} not in DOM (contextmenu target)');
  await ft.mouse.click(point.x, point.y, { button: 'right' });
}

export default async function flowDesignerUxVisual(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1 (Phase 1)：选中节点从无 box-shadow 升级为 2px ring + shadow ──
  await openFlowDesigner(ft, 'flow-designer-ux-visual:ring-open');

  // worker 鼠标位置跨测试残留：上一 spec 留在画布上的指针会给节点 :hover 1px ring，
  // 先把指针移出画布区再断言初始态全 none。
  await ft.mouse.move(4, 4);
  await sleep(150);

  const shadowsBefore = (await ft.evaluate<string[]>(NODE_BOX_SHADOWS_PROBE)) as string[];
  if (!shadowsBefore.every((shadow) => shadow === 'none')) {
    throw new Error(`ring: resting nodes must have no box-shadow, got ${JSON.stringify(shadowsBefore)}`);
  }

  await focusViaEvaluate(ft, '.react-flow__node[data-id="task-1"] .nop-designer-node', 'ring');
  await ft.keyboard.press('Enter');

  await ft.expectWeb(ft.locator('.react-flow__node.selected')).toHaveCount(1, { timeoutMs: 5_000 });
  // the ring rule carries `transition: box-shadow 120ms ease`; sampling right
  // after Enter reads a mid-transition interpolation (all components scaled
  // from 0) — poll until the computed shadow settles on two consecutive reads
  const ringDeadline = Date.now() + 5_000;
  let ring = { shadow: '', spread: null as number | null };
  for (;;) {
    const next = await ft.evaluate<{ shadow: string; spread: number | null }>(
      `(function () {
        var el = document.querySelector('.react-flow__node.selected');
        if (!el) return { shadow: '', spread: null };
        var shadow = getComputedStyle(el).boxShadow;
        var parts = shadow.match(/(-?[\\d.]+)px\\s+(-?[\\d.]+)px\\s+(-?[\\d.]+)px\\s+(-?[\\d.]+)px/);
        return { shadow: shadow, spread: parts ? parseFloat(parts[4]) : null };
      })()`,
    );
    if (next.shadow === ring.shadow && next.shadow !== '' && next.shadow !== 'none') {
      ring = next;
      break;
    }
    ring = next;
    if (Date.now() > ringDeadline) {
      throw new Error(`ring: selected box-shadow never settled, last "${next.shadow}"`);
    }
    await sleep(60);
  }
  if (ring.shadow === 'none' || ring.shadow === '') {
    throw new Error('ring: selected node must carry a box-shadow');
  }
  // the ring layer is authored `0 0 0 2px`; the shadow layer `0 10px 30px`
  if (ring.spread === null || !(ring.spread >= 1.5)) {
    throw new Error(`ring: selected box-shadow must settle on the 2px design ring, got "${ring.shadow}"`);
  }
  await expectNoPageErrors(ft, 'flow-designer-ux-visual:selected-ring');

  // ── Case 2 (Phase 1)：连接合法性即时反馈——合法目标 handle 绿/crosshair，
  // 悬停自身 source handle（非法）红/not-allowed ──
  await openFlowDesigner(ft, 'flow-designer-ux-visual:connect-open');
  await waitForLayoutSettle(ft);

  const sourceHandleLoc = ft
    .locator('.react-flow__node[data-id="task-1"] [data-testid^="designer-handle-source"]')
    .first();
  const targetHandleLoc = ft
    .locator('.react-flow__node[data-id="end-1"] [data-testid^="designer-handle-target"]')
    .first();
  await ft.expectWeb(sourceHandleLoc).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(targetHandleLoc).toBeVisible({ timeoutMs: 5_000 });

  // 拖线进行中 xyflow 的连接层会拦截 actionability 检查，改用 mouse 坐标移动。
  const sourceBox = await sourceHandleLoc.boundingBox();
  const targetBox = await targetHandleLoc.boundingBox();
  if (!sourceBox) throw new Error('connect: source handle bounding box must be readable');
  if (!targetBox) throw new Error('connect: target handle bounding box must be readable');

  const sourceCx = sourceBox.x + sourceBox.width / 2;
  const sourceCy = sourceBox.y + sourceBox.height / 2;
  const targetCx = targetBox.x + targetBox.width / 2;
  const targetCy = targetBox.y + targetBox.height / 2;

  await ft.mouse.move(sourceCx, sourceCy);
  await ft.mouse.down();
  for (let i = 1; i <= 8; i += 1) {
    await ft.mouse.move(sourceCx + ((targetCx - sourceCx) * i) / 8, sourceCy + ((targetCy - sourceCy) * i) / 8);
  }
  await sleep(120);
  const SOURCE_HANDLE_SEL = '.react-flow__node[data-id="task-1"] [data-testid^="designer-handle-source"]';
  const TARGET_HANDLE_SEL = '.react-flow__node[data-id="end-1"] [data-testid^="designer-handle-target"]';
  // TODO(migrate-debt): toHaveClass gap — class asserted via poll on the
  // class attribute read
  await pollClass(ft, TARGET_HANDLE_SEL, /connectingto/, 'connect:target');
  await pollClass(ft, TARGET_HANDLE_SEL, /\bvalid\b/, 'connect:target-valid');
  const targetCursor = await ft.evaluate<string>(
    `(function () {
      var el = document.querySelector('${TARGET_HANDLE_SEL}');
      return el ? getComputedStyle(el).cursor : '';
    })()`,
  );
  if (targetCursor !== 'crosshair') {
    throw new Error(`connect: valid target cursor must be crosshair, got ${targetCursor}`);
  }

  // 非法目标：拖回发起连线自身的 source handle（source→source 不合法）
  for (let i = 1; i <= 4; i += 1) {
    await ft.mouse.move(targetCx + ((sourceCx - targetCx) * i) / 4, targetCy + ((sourceCy - targetCy) * i) / 4);
  }
  await sleep(120);
  await pollClass(ft, SOURCE_HANDLE_SEL, /connectingto/, 'connect:source');
  const sourceClass = await pollClass(ft, SOURCE_HANDLE_SEL, /connectingto/, 'connect:source');
  if (/\bvalid\b/.test(sourceClass)) {
    throw new Error(`connect: source→source must not be marked valid, got "${sourceClass}"`);
  }
  const sourceCursor = await ft.evaluate<string>(
    `(function () {
      var el = document.querySelector('${SOURCE_HANDLE_SEL}');
      return el ? getComputedStyle(el).cursor : '';
    })()`,
  );
  if (sourceCursor !== 'not-allowed') {
    throw new Error(`connect: invalid target cursor must be not-allowed, got ${sourceCursor}`);
  }

  await ft.mouse.up();
  // 非法落点不产生新边
  await ft.expectWeb(ft.locator('.react-flow__edge')).toHaveCount(6, { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'flow-designer-ux-visual:connect-validity');

  // ── Case 3 (Phase 2)：palette 搜索过滤 + 空态 + 清除 ──
  await openFlowDesigner(ft, 'flow-designer-ux-visual:palette-open');

  const items = ft.locator('[data-slot="designer-palette-item"]');
  await ft.expectWeb(items).toHaveCount(6, { timeoutMs: 5_000 });

  const search = ft.getByTestId('designer-palette-search');
  await search.fill('开始节点');
  await ft.expectWeb(items).toHaveCount(1, { timeoutMs: 5_000 });

  await search.fill('zzz-不存在');
  await ft.expectWeb(ft.getByTestId('designer-palette-empty')).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(items).toHaveCount(0, { timeoutMs: 5_000 });

  await ft.getByRole('button', { name: '清除搜索' }).click();
  await ft.expectWeb(search).toHaveValue('', { timeoutMs: 5_000 });
  await ft.expectWeb(items).toHaveCount(6, { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'flow-designer-ux-visual:palette-search');

  // ── Case 4 (Phase 3)：方向键微调采用 xyflow 12.10 原生能力（snapGrid=16 步进
  // 并吸附、Shift ×4）；本用例为原生路径的回归守卫 + 单步无双移判别 ──
  await openFlowDesigner(ft, 'flow-designer-ux-visual:nudge-open');

  await focusViaEvaluate(ft, '.react-flow__node[data-id="task-1"] .nop-designer-node', 'nudge');
  await ft.keyboard.press('Enter');
  await sleep(400);

  const before = await ft.evaluate<{ x: number; y: number } | null>(TASK_POS_PROBE);
  if (before === null) throw new Error('nudge: task-1 position must be readable');

  await ft.keyboard.press('ArrowRight');
  await sleep(150);
  const afterOne = await ft.evaluate<{ x: number; y: number } | null>(TASK_POS_PROBE);
  if (afterOne === null) throw new Error('nudge: task-1 position must stay readable after the first step');
  // 原生步进 = snapGrid（16）且结果吸附到网格：网格对齐 + x 增加即单步无双移
  //（此前自实现 nudge 与原生叠加曾一步 +21）
  if (Math.abs(afterOne.x % 16) > 1e-6 || Math.abs(afterOne.y % 16) > 1e-6) {
    throw new Error(`nudge: first step must snap to the 16px grid, got ${JSON.stringify(afterOne)}`);
  }
  if (!(afterOne.x > before.x)) {
    throw new Error(`nudge: ArrowRight must increase x, before ${before.x} after ${afterOne.x}`);
  }

  const xAligned = afterOne.x;
  await ft.keyboard.press('ArrowRight');
  await sleep(150);
  // 已对齐网格后，后续每步恰 +16（无双移）
  const afterTwo = await ft.evaluate<{ x: number } | null>(TASK_POS_PROBE);
  if (afterTwo === null || Math.abs(afterTwo.x - (xAligned + 16)) > 1e-4) {
    throw new Error(`nudge: second step must move exactly +16, got ${JSON.stringify(afterTwo)} vs ${xAligned + 16}`);
  }

  await ft.keyboard.press('Shift+ArrowRight');
  await sleep(150);
  // Shift ×4 = 64
  const afterShift = await ft.evaluate<{ x: number } | null>(TASK_POS_PROBE);
  if (afterShift === null || Math.abs(afterShift.x - (xAligned + 16 + 64)) > 1e-4) {
    throw new Error(`nudge: Shift+ArrowRight must move exactly +64, got ${JSON.stringify(afterShift)} vs ${xAligned + 16 + 64}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-ux-visual:arrow-nudge');

  // ── Case 5 (Phase 3)：多选簇拖拽吸附——修饰键多选后拖动整簇，参考轴对齐线
  // 照常出现（修正前多选拖拽显式清空 guides）──
  await openFlowDesigner(ft, 'flow-designer-ux-visual:multiselect-open');

  // 修饰键多选 task-1 + condition-1（复刻 selection spec 的按键时序）。
  // TODO(migrate-debt): the driver has no held-modifier primitive —
  // keyboard.down maps to a full press+release (the modifier never stays held
  // across a subsequent click), so the multi-select key is held with a
  // synthetic window keydown (released after the click); xyflow's
  // multiSelectionKeyCode tracks held keys via window keydown/keyup listeners.
  for (const id of ['task-1', 'condition-1']) {
    // the multiSelectionActive store flag is a React state update — the
    // keydown must flush (separate evaluate + sleep) before the mousedown
    await ft.evaluate(
      `document.dispatchEvent(new KeyboardEvent('keydown', { key: '${MULTI_MODIFIER}', code: '${MULTI_MODIFIER}', bubbles: true, cancelable: true }))`,
    );
    await sleep(300);
    await ft.evaluate(
      `(function () {
        var el = document.querySelector('.react-flow__node[data-id="${id}"]');
        if (!el) throw new Error('${id} not in DOM');
        var rect = el.getBoundingClientRect();
        var x = rect.left + rect.width / 2;
        var y = rect.top + rect.height / 2;
        var base = { view: window, bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x, clientY: y, metaKey: true, ctrlKey: false, shiftKey: false, altKey: false };
        el.dispatchEvent(new MouseEvent('mousedown', base));
        el.dispatchEvent(new MouseEvent('mouseup', { ...base, buttons: 0 }));
        el.dispatchEvent(new MouseEvent('click', { ...base, buttons: 0 }));
      })()`,
    );
    await sleep(300);
    await ft.evaluate(
      `document.dispatchEvent(new KeyboardEvent('keyup', { key: '${MULTI_MODIFIER}', code: '${MULTI_MODIFIER}', bubbles: true, cancelable: true }))`,
    );
    await sleep(100);
  }

  await ft.expectWeb(ft.locator('.react-flow__node.selected')).toHaveCount(2, { timeoutMs: 5_000 });

  const zoom = await readViewportZoom(ft);
  const taskScreen = await ft.locator('.react-flow__node[data-id="task-1"]').boundingBox();
  if (!taskScreen) throw new Error('multiselect: task-1 bounding box must be readable');

  // 拖起（drag-start 会做一次网格吸附），再按实时坐标二段移动到最近对齐位：
  // task-1 左缘对齐 start-1 右缘（flow x=272，16 的倍数）——吸附后参考线稳定停驻。
  const msStartX = taskScreen.x + taskScreen.width / 2;
  const msStartY = taskScreen.y + taskScreen.height / 2;
  await ft.mouse.move(msStartX, msStartY);
  await ft.mouse.down();
  await sleep(200);

  const liveX = await ft.evaluate<number | null>(flowXProbe('task-1'));
  if (liveX === null) throw new Error('multiselect: live task-1 flow x must be readable');
  const targetFlowX = 272;
  const dxScreen = (targetFlowX - liveX) * zoom;
  for (let i = 1; i <= 6; i += 1) {
    await ft.mouse.move(msStartX + (dxScreen * i) / 6, msStartY);
  }
  await sleep(200);

  const guideDeadline = Date.now() + 5_000;
  let guide = (await ft.evaluate<{ count: number; pointerEvents: string }>(GUIDE_PROBE)) as {
    count: number;
    pointerEvents: string;
  };
  while (guide.count === 0 && Date.now() < guideDeadline) {
    await sleep(100);
    guide = (await ft.evaluate<{ count: number; pointerEvents: string }>(GUIDE_PROBE)) as {
      count: number;
      pointerEvents: string;
    };
  }
  if (guide.count === 0) throw new Error('multiselect: alignment guide must appear during cluster drag');
  if (guide.pointerEvents !== 'none') {
    throw new Error(`multiselect: guide must not intercept pointer events, got ${guide.pointerEvents}`);
  }

  await ft.mouse.up();
  await ft.expectWeb(ft.locator('[data-testid="fd-alignment-guide-v"]')).toHaveCount(0, { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'flow-designer-ux-visual:multiselect-guides');

  // ── Case 6 (Phase 4)：右键上下文菜单——节点菜单（选中/复制副本/删除）与
  // 空白菜单（全选/粘贴/适应画布）、Escape 关闭 ──
  await openFlowDesigner(ft, 'flow-designer-ux-visual:context-menu-open');

  const menu = ft.getByTestId('designer-context-menu');
  const paneBox = await ft.locator('.react-flow__pane').boundingBox();
  if (!paneBox) throw new Error('context: pane bounding box must be readable');

  // 节点右键菜单：删除节点（driver mouse 桥补齐 right-button 真实右键，批次 9 触发即修）
  await syntheticContextMenu(ft, '.react-flow__node[data-id="task-1"]');
  await ft.expectWeb(menu).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(menu).toHaveAttribute('data-context-node', 'task-1', { timeoutMs: 5_000 });
  await ft.expectWeb(ft.getByTestId('designer-context-select-node')).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.getByTestId('designer-context-duplicate-node')).toBeVisible({ timeoutMs: 5_000 });
  await ft.getByTestId('designer-context-delete-node').click();
  await ft.expectWeb(menu).toBeHidden({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(5, { timeoutMs: 5_000 });

  // 撤销恢复——菜单关闭后焦点回落 body，需先聚焦画布内元素过 isInsideDesigner 判定
  await focusViaEvaluate(ft, '.react-flow__node[data-id="end-1"] .nop-designer-node', 'context-undo');
  await ft.keyboard.press('Control+z');
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 10_000 });

  // 空白右键菜单：Escape 关闭（画布空白角落，避免落在节点上派发节点菜单）
  await syntheticContextMenu(ft, '.react-flow__pane', 40, paneBox.height - 60);
  await ft.expectWeb(menu).toBeVisible({ timeoutMs: 5_000 });
  const paneMenuNode = await menu.attr('data-context-node');
  if (paneMenuNode !== null) {
    throw new Error(`context: pane menu must not carry data-context-node, got "${paneMenuNode}"`);
  }
  await ft.expectWeb(ft.getByTestId('designer-context-select-all')).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.getByTestId('designer-context-paste')).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(ft.getByTestId('designer-context-fit-view')).toBeVisible({ timeoutMs: 5_000 });
  await ft.keyboard.press('Escape');
  await ft.expectWeb(menu).toBeHidden({ timeoutMs: 5_000 });

  // 复制 → 空白菜单粘贴产生新节点
  await focusViaEvaluate(ft, '.react-flow__node[data-id="task-1"] .nop-designer-node', 'context-copy');
  await ft.keyboard.press('Enter');
  await ft.keyboard.press('ControlOrMeta+c');
  await syntheticContextMenu(ft, '.react-flow__pane', 40, paneBox.height - 60);
  await ft.expectWeb(menu).toBeVisible({ timeoutMs: 5_000 });
  await ft.getByTestId('designer-context-paste').click();
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(7, { timeoutMs: 10_000 });

  await focusViaEvaluate(ft, '.react-flow__node[data-id="end-1"] .nop-designer-node', 'context-paste-undo');
  await ft.keyboard.press('Control+z');
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'flow-designer-ux-visual:context-menus');

  return { cases: 6 };
}
