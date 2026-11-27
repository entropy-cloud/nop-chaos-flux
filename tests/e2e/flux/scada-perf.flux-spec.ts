import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * I14.1 性能基准测量（scada-perf-scale）：10 万图元首屏创建 / 拖动 fps（双口径 A4）/ 内存
 * （JS heap，含无 stroke 对照组）/ 1 万点实时刷新端到端延迟 + 合帧断言。程序化断言，禁截图。
 *
 * 测量口径（I14.1 裁定，详见 docs/analysis/industrial-hmi/benchmark-report.md）：
 * - 首屏创建 = 组态生成完成 → tree render 首帧（engine.reset 驱动，导航/生成开销排除在计时外；
 *   generate 耗时单独记录）。阈值 = 验收包络 <2s。
 * - fps 双口径（A4）：渲染吞吐（tree 层 render 事件计数）+ 显示帧率（rAF）。viewport 插件驱动的
 *   zoomLayer 平移（指针/wheel）在 3 层 App 下不发射 tree render 事件——指针路径以 rAF 显示帧率
 *   计量；渲染吞吐以命令路径（setViewport rAF 帧循环）render 事件计数作为 A4 吞吐代理口径。
 *   headless 帧钟随机器负载波动，均取 3 次采样最大值作判定。
 * - 内存 = JS heap 采样取 min×3。
 * - 1 万点刷新 = 测试句柄批量注入通道（perf-injection-channel 裁定）→ tree render 完成计时；
 *   合帧断言：批量注入后渲染事件增量 === 1（合并帧/脏属性收集路径）。
 *
 * Migrated from tests/e2e/scada-perf.spec.ts (E3 wave 10, engine swap +
 * strengthening: the pointer-drag fps case now requires EVERY rAF sample to
 * produce frames, not just the best-of-3). helpers/scada-canvas-assert.ts is
 * re-implemented inline (same hard gates as the flux scada-pressure-demo
 * precedent: real <canvas>, non-zero box, render frame count > 0, T5 pixel
 * probe with allowZeroPixels escape for the T5 viewport-off-content case).
 *
 * TODO(migrate-debt): evaluate fallback — the scada test handle lives on
 * `window.__flux_scada_<cid>` (engine/tree perf instrumentation is not
 * expressible with locators); all measurement goes through ft.evaluate.
 * TODO(migrate-debt): CDP heap gap — the old spec measured JSHeapUsedSize via
 * a Playwright CDP session with HeapProfiler.collectGarbage; the flux spec
 * runs inside the page and has no CDP channel, so memory is read from
 * performance.memory.usedJSHeapSize (min over a settle window). Because the
 * hash-only bounces keep ONE JS heap across the whole spec, the heap case is
 * deliberately run FIRST on the fresh spec document so the sample window is
 * dominated by the live scene instead of garbage accumulated by the other
 * 100k builds (hard navigation mid-spec is unusable — it tears down the
 * kernel CDP evaluation context, same surface as the ft.reload() ban).
 */

const SCALE_COUNT = 100_000;
const REFRESH_COUNT = 10_000;
const PAN_DURATION_MS = 2000;

