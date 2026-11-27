import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. Live probe 2026-11-28:
 * editor-btn-devtools has selfCid=11 but its only site is a click handle
 * (real-input channel — handles stay locator-based per the Wave 8
 * gate-vs-handle rule, and there is no arrival toBeVisible gate on it); the
 * scada canvas editor-* family has no other cid anchors; the evaluate sites
 * are state probe faces. Phase 3 terminal adjudication.
 */

/**
 * plan 2026-08-08-0900-1 Phase 4 / P2 #1 + #40 + plan 521 / W7 — scada-editor
 * interaction correctness browser review (programmatic assertions, no
 * screenshots): canvas/palette/inspector non-overlap, connection pointer-drag
 * gesture isolation, W1 programmatic connect, undo/redo round trip, toolbox
 * dialogs + internal clipboard copy/paste round trip, statusBar + controlled
 * mode switch, save/export outputs.
 *
 * Migrated from tests/e2e/scada-editor-interaction-correctness.spec.ts
 * (E3 Wave 12, engine swap; scada-editor-drag-ux Wave-10 precedent).
 * Adaptations:
 * - locator.evaluate / page.evaluate window-handle reads → whole-page
 *   ft.evaluate probes on `window.__flux_scada_editor_<cid>` (handle methods
 *   cannot cross the evaluate boundary — JSON pure-data snapshots only).
 * - waitForTimeout(300) after loadConfig → fixed sleep (handle load is async
 *   leafer layout settle).
 * - page.mouse steps → manual interpolation between move points (driver mouse
 *   has no `steps` option).
 * - clipboard semantics note (wave-12 review): this spec's "clipboard" case is
 *   the editor's INTERNAL toolbox copy/paste (test-handle toolbox.copy/paste),
 *   not navigator.clipboard — the new clipboard permission bridge is not
 *   exercised here (faithful port).
 * - each case bounces through '/#/' so the demo session remounts fresh (old
 *   spec had fresh Playwright pages).
 *
 * TODO(migrate-debt): evaluate fallback — the editor test handle lives on
 * `window.__flux_scada_editor_<cid>` and is not expressible with locators;
 * every handle read goes through ft.evaluate.
 *
 * Strength upgrades (above the old spec):
 * - undo/redo case additionally asserts redoStackDepth / canRedo transitions
 *   (undo → canRedo true + depth 1; redo → depth 0 with canUndo restored).
 * - every case ends with kernel-tracked expectNoPageErrors.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const EDITOR_CANVAS_SEL = '[data-slot="scada-editor-canvas"]';

interface EditorStackState {
  canUndo: boolean;
  canRedo: boolean;
  undoStackDepth: number;
  redoStackDepth: number;
  topOperationKind?: string;
}

interface ConnectionView {
  junctionId: string;
  connection: { id: string; target?: string };
  dangling: boolean;
}

async function getEditorCid(ft: FtGlobal): Promise<string> {
  const canvas = ft.locator(EDITOR_CANVAS_SEL);
  await ft.expectWeb(canvas).toBeVisible({ timeoutMs: 60_000 });
  await ft.expectWeb(canvas).toHaveAttribute('data-status', 'ready', { timeoutMs: 60_000 });
  const cid = await canvas.attr('data-cid');
  if (!cid) throw new Error('scada-correctness: canvas has no data-cid');
  return cid;
}

async function gotoEditorDemo(ft: FtGlobal): Promise<string> {
  await ft.setViewportSize(1280, 800);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/scada-editor-demo');
  const canvas = ft.locator(EDITOR_CANVAS_SEL);
  await ft.expectWeb(canvas).toBeVisible({ timeoutMs: 60_000 });
  await ft.expectWeb(canvas).toHaveAttribute('data-status', 'ready', { timeoutMs: 60_000 });
  // The editor test handle mounts asynchronously after the canvas reports
  // ready — poll until `__flux_scada_editor_<cid>` exists (scada-editor-drag-ux
  // precedent).
  const deadline = Date.now() + 10_000;
  for (;;) {
    const cid = await canvas.attr('data-cid');
    if (cid) {
      const mounted = await ft.evaluate(`Boolean(window['__flux_scada_editor_${Number(cid)}'])`);
      if (mounted) return String(Number(cid));
    }
    if (Date.now() > deadline) throw new Error('scada-correctness: editor test handle not mounted');
    await sleep(250);
  }
}

/** Handle bodies must return JSON strings (pure data) — see scada-editor-drag-ux precedent. */
async function handleJson<T>(ft: FtGlobal, cid: string, body: string): Promise<T> {
  const raw = await ft.evaluate(
    `(() => { const h = window['__flux_scada_editor_${cid}']; return (function () { ${body} })(); })()`,
  );
  return JSON.parse(String(raw)) as T;
}

