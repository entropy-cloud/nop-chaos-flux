import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Plan 470 (visual-quality V0) — smoke proof for the programmatic visual
 * assertion toolchain (the toolchain's own regression gate: every helper
 * channel demonstrates its pass path, and the painted-probe failure path,
 * against a real browser).
 *
 * Migrated from tests/e2e/visual-assert-helpers.spec.ts (E3 Wave 11, engine
 * swap). The Playwright helper functions become their in-page equivalents on
 * the ft channel: computed-style/CSS-var reads via evaluate, canvas pixel
 * probes via the same 2d/webgl sampling logic inlined, and the diagnostic
 * screenshot artifact via the kernel ft.screenshot S2 pipeline (content-hash
 * presence replaces the Playwright file-exists check — same contract: the
 * capture channel produces a reusable artifact; never a pass/fail criterion
 * beyond this smoke proof).
 */

async function mountProbeRoot(ft: FtGlobal): Promise<void> {
  await ft.evaluate(`(() => {
    let root = document.querySelector('[data-vqa-probe-root]');
    if (!root) {
      root = document.createElement('div');
      root.setAttribute('data-vqa-probe-root', '');
      document.body.appendChild(root);
    }
    root.innerHTML = '';
  })()`);
}

// ---- 1: computed-style + token helpers on #/flux-basic ----
async function testComputedStyleHelpers(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/flux-basic');
  await ft.expectWeb(ft.locator('.nop-page').first()).toBeVisible({ timeoutMs: 20_000 });

  // 令牌已定义：主题层必须提供 --background（V1 dark 工作的首要探测器）
  const backgroundToken = String(
    await ft.evaluate(`(() => getComputedStyle(document.documentElement).getPropertyValue('--background').trim())()`),
  );
  if (backgroundToken.length === 0) throw new Error('vqa: CSS variable --background must be declared by the active theme');

  // 页面背景已着色：playground 的 app 背景是渐变栈，落在 :root(html) 的 background-image 上
  const appBackground = String(
    await ft.evaluate(`(() => getComputedStyle(document.documentElement).getPropertyValue('background-image').trim())()`),
  );
  if (!appBackground.toLowerCase().includes('gradient')) {
    throw new Error(`vqa: app background-image not a gradient stack (got ${appBackground.slice(0, 60)})`);
  }

  // 字面色通道：实体控件（表单按钮）背景非透明（canonical color probe 同法）
  const canonical = (await ft.evaluate(`(() => {
    const el = document.querySelector('button');
    if (!el) return null;
    const doc = el.ownerDocument;
    const probe = doc.createElement('span');
    doc.body.appendChild(probe);
    const banned = 'rgba(0, 0, 0, 0)';
    probe.style.color = banned;
    const bannedCanon = doc.defaultView.getComputedStyle(probe).color;
    probe.style.color = doc.defaultView.getComputedStyle(el).getPropertyValue('background-color');
    const actualCanon = doc.defaultView.getComputedStyle(probe).color;
    probe.remove();
    return { actualCanon, bannedCanon };
  })()`)) as { actualCanon: string; bannedCanon: string } | null;
  if (!canonical) throw new Error('vqa: no button found on flux-basic');
  if (canonical.actualCanon === canonical.bannedCanon) {
    throw new Error('vqa: button background-color must not equal banned transparent color');
  }
  await expectNoPageErrors(ft, 'vqa:computed-style');
}