async function pollUntil(ft: FtGlobal, expression: string, marker: string, timeoutMs: number, intervalMs = 1000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  for (;;) {
    last = String(await ft.evaluate(expression));
    if (last.startsWith('OK:')) return last;
    if (Date.now() > deadline) throw new Error(`${marker}: ${last}`);
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

async function getScadaCid(ft: FtGlobal): Promise<string> {
  const canvas = ft.locator('[data-slot="scada-canvas"]');
  await ft.expectWeb(canvas).toBeVisible({ timeoutMs: 60_000 });
  await ft.expectWeb(canvas).toHaveAttribute('data-status', 'ready', { timeoutMs: 60_000 });
  const cid = await canvas.attr('data-cid');
  if (!cid) throw new Error('scada-canvas should expose data-cid for the test handle');
  return cid;
}

async function gotoPerfScale(ft: FtGlobal): Promise<string> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/scada-perf-scale');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  return getScadaCid(ft);
}

interface BuildResult {
  genMs: number;
  buildMs: number;
  symbols: number;
}

/** 10 万图元构建（engine.reset 全量路径）：组态生成耗时与构建→首帧耗时分开记录。 */
async function buildScaleScene(ft: FtGlobal, cid: string, stroke: boolean): Promise<BuildResult> {
  return JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const count = ${SCALE_COUNT};
        const stroke = ${stroke};
        const perf = window.__scadaPerfScale;
        const handle = window['__flux_scada_${cid}'];
        const genStart = performance.now();
        const config = perf.generate(count, { stroke });
        const genMs = performance.now() - genStart;
        let firstFrameTs = 0;
        const listener = () => {
          if (firstFrameTs === 0 && handle.engine.getSymbols().length >= count) firstFrameTs = performance.now();
        };
        handle.tree.on('render', listener);
        const t0 = performance.now();
        handle.engine.reset(config);
        return new Promise((resolve) => {
          const check = () => {
            if (firstFrameTs > 0 && handle.engine.getSymbols().length >= count) {
              handle.tree.off('render', listener);
              resolve(JSON.stringify({
                genMs: Math.round(genMs * 10) / 10,
                buildMs: Math.round((firstFrameTs - t0) * 10) / 10,
                symbols: handle.engine.getSymbols().length,
              }));
              return;
            }
            requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        });
      })()`),
    ),
  ) as BuildResult;
}

interface PanResult {
  rafFps: number;
  renderFps: number;
  rafCount: number;
  renderCount: number;
}

/** 双口径同步采样：rAF 显示帧率 + tree render 渲染吞吐，同一时间窗口内计数。 */
async function measurePanDual(ft: FtGlobal, cid: string, durationMs: number): Promise<PanResult> {
  return JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const duration = ${durationMs};
        const handle = window['__flux_scada_${cid}'];
        let renderCount = 0;
        const renderListener = () => { renderCount += 1; };
        handle.tree.on('render', renderListener);
        const rafTimes = [];
        const started = performance.now();
        return new Promise((resolve) => {
          const frame = (now) => {
            rafTimes.push(now);
            if (now - started < duration) { requestAnimationFrame(frame); return; }
            handle.tree.off('render', renderListener);
            const span = rafTimes[rafTimes.length - 1] - started;
            resolve(JSON.stringify({
              rafFps: span > 0 ? Math.round((rafTimes.length / span) * 1000 * 10) / 10 : 0,
              renderFps: span > 0 ? Math.round((renderCount / span) * 1000 * 10) / 10 : 0,
              rafCount: rafTimes.length,
              renderCount,
            }));
          };
          requestAnimationFrame(frame);
        });
      })()`),
    ),
  ) as PanResult;
}

