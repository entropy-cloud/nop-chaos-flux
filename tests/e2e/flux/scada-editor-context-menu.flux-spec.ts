import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * plan 532 S3：右键上下文菜单 e2e（程序化断言，无截图判据）：
 * - 图元右键：菜单弹出 + duplicate/delete 生效 + 右键选区同步（判别：已选 A 右键 B 删 B）+ undo 回滚；
 * - 层级四操作（Ignition layering 语义）：toTop 后 working copy 序变化；
 * - 空白右键：全选 / 适应画布；Escape 关闭。
 *
 * Migrated from tests/e2e/scada-editor-context-menu.spec.ts (E3 wave 10,
 * engine swap; trusted right-click available via the driver mouse bridge
 * button:'right' — wave 9 capability; expect.poll → explicit retry loops;
 * assertTrackedPageErrors → kernel white-box expectNoPageErrors).
 *
 * TODO(migrate-debt): evaluate fallback — the editor test handle lives on
 * `window.__flux_scada_editor_<cid>` (session working copy / selection /
 * undo-redo stack) and is not expressible with locators; every read goes
 * through ft.evaluate with page-side JSON.stringify.
 *
 * Strength upgrade vs the Playwright oracle: the blank-right-click selectAll
 * case now asserts the selection EQUALS the full top-level id set (old spec
 * only compared selection.length).
 */

const EDITOR_CANVAS_SEL = '[data-slot="scada-editor-canvas"]';
const LAYOUT_CANVAS_SEL = '.nop-scada-editor-layout-canvas';
const MENU_SEL = '[data-testid="scada-editor-context-menu"]';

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
      const mounted = await ft.evaluate(
        `Boolean(window['__flux_scada_editor_${Number(cid)}'])`,
      );
      if (mounted) return Number(cid);
    }
    if (Date.now() > deadline) throw new Error('editor test handle not mounted');
    await sleep(250);
  }
}

interface EditorSnapshot {
  symbols: Array<{ id: string; type: string; x?: number; y?: number; width?: number; height?: number }>;
  selection: string[];
  stack: { undoStackDepth: number; topOperationKind?: string };
}

async function readSnapshot(ft: FtGlobal, cid: number): Promise<EditorSnapshot> {
  return JSON.parse(
    await handleProbe(
      ft,
      cid,
      `return JSON.stringify({
         symbols: h.session.workingConfig.symbols.map((s) => ({ ...s })),
         selection: h.session.selection,
         stack: h.undoRedo.getStackState(),
       });`,
    ),
  );
}

async function fitView(ft: FtGlobal, cid: number): Promise<void> {
  await ft.evaluate(`(() => { window['__flux_scada_editor_${cid}'].toolbox.fit(); })()`);
  await sleep(300);
}

/** 右键图元（世界坐标中心 → viewport 屏幕点，trusted driver right-button）。 */
async function rightClickSymbol(ft: FtGlobal, cid: number, id: string): Promise<void> {
  const point = JSON.parse(
    await handleProbe(
      ft,
      cid,
      `const s = h.session.workingConfig.symbols.find((n) => n.id === '${id}');
       const p = h.engine.getViewportPoint({ x: s.x + (s.width ?? 100) / 2, y: s.y + (s.height ?? 100) / 2 });
       return JSON.stringify(p);`,
    ),
  ) as { x: number; y: number };
  const box = await ft.locator(LAYOUT_CANVAS_SEL).boundingBox();
  if (!box) throw new Error('editor layout canvas must have a bounding box');
  await ft.mouse.click(box.x + point.x, box.y + point.y, { button: 'right' });
}

async function rightClickBlank(ft: FtGlobal): Promise<void> {
  const box = await ft.locator(LAYOUT_CANVAS_SEL).boundingBox();
  if (!box) throw new Error('editor layout canvas must have a bounding box');
  await ft.mouse.click(box.x + 10, box.y + 10, { button: 'right' });
}

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are data-slot menu/canvas handles and the context-menu is real input (data-slot family precedent). Phase 3 terminal adjudication.
 */

