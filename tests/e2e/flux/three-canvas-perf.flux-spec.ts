import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Plan 469: three-canvas 浏览器侧 fps e2e 基准（演示场景 #/three-canvas-demo，纯图元无外链 GLB）。
 *
 * Migrated from tests/e2e/three-canvas-perf.spec.ts (E3 Wave 11, engine swap).
 * 测量口径（scada-perf 同法，与旧 spec 一致）：
 * - headless Chrome 经 SwiftShader 软渲染提供 WebGL2，fps 为软件渲染口径——只作
 *   「渲染循环健康」基线，不代表目标硬件吞吐。
 * - fps：固定窗口 rAF 计数，3 采样取最大（headless 帧钟随机器负载波动）。下限
 *   5 fps 为「循环未被挂起」的宽容门禁；环境固有失败按 DV watch-only 终态清单
 *   流程注册，不静默放宽阈值。
 * - 像素探测（canvas-pixel-probe 同法，非空场景全零判败）：three 渲染器未开
 *   preserveDrawingBuffer，但 SceneManager 帧循环连续 rAF 自续且先于探针注册，
 *   同帧回调序恒为 [three render → 探针读]；保留多帧采样窗口兜底。
 * - 绑定负载：页面 10Hz setInterval 注入持续驱动 rotation/position/color/visible，
 *   fps 测量在绑定热路径活动状态下进行。
 *
 * Engine swap notes: page.evaluate(fn, arg) becomes ft.evaluate(string) with
 * inlined constants (the driver channel is expression-string based); the
 * awaitPromise path resolves the returned Promises (launcher sets
 * awaitPromise: true). assertZeroPageErrors → kernel expectNoPageErrors.
 *
 * E5 T4 Wave 3 semantic rewrite: zero convertible gates — comment-only
 * adjudication. No bare testid root arrival gate exists: the only visibility
 * gate targets the `canvas` descendant of the demo root (a canvas/DPR/WebGL
 * internal target with no kernel cid anchor), the ready-wait polls the
 * `data-three-scene-state` attribute read, and the rAF/fps/pixel probes are
 * in-page evaluate probes (registered irreplaceable debt). No conversion
 * performed.
 */

const DEMO_TESTID = 'three-demo-canvas';
const FPS_FLOOR = 5;
const FPS_SAMPLE_MS = 2000;
const FPS_SAMPLES = 3;
const PIXEL_PROBE_FRAMES = 40;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function gotoReadyDemo(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1280, 800);
  await ft.goto('/#/three-canvas-demo');
  const container = ft.getByTestId(DEMO_TESTID);
  const deadline = Date.now() + 30_000;
  for (;;) {
    const state = (await container.attr('data-three-scene-state')) ?? '';
    if (state === 'ready') return;
    if (Date.now() > deadline) throw new Error(`three-canvas-perf: scene never ready (last=${state})`);
    await sleep(300);
  }
}

// ---- 1: demo scene really renders (hard gates + pixel probe) ----
async function testSceneRenders(ft: FtGlobal): Promise<void> {
  await gotoReadyDemo(ft);

  const canvas = ft.locator(`[data-testid="${DEMO_TESTID}"] canvas`);
  await ft.expectWeb(canvas).toBeVisible({ timeoutMs: 15_000 });
  const size = (await ft.evaluate(`(() => { const el = document.querySelector('[data-testid="${DEMO_TESTID}"] canvas'); return { w: el ? el.clientWidth : 0, h: el ? el.clientHeight : 0 }; })()`)) as { w: number; h: number };
  if (size.w <= 0) throw new Error('three-canvas-perf: canvas width must be non-zero');
  if (size.h <= 0) throw new Error('three-canvas-perf: canvas height must be non-zero');

  const rafAdvanced = await ft.evaluate(
    `new Promise((resolve) => { let settled = false; requestAnimationFrame(() => { settled = true; resolve(true); }); setTimeout(() => { if (!settled) resolve(false); }, 1000); })`,
  );
  if (!rafAdvanced) throw new Error('three-canvas-perf: rAF loop must advance');

  const probe = (await ft.evaluate(
    `new Promise((resolve) => {
      const canvasEl = document.querySelector('[data-testid="${DEMO_TESTID}"] canvas');
      if (!canvasEl) { resolve({ ok: false, reason: 'no-canvas', sampled: 0, nonZero: 0 }); return; }
      const gl = canvasEl.getContext('webgl2') || canvasEl.getContext('webgl');
      if (!gl || gl.isContextLost()) { resolve({ ok: false, reason: 'no-gl', sampled: 0, nonZero: 0 }); return; }
      const px = new Uint8Array(4);
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      let sampled = 0;
      let nonZero = 0;
      const frames = ${PIXEL_PROBE_FRAMES};
      const step = () => {
        const points = [[w >> 1, h >> 1], [w >> 2, h >> 2], [(3 * w) >> 2, h >> 2], [w >> 2, (3 * h) >> 2], [(3 * w) >> 2, (3 * h) >> 2]];
        for (const [x, y] of points) {
          gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          if (px[0] | px[1] | px[2] | px[3]) { nonZero++; break; }
        }
        sampled++;
        if (nonZero > 0 || sampled >= frames) {
          resolve({ ok: nonZero > 0, reason: nonZero > 0 ? 'pixel-confirmed' : 'fallback-all-zero', sampled, nonZero });
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    })`,
  )) as { ok: boolean; reason: string; sampled: number; nonZero: number };
  if (!probe.ok) throw new Error(`three-canvas-perf: pixel probe result: ${JSON.stringify(probe)}`);
  if (probe.reason !== 'pixel-confirmed') throw new Error(`three-canvas-perf: probe reason ${probe.reason} != pixel-confirmed`);

  await expectNoPageErrors(ft, 'three-canvas-perf:render');
}

// ---- 2: fps baseline under binding hot-path load (3 samples, max) ----
async function testFpsBaseline(ft: FtGlobal): Promise<void> {
  await gotoReadyDemo(ft);

  const samples = (await ft.evaluate(
    `new Promise((resolve) => {
      const results = [];
      const sampleMs = ${FPS_SAMPLE_MS};
      const count = ${FPS_SAMPLES};
      const runSample = () => {
        let frames = 0;
        const start = performance.now();
        const cb = () => {
          frames++;
          const elapsed = performance.now() - start;
          if (elapsed >= sampleMs) {
            results.push((frames * 1000) / elapsed);
            if (results.length >= count) resolve(results);
            else runSample();
          } else {
            requestAnimationFrame(cb);
          }
        };
        requestAnimationFrame(cb);
      };
      runSample();
    })`,
  )) as number[];

  if (!Array.isArray(samples) || samples.length !== FPS_SAMPLES) {
    throw new Error(`three-canvas-perf: expected ${FPS_SAMPLES} fps samples, got ${JSON.stringify(samples)}`);
  }
  const fpsMax = Math.max(...samples);
  if (!(fpsMax > FPS_FLOOR)) {
    throw new Error(`three-canvas-perf: max fps ${fpsMax.toFixed(1)} must exceed floor ${FPS_FLOOR} (samples=${samples.map((f) => f.toFixed(1)).join(' / ')})`);
  }
  await expectNoPageErrors(ft, 'three-canvas-perf:fps');
}

export default async function threeCanvasPerf(ft: FtGlobal): Promise<{ cases: number }> {
  await testSceneRenders(ft);
  await testFpsBaseline(ft);
  await expectNoPageErrors(ft, 'three-canvas-perf');
  return { cases: 2 };
}