// ---- 2+3: canvas pixel probes (2d + webgl, painted → non-zero) ----
async function testCanvasProbe2d(ft: FtGlobal): Promise<void> {
  await mountProbeRoot(ft);
  await ft.evaluate(`(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2d context unavailable');
    ctx.fillStyle = 'rgb(255, 0, 0)';
    ctx.fillRect(0, 0, 64, 64);
    document.querySelector('[data-vqa-probe-root]').appendChild(canvas);
  })()`);
  const probe = (await ft.evaluate(`(() => {
    const root = document.querySelector('[data-vqa-probe-root]');
    const canvas = root ? root.querySelector('canvas') : null;
    if (!canvas) return { result: 'no-canvas', mode: null, probed: 0 };
    const ctx = canvas.getContext('2d');
    if (!ctx) return { result: 'no-2d', mode: null, probed: 0 };
    const points = [[32, 32], [16, 16], [48, 16], [16, 48], [48, 48]];
    let nonZero = 0;
    let probed = 0;
    for (const [x, y] of points) {
      const d = ctx.getImageData(x, y, 1, 1).data;
      probed++;
      if (d[0] | d[1] | d[2] | d[3]) { nonZero++; break; }
    }
    return { result: nonZero > 0 ? 'non-zero-pixels' : 'all-zero', mode: '2d', probed };
  })()`)) as { result: string; mode: string | null; probed: number };
  if (probe.result !== 'non-zero-pixels') throw new Error(`vqa: 2d probe result ${probe.result}`);
  if (probe.mode !== '2d') throw new Error(`vqa: 2d probe mode ${probe.mode}`);
  if (probe.probed !== 1) throw new Error(`vqa: 2d probe probed ${probe.probed} != 1`);
  await expectNoPageErrors(ft, 'vqa:probe-2d');
}

async function testCanvasProbeWebgl(ft: FtGlobal): Promise<void> {
  await mountProbeRoot(ft);
  // preserveDrawingBuffer:true keeps the framebuffer valid across tasks so a
  // separate evaluate call can sample it; live three.js canvases (default
  // false) must be probed in the same task that triggers the frame.
  await ft.evaluate(`(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true });
    if (!gl) throw new Error('webgl context unavailable');
    gl.clearColor(0, 0.5, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    document.querySelector('[data-vqa-probe-root]').appendChild(canvas);
  })()`);
  const probe = (await ft.evaluate(`(() => {
    const root = document.querySelector('[data-vqa-probe-root]');
    const canvas = root ? root.querySelector('canvas') : null;
    if (!canvas) return { result: 'no-canvas', mode: null };
    const gl = canvas.getContext('webgl');
    if (!gl) return { result: 'no-webgl', mode: null };
    const px = new Uint8Array(4);
    const points = [[32, 32], [16, 16], [48, 16], [16, 48], [48, 48]];
    let nonZero = 0;
    for (const [x, y] of points) {
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (px[0] | px[1] | px[2] | px[3]) { nonZero++; break; }
    }
    return { result: nonZero > 0 ? 'non-zero-pixels' : 'all-zero', mode: 'webgl' };
  })()`)) as { result: string; mode: string | null };
  if (probe.result !== 'non-zero-pixels') throw new Error(`vqa: webgl probe result ${probe.result}`);
  if (probe.mode !== 'webgl') throw new Error(`vqa: webgl probe mode ${probe.mode}`);
  await expectNoPageErrors(ft, 'vqa:probe-webgl');
}

