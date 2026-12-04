import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * plan 531 S2：SCADA 拖拽便捷性与 palette e2e（程序化断言，无截图判据）：
 * - palette 检索过滤 / 分组折叠交互；
 * - drop 落点吸附 + 自动选中（真实 HTML5 拖拽链路）；
 * - 方向键 nudge 批量单 undo entry（判别性：旧逐节点实现增量 = N 必挂）；
 * - 拖拽结束吸附不变量（网格或对齐候选）。
 *
 * Migrated from tests/e2e/scada-editor-drag-ux.spec.ts (E3 wave 10, engine swap;
 * page.dragAndDrop → in-page synthetic DragEvent sequence sharing one
 * DataTransfer, mirroring dragAndDrop semantics — page-designer-mvp precedent;
 * locator.focus → in-page .focus() evaluate; CDP drag with buttons=1 pressed
 * state via driver mouse move/down/move/up with manual step interpolation;
 * expect.poll → explicit retry loops; assertTrackedPageErrors → kernel
 * white-box expectNoPageErrors).
 *
 * TODO(migrate-debt): evaluate fallback — the editor test handle lives on
 * `window.__flux_scada_editor_<cid>` (session working copy / selection /
 * undo-redo stack) and is not expressible with locators; every read goes
 * through ft.evaluate with page-side JSON.stringify.
 * TODO(migrate-debt): driver has no HTML5 drag-and-drop primitive (synthetic
 * DragEvent sequence) and no locator.focus (evaluate .focus()).
 *
 * Strength upgrade vs the Playwright oracle: the arrow-key nudge case now also
 * asserts the opposite-direction round trip (ArrowLeft after ArrowRight
 * restores the EXACT original positions without undo) — the old spec only
 * verified ArrowRight + one undo entry.
 */

const EDITOR_CANVAS_SEL = '[data-slot="scada-editor-canvas"]';
const LAYOUT_CANVAS_SEL = '.nop-scada-editor-layout-canvas';

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/** expect.poll replacement: retry an ft.evaluate probe until pred holds. */
async function pollProbe<T>(
  ft: FtGlobal,
  js: string,
  pred: (value: T) => boolean,
  marker: string,
  timeoutMs: number,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: unknown = 'PENDING';
  for (;;) {
    last = await ft.evaluate(js);
    let parsed: unknown = last;
    if (typeof last === 'string') {
      try {
        parsed = JSON.parse(last);
      } catch {
        /* non-JSON probe result */
      }
    }
    let ok = false;
    try {
      ok = pred(parsed as T);
    } catch {
      /* pred internal error counts as not-yet */
    }
    if (ok) return parsed as T;
    if (Date.now() > deadline) {
      throw new Error(`${marker}: timeout, last=${JSON.stringify(last)}`);
    }
    await sleep(250);
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 }).catch(() => undefined);
  }
}

async function handleProbe(ft: FtGlobal, cid: number, body: string): Promise<string> {
  return String(
    await ft.evaluate(
      `(() => { const h = window['__flux_scada_editor_${cid}']; return (function(){ ${body} })(); })()`,
    ),
  );
}

async function gotoEditorDemo(ft: FtGlobal): Promise<number> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator(EDITOR_CANVAS_SEL)).not.toBeVisible();
  await ft.goto('/#/scada-editor-demo');
  const canvas = ft.locator(EDITOR_CANVAS_SEL);
  await ft.expectWeb(canvas).toBeVisible({ timeoutMs: 60_000 });
  await ft.expectWeb(canvas).toHaveAttribute('data-status', 'ready', { timeoutMs: 60_000 });
  const deadline = Date.now() + 10_000;
  for (;;) {
    const cid = await canvas.attr('data-cid');
    if (cid) {
      const mounted = await ft.evaluate(`Boolean(window['__flux_scada_editor_${Number(cid)}'])`);
      if (mounted) return Number(cid);
    }
    if (Date.now() > deadline) throw new Error('editor test handle not mounted');
    await sleep(250);
  }
}

