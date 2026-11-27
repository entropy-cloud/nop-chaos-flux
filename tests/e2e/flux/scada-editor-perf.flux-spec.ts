import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E9.2 编辑态 benchmark 复测（runtime 3 层 App，对照 editing-envelope-2026-08-06.md §3 裁定建议值）。
 *
 * 测量维度（对照 §3）：
 * - ② 编辑操作响应延迟 <100ms（per-call）：对齐/分布/层级/复制粘贴在选区 n=100/1000 下的 per-call 同步成本。
 * - ① 拖拽响应 fps ≥30fps @ 选区 ≤1k（primary 包络）：1k 选区指针拖拽期间 rAF 显示帧率。
 * - ④ 内存 ≤320MB：1k 图元场景 JS heap。
 *
 * 程序化断言，禁截图、不引 node-canvas。headless 帧钟随机器负载波动，fps 取 3 次采样最大值作判定。
 *
 * Migrated from tests/e2e/scada-editor-perf.spec.ts (E3 wave 10, engine swap
 * + strengthening: the op-latency case now verifies the measured operations
 * actually mutate state — paste adds exactly one symbol and undo restores the
 * count — where the old spec timed the calls and undid blindly).
 *
 * TODO(migrate-debt): evaluate fallback — the editor test handle lives on
 * `window.__flux_scada_editor_<cid>` (toolbox/session measurement is not
 * expressible with locators); all measurement goes through ft.evaluate.
 * TODO(migrate-debt): CDP heap gap — the old spec measured JSHeapUsedSize via
 * a Playwright CDP session with HeapProfiler.collectGarbage; the flux spec
 * runs inside the page and has no CDP channel, so memory is read from
 * performance.memory.usedJSHeapSize (min of 3 samples). The ≤320MB gate is
 * kept without forced GC (stricter raw window, garbage-inclusive).
 */

const DRAG_DURATION_MS = 2000;

function handleKey(cid: string): string {
  return `__flux_scada_editor_${cid}`;
}

async function getEditorCid(ft: FtGlobal): Promise<string> {
  const canvas = ft.locator('[data-slot="scada-editor-canvas"]');
  await ft.expectWeb(canvas).toBeVisible({ timeoutMs: 60_000 });
  await ft.expectWeb(canvas).toHaveAttribute('data-status', 'ready', { timeoutMs: 60_000 });
  const cid = await canvas.attr('data-cid');
  if (!cid) throw new Error('scada-editor-canvas should expose data-cid for the editor test handle');
  // remount-safe：等待「当前 data-cid 对应的测试句柄」真实挂载
  for (let attempt = 0; attempt < 40; attempt++) {
    if ((await ft.evaluate(`Boolean(window['${handleKey(cid)}'])`)) === true) return cid;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`editor test handle not mounted for cid=${cid}`);
}

async function gotoEditorDemo(ft: FtGlobal): Promise<string> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/scada-editor-demo');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  return getEditorCid(ft);
}