export default async function scadaEditorContextMenu(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: symbol right-click pops the menu; duplicate adds; delete removes with undo roll-back (含右键选区同步判别) ──
  const cid = await gotoEditorDemo(ft);
  await fitView(ft, cid);
  const snap0 = await readSnapshot(ft, cid);
  const a = snap0.symbols[0];
  const b = snap0.symbols[1];
  if (!a || !b) throw new Error(`editor demo must mount >= 2 symbols, got ${snap0.symbols.length}`);

  // 判别断言准备：先选中 A（句柄 setSelection 等价），再右键 B。
  await ft.evaluate(`(() => { window['__flux_scada_editor_${cid}'].setSelection(['${a.id}']); })()`);
  await rightClickSymbol(ft, cid, b.id);
  const menu = ft.locator(MENU_SEL);
  await ft.expectWeb(menu).toBeVisible({ timeoutMs: 10_000 });
  // 右键选区同步：命中 B ∉ selection → selection 已同步为 [B]。
  await pollProbe<string[]>(
    ft,
    `(()=>{const h=window['__flux_scada_editor_${cid}'];return JSON.stringify(h.session.selection);})()`,
    (sel) => JSON.stringify(sel) === JSON.stringify([b.id]),
    'right-click hit outside the selection should re-sync selection to [B]',
    10_000,
  );

  // duplicate：symbol +1。
  await ft.getByTestId('scada-editor-context-duplicate').click();
  await pollProbe<number>(
    ft,
    `(()=>{const h=window['__flux_scada_editor_${cid}'];return String(h.session.workingConfig.symbols.length);})()`,
    (n) => n === snap0.symbols.length + 1,
    'duplicate should add one symbol',
    20_000,
  );
  // 删除副本 → delete 生效（判别补强：A 仍存活——右键选区同步下删的是右键目标非先前选区）。
  const afterDup = await readSnapshot(ft, cid);
  const dupId = afterDup.symbols[afterDup.symbols.length - 1].id;
  await rightClickSymbol(ft, cid, dupId);
  await ft.expectWeb(menu).toBeVisible({ timeoutMs: 10_000 });
  await ft.getByTestId('scada-editor-context-delete').click();
  await pollProbe<number>(
    ft,
    `(()=>{const h=window['__flux_scada_editor_${cid}'];return String(h.session.workingConfig.symbols.length);})()`,
    (n) => n === snap0.symbols.length,
    'delete should remove the duplicated symbol',
    20_000,
  );
  const survivors = (await readSnapshot(ft, cid)).symbols.map((s) => s.id);
  if (!survivors.includes(a.id)) throw new Error('symbol A must survive the right-click delete of the duplicate');
  // undo 恢复删除（一次 undo 回一个 diff）。
  await ft.evaluate(`(() => { window['__flux_scada_editor_${cid}'].undoRedo.undo(); })()`);
  const afterUndo = (await readSnapshot(ft, cid)).symbols.length;
  if (afterUndo !== snap0.symbols.length + 1) {
    throw new Error(`undo should restore the deleted duplicate (${afterUndo} vs ${snap0.symbols.length + 1})`);
  }
  await expectNoPageErrors(ft, 'scada-editor-context:duplicate-delete-undo');

  // ── Case 2: layering actions reorder the working copy (Ignition toTop 语义) ──
  const cid2 = await gotoEditorDemo(ft);
  await fitView(ft, cid2);
  const snap2 = await readSnapshot(ft, cid2);
  if (snap2.symbols.length < 2) throw new Error(`editor demo must mount >= 2 symbols, got ${snap2.symbols.length}`);
  const firstId = snap2.symbols[0].id;
  await rightClickSymbol(ft, cid2, firstId);
  await ft.expectWeb(ft.locator(MENU_SEL)).toBeVisible({ timeoutMs: 10_000 });
  await ft.getByTestId('scada-editor-context-totop').click();
  await pollProbe<number>(
    ft,
    `(()=>{const h=window['__flux_scada_editor_${cid2}'];return String(h.session.workingConfig.symbols.map((s)=>s.id).indexOf('${firstId}'));})()`,
    (idx) => idx === snap2.symbols.length - 1,
    'toTop should move the symbol to the end of the working copy',
    20_000,
  );
  await expectNoPageErrors(ft, 'scada-editor-context:totop');

  // ── Case 3: blank right-click selectAll selects all top-level ids; Escape closes ──
  const cid3 = await gotoEditorDemo(ft);
  await fitView(ft, cid3);
  const snap3 = await readSnapshot(ft, cid3);
  await rightClickBlank(ft);
  await ft.expectWeb(ft.locator(MENU_SEL)).toBeVisible({ timeoutMs: 10_000 });
  await ft.getByTestId('scada-editor-context-selectall').click();
  // 升级点：selection 等于全部顶层 id 集合（旧 spec 只比较 selection.length）。
  await pollProbe<string[]>(
    ft,
    `(()=>{const h=window['__flux_scada_editor_${cid3}'];return JSON.stringify([...h.session.selection].sort());})()`,
    (sel) => JSON.stringify(sel) === JSON.stringify([...snap3.symbols.map((s) => s.id)].sort()),
    'selectAll should select exactly the full top-level id set',
    20_000,
  );

  // Escape 关闭：再弹一个菜单，Escape 后消失。
  await rightClickBlank(ft);
  await ft.expectWeb(ft.locator(MENU_SEL)).toBeVisible({ timeoutMs: 10_000 });
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator(MENU_SEL)).toHaveCount(0, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'scada-editor-context:selectall-escape');

  // ── Case 4: blank right-click fitCanvas applies a viewport fit ──
  const cid4 = await gotoEditorDemo(ft);
  // 判别性准备：先程序化 zoom（toolbox.zoomAt ×2）到非 fit 态 → fitCanvas 后 viewport 必须变化。
  await ft.evaluate(`(() => { window['__flux_scada_editor_${cid4}'].toolbox.zoomAt(2); })()`);
  await sleep(200);
  const readVp = (c: number): string =>
    `(()=>{const v=window['__flux_scada_editor_${c}'].engine.getViewport();return JSON.stringify(v);})()`;
  const before = JSON.parse(String(await ft.evaluate(readVp(cid4)))) as { x: number; y: number; scale: number };
  await rightClickBlank(ft);
  await ft.expectWeb(ft.locator(MENU_SEL)).toBeVisible({ timeoutMs: 10_000 });
  await ft.getByTestId('scada-editor-context-fitcanvas').click();
  // 判别断言：zoom 后的 viewport 与 fit 后不同（scale 或 x/y 至少一项变化）。
  await pollProbe(
    ft,
    readVp(cid4),
    (after: { x: number; y: number; scale: number }) =>
      Math.abs(after.scale - before.scale) > 1e-6 ||
      Math.abs(after.x - before.x) > 1e-6 ||
      Math.abs(after.y - before.y) > 1e-6,
    'fitCanvas should change the zoomed viewport',
    20_000,
  );
  const after = JSON.parse(String(await ft.evaluate(readVp(cid4)))) as { x: number; y: number; scale: number };
  if (!Number.isFinite(after.x) || !Number.isFinite(after.y)) {
    throw new Error(`fitCanvas viewport origin should be finite, got ${JSON.stringify(after)}`);
  }
  if (!(after.scale > 0)) throw new Error(`fitCanvas scale ${after.scale} should be > 0`);
  await expectNoPageErrors(ft, 'scada-editor-context:fitcanvas');

  return { cases: 4 };
}
