import type { FtGlobal } from '@nop-chaos/flux-test-driver';

/**
 * IS-8b (plan 553) P1 red→green specs for the renderer-lab wizard batch.
 * Each case reproduces a finding from the plan-553 four-group live audit;
 * convictions cite programmatic readings, never screenshots.
 *
 * Migrated from tests/e2e/renderer-lab-b-interaction-state.spec.ts (E3 Wave 8,
 * engine swap + assertTrackedPageErrors upgraded to kernel white-box error
 * checks scoped to errors raised after the previous case — getLatestErrors
 * spans the whole session).
 *
 * Adaptations (Wave 1–8 playbook):
 * - Fresh-page isolation → '/#/' bounce + unmount-poll + stability gates, and
 *   the lab-manifest retry pattern from the renderer-lab-interaction-state
 *   sibling (rapid hash navigation can race the scenario lazy-load).
 * - waitForTimeout → sleep helper / kernel stability gates.
 * - page.evaluate step-index probe → whole-page ft.evaluate string probe
 *   (TODO(migrate-debt): no driver locator.evaluate equivalent).
 * - Raw non-locator expect() → if/throw guards.
 *
 * Strength upgrades (above the old spec):
 * - wizard-nav-gate: the current-step nav button is asserted ENABLED next to
 *   the disabled next-unvisited one (the gate is directional, not blanket).
 * - wizard-back-preserves: the forward move is asserted before going back
 *   (active step index 1), so the round-trip conviction is causal.
 *
 * E5 T4 Wave 4 semantic rewrite: adjudicated zero-conversion file. All page
 * targets are the scenario-stage-* wrapper DOM (registered kernel gap ③ —
 * unresolvable cids, live-kernel attempts would burn the spec budget) or
 * data-slot wizard internals scoped under those stages; arrival/read gates
 * travel the DOM face and the step-index probes are in-page evaluate probes
 * (registered irreplaceable debt). No bare-testid root arrival gate exists in
 * this spec, so no semantic-cid conversion is applicable.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type TrackedError = { id?: number; kind?: string; level?: string; summary?: string };

async function trackedErrors(ft: FtGlobal): Promise<TrackedError[]> {
  return ft.evaluate<TrackedError[]>(
    'window.__NOP_DEBUGGER_API__ && window.__NOP_DEBUGGER_API__.getLatestErrors ? window.__NOP_DEBUGGER_API__.getLatestErrors() : []',
  );
}

async function errorBaseline(ft: FtGlobal): Promise<number> {
  const errors = await trackedErrors(ft);
  return errors.reduce((max, e) => Math.max(max, typeof e.id === 'number' ? e.id : 0), 0);
}

async function expectNoNewPageErrors(ft: FtGlobal, baselineId: number, marker: string): Promise<void> {
  const errors = await trackedErrors(ft);
  const fresh = errors.filter((e) => typeof e.id === 'number' && e.id > baselineId);
  if (fresh.length > 0) {
    throw new Error(`page errors detected (${marker}): ${fresh.length} tracked; first: ${JSON.stringify(fresh[0]).slice(0, 300)}`);
  }
}

async function gotoRouteOnce(ft: FtGlobal, route: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  // unmount-poll isolation: make sure the previous route's stage is gone
  // before navigating on (hash-only navigation remounts asynchronously).
  await sleep(800);
  await ft.goto(route);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  await sleep(2500);
}

/**
 * Rapid hash-only navigation can race the lab scenario manifest lazy-load —
 * the lab shell mounts with an empty scenario list and never recovers. Retry
 * the bounce once before giving up.
 */
async function openRoute(ft: FtGlobal, route: string, stageSelector: string): Promise<void> {
  await gotoRouteOnce(ft, route);
  // attached (not visible) is the mount signal — visibility is asserted by the
  // case logic itself; the lab shell may keep stages painted late.
  const ready = (await ft.locator(stageSelector).count()) > 0;
  if (!ready) {
    await gotoRouteOnce(ft, route);
    const retried = (await ft.locator(stageSelector).count()) > 0;
    if (!retried) {
      const diag = await ft.evaluate<string>('location.href + " || " + document.body.innerText.slice(0, 300) + " || stages:" + Array.from(document.querySelectorAll("[data-testid^=scenario-stage-]")).map(function (e) { return e.getAttribute("data-testid"); }).join(",")');
      throw new Error(`route ${route} stage ${stageSelector} never mounted after retry: ${diag}`);
    }
  }
}

