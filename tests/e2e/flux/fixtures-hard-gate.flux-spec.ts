import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Hard-gate contract spec — flux-runner edition.
 *
 * Migrated from tests/e2e/fixtures-hard-gate.spec.ts (E3 Wave 9). The old spec
 * verified the Playwright fixture layer's assertTrackedPageErrors contract;
 * the flux engine's corresponding surface is the kernel white-box gate
 * expectNoPageErrors (@nop-chaos/flux-test-driver), which reads the debugger
 * kernel's tracked-error store (window.__NOP_DEBUGGER_API__.getLatestErrors).
 *
 * Assertion mapping (disclosed, nothing dropped silently):
 * - OLD "assertTrackedPageErrors accepts the fixture-managed page across
 *   helper boundaries" → FLUX case 1: the gate accepts a freshly remounted
 *   playground page (the flux-managed surface) — positive gate.
 * - OLD "assertTrackedPageErrors throws for untracked non-fixture pages"
 *   (Playwright-fixture-specific: rejecting a page not created by the
 *   fixture) → FLUX case 2: the flux gate's hard-fail face — when the kernel
 *   error store reports entries, expectNoPageErrors MUST throw. The store is
 *   exercised through a scoped stub of getLatestErrors (restored in the same
 *   case), because the kernel tracks flux-runtime diagnostic events, not
 *   arbitrarily injectable browser errors; a synthetic product defect would
 *   be the wrong instrument for a harness contract.
 * - OLD "assertTrackedPageErrors does not suppress WebSocket connection
 *   console errors" (a Playwright console-capture channel assertion) → FLUX
 *   case 3: the corresponding no-false-failures contract — a browser
 *   console.error emitted on the page must NOT trip the flux gate (the
 *   kernel tracks flux-runtime diagnostics, not the browser console
 *   channel; console capture remains the Playwright engine's job and has no
 *   flux counterpart).
 *
 * Upgrades (strength above the old spec):
 * - case 2: the thrown message must carry the caller marker AND the tracked
 *   count AND a serialized first entry — the old spec asserted only the
 *   rejection message prefix.
 * - case 2: the getLatestErrors stub identity must be restored before the
 *   case ends (the gate must be re-entrant for later callers in the session).
 *
 * E5 T4 Wave 2 semantic rewrite: nothing convertible — the spec is pure
 * kernel introspection (window.__NOP_DEBUGGER_API__ reads/stubs, gate throw
 * message checks, a console.error channel probe) via the evaluate channel; these are
 * registered irreplaceable debt with no semantic equivalent and there are no
 * `[data-testid]` arrival gates (Phase 3 terminal adjudication).
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Deterministic-negative allowlist (gate registration point, runner's
 * `ignoreConsoleErrors` contract): case 3 intentionally emits
 * `console.error('WebSocket connection to ws://127.0.0.1:65535 failed')` —
 * 65535 is a fixture-constructed invalid port proving the browser console
 * channel must not trip the flux kernel gate. That single synthetic entry is
 * the only thing ignored; every other console channel error still fails the
 * run-level zero-console gate.
 */
export const ignoreConsoleErrors = (entry: { message?: string }): boolean =>
  typeof entry?.message === 'string' &&
  entry.message.includes('WebSocket connection to ws://127.0.0.1:65535 failed');

export default async function fixturesHardGate(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1 (old: accepts the fixture-managed page across helper boundaries):
  // the gate accepts a freshly remounted playground page. ──
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await sleep(500);
  const kernelPresent = await ft.evaluate<boolean>(
    `!!(window.__NOP_DEBUGGER_API__ && window.__NOP_DEBUGGER_API__.getLatestErrors)`,
  );
  if (!kernelPresent) throw new Error('the flux-managed playground page must expose the debugger kernel API');
  let gateThrew = false;
  try {
    await expectNoPageErrors(ft, 'fixtures-hard-gate:clean-page');
  } catch (error) {
    gateThrew = true;
    throw new Error(`the gate must accept the clean flux-managed page, threw: ${(error as Error).message}`);
  }
  if (gateThrew) throw new Error('unreachable');
  await ft.goto('/#/complex-pages/antdpro-list');
  await sleep(1_000);
  await expectNoPageErrors(ft, 'fixtures-hard-gate:helper-boundary-route');

  // ── Case 2 (old: throws for untracked non-fixture pages → hard-fail face):
  // a non-empty kernel error store MUST make the gate throw. ──
  await ft.evaluate(`(function () {
    window.__flux_gate_orig = window.__NOP_DEBUGGER_API__.getLatestErrors;
    window.__NOP_DEBUGGER_API__.getLatestErrors = function () {
      return [{ id: 1, kind: 'render-failure', level: 'error', summary: 'HARD-GATE-PROBE tracked failure' }];
    };
  })()`);
  let threw: Error | null = null;
  try {
    await expectNoPageErrors(ft, 'fixtures-hard-gate:tracked-error');
  } catch (error) {
    threw = error as Error;
  }
  if (threw === null) {
    throw new Error('the gate must hard-fail when the kernel error store reports entries');
  }
  // UPGRADE: message must carry marker + tracked count + serialized first entry.
  if (!threw.message.includes('fixtures-hard-gate:tracked-error')) {
    throw new Error(`gate failure must carry the caller marker, got: ${threw.message}`);
  }
  if (!threw.message.includes('1 tracked')) {
    throw new Error(`gate failure must carry the tracked count, got: ${threw.message}`);
  }
  if (!threw.message.includes('HARD-GATE-PROBE tracked failure')) {
    throw new Error(`gate failure must carry the serialized first entry, got: ${threw.message}`);
  }
  // restore: the gate must be re-entrant for later callers in the session
  await ft.evaluate('(function () { window.__NOP_DEBUGGER_API__.getLatestErrors = window.__flux_gate_orig; window.__flux_gate_orig = undefined; })()');
  const restoredClean = await ft.evaluate<boolean>(
    `window.__NOP_DEBUGGER_API__.getLatestErrors().length === 0 && window.__flux_gate_orig === undefined`,
  );
  if (!restoredClean) throw new Error('the getLatestErrors stub must be restored after case 2');
  await expectNoPageErrors(ft, 'fixtures-hard-gate:post-restore');

  // ── Case 3 (old: WebSocket console error not suppressed → no-false-failures
  // face): a browser console.error on the page must NOT trip the flux gate. ──
  await ft.evaluate(`console.error('WebSocket connection to ws://127.0.0.1:65535 failed')`);
  await sleep(500);
  let falseTripped: Error | null = null;
  try {
    await expectNoPageErrors(ft, 'fixtures-hard-gate:console-noise');
  } catch (error) {
    falseTripped = error as Error;
  }
  if (falseTripped !== null) {
    throw new Error(`benign browser console.error must not trip the flux gate, got: ${falseTripped.message}`);
  }

  return { cases: 3 };
}
