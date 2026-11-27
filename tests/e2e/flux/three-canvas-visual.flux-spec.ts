import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Plan 473 (visual-quality V3) — three-canvas interaction & visual assertions.
 *
 * Migrated from tests/e2e/three-canvas-visual.spec.ts (E3 Wave 11, engine swap).
 * Pass/fail stays programmatic: DOM presence, geometry, and scene/renderer
 * state via the dev-only `window.__flux_three_handles` observability handles;
 * screenshots are never a criterion (AGENTS.md 2026-08-28 policy).
 * - expect.poll → explicit retry loop.
 * - assertTrackedPageErrors → kernel expectNoPageErrors per session.
 * Strength upgrades: session-scoped kernel error gate on every case.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openDemo(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/three-canvas-demo');
  await ft.expectWeb(ft.getByTestId('three-demo-canvas')).toBeVisible({ timeoutMs: 30_000 });
  {
    const deadline = Date.now() + 30_000;
    let state = '';
    for (;;) {
      state = (await ft.getByTestId('three-demo-canvas').attr('data-three-scene-state')) ?? '';
      if (state === 'ready') break;
      if (Date.now() > deadline) throw new Error(`three-canvas-visual: scene never ready (last=${state})`);
      await sleep(300);
    }
  }
}

async function threeHandleState(ft: FtGlobal, body: string): Promise<unknown> {
  // body is a statement list (its own returns); wrapped here as a single IIFE
  // expression so the page-side evaluate `return (expr)` path compiles it.
  const expr = `(() => { const manager = window.__flux_three_handles && window.__flux_three_handles['three-demo-canvas']; ${body.replace(/__MANAGER__/g, 'manager')} })()`;
  return ft.evaluate(expr);
}

// ---- 01: container height comes from the schema height prop ----
async function testHeightProp(ft: FtGlobal): Promise<void> {
  await openDemo(ft);
  const box = await ft.getByTestId('three-demo-canvas').boundingBox();
  // 62vh of the 900px viewport ≈ 558px — the prop value wins over the legacy
  // 400px inline default
  if (box.height <= 400) throw new Error(`three-canvas-visual: height ${box.height} <= 400 (default not overridden)`);
  if (box.height > 561) throw new Error(`three-canvas-visual: height ${box.height} > 561 (prop mismatch)`);
  await expectNoPageErrors(ft, 'three-canvas-visual:height');
}

// ---- 02: real hover — pointermove raises onObjectHover ----
async function testHover(ft: FtGlobal): Promise<void> {
  await openDemo(ft);
  const box = await ft.getByTestId('three-demo-canvas').boundingBox();
  // sweep a grid over the canvas; hover enter dispatches onObjectHover →
  // showToast → env.notify → the visible notify surface
  for (let gx = 1; gx <= 6; gx += 1) {
    for (let gy = 1; gy <= 6; gy += 1) {
      await ft.mouse.move(box.x + (box.width * gx) / 7, box.y + (box.height * gy) / 7);
      await sleep(60);
    }
  }
  {
    const deadline = Date.now() + 10_000;
    let text = '';
    for (;;) {
      text = await ft.getByTestId('three-demo-notify').text();
      if (text.includes('悬停')) break;
      if (Date.now() > deadline) throw new Error(`three-canvas-visual: notify surface never showed 悬停 (last=${text.slice(0, 80)})`);
      await sleep(300);
    }
  }
  await expectNoPageErrors(ft, 'three-canvas-visual:hover');
}

// ---- 03: shadow wiring — renderer state + scene graph via debug handle ----
async function testShadowWiring(ft: FtGlobal): Promise<void> {
  await openDemo(ft);
  const state = (await threeHandleState(ft, `
    if (!__MANAGER__) return { present: false };
    const scene = __MANAGER__.getScene();
    const renderer = __MANAGER__.getRenderer();
    const ground = scene.getObjectByName('ground');
    const directional = scene.children.find((child) => child.type === 'DirectionalLight' && child.castShadow);
    return {
      present: true,
      shadowMapEnabled: renderer && renderer.shadowMap ? renderer.shadowMap.enabled : false,
      groundName: ground ? ground.name : null,
      groundReceiveShadow: Boolean(ground && ground.receiveShadow),
      directionalInScene: Boolean(directional),
      targetInScene: Boolean(directional && directional.target && directional.target.parent),
    };
  `)) as {
    present: boolean;
    shadowMapEnabled?: boolean;
    groundName?: string | null;
    groundReceiveShadow?: boolean;
    directionalInScene?: boolean;
    targetInScene?: boolean;
  };
  if (!state.present) throw new Error('three-canvas-visual: __flux_three_handles handle missing');
  if (!state.shadowMapEnabled) throw new Error('three-canvas-visual: shadowMap not enabled');
  if (state.groundName !== 'ground') throw new Error(`three-canvas-visual: ground name ${state.groundName}`);
  if (!state.groundReceiveShadow) throw new Error('three-canvas-visual: ground does not receive shadow');
  if (!state.directionalInScene) throw new Error('three-canvas-visual: shadow-casting DirectionalLight missing');
  if (!state.targetInScene) throw new Error('three-canvas-visual: directional light target not in scene');
  await expectNoPageErrors(ft, 'three-canvas-visual:shadows');
}