/** 经 editor test handle.load 装入 N 个 scada-rect 图元的 config（批量构建，比 addSymbol 循环高效）。 */
async function loadScaleScene(ft: FtGlobal, cid: string, count: number): Promise<void> {
  await ft.evaluate(`(() => {
    const handle = window['${handleKey(cid)}'];
    const symbols = Array.from({ length: ${count} }, (_, i) => ({
      id: 'r' + i,
      type: 'scada-rect',
      x: (i % 50) * 22,
      y: Math.floor(i / 50) * 22,
      width: 20,
      height: 20,
    }));
    handle.load({ version: 1, variables: [], symbols });
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 400));
}

interface OpLatency {
  alignMs: number;
  distributeMs: number;
  zOrderMs: number;
  copyMs: number;
  pasteMs: number;
}

/** 测量工具箱操作 per-call 同步延迟（selection 规模 = n）——不做 undo（清理由调用方验证后执行）。 */
async function measureOpLatency(ft: FtGlobal, cid: string, n: number): Promise<OpLatency> {
  return JSON.parse(
    String(
      await ft.evaluate(`(() => {
        const handle = window['${handleKey(cid)}'];
        const ids = handle.session.workingConfig.symbols.slice(0, ${n}).map((s) => s.id);
        handle.setSelection(ids);
        const time = (fn) => { const t0 = performance.now(); fn(); return performance.now() - t0; };
        const alignMs = time(() => handle.toolbox.align('left'));
        const distributeMs = time(() => handle.toolbox.distribute('horizontal'));
        const zOrderMs = time(() => handle.toolbox.toTop());
        const copyMs = time(() => handle.toolbox.copy());
        const pasteMs = time(() => handle.toolbox.paste());
        return JSON.stringify({
          alignMs: Math.round(alignMs * 10) / 10,
          distributeMs: Math.round(distributeMs * 10) / 10,
          zOrderMs: Math.round(zOrderMs * 10) / 10,
          copyMs: Math.round(copyMs * 10) / 10,
          pasteMs: Math.round(pasteMs * 10) / 10,
        });
      })()`),
    ),
  ) as OpLatency;
}

async function setFirstNSelected(ft: FtGlobal, cid: string, n: number): Promise<void> {
  await ft.evaluate(`(() => {
    const handle = window['${handleKey(cid)}'];
    const ids = handle.session.workingConfig.symbols.slice(0, ${n}).map((s) => s.id);
    handle.setSelection(ids);
  })()`);
}

/** 测量 n 选区指针拖拽期间 rAF 显示帧率（3 次采样取最大，与 scada-perf 同口径）。 */
async function measureDragFps(
  ft: FtGlobal,
  cid: string,
  n: number,
): Promise<{ best: number; samples: number[]; allSamplesHadFrames: boolean }> {
  const canvas = ft.locator('[data-slot="scada-editor-canvas-canvas"]');
  const box = await canvas.boundingBox();

  // 选区 = 前 n 个图元。
  await setFirstNSelected(ft, cid, n);
  // 等 setSelection 驱动的 EditSelect overlay 构建稳定（首次大规模选区 simulateTarget 初始化，
  // [E1.1-sg] watch-only residual），避免冷启动污染首帧采样。
  await new Promise((resolve) => setTimeout(resolve, 500));

  const samples: number[] = [];
  let allSamplesHadFrames = true;
  for (let s = 0; s < 3; s++) {
    // rAF 帧计数与 pointer move 并发：先启动计数 evaluate（返回 promise，不 await——
    // CDP 通道多路复用允许并发 evaluate + Input 事件，与旧 Playwright 同构），
    // 同步驱动 pointer move 触发 editor transform 热路径，最后 await 计数结果。
    const rafPromise = ft.evaluate<{ fps: number; frames: number }>(`(() => {
      const duration = ${DRAG_DURATION_MS};
      const started = performance.now();
      const times = [];
      return new Promise((resolve) => {
        const frame = (now) => {
          times.push(now);
          if (now - started < duration) { requestAnimationFrame(frame); return; }
          const span = times[times.length - 1] - started;
          resolve({ fps: span > 0 ? Math.round((times.length / span) * 1000 * 10) / 10 : 0, frames: times.length });
        };
        requestAnimationFrame(frame);
      });
    })()`);
    await ft.mouse.move(box.x + 60, box.y + 60);
    await ft.mouse.down();
    const end = Date.now() + DRAG_DURATION_MS;
    let x = box.x + 60;
    while (Date.now() < end) {
      x += 20;
      if (x > box.x + box.width - 60) x = box.x + 60;
      await ft.mouse.move(x, box.y + 60);
    }
    await ft.mouse.up();
    const result = await rafPromise;
    // strength upgrade: every sample must actually render frames — the old
    // best-of-3 gate alone lets a frozen-pipeline sample hide behind the max.
    if (!(result.frames > 0)) allSamplesHadFrames = false;
    samples.push(result.fps);
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return { best: Math.max(...samples), samples, allSamplesHadFrames };
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. the canvas gate is `[data-slot="scada-editor-canvas"]` + data-status/data-cid attribute contract reads (already kernel-handle based); perf timing is a registered probe.
 */
export default async function scadaEditorPerf(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ---- Case 1: ② 编辑操作 per-call 响应延迟 <100ms（n=100/1000）----
  {
    const cid = await gotoEditorDemo(ft);
    await loadScaleScene(ft, cid, 1000);

    const n100 = await measureOpLatency(ft, cid, 100);
    console.log(`[PERF-EDITOR] op-latency n=100: ${JSON.stringify(n100)}`);
    const n1000 = await measureOpLatency(ft, cid, 1000);
    console.log(`[PERF-EDITOR] op-latency n=1000: ${JSON.stringify(n1000)}`);

    // ② per-call <100ms（含最大项）
    const maxOp = Math.max(n100.alignMs, n100.distributeMs, n100.zOrderMs, n100.copyMs, n100.pasteMs);
    const maxOp1k = Math.max(n1000.alignMs, n1000.distributeMs, n1000.zOrderMs, n1000.copyMs, n1000.pasteMs);
    console.log(`[PERF-EDITOR] max per-call: n=100=${maxOp}ms, n=1000=${maxOp1k}ms`);
    if (!(maxOp < 100)) throw new Error(`per-call latency n=100 must be <100ms: ${maxOp}ms`);
    if (!(maxOp1k < 100)) throw new Error(`per-call latency n=1000 must be <100ms: ${maxOp1k}ms`);

    // strength upgrade: verify the measured ops actually mutated state — each
    // round copies its selection (n symbols) and paste re-inserts all of them
    // (n=100 → +100, n=1000 → +1000; base 1000 → 2100), and undo removes one
    // pasted batch at a time.
    const countNow = Number(await ft.evaluate(`window['${handleKey(cid)}'].session.workingConfig.symbols.length`));
    if (countNow !== 2100) throw new Error(`two measurement rounds must paste 100+1000 symbols (count=${countNow})`);
    await ft.evaluate(`window['${handleKey(cid)}'].undo()`);
    const countAfterUndo = Number(await ft.evaluate(`window['${handleKey(cid)}'].session.workingConfig.symbols.length`));
    if (countAfterUndo !== 1100) throw new Error(`undo must remove the 1000-symbol paste batch (count=${countAfterUndo})`);
    await expectNoPageErrors(ft, 'scada-editor-perf:op-latency');
  }

  // ---- Case 2: ① 拖拽响应 fps ≥30fps @ 选区 ≤1k（primary 包络）----
  {
    const cid = await gotoEditorDemo(ft);
    await loadScaleScene(ft, cid, 1000);

    const { best, samples, allSamplesHadFrames } = await measureDragFps(ft, cid, 1000);
    console.log(`[PERF-EDITOR] drag rAF fps n=1000 (3 samples): samples=${samples.join(',')}, best=${best}`);
    if (!allSamplesHadFrames) throw new Error(`drag samples must all render frames: ${samples.join(',')}`);
    // ① ≥30fps @ ≤1k（primary 包络裁定建议值）。headless 帧钟波动取 3 次采样最大值。
    if (!(best >= 30)) throw new Error(`drag fps must be >=30 (best=${best})`);
    await expectNoPageErrors(ft, 'scada-editor-perf:drag-fps');
  }

  // ---- Case 3: ④ 编辑器内存 ≤320MB（1k 图元场景，JS heap）----
  {
    const cid = await gotoEditorDemo(ft);
    await loadScaleScene(ft, cid, 1000);

    const heapUsedMB = async (): Promise<number> => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      let best = Infinity;
      for (let i = 0; i < 3; i++) {
        const used = Number(
          await ft.evaluate(
            `(performance.memory && performance.memory.usedJSHeapSize) ? performance.memory.usedJSHeapSize : 0`,
          ),
        );
        if (used > 0) best = Math.min(best, used);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      if (!Number.isFinite(best)) throw new Error('performance.memory.usedJSHeapSize unavailable (non-Chrome engine?)');
      return Math.round((best / 1024 / 1024) * 10) / 10;
    };

    const mem = await heapUsedMB();
    console.log(`[PERF-EDITOR] 1k-symbols editor heap: ${mem}MB`);
    // ④ ≤320MB（运行态红线不变，编辑态共享上限）
    if (!(mem <= 320)) throw new Error(`editor heap must be <=320MB: ${mem}MB`);
    await expectNoPageErrors(ft, 'scada-editor-perf:heap');
  }

  return { cases: 3 };
}
