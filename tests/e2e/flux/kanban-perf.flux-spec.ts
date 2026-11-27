import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Kanban Performance Baseline: idle / drag FPS on the kanban demo and
 * kanban-perf-scale (20×300) routes. Thresholds unchanged: idle > 30 avg FPS
 * on both routes, drag > 50 avg FPS (headless chromium rAF is capped at 60Hz,
 * aligned with the gantt drag/scroll suite convention).
 *
 * Migrated from tests/e2e/kanban-perf.spec.ts (E3 Wave 7, engine swap + perf
 * helper re-implemented inline with ft.evaluate + requestAnimationFrame —
 * the old tests/e2e/helpers/measure-perf.ts took a Playwright Page which the
 * flux driver cannot inject). Runner budget: the `-perf.flux-spec.ts` name
 * convention auto-registers the 200s spec timeout (old Playwright describe
 * 180s).
 *
 * TODO(migrate-debt): evaluate fallback — fps measurement needs page-level
 * script execution; measureFps is inlined as a JS string with the same rAF
 * math and thresholds (returns 0-avg when rAF is starved).
 *
 * Upgrades (strength above the old spec):
 * - openRoute() bounces through '/#/' gated on the perf route disappearing,
 *   so each case measures a freshly remounted board (old spec measured
 *   whatever the shared page had mounted).
 * - kernel white-box expectNoPageErrors per case (the old spec merely
 *   raised the console-error budget via allowConsoleErrors).
 *
 * E5 T4 Wave 5 semantic rewrite: adjudicated zero-conversion spec (Phase 3
 * terminal adjudication). Every arrival/visibility gate targets a repeated
 * `data-slot` root picked with `.first()` (kanban, kanban-card) — not a bare
 * unique `[data-testid]` root, so there is no kernel semantic equivalent to
 * travel; the not.toBeVisible remount gate in openRoute() is a negated check
 * that stays on the DOM face; the body toContainText route-settle gates are
 * content assertions; and the in-page evaluate FPS probes are
 * migrate-debt-registered irreplaceable perf-timing measurements (page-level
 * requestAnimationFrame is the only honest sampling path for the flux
 * driver).
 */

interface FpsResult {
  avgFps: number;
  minFps: number;
  totalFrames: number;
  durationMs: number;
}

// Same math as tests/e2e/helpers/measure-perf.ts measureFps (page.evaluate +
// requestAnimationFrame).
const MEASURE_FPS_JS = `
  new Promise(function (resolve) {
    var timestamps = [];
    var rafId;
    var frame = function (now) {
      timestamps.push(now);
      if (now - timestamps[0] >= DURATION) {
        cancelAnimationFrame(rafId);
        var deltas = [];
        for (var i = 1; i < timestamps.length; i++) deltas.push(timestamps[i] - timestamps[i - 1]);
        var totalMs = timestamps[timestamps.length - 1] - timestamps[0];
        var avgFps = deltas.length > 0 ? (deltas.length / totalMs) * 1000 : 0;
        var minFps = 0;
        if (deltas.length > 0) {
          minFps = Infinity;
          for (var j = 0; j < deltas.length; j++) {
            var fps = deltas[j] > 0 ? 1000 / deltas[j] : Infinity;
            if (fps < minFps) minFps = fps;
          }
        }
        resolve({
          avgFps: Math.round(avgFps * 10) / 10,
          minFps: Math.round(minFps * 10) / 10,
          totalFrames: timestamps.length,
          durationMs: Math.round(totalMs * 10) / 10,
        });
        return;
      }
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
  })
`;

function measureFpsJs(durationMs: number): string {
  return MEASURE_FPS_JS.replace('DURATION', String(durationMs));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openRoute(ft: FtGlobal, route: string): Promise<void> {
  // goto to the same hash url is a no-op — bounce through '/#/' gated on the
  // kanban board disappearing so the route remounts per case
  // (ft.reload() destroys the CDP evaluation context mid-spec).
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="kanban"]').first()).not.toBeVisible({ timeoutMs: 15_000 });
  await ft.goto(route);
}