// ---- 04: error state — broken url shows built-in error UI with retry ----
async function testErrorState(ft: FtGlobal): Promise<void> {
  await openDemo(ft);
  const errorCanvas = ft.getByTestId('three-demo-error-canvas');
  await ft.expectWeb(errorCanvas).toBeVisible({ timeoutMs: 30_000 });
  {
    const deadline = Date.now() + 30_000;
    let state = '';
    for (;;) {
      state = (await errorCanvas.attr('data-three-scene-state')) ?? '';
      if (state === 'error') break;
      if (Date.now() > deadline) throw new Error(`three-canvas-visual: error scene state never reached (last=${state})`);
      await sleep(300);
    }
  }
  await ft.expectWeb(errorCanvas.locator('[data-slot="three-canvas-error"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(errorCanvas.locator('[data-slot="three-canvas-retry"]')).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'three-canvas-visual:error-state');
}

// ---- 05: AI generation entry — canned provider applies a schema ----
async function testAiGenerate(ft: FtGlobal): Promise<void> {
  await openDemo(ft);
  await ft.getByTestId('three-demo-ai-generate').click();
  await ft.expectWeb(ft.getByTestId('three-demo-ai-json')).toBeVisible({ timeoutMs: 15_000 });
  {
    const deadline = Date.now() + 15_000;
    let text = '';
    for (;;) {
      text = await ft.getByTestId('three-demo-ai-json').text();
      if (text.includes('generated-cube')) break;
      if (Date.now() > deadline) throw new Error(`three-canvas-visual: ai json never contained generated-cube (last=${text.slice(0, 80)})`);
      await sleep(300);
    }
  }
  // the generated scene replaced the demo canvas (model visible via handle)
  {
    const deadline = Date.now() + 15_000;
    let names: string[] = [];
    for (;;) {
      const has = (await threeHandleState(ft, `
        if (!__MANAGER__) return { has: false, names: [] };
        const scene = __MANAGER__.getScene();
        return { has: Boolean(scene.getObjectByName('generated-cube')), names: scene.children.map((c) => c.name || c.type).slice(0, 10) };
      `)) as { has: boolean; names: string[] };
      if (has.has) break;
      names = has.names;
      if (Date.now() > deadline) throw new Error(`three-canvas-visual: generated-cube never in scene (names=${JSON.stringify(names)})`);
      await sleep(400);
    }
  }
  await ft.getByTestId('three-demo-ai-apply').click();
  {
    const deadline = Date.now() + 10_000;
    let count = -1;
    for (;;) {
      count = await ft.getByTestId('three-demo-ai-json').count();
      if (count === 0) break;
      if (Date.now() > deadline) throw new Error(`three-canvas-visual: ai json panel never removed (count=${count})`);
      await sleep(300);
    }
  }
  await expectNoPageErrors(ft, 'three-canvas-visual:ai');
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. the `three-demo-canvas` arrival root is NOT cid-resolvable — live probe 2026-11-27 shows zero data-cid coverage on the three-canvas-demo page (Wave 3 three-industrial-demo rollback same kernel gap); the scene-state poll and geometry reads are registered probe debt. Phase 3 terminal adjudication.
 */
export default async function threeCanvasVisual(ft: FtGlobal): Promise<{ cases: number }> {
  await testHeightProp(ft);
  await testHover(ft);
  await testShadowWiring(ft);
  await testErrorState(ft);
  await testAiGenerate(ft);
  await expectNoPageErrors(ft, 'three-canvas-visual');
  return { cases: 5 };
}