async function handleRaw(ft: FtGlobal, cid: string, body: string): Promise<unknown> {
  return ft.evaluate(`(() => { const h = window['__flux_scada_editor_${cid}']; return (function () { ${body} })(); })()`);
}

async function loadConfig(ft: FtGlobal, cid: string, config: unknown): Promise<void> {
  await handleRaw(ft, cid, `h.load(${JSON.stringify(config)}); return true;`);
  await sleep(300);
}

/**
 * The editor session working copy is persisted at module level and SURVIVES
 * the '/#/' hash-nav remount (page-designer store precedent) — an earlier
 * case's handle.load() would poison later cases. Ensure the demo baseline: if
 * the junction symbol is missing after the mount settle, reload the demo
 * initial config through the handle (the schema `config` prop equivalent).
 */
const DEMO_INITIAL_CONFIG = {
  version: 1,
  variables: [
    { id: 'tank_level', source: 'static', value: 60 },
    { id: 'pump_running', source: 'static', value: true },
  ],
  symbols: [
    { id: 'demo-junction', type: 'scada-pipe-junction', x: 150, y: 170, width: 130, height: 52, custom: { connections: [] } },
    { id: 'demo-pump', type: 'scada-device-pump', x: 540, y: 140, width: 120, height: 120 },
    { id: 'demo-rect', type: 'scada-rect', x: 200, y: 330, width: 160, height: 100, fill: '#1565c0' },
    {
      id: 'demo-live-text',
      type: 'scada-text',
      x: 220,
      y: 368,
      text: '60',
      textSize: 18,
      textColor: '#ffffff',
      bindings: { text: { point: 'tank_level', format: '%d' } },
    },
    { id: 'demo-ellipse', type: 'scada-ellipse', x: 620, y: 330, width: 80, height: 80, fill: '#e74c3c' },
  ],
};

async function ensureDemoScene(ft: FtGlobal, cid: string): Promise<void> {
  const hasJunction = () =>
    ft.evaluate<boolean>(
      `(() => { const h = window['__flux_scada_editor_${cid}']; return Boolean(h && h.session.workingConfig.symbols.some(function (s) { return s.id === 'demo-junction'; })); })()`,
    );
  const deadline = Date.now() + 3_000;
  while (!(await hasJunction())) {
    if (Date.now() > deadline) {
      await handleRaw(ft, cid, `h.load(${JSON.stringify(DEMO_INITIAL_CONFIG)}); return true;`);
      break;
    }
    await sleep(250);
  }
  await pollHandle(ft, cid, 'return h.session.workingConfig.symbols.some(function (s) { return s.id === "demo-junction"; });', 15_000);
}

/** Retry a handle expression (returns truthy/falsy) until it evaluates true. */
async function pollHandle(ft: FtGlobal, cid: string, expression: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await ft.evaluate<boolean>(
      `(() => { const h = window['__flux_scada_editor_${cid}']; return h ? Boolean((function () { ${expression} })()) : false; })()`,
    );
    if (value) return;
    if (Date.now() > deadline) {
      throw new Error(`scada-correctness: handle condition never true within ${timeoutMs}ms: ${expression}`);
    }
    await sleep(250);
  }
}

