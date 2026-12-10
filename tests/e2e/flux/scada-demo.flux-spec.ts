import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * I13.1 scada-demo smoke：程序化断言（测试句柄 window.__flux_scada_<cid> 读场景树/点表），
 * 无截图断言、不引 node-canvas。I15.1 断言矩阵补强（场景树属性面/双轨刷新渲染一致性/
 * dblclick/hover 覆盖物/视口句柄）+ A1 复合图元中心点几何回归网。
 *
 * Migrated from tests/e2e/scada-demo.spec.ts (E3 wave 10, engine swap +
 * expect.poll → explicit retry loops + stability gate, assertTrackedPageErrors →
 * kernel white-box expectNoPageErrors; assertScadaCanvasRendered helper
 * re-implemented on ft.evaluate — same hard gates: real <canvas> element,
 * non-zero box, forceRender frame count > 0, T5 non-empty-scene all-zero-pixel
 * failure; page.mouse.dblclick → two rapid CDP clicks with buttons=1 pressed
 * state, HTML5-free, matching the calendar/gantt drag precedent).
 *
 * TODO(migrate-debt): evaluate fallback — the scada test handle lives on
 * `window.__flux_scada_<cid>` and its assertions (scene-tree property reads,
 * viewport matrices, leafer getBounds, canvas pixel probes) are not expressible
 * with locators; every read goes through ft.evaluate with page-side
 * JSON.stringify.
 *
 * Strength upgrade vs the Playwright oracle: the click→dialog case (I11) now
 * also asserts the dialog CLOSES on Escape (old spec only opened it), covering
 * the dialog dismiss path the oracle left untested.
 */

const CANVAS_SEL = '[data-slot="scada-canvas"]';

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
    await sleep(500);
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 }).catch(() => undefined);
  }
}

interface CanvasAssertResult {
  renderFrames: number;
  pixelProbe: string;
  symbolCount: number;
  error?: string;
}

/** TE-3 canvas 存在性断言（黑屏兜底）: DOM canvas + 非零尺寸 + render 帧计数 + T5 像素探测。 */
async function assertScadaCanvasRendered(ft: FtGlobal, cid: string, notes: string): Promise<void> {
  await ft.expectWeb(ft.locator(`${CANVAS_SEL} [data-slot="scada-canvas-canvas"]`)).toBeVisible({ timeoutMs: 15_000 });
  const result = JSON.parse(
    String(
      await ft.evaluate(
        `(() => {
          const root = document.querySelector('${CANVAS_SEL}');
          const handle = window['__flux_scada_${cid}'];
          const canvasEl = root ? root.querySelector('[data-slot="scada-canvas-canvas"]') : null;
          if (!canvasEl || canvasEl.tagName !== 'CANVAS') return JSON.stringify({ error: 'scada-canvas-canvas slot must land on a real <canvas> element' });
          const box = canvasEl.getBoundingClientRect();
          if (!(box.width > 0) || !(box.height > 0)) return JSON.stringify({ error: 'scada canvas must have a non-zero bounding box' });
          let renderFrames = 0;
          const listener = () => { renderFrames += 1; };
          const done = (pixelProbe) => {
            handle.tree.off('render', listener);
            const symbols = handle.engine && typeof handle.engine.getSymbols === 'function' ? handle.engine.getSymbols() : null;
            const symbolCount = Array.isArray(symbols) ? symbols.length : -1;
            return JSON.stringify({ renderFrames, pixelProbe, symbolCount });
          };
          const probe = () => {
            const canvases = Array.from(root.querySelectorAll('canvas'));
            if (canvases.length === 0) return 'fallback-all-zero';
            let sawSecurityError = false;
            for (const c of canvases) {
              try {
                const ctx = c.getContext('2d');
                if (!ctx) continue;
                const w = c.width, h = c.height;
                if (w === 0 || h === 0) continue;
                let nonZero = false;
                const step = Math.max(1, Math.floor(Math.min(w, h) / 64));
                for (let y = 0; y < h && !nonZero; y += step) {
                  for (let x = 0; x < w && !nonZero; x += step) {
                    const pixel = ctx.getImageData(x, y, 1, 1).data;
                    if (pixel[0] !== 0 || pixel[1] !== 0 || pixel[2] !== 0 || pixel[3] !== 0) nonZero = true;
                  }
                }
                if (nonZero) return 'confirmed';
              } catch (error) {
                const name = (error && error.name) || '';
                if (name === 'SecurityError' || name === 'InvalidStateError') { sawSecurityError = true; continue; }
                throw error;
              }
            }
            return sawSecurityError ? 'fallback-security-error' : 'fallback-all-zero';
          };
          handle.tree.on('render', listener);
          if (typeof handle.forceRender === 'function') handle.forceRender();
          return new Promise((resolve) => {
            let raf = 0;
            const tick = () => {
              if (renderFrames > 0) { cancelAnimationFrame(raf); resolve(done(probe())); return; }
              raf = requestAnimationFrame(tick);
            };
            raf = requestAnimationFrame(tick);
            setTimeout(() => { cancelAnimationFrame(raf); resolve(done(probe())); }, 800);
          });
        })()`,
      ),
    ),
  ) as CanvasAssertResult;
  if (result.error) throw new Error(`scada canvas assert (${notes}): ${result.error}`);
  if (result.renderFrames <= 0) {
    throw new Error(`scada canvas assert (${notes}): tree must render at least one frame after forceRender`);
  }
  if (result.pixelProbe === 'fallback-all-zero' && result.symbolCount > 0) {
    throw new Error(
      `scada canvas assert (${notes}): non-empty scene (symbols=${result.symbolCount}) produced all-zero canvas pixels`,
    );
  }
}

