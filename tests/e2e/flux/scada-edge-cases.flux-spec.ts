import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * I15.1 边界用例 + 非矩形图元 hover 覆盖物验证（scada-edge-cases 独立测试页）。
 * 程序化断言（测试句柄读场景树/视口/sky 覆盖物），禁截图、不引 node-canvas。
 *
 * 边界 config 形态（按路径分断言）：
 * - minimal：最小合法 config（1 矩形）→ 正常挂载（ready，无 empty region）；
 * - empty-scene：合法空画面（symbols: []）→ 正常挂载（ready，getSymbols() 空）；
 * - invalid-json：非法 JSON 文本（parse 失败）→ data-status=error + empty region 可见 + onError 派发；
 * - line-polygon：线/多边形 hover 覆盖物验证（m-C points 包围盒兜底）；
 * - default-geom：默认几何 fit scale 有界（D1，< MAX_SCALE 20）。
 *
 * Migrated from tests/e2e/scada-edge-cases.spec.ts (E3 wave 10, engine swap +
 * expect.poll → explicit retry loops, assertTrackedPageErrors → kernel
 * white-box expectNoPageErrors; assertScadaCanvasRendered helper re-implemented
 * on ft.evaluate with the same hard gates incl. empty-scene all-zero fallback).
 *
 * TODO(migrate-debt): evaluate fallback — scada test handle reads (scene tree,
 * viewport, sky overlay geometry, canvas pixel probes) are not expressible with
 * locators; every read goes through ft.evaluate with page-side JSON.stringify.
 *
 * Strength upgrade vs the Playwright oracle: the LINE hover case now asserts
 * the overlay's screen-space geometric equality (bbox × current viewport scale,
 * same-tick snapshot) — the old spec only checked width/height > 0 for the
 * line and reserved the geometric check for the polygon.
 */

const MAIN_SEL = '[data-testid="scada-edge-main"]';
const CANVAS_SEL = `${MAIN_SEL} [data-slot="scada-canvas"]`;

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

interface CanvasAssertResult {
  renderFrames: number;
  pixelProbe: string;
  symbolCount: number;
  error?: string;
}

/**
 * TE-3 canvas 存在性断言（黑屏兜底）: DOM canvas + 非零尺寸 + render 帧计数 + T5 像素探测。
 * 空场景（symbols: 0）允许 fallback-all-zero（合法空屏，帧计数硬门禁兜底）。
 */
async function assertScadaCanvasRendered(ft: FtGlobal, cid: string, notes: string): Promise<void> {
  await ft
    .expectWeb(ft.locator(`${CANVAS_SEL} [data-slot="scada-canvas-canvas"]`))
    .toBeVisible({ timeoutMs: 15_000 });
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
  // T5: 非空场景 fallback-all-zero 视为失败（visible:false/opacity:0 回归）；空场景合法全零。
  if (result.pixelProbe === 'fallback-all-zero' && result.symbolCount > 0) {
    throw new Error(
      `scada canvas assert (${notes}): non-empty scene (symbols=${result.symbolCount}) produced all-zero canvas pixels`,
    );
  }
}

/** scope to the tab-driven canvas (plan 474 added a second declared-size canvas) */
async function getScadaCid(ft: FtGlobal): Promise<string> {
  const canvas = ft.locator(CANVAS_SEL);
  await ft.expectWeb(canvas).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(canvas).toHaveAttribute('data-status', 'ready', { timeoutMs: 15_000 });
  const cid = await canvas.attr('data-cid');
  if (!cid) throw new Error('scada-canvas should expose data-cid for the test handle');
  return cid;
}

/** '/#/' bounce + unmount-poll isolation (goto to the SAME url is a no-op). */
async function openEdge(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator(CANVAS_SEL)).not.toBeVisible();
  await ft.goto('/#/scada-edge-cases');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
}

async function handleProbe(ft: FtGlobal, cid: string, body: string): Promise<string> {
  return String(
    await ft.evaluate(`(() => { const h = window['__flux_scada_${cid}']; return (function(){ ${body} })(); })()`),
  );
}

/**
 * hover 落点（世界坐标 → viewport 屏幕点）。先移开再落点（合成同坐标 mousemove 会被
 * 输入管线去重——移开一步保证随后的落点 move 恒产生真实位移事件）。
 */