interface EditorSnapshot {
  symbols: Array<{ id: string; type: string; x?: number; y?: number; width?: number; height?: number }>;
  selection: string[];
  stack: {
    canUndo: boolean;
    canRedo: boolean;
    undoStackDepth: number;
    redoStackDepth: number;
    topOperationKind?: string;
  };
}

/** 句柄方法不可跨 evaluate 边界（结构化克隆丢函数）——只回传纯数据快照，操作在 evaluate 内执行。 */
async function readSnapshot(ft: FtGlobal, cid: number): Promise<EditorSnapshot> {
  return JSON.parse(
    await handleProbe(
      ft,
      cid,
      `return JSON.stringify({
         symbols: h.session.workingConfig.symbols,
         selection: h.session.selection,
         stack: h.undoRedo.getStackState(),
       });`,
    ),
  );
}

/**
 * Palette → drop-target HTML5 drag. The palette is a drag source (draggable +
 * dataTransfer), which CDP mouse input cannot drive — dispatch the synthetic
 * DragEvent sequence (dragstart on the item, dragenter/over/drop on the
 * target) sharing one DataTransfer, mirroring page.dragAndDrop semantics.
 */
async function dragPaletteToCanvas(ft: FtGlobal, targetX: number, targetY: number): Promise<void> {
  const dropped = Boolean(
    await ft.evaluate(
      `(function () {
        var item = document.querySelector('[data-palette-item="scada-rect"]');
        var target = document.querySelector('${LAYOUT_CANVAS_SEL}');
        if (!item || !target) return false;
        var rect = target.getBoundingClientRect();
        var toX = rect.left + ${targetX};
        var toY = rect.top + ${targetY};
        var dt = new DataTransfer();
        var itemRect = item.getBoundingClientRect();
        function drag(type, el, x, y) {
          el.dispatchEvent(new DragEvent(type, {
            bubbles: true, cancelable: true, composed: true,
            clientX: x, clientY: y, button: 0, buttons: 1, dataTransfer: dt
          }));
        }
        drag('dragstart', item, itemRect.left + itemRect.width / 2, itemRect.top + itemRect.height / 2);
        drag('dragenter', target, toX, toY);
        drag('dragover', target, toX, toY);
        drag('drop', target, toX, toY);
        drag('dragend', item, toX, toY);
        return true;
      })()`,
    ),
  );
  if (!dropped) throw new Error('palette drag: scada-rect item or layout canvas not mounted');
  await sleep(300);
}

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. the scada-editor-palette-empty root is a conditional empty-state mount (live probe 2026-11-27: timedOut pre-interaction — not resolvable at gate time without weakening); drag is real input; canvas is a data-slot kernel-handle face. Phase 3 terminal adjudication.
 */

