import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * 559 Phase 3 scada-gallery 冒烟：三行业场景（水处理/配电/灌装）挂载 + 实时数据驱动 +
 * 告警联动 + 句柄轨远程控制。程序化断言（测试句柄/属性面），无截图断言。
 *
 * Migrated from tests/e2e/scada-gallery.spec.ts (E3 wave 10, engine swap +
 * expect.poll → explicit retry loops + stability gate, assertTrackedPageErrors →
 * kernel white-box expectNoPageErrors; assertScadaCanvasRendered helper
 * re-implemented on ft.evaluate — same hard gates: real <canvas> element,
 * non-zero box, forceRender frame count > 0, T5 non-empty-scene all-zero-pixel
 * failure).
 *
 * TODO(migrate-debt): evaluate fallback — the scada test handle lives on
 * `window.__flux_scada_<cid>` and its assertions (symbol type sets, point-table
 * reads, canvas pixel probes) are not expressible with locators; every read
 * goes through ft.evaluate with page-side JSON.stringify.
 *
 * Strength upgrades vs the Playwright oracle:
 * 1. water case: live simulator values asserted as finite numbers within
 *    [0, 100] with >= 2 distinct samples (old spec only checked "changed once").
 * 2. power case: breaker F3 initial state asserted to be 0 (open) before the
 *    close button is exercised (old spec never checked the initial state).
 * 3. filling case: low-level injection asserted through the point table
 *    (lowTank === 1) in addition to the alarm-banner DOM visibility.
 */

const CANVAS_SEL = '[data-slot="scada-canvas"]';

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/** expect.poll replacement: retry an ft.evaluate probe (JSON/number/string) until pred holds. */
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
    await sleep(1000);
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 }).catch(() => undefined);
  }
}

interface CanvasAssertResult {
  tag: string;
  width: number;
  height: number;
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
            return JSON.stringify({ tag: canvasEl.tagName, width: box.width, height: box.height, renderFrames, pixelProbe, symbolCount });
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
async function openGallery(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator(CANVAS_SEL)).not.toBeVisible();
  await ft.goto('/#/scada-gallery');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
}

/** Test-handle point-table read (window.__flux_scada_<cid>.getPointValue). */
async function readPoint(ft: FtGlobal, cid: string, pointId: string): Promise<number | undefined> {
  const raw = String(
    await ft.evaluate(
      `(() => { const h = window['__flux_scada_${cid}']; const v = h && h.getPointValue ? h.getPointValue('${pointId}') : undefined; return v === undefined ? 'undef' : String(v); })()`,
    ),
  );
  return raw === 'undef' ? undefined : Number(raw);
}

async function readSymbolTypes(ft: FtGlobal, cid: string): Promise<string[]> {
  const raw = String(
    await ft.evaluate(
      `(() => { const h = window['__flux_scada_${cid}']; return JSON.stringify(h.engine.getSymbols().map((s) => String(s.definition && s.definition.type))); })()`,
    ),
  );
  return JSON.parse(raw) as string[];
}


/**
 * E5 T4 Wave 8 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are [data-slot="scada-canvas"] handles (already kernel-handle face) and scada-gallery-* BUTTONs consumed as real-input clicks; the alarm-banner root is conditional (probe 2026-11-27: not present pre-interaction, timedOut). Phase 3 terminal adjudication.
 */