async function hoverSymbolAtWorld(ft: FtGlobal, cid: string, worldX: number, worldY: number): Promise<void> {
  const box = await ft.locator(CANVAS_SEL).boundingBox();
  if (!box) throw new Error('scada canvas must have a bounding box');
  await ft.mouse.move(box.x + 2, box.y + 2);
  const vp = JSON.parse(
    await handleProbe(ft, cid, `return JSON.stringify(h.engine.getViewportPoint({ x: ${worldX}, y: ${worldY} }));`),
  ) as { x: number; y: number };
  await ft.mouse.move(box.x + vp.x, box.y + vp.y);
  await sleep(50);
}

/** 同拍快照：视口 + sky 覆盖物 rects 在同一次 evaluate 内读取（抗 re-fit 撕裂）。 */
async function snapshotViewportAndRects(
  ft: FtGlobal,
  cid: string,
): Promise<{
  viewport: { x: number; y: number; scale: number };
  rects: Array<{ x: number; y: number; width: number; height: number }>;
}> {
  return JSON.parse(
    await handleProbe(
      ft,
      cid,
      `const sky = h.app.sky;
       const group = (sky.children || []).find((child) => child.name === 'scada-interaction-overlay');
       return JSON.stringify({
         viewport: h.engine.getViewport(),
         rects: (group && group.children ? group.children : []).map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height })),
       });`,
    ),
  );
}

async function readOverlayRectCount(ft: FtGlobal, cid: string): Promise<number> {
  return Number(
    await handleProbe(
      ft,
      cid,
      `const sky = h.app.sky;
       const group = (sky.children || []).find((child) => child.name === 'scada-interaction-overlay');
       return String(group && group.children ? group.children.length : 0);`,
    ),
  );
}

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. the scada-edge testids are consumed as count/attribute contract reads (no visible gates; data-cid/data-status kernel-handle face, Wave 6 precedent). Phase 3 terminal adjudication.
 */