async function connectJunctionToPump(ft: FtGlobal, cid: string): Promise<void> {
  await ensureDemoScene(ft, cid);
  await handleRaw(
    ft,
    cid,
    `h.connection.connect({ junctionId: 'demo-junction', connectionId: 'demo-junction-conn-0', targetNodeId: 'demo-pump', targetAnchor: { x: 0.5, y: 0.5 } }); return true;`,
  );
}

export default async function scadaEditorInteractionCorrectness(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Case 1 (#40): leafer canvas does not overlap sibling palette/inspector panels ──
  {
    await gotoEditorDemo(ft);
    await ft.expectWeb(ft.locator(EDITOR_CANVAS_SEL)).toHaveAttribute('data-status', 'ready', { timeoutMs: 60_000 });
    const paletteBox = await ft.locator('[data-slot="scada-editor-palette"]').boundingBox();
    const inspectorBox = await ft.locator('[data-slot="scada-editor-inspector"]').boundingBox();
    if (!paletteBox) throw new Error('scada-correctness #40: palette has no bounding box');
    if (!inspectorBox) throw new Error('scada-correctness #40: inspector has no bounding box');
    const canvasAreaBox = await ft.locator(EDITOR_CANVAS_SEL).boundingBox();
    if (!canvasAreaBox) throw new Error('scada-correctness #40: canvas area has no bounding box');
    const hOverlap = (a: { x: number; width: number }, b: { x: number; width: number }) =>
      a.x < b.x + b.width && a.x + a.width > b.x;
    if (hOverlap(canvasAreaBox, paletteBox)) {
      throw new Error('scada-correctness #40: canvas area horizontally overlaps the palette panel');
    }
    if (hOverlap(canvasAreaBox, inspectorBox)) {
      throw new Error('scada-correctness #40: canvas area horizontally overlaps the inspector panel');
    }
    await expectNoPageErrors(ft, 'scada-correctness:overlap');
  }

  // ── Case 2 (#1): connection pointer-down drag does not pan the viewport ──
  {
    const cid = await gotoEditorDemo(ft);
    await loadConfig(ft, cid, {
      version: 1,
      variables: [],
      symbols: [
        { id: 'j1', type: 'scada-pipe-junction', x: 200, y: 200, width: 80, height: 40, custom: { connections: [] } },
        { id: 'dev', type: 'scada-rect', x: 500, y: 200, width: 100, height: 100 },
      ],
    });
    const vpBefore = await handleJson<{ x: number; y: number; scale: number }>(ft, cid, 'return JSON.stringify(h.engine.getViewport());');
    const canvas = ft.locator('[data-slot="scada-editor-canvas-canvas"]');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('scada-correctness #1: inner canvas has no bounding box');
    // junction centre world coords (240, 220) → viewport coords (default {0,0,1}).
    const startX = box.x + 240;
    const startY = box.y + 220;
    await ft.mouse.move(startX, startY);
    await ft.mouse.down();
    // drag to a far empty area (no symbol snap) — manual step interpolation.
    const endX = box.x + 50;
    const endY = box.y + 50;
    for (let step = 1; step <= 5; step += 1) {
      await ft.mouse.move(startX + (endX - startX) * (step / 5), startY + (endY - startY) * (step / 5));
      await sleep(40);
    }
    await ft.mouse.up();
    const vpAfter = await handleJson<{ x: number; y: number; scale: number }>(ft, cid, 'return JSON.stringify(h.engine.getViewport());');
    if (JSON.stringify(vpAfter) !== JSON.stringify(vpBefore)) {
      throw new Error(`scada-correctness #1: viewport panned during connection drag (before=${JSON.stringify(vpBefore)}, after=${JSON.stringify(vpAfter)})`);
    }
    await expectNoPageErrors(ft, 'scada-correctness:pointer-drag');
  }

  // ── Case 3 (W1): demo scene has junction + device; programmatic connect writes custom.connections ──
  {
    const cid = await gotoEditorDemo(ft);
    // The session working copy hydrates from the demo config prop after the
    // canvas reports ready — wait for the junction symbol to land.
    await ensureDemoScene(ft, cid);
    const scene = await handleJson<Array<{ id: string; type: string }>>(
      ft,
      cid,
      'return JSON.stringify(h.session.workingConfig.symbols.map(function (s) { return { id: s.id, type: s.type }; }));',
    );
    if (!scene.some((s) => s.id === 'demo-junction' && s.type === 'scada-pipe-junction')) {
      throw new Error('scada-correctness W1: demo-junction missing from initial scene');
    }
    if (!scene.some((s) => s.id === 'demo-pump')) {
      throw new Error('scada-correctness W1: demo-pump missing from initial scene');
    }
    await connectJunctionToPump(ft, cid);
    const connections = await handleJson<ConnectionView[]>(ft, cid, 'return JSON.stringify(h.connection.listConnections());');
    if (connections.length !== 1) throw new Error(`scada-correctness W1: expected 1 connection, got ${connections.length}`);
    if (connections[0].junctionId !== 'demo-junction') throw new Error(`scada-correctness W1: junctionId ${connections[0].junctionId}`);
    if (connections[0].connection.target !== 'demo-pump') throw new Error(`scada-correctness W1: target ${connections[0].connection.target}`);
    if (connections[0].dangling) throw new Error('scada-correctness W1: connection reported dangling');
    await expectNoPageErrors(ft, 'scada-correctness:w1-connect');
  }

  // ── Case 4 (W7): connection write enters undo stack; undo/redo round-trip restores ──
  {
    const cid = await gotoEditorDemo(ft);
    await connectJunctionToPump(ft, cid);
    const stackAfterConnect = await handleJson<EditorStackState>(ft, cid, 'return JSON.stringify(h.undoRedo.getStackState());');
    if (!stackAfterConnect.canUndo) throw new Error('scada-correctness W7: canUndo false after connect');
    if (stackAfterConnect.undoStackDepth !== 1) throw new Error(`scada-correctness W7: undoStackDepth ${stackAfterConnect.undoStackDepth}`);
    if (stackAfterConnect.topOperationKind !== 'connection-update') {
      throw new Error(`scada-correctness W7: topOperationKind ${stackAfterConnect.topOperationKind}`);
    }

    await handleRaw(ft, cid, 'h.undoRedo.undo(); return true;');
    const afterUndo = await handleJson<unknown[]>(ft, cid, 'return JSON.stringify(h.connection.listConnections());');
    if (afterUndo.length !== 0) throw new Error(`scada-correctness W7: undo left ${afterUndo.length} connections`);
    // UPGRADE: the undo must also arm redo (depth 1).
    const stackAfterUndo = await handleJson<EditorStackState>(ft, cid, 'return JSON.stringify(h.undoRedo.getStackState());');
    if (!stackAfterUndo.canRedo) throw new Error('scada-correctness W7: canRedo false after undo');
    if (stackAfterUndo.redoStackDepth !== 1) throw new Error(`scada-correctness W7: redoStackDepth after undo ${stackAfterUndo.redoStackDepth}`);

    await handleRaw(ft, cid, 'h.undoRedo.redo(); return true;');
    const afterRedo = await handleJson<ConnectionView[]>(ft, cid, 'return JSON.stringify(h.connection.listConnections());');
    if (afterRedo.length !== 1) throw new Error(`scada-correctness W7: redo left ${afterRedo.length} connections`);
    if (afterRedo[0].connection.id !== 'demo-junction-conn-0') throw new Error(`scada-correctness W7: redone id ${afterRedo[0].connection.id}`);
    if (afterRedo[0].connection.target !== 'demo-pump') throw new Error(`scada-correctness W7: redone target ${afterRedo[0].connection.target}`);
    // UPGRADE: redo must consume the redo entry and keep undo armed.
    const stackAfterRedo = await handleJson<EditorStackState>(ft, cid, 'return JSON.stringify(h.undoRedo.getStackState());');
    if (!stackAfterRedo.canUndo) throw new Error('scada-correctness W7: canUndo false after redo');
    if (stackAfterRedo.redoStackDepth !== 0) throw new Error(`scada-correctness W7: redoStackDepth after redo ${stackAfterRedo.redoStackDepth}`);
    await expectNoPageErrors(ft, 'scada-correctness:undo-redo');
  }

  // ── Case 5: toolbox dialogs reachable + internal clipboard copy/paste round-trip ──
  {
    await gotoEditorDemo(ft);
    await ft.getByTestId('toolbox-btn-connections').click();
    await ft.expectWeb(ft.locator('[data-slot="scada-editor-toolbox-connections"]')).toBeVisible({ timeoutMs: 15_000 });
    await ft.getByTestId('toolbox-connections-close').click();

    await ft.getByTestId('toolbox-btn-history').click();
    await ft.expectWeb(ft.locator('[data-slot="scada-editor-toolbox-history"]')).toBeVisible({ timeoutMs: 15_000 });
    await ft.getByTestId('toolbox-history-close').click();

    await ft.getByTestId('toolbox-btn-layers').click();
    await ft.expectWeb(ft.locator('[data-slot="scada-editor-toolbox-layers"]')).toBeVisible({ timeoutMs: 15_000 });
    await ft.getByTestId('toolbox-layers-close').click();

    const cid = await getEditorCid(ft);
    await ensureDemoScene(ft, cid);
    const copied = await handleJson<number>(ft, cid, `h.setSelection(['demo-ellipse']); return h.toolbox.copy();`);
    if (copied !== 1) throw new Error(`scada-correctness toolbox: copy returned ${copied}`);
    const pasted = await handleJson<string[]>(ft, cid, 'return JSON.stringify(h.toolbox.paste());');
    if (pasted.length !== 1) throw new Error(`scada-correctness toolbox: paste returned ${pasted.length} ids`);
    if (pasted[0] === 'demo-ellipse') throw new Error('scada-correctness toolbox: pasted id equals source id (no new node)');
    await expectNoPageErrors(ft, 'scada-correctness:toolbox');
  }

  // ── Case 6: statusBar + controlled Edit/Preview switch ──
  {
    await gotoEditorDemo(ft);
    const statusBar = ft.locator('[data-slot="scada-editor-status-bar"]');
    await ft.expectWeb(statusBar).toBeVisible({ timeoutMs: 15_000 });
    await ft.expectWeb(statusBar.locator('[data-testid="editor-status-mode"]')).toContainText('edit');

    await ft.getByTestId('editor-mode-preview').click();
    await ft.expectWeb(ft.locator(EDITOR_CANVAS_SEL)).toHaveAttribute('data-mode', 'preview', { timeoutMs: 15_000 });
    await ft.expectWeb(statusBar.locator('[data-testid="editor-status-mode"]')).toContainText('preview');
    await ft.getByTestId('editor-mode-edit').click();
    await ft.expectWeb(ft.locator(EDITOR_CANVAS_SEL)).toHaveAttribute('data-mode', 'edit', { timeoutMs: 15_000 });
    await expectNoPageErrors(ft, 'scada-correctness:status-mode');
  }

  // ── Case 7: Save dispatches onSave; export surfaces JSON into collapsible output ──
  {
    await gotoEditorDemo(ft);
    await ft.getByTestId('editor-btn-devtools').click();
    await ft.getByTestId('editor-btn-export').click();
    await ft.expectWeb(ft.getByTestId('editor-output-export')).toContainText('demo-junction', { timeoutMs: 15_000 });

    await ft.getByTestId('editor-btn-save').click();
    await ft.expectWeb(ft.getByTestId('editor-output-save')).toContainText('demo-pump', { timeoutMs: 15_000 });
    await expectNoPageErrors(ft, 'scada-correctness:save-export');
  }

  await expectNoPageErrors(ft, 'scada-editor-interaction-correctness');
  return { cases: 7 };
}
