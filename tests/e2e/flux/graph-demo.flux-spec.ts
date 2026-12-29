import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Known-benign error allowlist (gate registration point, runner's
 * `ignoreConsoleErrors` contract): the graph demo's xyflow canvas triggers
 * "ResizeObserver loop completed with undelivered notifications" from
 * @xyflow/system's internal ResizeObserver — library-internal measurement
 * churn with no product-owned RO callback to debounce in rAF. The message is
 * the browser's benign per-frame notification (spec: WHATWG, fires at most
 * once per frame after delivery). Only this exact message is ignored; every
 * other console channel error still fails the run-level zero-console gate.
 */
export const ignoreConsoleErrors = (entry: { message?: string }): boolean =>
  typeof entry?.message === 'string' &&
  entry.message.includes('ResizeObserver loop completed with undelivered notifications');

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. The locator targets
 * document root (html) for viewport state and the evaluate sites are theme/
 * geometry probe faces — no flux-node arrival gates exist in this spec.
 * Phase 3 terminal adjudication.
 */

/**
 * Graph Viewer Demo (react-flow hierarchy/flow trace graph).
 *
 * Migrated from tests/e2e/graph-demo.spec.ts (E3 Wave 7, engine swap).
 *
 * Origin cases (all nine kept): hierarchy render + node count, single-select
 * model with pane-click deselect, search highlight + Enter cycling,
 * focusNode handle (known + unknown fallback), setLayout runtime switch,
 * external search handle, malformed dangling-edge data, empty-data slot,
 * semantic-level border token contract (plan 482 R2/A5) across light/dark/glass.
 *
 * Adaptations:
 * - Per-case isolation: old spec ran a fresh page per test; openGraphDemo()
 *   bounces through '/#/' with a stability gate so the route remounts
 *   (ft.reload() unusable mid-spec).
 * - TODO(migrate-debt): driver gap — child-locator composition on an
 *   indexed parent (`locator(...).first().locator(...)`) drops the parent's
 *   index predicate by design, so the composed descendant set spans ALL four
 *   demo graphs (6+6+1 nodes). Per-graph scoping uses structural selectors
 *   (`div.grid > div:nth-child(k) …`) with the same matched elements.
 * - locator.click({ position }) has no driver equivalent — the pane-click
 *   deselect uses the pane bounding box + ft.mouse.click at the same offset
 *   (real CDP coordinates).
 * - locator.evaluate getComputedStyle reads → whole-page ft.evaluate probes
 *   (TODO(migrate-debt): driver has no locator.evaluate).
 * - expect.poll → explicit inline poll loops (dark border transition needs a
 *   settle window; the .nop-graph-node border-color transition is 150ms).
 * - expect(...).toHaveText(/\/5/) — driver toHaveText does not accept RegExp;
 *   the text is read and asserted with contains.
 *
 * Upgrades (strength above the old spec):
 * - openGraphDemo() gates route arrival on a stability wait after the heading,
 *   so react-flow layout has converged before node-count assertions.
 * - kernel white-box expectNoPageErrors per case (stricter channel than the
 *   old tracked-console-error budget).
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openGraphDemo(ft: FtGlobal): Promise<void> {
  // goto to the same hash url is a no-op — bounce through '/#/' so the demo remounts
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await ft.goto('/#/graph-demo');
  await ft.expectWeb(ft.getByRole('heading', { name: 'Graph Viewer Demo' })).toBeVisible({
    timeoutMs: 15_000,
  });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 }).catch(() => undefined);
}

async function pollUntil(
  fn: () => Promise<boolean>,
  message: string,
  timeoutMs = 10_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await fn()) return;
    if (Date.now() > deadline) throw new Error(`timeout: ${message}`);
    await sleep(150);
  }
}

// Per-graph structural scope: the demo grid's k-th card. (See the header note
// on indexed-parent child-locator composition.)
const graphOf = (k: number) => `div.grid > div:nth-child(${k})`;

export default async function graphDemo(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: renders the hierarchy trace graph with all nodes ──
  await openGraphDemo(ft);
  const graph = ft.locator(`${graphOf(1)} [data-slot="graph"]`);
  await ft.expectWeb(ft.locator(`${graphOf(1)} [data-slot="graph-node"]`)).toHaveCount(6, { timeoutMs: 15_000 });
  await ft.expectWeb(graph).toHaveAttribute('data-layout', 'hierarchy');
  await expectNoPageErrors(ft, 'graph-demo:hierarchy-render');

  // ── Case 2: single-select model — node click selects, pane click deselects ──
  await openGraphDemo(ft);
  await ft.expectWeb(ft.locator(`${graphOf(1)} [data-slot="graph-node"]`)).toHaveCount(6, { timeoutMs: 15_000 });
  const errorNode = ft.locator(`${graphOf(1)} [data-slot="graph-node"][data-level="danger"]`);
  await ft.expectWeb(errorNode).toHaveCount(1, { timeoutMs: 10_000 });

  await errorNode.click();
  await ft.expectWeb(errorNode).toHaveAttribute('data-selected', 'true');
  await ft.expectWeb(ft.locator(`${graphOf(1)} [data-slot="graph-node"][data-selected="true"]`)).toHaveCount(1);

  // pane click at the same relative offset the old spec used (60, 150)
  const pane = ft.locator(`${graphOf(1)} .react-flow__pane`);
  const paneBox = await pane.boundingBox();
  if (!paneBox) throw new Error('graph-demo: react-flow pane not found for deselect click');
  await ft.mouse.click(paneBox.x + 60, paneBox.y + 150);
  await ft.expectWeb(ft.locator(`${graphOf(1)} [data-slot="graph-node"][data-selected="true"]`)).toHaveCount(0);
  await expectNoPageErrors(ft, 'graph-demo:single-select');

  // ── Case 3: search input highlights matching nodes and cycles via Enter ──
  await openGraphDemo(ft);
  const input = ft.locator(`${graphOf(1)} [data-slot="graph-search-input"]`);
  await input.fill('call');
  await ft.expectWeb(graph).toHaveAttribute('data-state', 'searching');
  const matching = ft.locator(`${graphOf(1)} [data-slot="graph-node"][data-matching="true"]`);
  await ft.expectWeb(matching).toHaveCount(5, { timeoutMs: 10_000 });
  // toHaveText does not take RegExp — read and assert the "n/5" result text
  const resultText = await ft.locator(`${graphOf(1)} [data-slot="graph-search-result"]`).text();
  if (!resultText.includes('/5')) {
    throw new Error(`graph-demo: search result must report "n/5", got "${resultText}"`);
  }
  await input.press('Enter');
  await ft.expectWeb(ft.locator(`${graphOf(1)} [data-slot="graph-node"][data-selected="true"]`)).toHaveCount(1);
  await expectNoPageErrors(ft, 'graph-demo:search-cycle');

  // ── Case 4: focusNode handle — known node locates, unknown falls back to fitView ──
  await openGraphDemo(ft);
  await ft.expectWeb(ft.locator(`${graphOf(1)} [data-slot="graph-node"]`)).toHaveCount(6, { timeoutMs: 15_000 });

  await ft.getByRole('button', { name: 'Focus Error Node' }).click();
  await ft.expectWeb(ft.locator(`${graphOf(1)} [data-slot="graph-node"][data-selected="true"]`)).toHaveCount(1);
  const selectedLabel = await ft.evaluate<string>(
    `(function(){var el=document.querySelector('div.grid > div:nth-child(1) [data-slot="graph-node"][data-selected="true"] [data-slot="graph-node-label"]')||document.querySelector('div.grid > div:nth-child(1) [data-slot="graph-node"][data-selected="true"] .text-sm');return el?el.textContent:'';})()`,
  );
  if (!selectedLabel.includes('API Call')) {
    throw new Error(`graph-demo: focused node label must contain "API Call", got "${selectedLabel}"`);
  }

  await ft.getByRole('button', { name: 'Focus Missing Node' }).click();
  // node-not-found falls back to fitView (whole graph), no throw, selection untouched (design §8.2)
  await ft.expectWeb(ft.locator(`${graphOf(1)} [data-slot="graph-node"]`)).toHaveCount(6, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator(`${graphOf(1)} [data-slot="graph-node"][data-selected="true"]`)).toHaveCount(1);
  await expectNoPageErrors(ft, 'graph-demo:focus-node');

  // ── Case 5: setLayout handle switches layout mode at runtime ──
  await openGraphDemo(ft);
  await ft.expectWeb(graph).toHaveAttribute('data-layout', 'hierarchy', { timeoutMs: 15_000 });

  await ft.getByRole('button', { name: 'Set Flow Layout' }).click();
  await ft.expectWeb(graph).toHaveAttribute('data-layout', 'flow');

  await ft.getByRole('button', { name: 'Set Hierarchy Layout' }).click();
  await ft.expectWeb(graph).toHaveAttribute('data-layout', 'hierarchy');
  await expectNoPageErrors(ft, 'graph-demo:set-layout');

  // ── Case 6: external search handle highlights without the built-in box ──
  await openGraphDemo(ft);
  await ft.expectWeb(ft.locator(`${graphOf(2)} [data-slot="graph-node"]`)).toHaveCount(6, { timeoutMs: 15_000 });
  // flow card has searchable:false → no built-in search box
  await ft.expectWeb(ft.locator(`${graphOf(2)} [data-slot="graph-search-input"]`)).toHaveCount(0);

  await ft.getByRole('button', { name: 'Search "call"' }).click();
  await ft.expectWeb(ft.locator(`${graphOf(1)} [data-slot="graph-node"][data-matching="true"]`)).toHaveCount(5, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'graph-demo:external-search');

  // ── Case 7: malformed data — dangling edges skipped, render never throws ──
  await openGraphDemo(ft);
  const malformedNode = ft.locator(`${graphOf(3)} [data-slot="graph-node"]`);
  await ft.expectWeb(malformedNode).toHaveCount(1, { timeoutMs: 15_000 });
  const nodeLabel = await ft.locator(`${graphOf(3)} [data-slot="graph-node-label"]`).text();
  if (nodeLabel !== 'Alive') {
    throw new Error(`graph-demo: malformed graph must render only the "Alive" node, got "${nodeLabel}"`);
  }
  await expectNoPageErrors(ft, 'graph-demo:malformed-data');

  // ── Case 8: empty data renders the empty slot ──
  await openGraphDemo(ft);
  await ft.expectWeb(ft.locator(`${graphOf(4)} [data-slot="graph-empty"]`)).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'graph-demo:empty-data');

  // ── Case 9: semantic-level border tokens — danger/warning/success in light and dark (plan 482 R2/A5) ──
  await openGraphDemo(ft);
  await ft.expectWeb(ft.locator(`${graphOf(1)} [data-slot="graph-node"]`)).toHaveCount(6, { timeoutMs: 15_000 });

  // Probe element takes the color per the R2 contract expression: the node
  // border must equal the resolved `hsl(var(--token) / 0.55)` value (token
  // channel identity; baked literal colors would fail this pin).
  const probeTokenColor = (token: string) =>
    ft.evaluate<string>(
      `(function(){var el=document.createElement('span');document.body.appendChild(el);el.style.color='hsl(var(${token}) / 0.55)';var resolved=getComputedStyle(el).color;el.remove();return resolved;})()`,
    );
  const tokenOf: Record<string, string> = {
    danger: '--destructive',
    warning: '--warning',
    success: '--success',
  };
  const levels = ['danger', 'warning', 'success'] as const;

  const borderOf = (level: string) =>
    ft.evaluate<string>(
      `(function(){var el=document.querySelector('div.grid > div:nth-child(1) [data-slot="graph-node"][data-level="${level}"]');return el?getComputedStyle(el).borderTopColor:'';})()`,
    );

  const lightBorders: string[] = [];
  for (const level of levels) {
    const border = await borderOf(level);
    const expected = await probeTokenColor(tokenOf[level]);
    if (border !== expected) {
      throw new Error(`graph-demo: ${level} border ${border} must equal token ${tokenOf[level]} resolved ${expected}`);
    }
    lightBorders.push(border);
  }
  if (new Set(lightBorders).size !== 3) {
    throw new Error(`graph-demo: the three semantic border colors must differ, got ${JSON.stringify(lightBorders)}`);
  }

  // light → dark: the token channel resolves per the active theme block.
  // .nop-graph-node carries a border-color .15s transition — poll until it settles.
  await ft.locator('select[aria-label="模式"]').selectOption('dark');
  await ft.expectWeb(ft.locator('html')).toHaveAttribute('data-mode', 'dark');
  for (const level of levels) {
    const expected = await probeTokenColor(tokenOf[level]);
    await pollUntil(
      async () => (await borderOf(level)) === expected,
      `${level} border settles on the dark token`,
    );
  }

  // glass theme block: the three token values differ, so the border computed
  // style must really change after the switch (theme-following, not baked)
  await ft.locator('select[aria-label="主题"]').selectOption('glass');
  await ft.expectWeb(ft.locator('html')).toHaveAttribute('data-theme', 'glass');
  const warningExpected = await probeTokenColor('--warning');
  let warningGlass = '';
  await pollUntil(
    async () => {
      warningGlass = await borderOf('warning');
      return warningGlass === warningExpected;
    },
    'warning border settles on the glass token',
  );
  if (warningGlass === lightBorders[1]) {
    throw new Error('graph-demo: glass warning border must differ from the light value (theme-following tokens)');
  }

  await expectNoPageErrors(ft, 'graph-demo:semantic-tokens');

  return { cases: 9 };
}