// ---- 4: blank canvas reports all-zero and fails the strict painted probe ----
async function testCanvasProbeFailurePath(ft: FtGlobal): Promise<void> {
  await mountProbeRoot(ft);
  await ft.evaluate(`(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    document.querySelector('[data-vqa-probe-root]').appendChild(canvas);
  })()`);
  const probe = (await ft.evaluate(`(() => {
    const root = document.querySelector('[data-vqa-probe-root]');
    const canvas = root ? root.querySelector('canvas') : null;
    if (!canvas) return { result: 'no-canvas' };
    const gl = canvas.getContext('webgl');
    const px = new Uint8Array(4);
    const w = gl ? gl.drawingBufferWidth : 64;
    const h = gl ? gl.drawingBufferHeight : 64;
    let nonZero = 0;
    const points = [[w >> 1, h >> 1], [w >> 2, h >> 2], [(3 * w) >> 2, h >> 2], [w >> 2, (3 * h) >> 2], [(3 * w) >> 2, (3 * h) >> 2]];
    for (const [x, y] of points) {
      if (gl) { gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (px[0] | px[1] | px[2] | px[3]) { nonZero++; break; } }
    }
    return { result: nonZero > 0 ? 'non-zero-pixels' : 'all-zero' };
  })()`)) as { result: string };
  if (probe.result !== 'all-zero') throw new Error(`vqa: blank canvas probe result ${probe.result} != all-zero`);

  // Strict painted-probe failure path: expectCanvasPainted must REJECT on the
  // all-zero canvas (fail-as-expected discriminator — inverted here).
  const strict = (await ft.evaluate(
    `new Promise((resolve) => {
      const root = document.querySelector('[data-vqa-probe-root]');
      const canvas = root ? root.querySelector('canvas') : null;
      if (!canvas) { resolve({ rejected: true }); return; }
      const gl = canvas.getContext('webgl');
      const ctx = canvas.getContext('2d');
      const sample = () => {
        let nonZero = 0;
        if (gl) {
          const px = new Uint8Array(4);
          const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
          for (const [x, y] of [[w >> 1, h >> 1], [w >> 2, h >> 2]]) {
            gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            if (px[0] | px[1] | px[2] | px[3]) { nonZero++; break; }
          }
        }
        if (!nonZero && ctx) {
          const d = ctx.getImageData(32, 32, 1, 1).data;
          if (d[0] | d[1] | d[2] | d[3]) nonZero++;
        }
        return nonZero > 0;
      };
      if (sample()) { resolve({ rejected: false }); return; }
      // allow a few frames before concluding all-zero (multi-frame window)
      let frames = 0;
      const step = () => {
        frames++;
        if (sample()) { resolve({ rejected: false }); return; }
        if (frames >= 5) { resolve({ rejected: true }); return; }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    })`,
  )) as { rejected: boolean };
  if (!strict.rejected) throw new Error('vqa: strict painted probe did NOT reject the blank canvas — fail-as-expected path broken');
  await expectNoPageErrors(ft, 'vqa:probe-failure-path');
}

// ---- 5: captureVisualEvidence — the diagnostic screenshot channel produces an artifact ----
async function testCaptureEvidence(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1024, 768);
  await ft.goto('/#/flux-basic');
  await ft.expectWeb(ft.locator('.nop-page').first()).toBeVisible({ timeoutMs: 20_000 });
  const shot = (await ft.screenshot({ tag: 'vqa:capture-evidence' })) as
    | { screenshotId?: string; hash?: string; data?: string; webpBase64?: string }
    | undefined;
  if (!shot) throw new Error('vqa: ft.screenshot returned no artifact');
  const hasPayload = Boolean(shot.hash || shot.data || shot.webpBase64 || shot.screenshotId);
  if (!hasPayload) throw new Error(`vqa: screenshot artifact has no payload: ${JSON.stringify(Object.keys(shot))}`);
  // content-addressed reuse contract: a second capture of the unchanged DOM
  // must succeed through the incremental channel (hash stable or reuse marked)
  const shot2 = (await ft.screenshot({ tag: 'vqa:capture-evidence' })) as { hash?: string } | undefined;
  if (!shot2) throw new Error('vqa: second screenshot returned no artifact');
  if (shot.hash && shot2.hash && shot.hash !== shot2.hash) {
    throw new Error('vqa: identical DOM produced different content hashes');
  }
  await expectNoPageErrors(ft, 'vqa:capture-evidence');
}


/**
 * E5 T4 Wave 7 semantic rewrite adjudication: zero converted sites in this
 * spec. arrival gates are `.nop-page` app-chrome handles; the spec body is the visual-assert helper whitelist channel itself (screenshot/hash class).
 */
export default async function visualAssertHelpers(ft: FtGlobal): Promise<{ cases: number }> {
  await testComputedStyleHelpers(ft);
  await testCanvasProbe2d(ft);
  await testCanvasProbeWebgl(ft);
  await testCanvasProbeFailurePath(ft);
  await testCaptureEvidence(ft);
  await expectNoPageErrors(ft, 'vqa');
  return { cases: 5 };
}