const WIZARD_ROUTE = '/#/lab/wizard';
const STAGE_SEL = '[data-testid^="scenario-stage-host-wizard-step-validation"]';

async function activeStepIndex(ft: FtGlobal): Promise<number> {
  // Scoped to the step-validation stage — the lab page hosts several wizard
  // scenarios and a document-wide data-active scan reads the wrong one
  // (TODO(migrate-debt): whole-page probe — active nav-button index)
  return ft.evaluate<number>(`(function () {
    var stage = document.querySelector('[data-testid^="scenario-stage-host-wizard-step-validation"]');
    var btns = stage ? Array.prototype.slice.call(stage.querySelectorAll('[data-slot="wizard-step-nav-button"]')) : [];
    return btns.findIndex(function (b) { return b.dataset.active === 'true'; });
  })()`);
}

export default async function rendererLabBInteractionState(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  let baseline = await errorBaseline(ft);

  // ── Case 1 (IS-lab-wizard-001): nav click on the next unvisited step is
  // gated by commit. In linear mode the nav click on furthestReached + 1 used
  // to bypass the step-commit gate entirely — an empty required field jumped
  // straight to Review with zero errors. Green: that nav button is disabled;
  // only the 下一步 commit path advances.
  await openRoute(ft, WIZARD_ROUTE, STAGE_SEL);
  const stage = ft.locator(STAGE_SEL).first();
  await ft.expectWeb(stage).toBeVisible({ timeoutMs: 15_000 });
  const navButtons = stage.locator('[data-slot="wizard-step-nav-button"]');
  const navCount = await navButtons.count();
  if (navCount < 2) throw new Error(`the validation wizard renders its step nav, got ${navCount} buttons`);
  // the next-unvisited-step nav item must be disabled (pre-fix: clickable and
  // jumped to Review)
  await ft.expectWeb(navButtons.nth(1)).toBeDisabled({ timeoutMs: 5_000 });
  // strength upgrade: the gate is directional — the current step's own nav
  // button stays enabled
  await ft.expectWeb(navButtons.nth(0)).toBeEnabled({ timeoutMs: 5_000 });
  await sleep(400);
  const activeIdx = await activeStepIndex(ft);
  if (activeIdx !== 0) throw new Error(`the wizard must stay on step 0, got active index ${activeIdx}`);
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-b-interaction-state:wizard-nav-gate');
  baseline = await errorBaseline(ft);

  // ── Case 2 (IS-lab-wizard-002): going back preserves typed values.
  // mountOnEnter defaulted to false — leaving a step unmounted its embedded
  // form store, so 上一步 always returned to a blank step. Green (default
  // flipped to keep visited steps mounted): the typed value survives the
  // round trip.
  await openRoute(ft, WIZARD_ROUTE, STAGE_SEL);
  const stage2 = ft.locator(STAGE_SEL).first();
  await ft.expectWeb(stage2).toBeVisible({ timeoutMs: 15_000 });
  const input = stage2.locator('input').first();
  await input.fill('Acme Corp');
  await stage2.locator('[data-testid="wizard-next"]').click();
  // strength upgrade: confirm the commit path actually advanced the wizard
  // (poll — the step transition commits asynchronously after the click)
  const advanceDeadline = Date.now() + 5_000;
  let afterNextIdx = -1;
  for (;;) {
    afterNextIdx = await activeStepIndex(ft);
    if (afterNextIdx === 1) break;
    if (Date.now() >= advanceDeadline) {
      const diag = await ft.evaluate<string>(`(function () {
        var stage = document.querySelector('[data-testid^="scenario-stage-host-wizard-step-validation"]');
        return (stage ? stage.innerText : '').slice(0, 400);
      })()`);
      throw new Error(`the 下一步 commit path must advance to step 1 before the back leg, got active index ${afterNextIdx}; stage="${diag}"`);
    }
    await sleep(200);
  }
  await stage2.locator('[data-testid="wizard-prev"]').click();
  await sleep(500);
  const roundTrip = await input.inputValue();
  if (roundTrip !== 'Acme Corp') {
    throw new Error(`back must preserve typed values (mountOnEnter default flip), got ${JSON.stringify(roundTrip)}`);
  }
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-b-interaction-state:wizard-back-preserve');

  return { cases: 2 };
}