export default async function scadaGallery(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: water scene mounts with expanded symbols and live simulator values ──
  await openGallery(ft);
  const cid = await getScadaCid(ft);
  await assertScadaCanvasRendered(ft, cid, 'gallery water scene');

  const types = await readSymbolTypes(ft, cid);
  for (const expected of [
    'scada-device-tank',
    'scada-device-gate-valve',
    'scada-device-check-valve',
    'scada-pipe-elbow',
    'scada-pipe-tee',
    'scada-instrument-trend',
    'scada-instrument-numeric',
    'scada-sensor-control-alarm-light',
  ]) {
    if (!types.includes(expected)) {
      throw new Error(`water scene should use ${expected}; types=${JSON.stringify(types)}`);
    }
  }

  // 实时数据：flux 轨模拟器驱动点表（液位随 tick 变化；正弦周期 16s，固定采样窗
  // 可能取到同相位值 → 页内采样环直到出现两个不同值）。
  // 升级点：采样值必须是 [0,100] 内的有限数值且至少两个不同采样（旧 spec 只断言「至少变过一次」）。
  const levelA = await readPoint(ft, cid, 'wetWellLevel');
  if (levelA === undefined || !Number.isFinite(levelA)) {
    throw new Error(`wetWellLevel should be a finite number, got ${levelA}`);
  }
  const samples = await pollProbe<number[]>(
    ft,
    `(() => new Promise((resolve) => {
      const h = window['__flux_scada_${cid}'];
      const out = [h.getPointValue('wetWellLevel')];
      let n = 0;
      const iv = setInterval(() => {
        n += 1;
        out.push(h.getPointValue('wetWellLevel'));
        if (out.length >= 4 || n > 12) { clearInterval(iv); resolve(JSON.stringify(out)); }
      }, 1000);
    }))()`,
    (arr: number[]) => arr.length >= 4 && new Set(arr.filter((v) => Number.isFinite(v))).size >= 2,
    'wetWellLevel should change over the simulator tick (>=2 distinct samples)',
    30_000,
  );
  for (const v of samples) {
    if (!Number.isFinite(v) || v < 0 || v > 100) {
      throw new Error(`wetWellLevel sample ${v} should be a finite number in [0, 100]`);
    }
  }

  // 句柄轨远程控制：故障注入按钮 → 点表写穿
  await ft.getByTestId('scada-gallery-water-pump-a-fault').click();
  await pollProbe<number>(
    ft,
    `(() => { const v = window['__flux_scada_${cid}'].getPointValue('pumpA'); return v === undefined ? 'undef' : String(v); })()`,
    (v) => v === 2,
    'pumpA should be 2 after fault injection',
    10_000,
  );
  await expectNoPageErrors(ft, 'scada-gallery:water');

  // ── Case 2: power scene mounts breakers/transformer; handle rail toggles breaker states ──
  await openGallery(ft);
  await ft.getByTestId('scada-gallery-scene-power').click();
  const powerCid = await getScadaCid(ft);
  await assertScadaCanvasRendered(ft, powerCid, 'gallery power scene');

  const powerTypes = await readSymbolTypes(ft, powerCid);
  if (!powerTypes.includes('scada-elec-breaker')) {
    throw new Error(`power scene should use scada-elec-breaker; types=${JSON.stringify(powerTypes)}`);
  }
  if (!powerTypes.includes('scada-elec-transformer')) {
    throw new Error(`power scene should use scada-elec-transformer; types=${JSON.stringify(powerTypes)}`);
  }

  // 升级点：合闸前先断言 F3 馈线初始分闸（0）——旧 spec 从不校验初始状态。
  const brkF3Before = await readPoint(ft, powerCid, 'brkF3');
  if (brkF3Before !== 0) {
    throw new Error(`brkF3 should start open (0), got ${brkF3Before}`);
  }
  await ft.getByTestId('scada-gallery-power-brk-f3-close').click();
  await pollProbe<number>(
    ft,
    `(() => { const v = window['__flux_scada_${powerCid}'].getPointValue('brkF3'); return v === undefined ? 'undef' : String(v); })()`,
    (v) => v === 1,
    'brkF3 should be 1 after close',
    10_000,
  );
  await expectNoPageErrors(ft, 'scada-gallery:power');

  // ── Case 3: filling scene runs level cycle with alarm banner linkage ──
  await openGallery(ft);
  await ft.getByTestId('scada-gallery-scene-filling').click();
  const fillingCid = await getScadaCid(ft);
  await assertScadaCanvasRendered(ft, fillingCid, 'gallery filling scene');

  const fillingTypes = await readSymbolTypes(ft, fillingCid);
  if (!fillingTypes.includes('scada-device-conveyor')) {
    throw new Error(`filling scene should use scada-device-conveyor; types=${JSON.stringify(fillingTypes)}`);
  }
  if (!fillingTypes.includes('scada-device-tank')) {
    throw new Error(`filling scene should use scada-device-tank; types=${JSON.stringify(fillingTypes)}`);
  }

  // 液位告警联动加速观测：经测试钩子注入低液位（18%）→ 下一 tick lowTank=1 → 页内告警横幅
  await ft.evaluate(`(() => { window.__scadaGallery.set('tankLevel', 18); })()`);
  await ft.expectWeb(ft.getByTestId('scada-gallery-alarm-banner')).toBeVisible({ timeoutMs: 20_000 });
  // 升级点：横幅 DOM 可见之外，点表联动 lowTank 也必须写穿为 1（数据面 + DOM 面双断言）。
  await pollProbe<number>(
    ft,
    `(() => { const v = window['__flux_scada_${fillingCid}'].getPointValue('lowTank'); return v === undefined ? 'undef' : String(v); })()`,
    (v) => v === 1,
    'lowTank should be 1 after low-level injection',
    10_000,
  );
  await expectNoPageErrors(ft, 'scada-gallery:filling');

  return { cases: 3 };
}