export default async function kanbanPerf(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: idle FPS baseline on the kanban demo route ──
  await openRoute(ft, '/#/kanban');
  await ft.expectWeb(ft.locator('[data-slot="kanban"]').first()).toBeVisible({ timeoutMs: 15_000 });
  await sleep(1000);

  const idleDemo = (await ft.evaluate(measureFpsJs(2000))) as FpsResult;
  console.log(`[PERF] Kanban idle FPS: avg=${idleDemo.avgFps}, min=${idleDemo.minFps}, frames=${idleDemo.totalFrames}, duration=${idleDemo.durationMs}ms`);
  if (!(idleDemo.avgFps > 30)) {
    throw new Error(`kanban-perf: demo idle avgFps ${idleDemo.avgFps} not > 30`);
  }
  await expectNoPageErrors(ft, 'kanban-perf:idle-demo');

  // ── Case 2: idle FPS baseline on kanban-perf-scale (20×300) ──
  await openRoute(ft, '/#/kanban-perf-scale');
  await ft.expectWeb(ft.locator('body')).toContainText('Kanban Performance Scale', { timeoutMs: 120_000 });
  await ft.expectWeb(ft.locator('[data-slot="kanban"]').first()).toBeVisible({ timeoutMs: 120_000 });
  await sleep(2000);

  const idleScale = (await ft.evaluate(measureFpsJs(3000))) as FpsResult;
  console.log(`[PERF] Kanban 20×300 idle FPS: avg=${idleScale.avgFps}, min=${idleScale.minFps}, frames=${idleScale.totalFrames}, duration=${idleScale.durationMs}ms`);
  if (!(idleScale.avgFps > 30)) {
    throw new Error(`kanban-perf: scale idle avgFps ${idleScale.avgFps} not > 30`);
  }
  await expectNoPageErrors(ft, 'kanban-perf:idle-scale');

  // ── Case 3: drag FPS on kanban-perf-scale (20×300), watch-only threshold > 50 ──
  await openRoute(ft, '/#/kanban-perf-scale');
  await ft.expectWeb(ft.locator('body')).toContainText('Kanban Performance Scale', { timeoutMs: 120_000 });
  await ft.expectWeb(ft.locator('[data-slot="kanban"]').first()).toBeVisible({ timeoutMs: 120_000 });
  await sleep(2000);

  const firstCard = ft.locator('[data-slot="kanban-card"]').first();
  await ft.expectWeb(firstCard).toBeVisible({ timeoutMs: 10_000 });

  const box = await firstCard.boundingBox();
  if (!box) {
    console.log('[PERF] Kanban drag FPS: cannot locate card for drag simulation, skipping');
    await expectNoPageErrors(ft, 'kanban-perf:drag-skip');
    return { cases: 3 };
  }

  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;
  await ft.mouse.move(centerX, centerY);
  await ft.mouse.down();
  // driver mouse.move has no {steps} — emit 2 fine-grained moves per 10px leg
  // to approximate the old smooth drag (fps is measured after the drag)
  for (let i = 0; i < 20; i++) {
    const targetX = centerX + i * 10;
    await ft.mouse.move(centerX + (targetX - centerX) / 2, centerY + 30);
    await ft.mouse.move(targetX, centerY + 30);
  }

  const drag = (await ft.evaluate(measureFpsJs(2000))) as FpsResult;
  await ft.mouse.up();

  console.log(`[PERF] Kanban 20×300 drag FPS: avg=${drag.avgFps}, min=${drag.minFps}, frames=${drag.totalFrames}, duration=${drag.durationMs}ms`);
  if (!(drag.avgFps > 50)) {
    throw new Error(`kanban-perf: drag avgFps ${drag.avgFps} not > 50`);
  }
  await expectNoPageErrors(ft, 'kanban-perf:drag');

  return { cases: 3 };
}