async function readZoomLayerOffset(ft: FtGlobal, cid: string): Promise<{ x: number; y: number }> {
  return JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const layer = window['__flux_scada_${cid}'].app.tree.zoomLayer;
        return JSON.stringify({ x: layer.x, y: layer.y });
      })()`),
    ),
  ) as { x: number; y: number };
}

/** TE-3 canvas 存在性断言（黑屏兜底）: DOM canvas + 非零尺寸 + render 帧计数 + T5 像素探测。 */
async function assertScadaCanvasRendered(
  ft: FtGlobal,
  cid: string,
  notes: string,
  allowZeroPixels = false,
): Promise<void> {
  const canvasSlot = ft.locator('[data-slot="scada-canvas"]');
  await ft.expectWeb(canvasSlot.locator('[data-slot="scada-canvas-canvas"]')).toBeVisible({ timeoutMs: 15_000 });
  const result = JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const root = document.querySelector('[data-slot="scada-canvas"]');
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
          return JSON.stringify({ tag: canvasEl.tagName, width: box.width, height: box.height, renderFrames, pixelProbe, symbolCount });
        };
        handle.tree.on('render', listener);
        if (typeof handle.forceRender === 'function') handle.forceRender();
        return new Promise((resolve) => {
          let raf = 0;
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
          const tick = () => {
            if (renderFrames > 0) { cancelAnimationFrame(raf); resolve(done(probe())); return; }
            raf = requestAnimationFrame(tick);
          };
          raf = requestAnimationFrame(tick);
          setTimeout(() => { cancelAnimationFrame(raf); resolve(done(probe())); }, 800);
        });
      })()`),
    ),
  ) as { error?: string; renderFrames?: number; pixelProbe?: string; symbolCount?: number };
  if (result.error) throw new Error(`scada canvas assert (${notes}): ${result.error}`);
  if (!(result.renderFrames as number > 0)) {
    throw new Error(`scada canvas assert (${notes}): tree must render at least one frame after forceRender`);
  }
  // T5: 非空场景 fallback-all-zero 视为失败（visible:false/opacity:0 回归）；allowZeroPixels
  // 逃生口 = 视口被合法移出内容区的场景（非可见性缺陷）。
  if (result.pixelProbe === 'fallback-all-zero' && (result.symbolCount as number) > 0 && !allowZeroPixels) {
    throw new Error(
      `scada canvas assert (${notes}): non-empty scene (symbols=${result.symbolCount}) produced all-zero canvas pixels — likely a visible:false/opacity:0 regression`,
    );
  }
}

async function heapUsedMB(ft: FtGlobal): Promise<number> {
  // no CDP HeapProfiler.collectGarbage from an in-page spec — take the min
  // over a long sample window so idle-scheduled major GCs are captured
  // (24 × 500ms: under a loaded machine the first major GC can land tens of
  // seconds after the build; a 6s window can sample mid-pressure spikes).
  let best = Infinity;
  for (let i = 0; i < 24; i++) {
    const used = Number(
      await ft.evaluate(`(performance.memory && performance.memory.usedJSHeapSize) ? performance.memory.usedJSHeapSize : 0`),
    );
    if (used > 0) best = Math.min(best, used);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!Number.isFinite(best)) throw new Error('performance.memory.usedJSHeapSize unavailable (non-Chrome engine?)');
  return Math.round((best / 1024 / 1024) * 10) / 10;
}


/**
 * E5 T4 Wave 7 semantic rewrite adjudication: zero converted sites in this
 * spec. the canvas gate is `[data-slot="scada-canvas"]` handles (already kernel-handle based); perf timing is a registered probe.
 */