export default async function scadaEditorDragUx(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: palette search filters, empties, clears and group collapse toggles ──
  await gotoEditorDemo(ft);
  const filter = ft.getByTestId('scada-editor-palette-filter');
  const items = ft.locator('.nop-scada-editor-palette-item');
  await ft.expectWeb(items.first()).toBeVisible({ timeoutMs: 20_000 });
  const allCount = await items.count();
  if (!(allCount > 0)) throw new Error(`palette must list items, got ${allCount}`);

  // 检索过滤（子串语义）：『矩形』命中『矩形』与『圆角矩形』两项。
  await filter.fill('矩形');
  await ft.expectWeb(items).toHaveCount(2, { timeoutMs: 10_000 });
  // 空态。
  await filter.fill('不存在图元zzz');
  await ft.expectWeb(ft.getByTestId('scada-editor-palette-empty')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(items).toHaveCount(0, { timeoutMs: 10_000 });
  // 清除。
  await ft.getByTestId('scada-editor-palette-filter-clear').click();
  await ft.expectWeb(filter).toHaveValue('', { timeoutMs: 10_000 });
  await ft.expectWeb(items).toHaveCount(allCount, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('scada-editor-palette-empty')).toHaveCount(0, { timeoutMs: 10_000 });

  // 分组折叠：折叠 shape 组 → 组内条目隐藏，aria-expanded false；再展开还原。
  const shapeGroup = ft.getByTestId('scada-editor-palette-group-shape');
  await ft.expectWeb(shapeGroup).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(shapeGroup).toHaveAttribute('aria-expanded', 'true', { timeoutMs: 10_000 });
  const rectItem = ft.locator('[data-palette-item="scada-rect"]');
  await ft.expectWeb(rectItem).toBeVisible({ timeoutMs: 10_000 });
  await shapeGroup.click();
  await ft.expectWeb(shapeGroup).toHaveAttribute('aria-expanded', 'false', { timeoutMs: 10_000 });
  await ft.expectWeb(rectItem).toHaveCount(0, { timeoutMs: 10_000 });
  await shapeGroup.click();
  await ft.expectWeb(rectItem).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'scada-editor-drag:palette');

  // ── Case 2: palette drop lands snapped and auto-selects the new symbol ──
  const cid = await gotoEditorDemo(ft);
  const before = await readSnapshot(ft, cid);
  const symbolCountBefore = before.symbols.length;

  // 拖入 scada-rect 到画布空白处（右侧远端，避开既有图元的对齐邻域 → 网格兜底可判定）。
  const box = await ft.locator(LAYOUT_CANVAS_SEL).boundingBox();
  if (!box) throw new Error('editor layout canvas must have a bounding box');
  const target = { x: Math.floor(box.width * 0.72), y: Math.floor(box.height * 0.78) };
  await dragPaletteToCanvas(ft, target.x, target.y);

  await pollProbe<number>(
    ft,
    `(()=>{const h=window['__flux_scada_editor_${cid}'];return String(h.session.workingConfig.symbols.length);})()`,
    (n) => n === symbolCountBefore + 1,
    'palette drop should add exactly one symbol',
    20_000,
  );
  const after = await readSnapshot(ft, cid);
  const added = after.symbols[symbolCountBefore];
  if (added.type !== 'scada-rect') throw new Error(`dropped symbol type should be scada-rect, got ${added.type}`);
  if (!Number.isFinite(added.x) || !Number.isFinite(added.y)) {
    throw new Error(`dropped symbol position should be finite, got ${JSON.stringify(added)}`);
  }
  // 网格兜底不变量：无对齐邻域时落点在网格上（世界坐标 10 的倍数）。
  if (added.x! % 10 !== 0 || added.y! % 10 !== 0) {
    throw new Error(`dropped position (${added.x}, ${added.y}) must sit on the 10px grid`);
  }
  // drop 后自动选中（resolved id）。
  if (!after.selection.includes(added.id)) {
    throw new Error(`drop should auto-select the new symbol ${added.id}; selection=${JSON.stringify(after.selection)}`);
  }
  await expectNoPageErrors(ft, 'scada-editor-drag:drop');

  // ── Case 3: arrow-key nudge over a multi-selection produces ONE undo entry (判别性) ──
  const cid3 = await gotoEditorDemo(ft);
  const handleBefore = await readSnapshot(ft, cid3);
  const movedPair = handleBefore.symbols.slice(0, 2);
  if (movedPair.length !== 2) throw new Error('editor demo must mount >= 2 symbols for the nudge case');
  const ids = movedPair.map((s) => s.id);
  const positionsBefore = movedPair.map((s) => ({ x: s.x, y: s.y }));

  await ft.evaluate(`(() => { window['__flux_scada_editor_${cid3}'].setSelection(${JSON.stringify(ids)}); })()`);

  // 键盘层挂在 canvas 区（tabIndex=0 role=application）。locator.focus 无驱动等价 → 页内 .focus()。
  await ft.evaluate(
    `(function(){ var el = document.querySelector('${LAYOUT_CANVAS_SEL}'); if (el && typeof el.focus === 'function') el.focus(); return true; })()`,
  );
  const depthBefore = (await readSnapshot(ft, cid3)).stack.undoStackDepth;
  await ft.keyboard.press('ArrowRight');

  const afterNudge = await readSnapshot(ft, cid3);
  const stack = afterNudge.stack;
  if (stack.undoStackDepth - depthBefore !== 1) {
    throw new Error(`multi-select nudge must produce ONE undo entry (delta ${stack.undoStackDepth - depthBefore})`);
  }
  if (stack.topOperationKind !== 'update-symbol') {
    throw new Error(`nudge top operation kind should be update-symbol, got ${stack.topOperationKind}`);
  }
  const movedNow = afterNudge.symbols.slice(0, 2);
  if (movedNow[0].x !== positionsBefore[0].x! + 1 || movedNow[1].x !== positionsBefore[1].x! + 1) {
    throw new Error(
      `ArrowRight must move both symbols by +1, got ${JSON.stringify(movedNow.map((s) => s.x))} vs ${JSON.stringify(positionsBefore.map((p) => p.x))}`,
    );
  }
  // 升级点：反向 round trip——ArrowLeft 不经 undo 恢复精确原位（旧 spec 只验证 ArrowRight + undo）。
  await ft.keyboard.press('ArrowLeft');
  const afterRoundTrip = await readSnapshot(ft, cid3);
  const restoredPair = afterRoundTrip.symbols.slice(0, 2).map((s) => s.x);
  if (JSON.stringify(restoredPair) !== JSON.stringify(positionsBefore.map((p) => p.x))) {
    throw new Error(
      `ArrowLeft round trip must restore exact original positions, got ${JSON.stringify(restoredPair)} vs ${JSON.stringify(positionsBefore.map((p) => p.x))}`,
    );
  }

  // 一次 undo 回一个批量 diff（旧 oracle 语义）：撤销 ArrowLeft → 精确回到 +1 态。
  await ft.evaluate(`(() => { window['__flux_scada_editor_${cid3}'].undoRedo.undo(); })()`);
  const restored = await readSnapshot(ft, cid3);
  const restoredX = restored.symbols.slice(0, 2).map((s) => s.x);
  if (JSON.stringify(restoredX) !== JSON.stringify(positionsBefore.map((p) => p.x! + 1))) {
    throw new Error(
      `one undo must fully revert the last batch nudge, got ${JSON.stringify(restoredX)} vs ${JSON.stringify(positionsBefore.map((p) => p.x! + 1))}`,
    );
  }
  await ft.evaluate(`(() => { window['__flux_scada_editor_${cid3}'].undoRedo.undo(); })()`);
  const restoredOriginal = await readSnapshot(ft, cid3);
  if (
    JSON.stringify(restoredOriginal.symbols.slice(0, 2).map((s) => s.x)) !==
    JSON.stringify(positionsBefore.map((p) => p.x))
  ) {
    throw new Error('second undo must restore the exact original positions (batch single-diff semantics)');
  }
  await expectNoPageErrors(ft, 'scada-editor-drag:nudge');

  // ── Case 4: drag move ends snapped to grid or an alignment candidate ──
  const cid4 = await gotoEditorDemo(ft);
  const handle4 = await readSnapshot(ft, cid4);
  // 拖拽目标取首个非 pipe-junction 图元（junction 命中面是连线端点层，拖动语义不同）。
  const mover = handle4.symbols.find((s) => s.type !== 'scada-pipe-junction');
  if (!mover || mover.x === undefined || mover.y === undefined) {
    throw new Error('editor demo must mount a movable non-junction symbol with x/y');
  }

  const canvasArea = ft.locator(LAYOUT_CANVAS_SEL);
  const box4 = await canvasArea.boundingBox();
  if (!box4) throw new Error('editor layout canvas must have a bounding box');
  // 先 fitView（demo 世界坐标可能超出窄画布视口——视口外图元点击落空），再 click 选中
  // （leafer Editor 对未选中目标的首次按下是选择语义），最后按下拖动。
  await ft.evaluate(`(() => { window['__flux_scada_editor_${cid4}'].toolbox.fit(); })()`);
  await sleep(300);
  const startAfterFit = JSON.parse(
    await handleProbe(
      ft,
      cid4,
      `const s = h.session.workingConfig.symbols.find((n) => n.id === '${mover.id}');
       const p = h.engine.getViewportPoint({ x: s.x + (s.width ?? 100) / 2, y: s.y + (s.height ?? 100) / 2 });
       return JSON.stringify(p);`,
    ),
  ) as { x: number; y: number };
  if (!(startAfterFit.x > 0 && startAfterFit.x < box4.width)) {
    throw new Error(`fitted drag start x ${startAfterFit.x} should fall inside the canvas width ${box4.width}`);
  }
  if (!(startAfterFit.y > 0 && startAfterFit.y < box4.height)) {
    throw new Error(`fitted drag start y ${startAfterFit.y} should fall inside the canvas height ${box4.height}`);
  }
  const startX = box4.x + startAfterFit.x;
  const startY = box4.y + startAfterFit.y;
  // CDP drag carries buttons=1 while pressed（react-flow/canvas 拖拽依赖）。
  await ft.mouse.click(startX, startY);
  await ft.mouse.move(startX, startY);
  await ft.mouse.down();
  for (let i = 1; i <= 4; i++) {
    await ft.mouse.move(startX + (13 * i) / 4, startY + (7 * i) / 4);
  }
  await ft.mouse.up();

  // 拖拽落定：位置已离开原点（事务提交）。
  await pollProbe(
    ft,
    `(()=>{const h=window['__flux_scada_editor_${cid4}'];const s=h.session.workingConfig.symbols.find((n)=>n.id==='${mover.id}');return JSON.stringify({x:s.x,y:s.y});})()`,
    (pos: { x: number; y: number }) => pos.x !== mover.x || pos.y !== mover.y,
    'drag move should commit a position change',
    20_000,
  );

  const snap4 = await readSnapshot(ft, cid4);
  const final = snap4.symbols.find((n) => n.id === mover.id)!;
  if (final.x === mover.x) throw new Error('dragged symbol x must leave the original position');
  const siblings = snap4.symbols.filter((n) => n.id !== mover.id);
  const w = final.width ?? 100;
  const h = final.height ?? 100;
  const onGrid = final.x! % 10 === 0 && final.y! % 10 === 0;
  const aligned = siblings.some((s) => {
    const sw = s.width ?? 100;
    const sh = s.height ?? 100;
    const xAxes = [s.x!, s.x! + sw / 2, s.x! + sw];
    const yAxes = [s.y!, s.y! + sh / 2, s.y! + sh];
    const myX = [final.x!, final.x! + w / 2, final.x! + w];
    const myY = [final.y!, final.y! + h / 2, final.y! + h];
    return (
      xAxes.some((axis) => myX.some((m) => Math.abs(axis - m) <= 8)) ||
      yAxes.some((axis) => myY.some((m) => Math.abs(axis - m) <= 8))
    );
  });
  if (!(onGrid || aligned)) {
    throw new Error(`drag end (${final.x}, ${final.y}) must snap to the grid or an alignment candidate`);
  }
  // 一拖拽 = 一 diff。
  if (snap4.stack.topOperationKind !== 'transform-move') {
    throw new Error(`drag top operation kind should be transform-move, got ${snap4.stack.topOperationKind}`);
  }
  await expectNoPageErrors(ft, 'scada-editor-drag:drag-move');

  return { cases: 4 };
}