async function getScadaCid(ft: FtGlobal): Promise<string> {
  const canvas = ft.locator(CANVAS_SEL);
  await ft.expectWeb(canvas).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(canvas).toHaveAttribute('data-status', 'ready', { timeoutMs: 30_000 });
  const cid = await canvas.attr('data-cid');
  if (!cid) throw new Error('scada-canvas should expose data-cid for the test handle');
  return cid;
}

/** '/#/' bounce + unmount-poll isolation (goto to the SAME url is a no-op). */
async function openDemo(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator(CANVAS_SEL)).not.toBeVisible();
  await ft.goto('/#/scada-demo');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
}

/** Evaluate a JSON.stringify-ing expression against the window.__flux_scada_<cid> handle. */
async function handleProbe(ft: FtGlobal, cid: string, body: string): Promise<string> {
  return String(
    await ft.evaluate(`(() => { const h = window['__flux_scada_${cid}']; return (function(){ ${body} })(); })()`),
  );
}

async function readPoint(ft: FtGlobal, cid: string, pointId: string): Promise<number | undefined> {
  const raw = await handleProbe(
    ft,
    cid,
    `const v = h && h.getPointValue ? h.getPointValue('${pointId}') : undefined; return v === undefined ? 'undef' : String(v);`,
  );
  return raw === 'undef' ? undefined : Number(raw);
}

/** world 坐标 → viewport 屏幕点 → CDP click（真实坐标输入）。 */
async function clickSymbolAtWorld(ft: FtGlobal, cid: string, worldX: number, worldY: number): Promise<void> {
  const vp = JSON.parse(
    await handleProbe(
      ft,
      cid,
      `const p = h.engine.getViewportPoint({ x: ${worldX}, y: ${worldY} }); return JSON.stringify(p);`,
    ),
  ) as { x: number; y: number };
  const box = await ft.locator(CANVAS_SEL).boundingBox();
  if (!box) throw new Error('scada canvas must have a bounding box');
  await ft.mouse.click(box.x + vp.x, box.y + vp.y);
}

/** sky 层交互覆盖物 rect 面（hover 命中反馈断言）。 */
async function readOverlayRects(
  ft: FtGlobal,
  cid: string,
): Promise<Array<{ x: number; y: number; width: number; height: number }>> {
  return JSON.parse(
    await handleProbe(
      ft,
      cid,
      `const sky = h.app.sky;
       const group = (sky.children || []).find((child) => child.name === 'scada-interaction-overlay');
       return JSON.stringify((group && group.children ? group.children : []).map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height })));`,
    ),
  );
}

