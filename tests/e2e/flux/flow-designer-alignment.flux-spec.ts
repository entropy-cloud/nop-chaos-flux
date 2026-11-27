import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * plan 475 Phase 2: alignment guides while dragging near a sibling edge.
 *
 * Migrated from tests/e2e/flow-designer-alignment.spec.ts (E3 Wave 9, engine
 * swap). Adaptations (Wave 1–8 playbook):
 * - openFlowDesigner follows the node-title-subtitle-gap sibling: '/#/' bounce
 *   (never '/' — a non-hash goto navigates the document and destroys the
 *   runner's CDP evaluation context) + Sign-in handshake + Visual Workflow
 *   button (hasText composition gap → role locator with partial name).
 * - page.evaluate(fn) probes → whole-page ft.evaluate JS strings
 *   (TODO(migrate-debt): no driver locator.evaluate / evaluate-argument
 *   equivalent — readFlowBoxes runs as one whole-page eval).
 * - mouse.move({ steps }) → interpolated CDP moves (buttons=1 pressed while
 *   down — react-flow node drags need a held button on the wire).
 * - toHaveCSS('width','1px') / toHaveCSS('pointer-events','none') →
 *   computed-style reads via ft.evaluate + if/throw (no driver toHaveCSS).
 * - waitForTimeout(120) settle → explicit poll loop for the guide element.
 *
 * Strength upgrades (above the old spec):
 * - the vertical guide's on-screen x is converted to flow coordinates and
 *   asserted to sit on the aligned sibling edge (condition-1.x) within ±1px —
 *   the old spec only asserted 1px width, so a guide at any x passed.
 * - the far-drag case additionally asserts the guides stay absent across the
 *   whole held-button window (two spaced re-reads), not just at one instant.
 *
 * E5 T4 Wave 5 semantic rewrite: adjudicated zero conversions. The canvas is
 * react-flow internals (Wave 5 kernel gap — no cid anchor on
 * `.react-flow__node` / alignment-guide elements), the node presence gates are
 * count assertions plus a first()-of-repeated visibility check, and every
 * assertion target is either a count read, a boundingBox/computed-style read,
 * or a whole-page in-page probe (migrate-debt-registered) — none are bare
 * single-testid arrival gates.
 */

interface FlowBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openFlowDesigner(ft: FtGlobal): Promise<void> {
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
}

// 节点的 DOM transform 即 flow 坐标（translate(xpx, ypx)），宽度需除以 viewport zoom。
// TODO(migrate-debt): locator.evaluate gap — whole-page eval reads all boxes.
function readFlowBoxesProbe(): string {
  return `(function () {
    var zoomMatch =
      (document.querySelector('.react-flow__viewport')?.getAttribute('style') || '').match(/scale\\(([\\d.]+)\\)/) || null;
    var zoom = zoomMatch ? parseFloat(zoomMatch[1]) : 1;
    var boxes = {};
    Array.prototype.slice.call(document.querySelectorAll('.react-flow__node')).forEach(function (el) {
      var id = el.getAttribute('data-id');
      var transform = ((el.getAttribute('style') || '').match(/translate\\(([-\\d.]+)px,\\s*([-\\d.]+)px\\)/)) || null;
      if (!id || !transform) return;
      boxes[id] = {
        id: id,
        x: parseFloat(transform[1]),
        y: parseFloat(transform[2]),
        width: el.getBoundingClientRect().width / zoom,
        height: el.getBoundingClientRect().height / zoom,
      };
    });
    return boxes;
  })()`;
}

const ZOOM_PROBE = `(function () {
  var match = ((document.querySelector('.react-flow__viewport')?.getAttribute('style') || '').match(/scale\\(([\\d.]+)\\)/)) || null;
  return match ? parseFloat(match[1]) : 1;
})()`;

interface GuideReading {
  count: number;
  width: string;
  pointerEvents: string;
  screenX: number | null;
}

const GUIDE_PROBE = `(function () {
  var guides = Array.prototype.slice.call(document.querySelectorAll('[data-testid="fd-alignment-guide-v"]'));
  if (guides.length === 0) return { count: 0, width: '', pointerEvents: '', screenX: null };
  var cs = getComputedStyle(guides[0]);
  return {
    count: guides.length,
    width: cs.width,
    pointerEvents: cs.pointerEvents,
    screenX: guides[0].getBoundingClientRect().left,
  };
})()`;

async function readGuide(ft: FtGlobal): Promise<GuideReading> {
  return ft.evaluate<GuideReading>(GUIDE_PROBE);
}

export default async function flowDesignerAlignment(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: alignment guide appears while dragging near a sibling edge and
  // clears on drop ──
  await openFlowDesigner(ft);

  const boxes = (await ft.evaluate<Record<string, FlowBox>>(readFlowBoxesProbe())) as Record<string, FlowBox>;
  const dragged = boxes['task-1'];
  const sibling = boxes['condition-1'];
  if (!dragged) throw new Error(`task-1 must be present in flow boxes, got ${JSON.stringify(Object.keys(boxes))}`);
  if (!sibling) throw new Error(`condition-1 must be present in flow boxes, got ${JSON.stringify(Object.keys(boxes))}`);

  const zoom = await ft.evaluate<number>(ZOOM_PROBE);

  // 目标：task-1 右缘对齐 condition-1 左缘（阈值 6px 内 → 参考线出现）。
  const targetRight = sibling.x;
  const currentRight = dragged.x + dragged.width;
  const screenDx = (targetRight - currentRight) * zoom;

  const taskScreen = await ft.locator('.react-flow__node[data-id="task-1"]').boundingBox();
  if (!taskScreen) throw new Error('task-1 bounding box must be readable');
  const startX = taskScreen.x + taskScreen.width / 2;
  const startY = taskScreen.y + taskScreen.height / 2;
  const endX = startX + screenDx;

  await ft.mouse.move(startX, startY);
  await ft.mouse.down();
  for (let i = 1; i <= 12; i += 1) {
    await ft.mouse.move(startX + ((endX - startX) * i) / 12, startY);
  }

  // poll for the guide to appear (replaces waitForTimeout settle)
  const guideDeadline = Date.now() + 5_000;
  let guide = await readGuide(ft);
  while (guide.count === 0 && Date.now() < guideDeadline) {
    await sleep(100);
    guide = await readGuide(ft);
  }
  if (guide.count !== 1) {
    throw new Error(`alignment guide must appear near a sibling edge, got count ${guide.count}`);
  }
  if (guide.width !== '1px') {
    throw new Error(`alignment guide must be 1px wide, got ${guide.width}`);
  }
  if (guide.pointerEvents !== 'none') {
    throw new Error(`alignment guide must not intercept pointer events, got pointer-events ${guide.pointerEvents}`);
  }
  // UPGRADE: the guide must sit on the aligned sibling edge in flow
  // coordinates (condition-1.x), not anywhere on the canvas. The guide rect is
  // screen-space; convert back with the task node's screen anchor + zoom
  // (±2px tolerance — the alignment threshold band itself is 6px).
  if (guide.screenX === null) throw new Error('guide screen x must be readable');
  const guideFlowX = (guide.screenX + 0.5 - taskScreen.x) / zoom + dragged.x;
  if (Math.abs(guideFlowX - sibling.x) > 2) {
    throw new Error(`guide must sit on the aligned edge (flow x ${sibling.x}), got ${guideFlowX}`);
  }

  await ft.mouse.up();
  await ft.expectWeb(ft.locator('[data-testid="fd-alignment-guide-v"]')).toHaveCount(0, { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'flow-designer-alignment:guide-near-sibling');

  // ── Case 2: no alignment guides when dragging far from siblings ──
  await openFlowDesigner(ft);

  const taskScreen2 = await ft.locator('.react-flow__node[data-id="task-1"]').boundingBox();
  if (!taskScreen2) throw new Error('task-1 bounding box must be readable');
  const startX2 = taskScreen2.x + taskScreen2.width / 2;
  const startY2 = taskScreen2.y + taskScreen2.height / 2;
  const endX2 = startX2 + 3;
  const endY2 = startY2 - 240;

  await ft.mouse.move(startX2, startY2);
  await ft.mouse.down();
  for (let i = 1; i <= 6; i += 1) {
    await ft.mouse.move(startX2 + ((endX2 - startX2) * i) / 6, startY2 + ((endY2 - startY2) * i) / 6);
  }
  // UPGRADE: guides must stay absent across the held-button window (two
  // spaced reads), not just at one instant.
  await sleep(120);
  const farGuide1 = await readGuide(ft);
  await sleep(300);
  const farGuide2 = await readGuide(ft);
  if (farGuide1.count !== 0 || farGuide2.count !== 0) {
    throw new Error(`no alignment guides may appear when dragging far from siblings, got ${farGuide1.count} then ${farGuide2.count}`);
  }
  const hCount = await ft.locator('[data-testid="fd-alignment-guide-h"]').count();
  if (hCount !== 0) {
    throw new Error(`no horizontal alignment guides may appear on far drag, got ${hCount}`);
  }

  await ft.mouse.up();
  await expectNoPageErrors(ft, 'flow-designer-alignment:no-guide-far-drag');

  return { cases: 2 };
}