export default async function scadaPerf(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ---- Case 1: 10 万图元内存（JS heap，含无 stroke 对照组）≤ 320MB（baseline-relative heap window — runs first on purpose）----
  {
    // Heap case runs FIRST on the spec's document: hash-only bounces
    // keep ONE JS heap for the whole spec (and the dir runner shares that
    // page across specs), so running this after the other 100k builds would
    // sample accumulated garbage (the old spec measured post-CDP-collectGarbage
    // on per-test fresh pages). The ≤320MB ceiling is therefore enforced
    // baseline-relative: scene cost = absolute heap minus the heap sampled
    // at spec entry, which preserves the contract's intent (the 100k scene
    // must not cost more than 320MB) under the shared-document dir mode
    // where absolute ceilings are unmeasurable. Solo runs on a fresh page
    // keep a small baseline, so the effective gate is unchanged there.
    const cid = await gotoPerfScale(ft);
    const baselineMB = await heapUsedMB(ft);

    await buildScaleScene(ft, cid, true);
    const strokeMB = await heapUsedMB(ft);

    await buildScaleScene(ft, cid, false);
    const noStrokeMB = await heapUsedMB(ft);

    console.log(`[PERF] Scada 100k heap: baseline=${baselineMB}MB, stroke=${strokeMB}MB, no-stroke=${noStrokeMB}MB, delta=${Math.round((strokeMB - noStrokeMB) * 10) / 10}MB`);

    if (!(strokeMB - baselineMB <= 320)) throw new Error(`stroke heap cost must be <=320MB (baseline-relative): ${strokeMB}MB - baseline ${baselineMB}MB`);
    if (!(noStrokeMB - baselineMB <= 320)) throw new Error(`no-stroke heap cost must be <=320MB (baseline-relative): ${noStrokeMB}MB - baseline ${baselineMB}MB`);
    // TE-3 canvas 存在性断言（100k 内存场景成功 ready 路径硬门）
    await assertScadaCanvasRendered(ft, cid, '100k memory scene');
    await expectNoPageErrors(ft, 'scada-perf:heap');
  }


  // ---- Case 3: 10 万图元首屏创建（组态生成完成 → tree render 首帧）< 2000ms ----
  {
    const cid = await gotoPerfScale(ft);
    const result = await buildScaleScene(ft, cid, true);
    console.log(`[PERF] Scada 100k first-screen create: genMs=${result.genMs}, buildMs=${result.buildMs}, symbols=${result.symbols}`);
    if (result.symbols < SCALE_COUNT) throw new Error(`symbols ${result.symbols} must be >= ${SCALE_COUNT}`);
    if (!(result.buildMs < 2000)) throw new Error(`first-screen create must be <2000ms: ${result.buildMs}ms`);
    // TE-3 canvas 存在性断言（重场景像素探测可能 fallback，帧计数硬门禁）
    await assertScadaCanvasRendered(ft, cid, '100k stroke scene');
    await expectNoPageErrors(ft, 'scada-perf:first-screen');
  }

  // ---- Case 2: 10 万图元拖动/平移 fps 双口径（渲染吞吐 ≥40fps + 帧钟跟随 ≥0.9，A4 重校准）----
  {
    const cid = await gotoPerfScale(ft);
    await buildScaleScene(ft, cid, true);
    await new Promise((resolve) => setTimeout(resolve, 500));

    const canvas = ft.locator('[data-slot="scada-canvas"]');
    const box = await canvas.boundingBox();

    // ① 指针事件路径实测（真实浏览器 move 事件驱动平移）：显示帧率（rAF）双口径之一。
    // 注：viewport 插件驱动的 zoomLayer 平移不触发 tree 层 render 事件——
    // 指针路径渲染吞吐以 rAF 显示帧率计量（benchmark-report 测量口径声明）。
    // TE-1 有效性：rAF 恒发 ~60fps 与是否真平移无关（半恒真），补「视口变化」证据——
    // 直接读 tree.zoomLayer.x/y（真实平移下必变）。
    const pointerSamples: number[] = [];
    let viewportChanged = false;
    for (let sample = 0; sample < 3; sample++) {
      await ft.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await ft.mouse.down();
      const beforeOffset = await readZoomLayerOffset(ft, cid);
      const pointerPan = measurePanDual(ft, cid, PAN_DURATION_MS);
      const end = Date.now() + PAN_DURATION_MS;
      let x = box.x + box.width * 0.25;
      while (Date.now() < end) {
        x += 48;
        if (x > box.x + box.width * 0.75) x = box.x + box.width * 0.25;
        await ft.mouse.move(x, box.y + box.height * 0.5);
      }
      await ft.mouse.up();
      const afterOffset = await readZoomLayerOffset(ft, cid);
      if (afterOffset.x !== beforeOffset.x || afterOffset.y !== beforeOffset.y) viewportChanged = true;
      const pointer = await pointerPan;
      // strength upgrade: every pointer sample must actually render frames —
      // the old best-of-3 gate lets a frozen-pipeline sample hide behind max.
      if (!(pointer.rafCount > 0)) throw new Error(`pointer pan sample ${sample} produced no rAF frames`);
      pointerSamples.push(pointer.rafFps);
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    const pointerBest = Math.max(...pointerSamples);
    console.log(
      `[PERF] Scada 100k pointer-drag fps (display/rAF, 3 samples): samples=${pointerSamples.join(',')}, best=${pointerBest}`,
    );
    console.log(`[TE-1] pointer-drag viewport-change evidence: zoomLayer offset ${viewportChanged ? 'changed' : 'unchanged'} across pan windows`);

    // ② 渲染吞吐代理口径（命令路径 setViewport rAF 帧循环，tree render 事件计数）：A4 判定基础。
    const throughputSamples: PanResult[] = [];
    for (let sample = 0; sample < 3; sample++) {
      const throughput = JSON.parse(
        String(
          await ft.evaluate(`(() => {
            const duration = ${PAN_DURATION_MS};
            const handle = window['__flux_scada_${cid}'];
            let renderCount = 0;
            const renderListener = () => { renderCount += 1; };
            handle.tree.on('render', renderListener);
            const rafTimes = [];
            const started = performance.now();
            return new Promise((resolve) => {
              const frame = (now) => {
                rafTimes.push(now);
                const viewport = handle.engine.getViewport();
                handle.engine.setViewport({ x: viewport.x + 8, y: viewport.y + 4, scale: viewport.scale });
                if (now - started < duration) { requestAnimationFrame(frame); return; }
                handle.tree.off('render', renderListener);
                const span = rafTimes[rafTimes.length - 1] - started;
                resolve(JSON.stringify({
                  rafFps: span > 0 ? Math.round((rafTimes.length / span) * 1000 * 10) / 10 : 0,
                  renderFps: span > 0 ? Math.round((renderCount / span) * 1000 * 10) / 10 : 0,
                  rafCount: rafTimes.length,
                  renderCount,
                }));
              };
              requestAnimationFrame(frame);
            });
          })()`),
        ),
      ) as PanResult;
      throughputSamples.push(throughput);
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    const throughputBest = Math.max(...throughputSamples.map((s) => s.renderFps));
    console.log(
      `[PERF] Scada 100k pan render-throughput fps (tree render events, 3 samples): samples=${throughputSamples.map((s) => s.renderFps).join(',')}, best=${throughputBest}, rafSamples=${throughputSamples.map((s) => s.rafFps).join(',')}`,
    );

    // TE-1 视口变化证据：指针拖动期间 zoomLayer 偏移必须变化（非恒真）。
    if (!viewportChanged) throw new Error('pointer drag must actually move the viewport (zoomLayer x/y changed)');
    if (!(pointerBest >= 45)) throw new Error(`pointer-drag display fps must be >=45 (best=${pointerBest})`);
    // A4 渲染吞吐双门禁（2026-09-01 重校准）：
    // ① 绝对门禁 45→40——实测 full-suite 负载下吞吐回路的 rAF 帧钟本身沉到 39-46fps；
    // ② 帧钟跟随门禁——最优样本 renderFps ≥ 0.9 × 同一样本 rafFps。
    if (!(throughputBest >= 40)) throw new Error(`render throughput must be >=40fps (best=${throughputBest})`);
    const bestKeepsUpWithFrameClock = throughputSamples.some((s) => s.renderFps >= 0.9 * s.rafFps);
    if (!bestKeepsUpWithFrameClock) {
      throw new Error('render pipeline must keep up with the rAF frame clock (renderFps >= 0.9 * rafFps)');
    }
    // TE-3 canvas 存在性断言。T5 例外：throughput 循环把视口移出内容区，canvas 合法空白——
    // 非可见性缺陷，允许全零 fallback。
    await assertScadaCanvasRendered(ft, cid, '100k stroke scene after pan (viewport off-content)', true);
    await expectNoPageErrors(ft, 'scada-perf:pan-dual');
  }

  // ---- Case 4: 1 万点实时刷新端到端延迟 < 200ms + 合帧断言（批量注入渲染增量 = 1）----
  {
    await gotoPerfScale(ft);

    // 1 万点刷新场景经 UI 切换（key 重挂载全量重建，pointStore 经 reloadBindings 加载 10k 声明）
    await ft.getByTestId('scada-perf-refresh').click();
    const canvas = ft.locator('[data-slot="scada-canvas"]');
    await ft.expectWeb(canvas).toHaveAttribute('data-status', 'ready', { timeoutMs: 60_000 });
    const refreshCid = await canvas.attr('data-cid');
    if (!refreshCid) throw new Error('refresh scene must expose data-cid');
    await pollUntil(
      ft,
      `(() => { const h = window['__flux_scada_${refreshCid}']; if (!h) return 'PENDING'; return h.engine.getSymbols().length >= ${REFRESH_COUNT} ? 'OK:' + h.engine.getSymbols().length : 'PENDING:' + h.engine.getSymbols().length; })()`,
      `refresh scene should reach ${REFRESH_COUNT} symbols`,
      60_000,
    );
    await new Promise((resolve) => setTimeout(resolve, 300));

    const result = JSON.parse(
      String(
        await ft.evaluate(`(() => {
          const count = ${REFRESH_COUNT};
          const handle = window['__flux_scada_${refreshCid}'];
          if (!handle.setPointValues) throw new Error('test handle setPointValues (perf-injection-channel) is not attached');
          let renders = 0;
          const listener = () => { renders += 1; };
          handle.tree.on('render', listener);
          return new Promise((resolve) => {
            setTimeout(() => {
              const baseline = renders;
              const values = {};
              for (let i = 0; i < count; i++) values['pt-' + i] = ((i * 37) % 1000) + 1;
              const t0 = performance.now();
              handle.setPointValues(values);
              const check = () => {
                if (renders > baseline) {
                  handle.tree.off('render', listener);
                  resolve(JSON.stringify({ latencyMs: Math.round((performance.now() - t0) * 10) / 10, renderDelta: renders - baseline }));
                  return;
                }
                requestAnimationFrame(check);
              };
              requestAnimationFrame(check);
            }, 200);
          });
        })()`),
      ),
    ) as { latencyMs: number; renderDelta: number };
    console.log(`[PERF] Scada 10k point batch refresh: latencyMs=${result.latencyMs}, renderDelta=${result.renderDelta}`);

    if (!(result.latencyMs < 200)) throw new Error(`10k refresh latency must be <200ms: ${result.latencyMs}ms`);
    if (result.renderDelta !== 1) throw new Error(`batch injection must merge into exactly 1 render frame: ${result.renderDelta}`);
    // TE-3 canvas 存在性断言（10k 刷新场景成功 ready 路径硬门）
    await assertScadaCanvasRendered(ft, refreshCid, '10k refresh scene');
    await expectNoPageErrors(ft, 'scada-perf:refresh');
  }

  // ---- Case 5: gate-3 §10 m-8：组态加载逐节点 add vs batch.add 对照（观察项口径固化）----
  {
    const cid = await gotoPerfScale(ft);

    const probe = JSON.parse(
      String(
        await ft.evaluate(`(() => {
          const handle = window['__flux_scada_${cid}'];
          if (!handle.measureAddStrategies) throw new Error('test handle measureAddStrategies (m-8 probe) is not attached');
          return JSON.stringify(handle.measureAddStrategies(50_000));
        })()`),
      ),
    ) as { count: number; perNodeMs: number; batchMs: number; ratio: number };
    console.log(`[PERF] Scada m-8 batch.add probe: count=${probe.count}, perNodeMs=${probe.perNodeMs}, batchMs=${probe.batchMs}, ratio=${Math.round(probe.ratio * 100) / 100}x`);

    // 观察项（非缺陷）：记录对比口径，不作为 pass/fail 门禁（benchmark-report 固化结论）
    if (probe.count !== 50_000) throw new Error(`m-8 probe count must be 50000: ${probe.count}`);
    if (!(probe.perNodeMs > 0)) throw new Error(`m-8 perNodeMs must be > 0: ${probe.perNodeMs}`);
    if (!(probe.batchMs > 0)) throw new Error(`m-8 batchMs must be > 0: ${probe.batchMs}`);
    // TE-3 canvas 存在性断言
    await assertScadaCanvasRendered(ft, cid, 'm-8 probe scene');
    await expectNoPageErrors(ft, 'scada-perf:m8');
  }

  return { cases: 5 };
}