async function readViewport(ft: FtGlobal, cid: string): Promise<{ x: number; y: number; scale: number }> {
  return JSON.parse(await handleProbe(ft, cid, `return JSON.stringify(h.engine.getViewport());`));
}

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are data-slot scada-canvas kernel-handle faces; scada-screen-* BUTTONs are real-input clicks (probe family: no self data-cid). Phase 3 terminal adjudication.
 */

export default async function scadaDemo(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ══ I13.1 smoke ══

  // ── Case 1: page mounts the scada canvas with test handle exposing scene tree and viewport ──
  await openDemo(ft);
  const cid = await getScadaCid(ft);
  const symbolCount = Number(
    await handleProbe(ft, cid, `return String(h.engine.getSymbols().length);`),
  );
  if (!(symbolCount > 10)) throw new Error(`symbol count ${symbolCount} should be > 10`);
  const viewport = await readViewport(ft, cid);
  if (typeof viewport.scale !== 'number') throw new Error('viewport scale should be a number');
  const pump = await handleProbe(ft, cid, `return String(Boolean(h.engine.getSymbol('pump-1')));`);
  if (pump !== 'true') throw new Error('engine.getSymbol("pump-1") should resolve');
  // TE-3 canvas 存在性断言（demo 家族黑屏兜底）
  await assertScadaCanvasRendered(ft, cid, 'scada-demo scene');
  await expectNoPageErrors(ft, 'scada-demo:mount');

  // ── Case 2: point table refreshes over time via the flux bridge timer ──
  await openDemo(ft);
  const cid2 = await getScadaCid(ft);
  const first = await readPoint(ft, cid2, 'tankLevel');
  if (first === undefined || !Number.isFinite(first)) {
    throw new Error(`tankLevel should be a number, got ${first}`);
  }
  await pollProbe<number>(
    ft,
    `(() => { const v = window['__flux_scada_${cid2}'].getPointValue('tankLevel'); return v === undefined ? 'undef' : String(v); })()`,
    (v) => v !== first,
    'tankLevel should change over the flux bridge timer',
    12_000,
  );
  await expectNoPageErrors(ft, 'scada-demo:refresh');

  // ── Case 3: component:setPointValue handle buttons write through the point table ──
  await openDemo(ft);
  const cid3 = await getScadaCid(ft);
  const readMotor = (): Promise<number | undefined> => readPoint(ft, cid3, 'motorState');
  await ft.getByTestId('scada-btn-motor-stop').click();
  await pollProbe(ft, `(() => { const v = window['__flux_scada_${cid3}'].getPointValue('motorState'); return v === undefined ? 'undef' : String(v); })()`, (v) => v === 0, 'motorState should be 0 after stop', 10_000);
  await ft.getByTestId('scada-btn-motor-fault').click();
  await pollProbe(ft, `(() => { const v = window['__flux_scada_${cid3}'].getPointValue('motorState'); return v === undefined ? 'undef' : String(v); })()`, (v) => v === 2, 'motorState should be 2 after fault', 10_000);
  await ft.getByTestId('scada-btn-motor-start').click();
  await pollProbe(ft, `(() => { const v = window['__flux_scada_${cid3}'].getPointValue('motorState'); return v === undefined ? 'undef' : String(v); })()`, (v) => v === 1, 'motorState should be 1 after start', 10_000);
  if ((await readMotor()) !== 1) throw new Error('motorState final read should be 1');
  await expectNoPageErrors(ft, 'scada-demo:buttons');

  // ── Case 4: clicking a device symbol opens its detail dialog (I11 click→dialog chain) ──
  await openDemo(ft);
  const cid4 = await getScadaCid(ft);
  await clickSymbolAtWorld(ft, cid4, 350, 278); // pump-1 中心（world 坐标，经引擎视口变换）
  await ft.expectWeb(ft.locator('[data-slot="dialog-surface"]')).toBeVisible({ timeoutMs: 10_000 });
  // TODO(migrate-debt): no driver getByText — dialog title text asserted via
  // whole-page evaluate against the dialog surface subtree.
  await pollProbe<string>(
    ft,
    `(() => { const el = document.querySelector('[data-slot="dialog-surface"]'); return el ? String(el.textContent || '') : ''; })()`,
    (text) => String(text).includes('给水泵 P-101 详情'),
    'dialog should surface the pump detail title 给水泵 P-101 详情',
    6_000,
  );
  // 升级点：Escape 关闭对话框（旧 spec 只打开不断言关闭路径）。
  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator('[data-slot="dialog-surface"]')).toHaveCount(0, { timeoutMs: 6_000 });
  await expectNoPageErrors(ft, 'scada-demo:dialog');

  // ══ I15.1 断言矩阵补强 ══

  // ── Case 5: scene tree exposes the expected symbol type set and leafer property surface (m-6) ──
  await openDemo(ft);
  const cid5 = await getScadaCid(ft);
  const types = JSON.parse(
    await handleProbe(
      ft,
      cid5,
      `return JSON.stringify([...new Set(h.engine.getSymbols().map((leaf) => leaf.definition && leaf.definition.type).filter(Boolean))]);`,
    ),
  ) as string[];
  for (const expected of [
    'scada-pipe',
    'scada-instrument-level',
    'scada-device-pump',
    'scada-device-valve',
    'scada-pipe-junction',
    'scada-instrument-gauge',
    'scada-device-motor',
    'scada-device-fan',
    'scada-instrument-thermometer',
    'scada-sensor-control-indicator',
    'scada-sensor-control-button',
    'scada-text',
  ]) {
    if (!types.includes(expected)) {
      throw new Error(`scene tree should contain ${expected}; types=${JSON.stringify(types)}`);
    }
  }
  // plan 2026-08-06-0900-2 P2-10：getSymbolProps 经 fromNodeAttrs 反映射回 schema 键名
  const textProps = JSON.parse(
    await handleProbe(ft, cid5, `return JSON.stringify(h.engine.getSymbolProps('text-title') || null);`),
  ) as { textSize?: unknown } | null;
  if (!textProps) throw new Error('getSymbolProps("text-title") should resolve');
  if (typeof textProps.textSize !== 'number') throw new Error('text-title props should expose numeric textSize');
  const pumpProps = JSON.parse(
    await handleProbe(ft, cid5, `return JSON.stringify(h.engine.getSymbolProps('pump-1') || null);`),
  ) as { x?: unknown; y?: unknown } | null;
  if (!pumpProps) throw new Error('getSymbolProps("pump-1") should resolve');
  if (typeof pumpProps.x !== 'number' || typeof pumpProps.y !== 'number') {
    throw new Error('pump-1 props should expose numeric x/y');
  }
  const missing = await handleProbe(ft, cid5, `return JSON.stringify(h.engine.getSymbolProps('nope'));`);
  if (missing !== 'null' && missing !== 'undefined') {
    throw new Error(`getSymbolProps("nope") should be undefined, got ${missing}`);
  }
  await expectNoPageErrors(ft, 'scada-demo:scene-tree');

  // ── Case 6: static-track point writes render through to symbol visual state (value → fill) ──
  await openDemo(ft);
  const cid6 = await getScadaCid(ft);
  const readBodyFill = async (): Promise<string | undefined> =>
    JSON.parse(
      await handleProbe(
        ft,
        cid6,
        `const node = h.getSymbol('motor-1');
         const body = node && node.children ? node.children.find((c) => c.name === 'body') : null;
         return JSON.stringify(body ? body.fill : null);`,
      ),
    ) as string | undefined;
  await ft.getByTestId('scada-btn-motor-fault').click();
  await pollProbe(ft, `(()=>{const n=window['__flux_scada_${cid6}'].getSymbol('motor-1');const b=n&&n.children?n.children.find((c)=>c.name==='body'):null;return JSON.stringify(b?b.fill:null);})()`, (v) => v === '#e53935', 'motor body fill should be #e53935 after fault', 10_000);
  await ft.getByTestId('scada-btn-motor-start').click();
  await pollProbe(ft, `(()=>{const n=window['__flux_scada_${cid6}'].getSymbol('motor-1');const b=n&&n.children?n.children.find((c)=>c.name==='body'):null;return JSON.stringify(b?b.fill:null);})()`, (v) => v === '#00cc66', 'motor body fill should be #00cc66 after start', 10_000);
  if ((await readBodyFill()) !== '#00cc66') throw new Error('motor body fill final read should be #00cc66');
  await expectNoPageErrors(ft, 'scada-demo:static-track');

  // ── Case 7: flux-track refresh renders through to bound symbol geometry (liquid height) ──
  await openDemo(ft);
  const cid7 = await getScadaCid(ft);
  const readLiquidHeight = async (): Promise<number | undefined> =>
    JSON.parse(
      await handleProbe(
        ft,
        cid7,
        `const node = h.getSymbol('level-1');
         const liquid = node && node.children ? node.children.find((c) => c.name === 'liquid') : null;
         return JSON.stringify(liquid ? liquid.height : null);`,
      ),
    ) as number | undefined;
  const h0 = await readLiquidHeight();
  if (h0 === undefined || !Number.isFinite(h0)) throw new Error(`liquid height should be a number, got ${h0}`);
  // 液位柱高度随 flux 点 tankLevel（定时器 1s 模拟）变化（bindings.height scale k=1.4）
  await pollProbe<number>(
    ft,
    `(()=>{const n=window['__flux_scada_${cid7}'].getSymbol('level-1');const l=n&&n.children?n.children.find((c)=>c.name==='liquid'):null;return JSON.stringify(l?l.height:null);})()`,
    (v) => v !== h0,
    'liquid height should change over the flux track timer',
    12_000,
  );
  await expectNoPageErrors(ft, 'scada-demo:flux-track');

  // ── Case 8: dblclicking a symbol navigates (I11 dblclick→navigate chain) ──
  await openDemo(ft);
  const cid8 = await getScadaCid(ft);
  const vp = JSON.parse(
    await handleProbe(ft, cid8, `return JSON.stringify(h.engine.getViewportPoint({ x: 136, y: 134 }));`),
  ) as { x: number; y: number }; // motor-1 中心（96,104 80×60，视觉重设计 2026-08-06）
  const box8 = await ft.locator(CANVAS_SEL).boundingBox();
  if (!box8) throw new Error('scada canvas must have a bounding box');
  // page.mouse.dblclick → two rapid CDP clicks（buttons=1 pressed state, synthetic dblclick 不可信）
  const dx = box8.x + vp.x;
  const dy = box8.y + vp.y;
  await ft.mouse.move(dx, dy);
  await ft.mouse.down();
  await ft.mouse.up();
  await ft.mouse.down();
  await ft.mouse.up();
  await pollProbe<string>(
    ft,
    `String(window.location.hash)`,
    (hash) => String(hash).includes('flux-basic'),
    'dblclick should navigate to flux-basic',
    10_000,
  );
  await expectNoPageErrors(ft, 'scada-demo:dblclick');

  // ── Case 9: hovering a symbol shows the sky interaction overlay and clears on leave ──
  await openDemo(ft);
  const cid9 = await getScadaCid(ft);
  const vp9 = JSON.parse(
    await handleProbe(ft, cid9, `return JSON.stringify(h.engine.getViewportPoint({ x: 350, y: 278 }));`),
  ) as { x: number; y: number };
  const box9 = await ft.locator(CANVAS_SEL).boundingBox();
  if (!box9) throw new Error('scada canvas must have a bounding box');
  await ft.mouse.move(box9.x + vp9.x, box9.y + vp9.y);
  await pollProbe(
    ft,
    `(()=>{const h=window['__flux_scada_${cid9}'];const g=(h.app.sky.children||[]).find((c)=>c.name==='scada-interaction-overlay');return JSON.stringify((g&&g.children||[]).map((r)=>({x:r.x,y:r.y,width:r.width,height:r.height})));})()`,
    (rects: Array<{ width: number; height: number }>) => rects.length === 1,
    'hover should show exactly one overlay rect',
    10_000,
  );
  const rects9 = await readOverlayRects(ft, cid9);
  if (!(rects9[0].width > 0)) throw new Error('overlay rect width should be > 0');
  if (!(rects9[0].height > 0)) throw new Error('overlay rect height should be > 0');
  // 移到画布空白角 → hover-miss → 覆盖物清除
  await ft.mouse.move(box9.x + 5, box9.y + 5);
  await pollProbe(
    ft,
    `(()=>{const h=window['__flux_scada_${cid9}'];const g=(h.app.sky.children||[]).find((c)=>c.name==='scada-interaction-overlay');return JSON.stringify((g&&g.children||[]).length);})()`,
    (n) => n === 0,
    'hover-miss should clear the overlay',
    10_000,
  );
  await expectNoPageErrors(ft, 'scada-demo:hover');

  // ── Case 10: hover overlay stays aligned with the symbol across pan/zoom (screen-coord overlay, P1-7) ──
  await openDemo(ft);
  const cid10 = await getScadaCid(ft);
  const vp10 = JSON.parse(
    await handleProbe(ft, cid10, `return JSON.stringify(h.engine.getViewportPoint({ x: 350, y: 278 }));`),
  ) as { x: number; y: number };
  const box10 = await ft.locator(CANVAS_SEL).boundingBox();
  if (!box10) throw new Error('scada canvas must have a bounding box');
  await ft.mouse.move(box10.x + vp10.x, box10.y + vp10.y);
  await pollProbe(
    ft,
    `(()=>{const h=window['__flux_scada_${cid10}'];const g=(h.app.sky.children||[]).find((c)=>c.name==='scada-interaction-overlay');return JSON.stringify((g&&g.children||[]).length);})()`,
    (n) => n === 1,
    'hover should show the overlay before the pan/zoom sweep',
    10_000,
  );
  const v0 = await readViewport(ft, cid10);
  const r0 = (await readOverlayRects(ft, cid10))[0];
  // R0 在 V0 下的屏幕几何 → world 几何（screen = (world - vx)·s 逆变换）
  const world = {
    x: r0.x / v0.scale + v0.x,
    y: r0.y / v0.scale + v0.y,
    width: r0.width / v0.scale,
    height: r0.height / v0.scale,
  };
  const expectAligned = async (label: string): Promise<void> => {
    const v = await readViewport(ft, cid10);
    const rects = await readOverlayRects(ft, cid10);
    if (rects.length !== 1) throw new Error(`${label}: overlay should stay present`);
    const expected = {
      x: (world.x - v.x) * v.scale,
      y: (world.y - v.y) * v.scale,
      width: world.width * v.scale,
      height: world.height * v.scale,
    };
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      if (Math.abs(rects[0][key] - expected[key]) > 0.5) {
        throw new Error(`${label}: overlay ${key} ${rects[0][key]} should align with symbol ${expected[key]}`);
      }
    }
  };

  // 命令路径（setViewport pan+zoom → applyViewportState → refresh）
  await ft.evaluate(`(() => { window['__flux_scada_${cid10}'].engine.setViewport({ x: 200, y: 100, scale: 3 }); })()`);
  await expectAligned('after setViewport');

  // 插件路径 1（wheel 平移 → handlePluginMove → refresh）
  // TODO(migrate-debt): driver wheel gap — input.wheel carries no coordinates
  // (runner defaults x/y to 0,0) so the scada canvas never sees the wheel;
  // dispatch a synthetic WheelEvent at the symbol's screen point instead
  // (flow-designer-minimap-pan precedent). ctrlKey state rides on the event.
  const wheelAt = async (deltaY: number, ctrlKey: boolean): Promise<void> => {
    await ft.evaluate(
      `(() => {
        const el = document.querySelector('[data-slot="scada-canvas-canvas"]');
        el.dispatchEvent(new WheelEvent('wheel', {
          bubbles: true, cancelable: true, composed: true,
          clientX: ${box10.x + vp10.x}, clientY: ${box10.y + vp10.y},
          deltaX: 0, deltaY: ${deltaY}, deltaMode: 0, ctrlKey: ${ctrlKey},
        }));
      })()`,
    );
  };
  await wheelAt(120, false);
  await pollProbe<number>(
    ft,
    `(()=>{const v=window['__flux_scada_${cid10}'].engine.getViewport();return JSON.stringify(v.y);})()`,
    (y) => y !== 100,
    'wheel should pan the viewport',
    10_000,
  );
  await expectAligned('after wheel pan');

  // 插件路径 2（ctrl+wheel 缩放 → handlePluginZoom → refresh，leafer 默认 zoomMode 需 ctrl/meta）
  await wheelAt(-100, true);
  await pollProbe<number>(
    ft,
    `(()=>{const v=window['__flux_scada_${cid10}'].engine.getViewport();return JSON.stringify(v.scale);})()`,
    (scale) => scale > 3,
    'ctrl+wheel should zoom past scale 3',
    10_000,
  );
  await expectAligned('after ctrl+wheel zoom');
  await expectNoPageErrors(ft, 'scada-demo:overlay-alignment');

  // ── Case 11: fit/center component handles drive the viewport state ──
  await openDemo(ft);
  const cid11 = await getScadaCid(ft);
  const initial = await readViewport(ft, cid11);
  if (!(initial.scale > 0)) throw new Error(`initial fit scale ${initial.scale} should be > 0`);
  await ft.evaluate(`(() => { window['__flux_scada_${cid11}'].engine.setViewport({ x: 0, y: 0, scale: 4 }); })()`);
  if ((await readViewport(ft, cid11)).scale !== 4) throw new Error('setViewport scale 4 should apply');
  // fit 按钮 → 重新适配（scale 回落 < 2）
  await ft.getByTestId('scada-btn-fit').click();
  await pollProbe<number>(
    ft,
    `(()=>{const v=window['__flux_scada_${cid11}'].engine.getViewport();return JSON.stringify(v.scale);})()`,
    (scale) => scale < 2,
    'fit button should bring scale back below 2',
    10_000,
  );
  // 打散 x/y 后 center 按钮 → 视口回到包围盒居中（x/y 大幅收敛）
  await ft.evaluate(`(() => { window['__flux_scada_${cid11}'].engine.setViewport({ x: 5000, y: 5000, scale: 4 }); })()`);
  await ft.getByTestId('scada-btn-center').click();
  await pollProbe<number>(
    ft,
    `(()=>{const v=window['__flux_scada_${cid11}'].engine.getViewport();return JSON.stringify(v.x);})()`,
    (x) => x < 1000,
    'center button should converge viewport x below 1000',
    10_000,
  );
  await pollProbe<number>(
    ft,
    `(()=>{const v=window['__flux_scada_${cid11}'].engine.getViewport();return JSON.stringify(v.y);})()`,
    (y) => y < 1000,
    'center button should converge viewport y below 1000',
    10_000,
  );
  await expectNoPageErrors(ft, 'scada-demo:fit-center');

  // ── Case 12: programmatic zoom keeps the anchor fixed in screen space (matrix-level, P1-9) ──
  await openDemo(ft);
  const cid12 = await getScadaCid(ft);
  const matrix = JSON.parse(
    await handleProbe(
      ft,
      cid12,
      `const layer = h.app.tree.zoomLayer;
       h.engine.setViewport({ x: 50, y: 30, scale: 2 });
       const afterSet = { viewport: h.engine.getViewport(), layer: { x: layer.x, y: layer.y, scaleX: layer.scaleX } };
       h.engine.zoomAt({ x: 100, y: 100 }, 2);
       return JSON.stringify({ afterSet, after: h.engine.getViewport(), layerAfter: { x: layer.x, y: layer.y, scaleX: layer.scaleX } });`,
    ),
  ) as {
    afterSet: { viewport: { x: number; y: number; scale: number }; layer: { x: number; y: number; scaleX: number } };
    after: { x: number; y: number; scale: number };
    layerAfter: { x: number; y: number; scaleX: number };
  };
  const closeTo = (a: number, b: number, eps: number, label: string): void => {
    if (Math.abs(a - b) > eps) throw new Error(`${label}: ${a} should be close to ${b} (eps ${eps})`);
  };
  if (
    matrix.afterSet.viewport.x !== 50 ||
    matrix.afterSet.viewport.y !== 30 ||
    matrix.afterSet.viewport.scale !== 2
  ) {
    throw new Error(`afterSet viewport should be {50,30,2}, got ${JSON.stringify(matrix.afterSet.viewport)}`);
  }
  closeTo(matrix.afterSet.layer.scaleX, 2, 1e-6, 'afterSet layer.scaleX');
  closeTo(matrix.afterSet.layer.x, -100, 1e-6, 'afterSet layer.x');
  closeTo(matrix.afterSet.layer.y, -60, 1e-6, 'afterSet layer.y');
  if (matrix.after.x !== 75 || matrix.after.y !== 65 || matrix.after.scale !== 4) {
    throw new Error(`after viewport should be {75,65,4}, got ${JSON.stringify(matrix.after)}`);
  }
  closeTo(matrix.layerAfter.scaleX, 4, 1e-6, 'layerAfter.scaleX');
  closeTo(matrix.layerAfter.x, -75 * 4, 1e-6, 'layerAfter.x');
  closeTo(matrix.layerAfter.y, -65 * 4, 1e-6, 'layerAfter.y');
  await expectNoPageErrors(ft, 'scada-demo:zoom-anchor');

  // ══ A1（P0）复合图元中心点几何回归网 ══
  // 真实 leafer boxBounds 断言：复合图元内层中心点放置的 Ellipse/Group 须设 around:'center'。
  // 注：leafer `boxBounds` getter 返回 inner box；`getBounds('box','local')` 返回 parent-local box。

  // ── Case 13: gauge body box fills the symbol footprint (center-point anchored) ──
  await openDemo(ft);
  const cid13 = await getScadaCid(ft);
  const gauge = JSON.parse(
    await handleProbe(
      ft,
      cid13,
      `const body = h.getSymbol('gauge-1') && h.getSymbol('gauge-1').children ? h.getSymbol('gauge-1').children.find((c) => c.name === 'body') : null;
       if (!body) return JSON.stringify(null);
       const b = body.getBounds('box', 'local');
       return JSON.stringify({ x: b.x, y: b.y, width: b.width, height: b.height, around: body.around });`,
    ),
  ) as { x: number; y: number; around: string } | null;
  if (!gauge) throw new Error('gauge body should exist');
  // Fix: around='center' → body center at (60,60) → box spans (0,0)-(120,120) = footprint
  closeTo(gauge.x, 0, 1e-6, 'gauge body box x');
  closeTo(gauge.y, 0, 1e-6, 'gauge body box y');
  if (gauge.around !== 'center') throw new Error(`gauge body around should be 'center', got ${gauge.around}`);
  await expectNoPageErrors(ft, 'scada-demo:gauge-geometry');

  // ── Case 14: pump impeller is centered at the body center (no eccentric overflow) ──
  await openDemo(ft);
  const cid14 = await getScadaCid(ft);
  const impeller = JSON.parse(
    await handleProbe(
      ft,
      cid14,
      `const sym = h.getSymbol('pump-1');
       const imp = sym && sym.children ? sym.children.find((c) => c.name === 'impeller') : null;
       if (!imp) return JSON.stringify(null);
       const b = imp.getBounds('box', 'local');
       return JSON.stringify({ centerX: b.x + b.width / 2, centerY: b.y + b.height / 2, around: imp.around });`,
    ),
  ) as { centerX: number; centerY: number; around: string } | null;
  if (!impeller) throw new Error('pump impeller should exist');
  // Fix: around='center' → impeller center at (30,30) = body center
  closeTo(impeller.centerX, 30, 0.5, 'impeller centerX');
  closeTo(impeller.centerY, 30, 0.5, 'impeller centerY');
  if (impeller.around !== 'center') throw new Error(`impeller around should be 'center', got ${impeller.around}`);
  await expectNoPageErrors(ft, 'scada-demo:impeller-geometry');

  // ── Case 15: sensor-control indicator lamp is center-point anchored ──
  await openDemo(ft);
  const cid15 = await getScadaCid(ft);
  const lamp = JSON.parse(
    await handleProbe(
      ft,
      cid15,
      `const sym = h.getSymbol('indicator-1');
       const body = sym && sym.children ? sym.children.find((c) => c.name === 'body') : null;
       return JSON.stringify(body ? { around: body.around } : null);`,
    ),
  ) as { around: string } | null;
  if (!lamp) throw new Error('indicator lamp should exist');
  if (lamp.around !== 'center') throw new Error(`indicator lamp around should be 'center', got ${lamp.around}`);
  await expectNoPageErrors(ft, 'scada-demo:indicator-geometry');

  return { cases: 15 };
}