export default async function scadaEdgeCases(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: minimal legal config mounts normally without the empty region ──
  await openEdge(ft);
  const cid = await getScadaCid(ft);
  const count = Number(await handleProbe(ft, cid, `return String(h.engine.getSymbols().length);`));
  if (count !== 1) throw new Error(`minimal scene should have exactly 1 symbol, got ${count}`);
  const hasMinRect = await handleProbe(ft, cid, `return String(Boolean(h.getSymbol('edge-min-rect')));`);
  if (hasMinRect !== 'true') throw new Error('getSymbol("edge-min-rect") should resolve');
  await ft.expectWeb(ft.locator(`${CANVAS_SEL} [data-slot="scada-canvas-error"]`)).toHaveCount(0, { timeoutMs: 10_000 });
  await pollProbe<string>(
    ft,
    `String(document.querySelector('${MAIN_SEL}').textContent || '')`,
    (text) => !String(text).includes('scada 场景构建失败（config 非法）'),
    'minimal scene must not surface the failure region',
    5_000,
  );
  // TE-3 canvas 存在性断言（minimal 场景：单 rect 非空，像素探测应 confirmed 或 fallback）
  await assertScadaCanvasRendered(ft, cid, 'edge minimal scene');
  await expectNoPageErrors(ft, 'scada-edge:minimal');

  // ── Case 2: empty scene (symbols: []) mounts ready with an empty scene tree ──
  await openEdge(ft);
  await ft.getByTestId('scada-edge-empty').click();
  const cidEmpty = await getScadaCid(ft);
  const emptyCount = Number(await handleProbe(ft, cidEmpty, `return String(h.engine.getSymbols().length);`));
  if (emptyCount !== 0) throw new Error(`empty scene should have 0 symbols, got ${emptyCount}`);
  await ft.expectWeb(ft.locator(`${CANVAS_SEL} [data-slot="scada-canvas-error"]`)).toHaveCount(0, { timeoutMs: 10_000 });
  // TE-3 canvas 存在性断言（empty scene：合法空画面，像素探测全零 → fallback，帧计数硬门禁）
  await assertScadaCanvasRendered(ft, cidEmpty, 'edge empty scene (all-zero pixel fallback expected)');
  await expectNoPageErrors(ft, 'scada-edge:empty');

  // ── Case 3: invalid JSON config shows the empty region and fires onError ──
  await openEdge(ft);
  await ft.getByTestId('scada-edge-invalid').click();
  await ft.expectWeb(ft.locator(CANVAS_SEL)).toHaveAttribute('data-status', 'error', { timeoutMs: 20_000 });
  // empty region 可见（页面提供 empty 模板，design-renderer.md §6 区域语义）
  await pollProbe<string>(
    ft,
    `String(document.querySelector('${MAIN_SEL}').textContent || '')`,
    (text) => String(text).includes('scada 场景构建失败（config 非法）'),
    'invalid config should surface the failure region text',
    6_000,
  );
  // schema 级 events.onError → showToast → env.notify 观测面
  await ft.expectWeb(ft.getByTestId('scada-edge-notify')).toContainText('edge-onerror-fired', { timeoutMs: 6_000 });
  await expectNoPageErrors(ft, 'scada-edge:invalid');

  // ── Case 4: hovering a line symbol shows a non-zero-size sky overlay (m-C points-bounds fallback) ──
  await openEdge(ft);
  await ft.getByTestId('scada-edge-line-poly').click();
  const cidLine = await getScadaCid(ft);
  // 线图元：x=80,y=200,width=240,height=0 → points 包围盒 (0,0)-(240,0) → 覆盖物 240×8（最小框兜底）。
  // poll 内重发 hover（ready 后容器驱动 re-fit 晚到会换算出过时落点）→ 每轮用最新视口重算。
  await (async () => {
    const deadline = Date.now() + 12_000;
    let rects: Array<{ width: number; height: number }> = [];
    for (;;) {
      await hoverSymbolAtWorld(ft, cidLine, 200, 200);
      rects = (await snapshotViewportAndRects(ft, cidLine)).rects;
      if (rects.length === 1) return;
      if (Date.now() > deadline) throw new Error(`line hover should show exactly one overlay, last=${JSON.stringify(rects)}`);
      await sleep(250);
    }
  })();
  // 升级点：覆盖物 screen 几何 == 包围盒(240×8) × 当前 scale（同拍快照）——旧 spec 对
  // 线图元只断言 width/height > 0，几何等式仅覆盖 polygon。
  const lineSnap = await snapshotViewportAndRects(ft, cidLine);
  if (lineSnap.rects.length !== 1) throw new Error(`line overlay should stay present, got ${lineSnap.rects.length}`);
  const lineExpected = {
    x: (80 - lineSnap.viewport.x) * lineSnap.viewport.scale,
    y: (200 - lineSnap.viewport.y) * lineSnap.viewport.scale,
    width: 240 * lineSnap.viewport.scale,
    height: 8 * lineSnap.viewport.scale,
  };
  const closeTo = (a: number, b: number, eps: number, label: string): void => {
    if (Math.abs(a - b) > eps) throw new Error(`${label}: ${a} should be close to ${b} (eps ${eps})`);
  };
  closeTo(lineSnap.rects[0].x, lineExpected.x, 0.5, 'line overlay x');
  closeTo(lineSnap.rects[0].y, lineExpected.y, 0.5, 'line overlay y');
  closeTo(lineSnap.rects[0].width, lineExpected.width, 0.5, 'line overlay width');
  closeTo(lineSnap.rects[0].height, lineExpected.height, 0.5, 'line overlay height');
  await expectNoPageErrors(ft, 'scada-edge:line-hover');

  // ── Case 5: hovering a polygon symbol moves the overlay and leaving clears it (hover-miss) ──
  await openEdge(ft);
  await ft.getByTestId('scada-edge-line-poly').click();
  const cidPoly = await getScadaCid(ft);
  // 多边形图元：x=400,y=120,points 包围盒 160×120。覆盖物以 screen 坐标绘制（P1-7）：
  // viewport {fit:'contain'} 非恒等 → 断言按 screen = (world - vx)·s 换算。
  await (async () => {
    const deadline = Date.now() + 12_000;
    for (;;) {
      await hoverSymbolAtWorld(ft, cidPoly, 480, 180);
      const rects = (await snapshotViewportAndRects(ft, cidPoly)).rects;
      if (rects.length === 1) return;
      if (Date.now() > deadline) throw new Error(`polygon hover should show exactly one overlay, last=${JSON.stringify(rects)}`);
      await sleep(250);
    }
  })();
  // 视口与覆盖物同拍读取：断言不变式「覆盖物 == 包围盒 × 当前 scale」在任何瞬间成立。
  const snap = await snapshotViewportAndRects(ft, cidPoly);
  const polyExpected = {
    x: (400 - snap.viewport.x) * snap.viewport.scale,
    y: (120 - snap.viewport.y) * snap.viewport.scale,
    width: 160 * snap.viewport.scale,
    height: 120 * snap.viewport.scale,
  };
  closeTo(snap.rects[0].x, polyExpected.x, 0.5, 'polygon overlay x');
  closeTo(snap.rects[0].y, polyExpected.y, 0.5, 'polygon overlay y');
  closeTo(snap.rects[0].width, polyExpected.width, 0.5, 'polygon overlay width');
  closeTo(snap.rects[0].height, polyExpected.height, 0.5, 'polygon overlay height');

  // A→B 切换：移动到线图元 → 覆盖物数量保持 1 且位置切换
  await (async () => {
    const deadline = Date.now() + 12_000;
    for (;;) {
      await hoverSymbolAtWorld(ft, cidPoly, 200, 200);
      const n = await readOverlayRectCount(ft, cidPoly);
      if (n === 1) return;
      if (Date.now() > deadline) throw new Error(`A→B switch should keep exactly one overlay, last=${n}`);
      await sleep(250);
    }
  })();

  // 移到空白区（世界包围盒外）→ hover-miss → 覆盖物清除
  const box = await ft.locator(CANVAS_SEL).boundingBox();
  if (!box) throw new Error('scada canvas must have a bounding box');
  await ft.mouse.move(box.x + 5, box.y + 5);
  await pollProbe<number>(
    ft,
    `(()=>{const h=window['__flux_scada_${cidPoly}'];const g=(h.app.sky.children||[]).find((c)=>c.name==='scada-interaction-overlay');return String(g&&g.children?g.children.length:0);})()`,
    (n) => n === 0,
    'hover-miss should clear the polygon overlay',
    8_000,
  );
  await expectNoPageErrors(ft, 'scada-edge:polygon-hover');

  // ── Case 6: default-geometry polygon/line fit keeps viewport scale bounded (< MAX_SCALE) (D1) ──
  // 默认几何族（polygon 无 custom.points、line 无 width/height）+ viewport {fit:'contain'}。
  // 修复前 bounds 退化为 0 尺寸 → fit 冲到 MAX_SCALE(20×)；修复后按符号定义默认 points 算包围盒。
  await openEdge(ft);
  await ft.getByTestId('scada-edge-default-geom').click();
  const cidGeom = await getScadaCid(ft);
  // ready 后容器驱动 re-fit 晚到（本文件 Case 4 同款已知竞态）：ready 窗口内读到的
  // 可能是 pre-fit 视口（实测 0.9333）→ 小轮询等 fit 落定（scale>1 是 fit 后不变量，
  // 非 fit 前可满足值），超时后仍以最后一次读数走下方硬断言。
  let viewport = { x: NaN, y: NaN, scale: NaN } as { x: number; y: number; scale: number };
  for (let i = 0; i < 20; i++) {
    viewport = JSON.parse(
      await handleProbe(ft, cidGeom, `return JSON.stringify(h.engine.getViewport());`),
    ) as { x: number; y: number; scale: number };
    if (Number.isFinite(viewport.scale) && viewport.scale > 1 && viewport.scale < 20) break;
    await sleep(250);
  }
  // fit 已应用（full/reset 路径）：scale 有限且严格小于 MAX_SCALE(20)——修复前会贴到 20。
  if (!Number.isFinite(viewport.scale)) throw new Error(`fit scale should be finite, got ${viewport.scale}`);
  if (!(viewport.scale < 20)) throw new Error(`fit scale ${viewport.scale} should stay below MAX_SCALE 20`);
  if (!(viewport.scale > 1)) throw new Error(`fit scale ${viewport.scale} should be > 1`);
  // 包围盒按默认几何有效：fit 后视口原点落在默认几何范围内（非 NaN/Infinity）
  if (!Number.isFinite(viewport.x) || !Number.isFinite(viewport.y)) {
    throw new Error(`fit viewport origin should be finite, got ${JSON.stringify(viewport)}`);
  }
  await expectNoPageErrors(ft, 'scada-edge:default-geom');

  return { cases: 6 };
}
