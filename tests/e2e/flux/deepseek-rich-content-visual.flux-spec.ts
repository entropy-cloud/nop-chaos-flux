import type { FtGlobal } from '@nop-chaos/flux-test-driver';

/**
 * DeepSeek Harness replica rich-content pixel baselines (M2-WI2).
 *
 * Two committed baselines against #/complex-pages/deepseek-harness-console
 * framing the M2-WI2 rich-content assistant message (table / latex / mermaid /
 * inline-svg / html embeds) — `ft.expectVisualSnapshot` is the pass/fail gate
 * (AGENTS.md opt-in visual snapshot exception, 2026-12-16); baselines live in
 * tests/e2e/__snapshots__/visual/deepseek-rich-content-visual/ and are
 * re-recorded only via `flux-test --visual write` together with the code
 * change that justifies them.
 *
 * Determinism: kernelTestPolicy finishes animations immediately and guards
 * timers; mermaid runs with `deterministicIds: true` so the generated SVG is
 * stable run-to-run; the mermaid svg must be polled visible BEFORE any
 * snapshot because the diagram renders through the lazy chunk.
 *
 * ignoreConsoleErrors: narrowly scoped to the LEDGER-REGISTERED React
 * key-prop family (docs/testing/e2e-baseline-ledger.md 2026-12-26/12-27
 * 增补 — TooltipRoot stamped-cloneElement signature, family owner pending;
 * deepseek-harness-visual carries the same registered red). Any OTHER
 * console error still fails the default end-of-spec gate.
 */

export const ignoreConsoleErrors = (entry: { type: string; message: string }): boolean =>
  entry.message.includes('unique "key" prop') && entry.message.includes('TooltipRoot');

export const kernelTestPolicy = {
  animationPolicy: 'finish-immediately',
  timerPolicy: 'guarded',
} as const;

const PAGE = '/#/complex-pages/deepseek-harness-console';
const RICH = '[data-testid="dsh-msg-assistant-3"]';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openPage(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 30_000 });
  await ft.goto(PAGE);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 30_000 }).catch(() => undefined);
  await sleep(800);
}

/** Poll until the lazy mermaid diagram svg is present (async chunk render). */
async function waitForMermaidSvg(ft: FtGlobal): Promise<void> {
  const deadline = Date.now() + 30_000;
  let count = 0;
  while (Date.now() < deadline) {
    count = Number(
      await ft.evaluate(`document.querySelectorAll('${RICH} [data-slot="ai-bubble-mermaid"] svg').length`),
    );
    if (count >= 1) return;
    await sleep(300);
  }
  throw new Error(`mermaid svg never rendered (count=${count})`);
}

export default async function deepseekRichContentVisualSpec(ft: FtGlobal): Promise<{ cases: number }> {
  await openPage(ft);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 30_000 }).catch(() => undefined);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 }).catch(() => undefined);
  await sleep(600);

  await waitForMermaidSvg(ft);
  await sleep(500);

  // tag 1: table + latex head framing (top of the rich message)
  await ft.evaluate(
    `document.querySelector(${JSON.stringify(RICH)})?.scrollIntoView({ block: 'start' })`,
  );
  await sleep(400);
  await ft.expectVisualSnapshot('rich-table-latex', { maxDiffRatio: 0.0001 });

  // tag 2: mermaid + inline-svg + html tail framing (centered on the diagram)
  await ft.evaluate(
    `document.querySelector(${JSON.stringify(`${RICH} [data-slot="ai-bubble-mermaid"]`)})?.scrollIntoView({ block: 'center' })`,
  );
  await sleep(400);
  await ft.expectVisualSnapshot('rich-mermaid-svg-html', { maxDiffRatio: 0.0001 });

  return { cases: 2 };
}
