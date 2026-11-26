import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * M4 Why attribution, dependency graph, selector suggestion (plan
 * 2026-11-18-m4) — migrated from tests/e2e/debugger-m4-why.spec.ts (E3 Wave 8,
 * engine swap). Programmatic assertions only; the V4 white-box
 * (why/queryDependencyImpact/suggestSelector) reads through ft.evaluate
 * expression strings returning JSON.
 *
 * Migration notes:
 * - waitForTimeout(800) after route open → the route open already gates on the
 *   heading + expectNoPageErrors; the fixed beat is kept as a short in-page
 *   sleep to preserve the original settle semantics.
 * - evidence reachability loop stays as a single in-page expression.
 * - Upgrade: suggestSelector's returned selector is additionally asserted
 *   UNIQUE in the DOM (queryAll count === 1), not merely resolving.
 *
 * E5 T4 Wave 3 semantic rewrite: zero convertible gates — comment-only
 * adjudication. The spec already travels the kernel semantic face wherever a
 * face exists (cid discovery, why/queryDependencyImpact/suggestSelector);
 * every remaining driver call is an in-page evaluate probe against the
 * `__NOP_DEBUGGER_API__` white-box or a settle beat, and the only visible gate
 * targets a role-based heading with no testid root. No conversion performed.
 */

async function openFluxBasic(ft: FtGlobal, tag: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 20_000 });
  await ft.goto('/#/flux-basic');
  await ft.expectWeb(ft.getByRole('heading', { name: 'Renderer Playground', level: 1 })).toBeVisible({ timeoutMs: 30_000 });
  await expectNoPageErrors(ft, tag);
  // original spec's settle beat before reading cids
  await ft.evaluate('new Promise((resolve) => setTimeout(resolve, 800))');
}

async function readUsernameCid(ft: FtGlobal): Promise<number> {
  return ft.evaluate(
    `Number(document.querySelector('[aria-label="Username"]')?.closest('[data-cid]')?.getAttribute('data-cid')) || 0`,
  );
}

export default async function debuggerM4Why(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // case 1: why(cid) returns attribution with reachable evidence and screenshot tag
  await openFluxBasic(ft, 'm4:flux-basic-why');
  const cid = await readUsernameCid(ft);
  if (!(cid > 0)) throw new Error(`username cid=${cid}`);

  const report = await ft.evaluate(`(async () => {
    const api = window.__NOP_DEBUGGER_API__;
    if (!api?.why) return { wired: false };
    return { wired: true, ...(await api.why(${cid})) };
  })()`);
  const rep = report as {
    wired: boolean;
    verdict: string;
    confidence: string;
    parts: Array<{ category: string; verdict: string }>;
    evidence: Array<{ type: string; target: string; label: string }>;
    screenshotTag?: string;
  };
  if (rep.wired !== true) throw new Error('api.why not wired');
  if (!rep.verdict) throw new Error(`why verdict=${rep.verdict}`);
  if (!(rep.parts.length > 0)) throw new Error('why parts empty');
  if (!rep.screenshotTag?.startsWith('why:')) throw new Error(`screenshotTag=${rep.screenshotTag}`);

  // evidence links must be reachable
  const reachable = await ft.evaluate(`(async () => {
    const api = window.__NOP_DEBUGGER_API__;
    const evidence = ${JSON.stringify(rep.evidence)};
    const results = [];
    for (const link of evidence) {
      if (link.type === 'epoch') results.push(api?.getSnapshotAt?.(Number(link.target)) !== null);
      else if (link.type === 'cid') results.push(api?.inspectByCid?.(${cid}) !== undefined);
      else results.push(true);
    }
    return results;
  })()`);
  if (!Array.isArray(reachable) || !reachable.every((entry) => entry === true)) {
    throw new Error(`unreachable evidence links: ${JSON.stringify(reachable)}`);
  }
  await expectNoPageErrors(ft, 'm4:why');

  // case 2: suggestSelector returns a selector that resolves (uniquely) in the DOM
  await openFluxBasic(ft, 'm4:flux-basic-suggest');
  const cid2 = await readUsernameCid(ft);
  if (!(cid2 > 0)) throw new Error(`username cid=${cid2}`);
  const suggestion = await ft.evaluate(`(async () => {
    const api = window.__NOP_DEBUGGER_API__;
    if (!api?.suggestSelector) return { wired: false };
    return { wired: true, ...(await api.suggestSelector(String(${cid2}))) };
  })()`);
  const sug = suggestion as { wired: boolean; selector: string; tier: string; unique: boolean };
  if (sug.wired !== true) throw new Error('api.suggestSelector not wired');
  if (!sug.selector) throw new Error(`selector=${sug.selector}`);
  if (sug.unique !== true) throw new Error(`unique=${sug.unique}`);
  // strength upgrade: the suggested selector must resolve to exactly one element
  const resolvedCount = await ft.evaluate(
    `document.querySelectorAll(${JSON.stringify(sug.selector)}).length`,
  );
  if (resolvedCount !== 1) throw new Error(`suggested selector resolved ${resolvedCount} elements: ${sug.selector}`);

  // case 3: queryDependencyImpact answers without degradation for modest graphs
  await openFluxBasic(ft, 'm4:flux-basic-impact');
  const impact = await ft.evaluate(`(async () => {
    const api = window.__NOP_DEBUGGER_API__;
    if (!api?.queryDependencyImpact) return { wired: false };
    return { wired: true, ...(await api.queryDependencyImpact('root')) };
  })()`);
  const imp = impact as { wired: boolean; cids: string[]; paths: string[]; degradedToPathQuery: boolean };
  if (imp.wired !== true) throw new Error('api.queryDependencyImpact not wired');
  if (imp.degradedToPathQuery !== false) throw new Error(`degradedToPathQuery=${imp.degradedToPathQuery}`);
  await expectNoPageErrors(ft, 'm4:done');

  return { cases: 3 };
}
