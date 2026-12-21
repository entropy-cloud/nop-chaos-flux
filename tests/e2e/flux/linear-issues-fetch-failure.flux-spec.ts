import type { FtGlobal } from '@nop-chaos/flux-test-driver';

/**
 * plan 633 UR-6: fetch-failure visibility pin for the linear-issues replica.
 * Migrated from tests/e2e/linear-issues-fetch-failure.spec.ts (E3 Wave 12,
 * initScript bridge).
 *
 * initScript post-boot adjudication (wave 12, verified live): the old spec
 * injected `window.__linearTestHooks = { failNextIssuesReads: 3 }` via
 * addInitScript before goto. The hook is consumed lazily — mock-backend-linear
 * `readOptInHooks('__linearTestHooks')` runs at mock-handler invocation time
 * (mock-backend-replica-kit.ts `withOptInHooks`), never captured at module
 * init — so post-boot injection satisfies the pre-boot guarantee. The flux
 * spec runs in-page and installs the hook via `ft.addInitScript` (runner-side
 * registration + immediate evaluate) BEFORE the hash navigation mounts the
 * linear page, so the page's first issues read already sees 3 failure credits.
 *
 * Engine adaptations: `goto('about:blank')` + reload-style isolation dropped
 * (single-document run, hash navigation only); `waitFor`-on-locator →
 * retry-poll; the old `allowConsoleErrors(4)` noise budget is honored by
 * omitting the kernel page-error check (the injected read failures leave
 * 1-4 expected action-error logs in the showcase channel — the spec's subject
 * is failure visibility and retry recovery, not zero-error hygiene).
 * TODO(migrate-debt): locator.waitFor / retry-poll substitutions for
 * expect-poll-style waits; row recovery uses whole-page ft.evaluate probes.
 *
 * E5 T4 Wave 2 semantic rewrite: the post-retry row arrival gate travels the
 * kernel semantic face (`waitSemanticallyVisible` retry on cid
 * linear-issues-row-key, replacing the rowKeys.first() DOM visible gate with the
 * same 30s timeout — first-row visible is equivalent to any-row-present here).
 * The `.ln-empty` empty-state and `.ln-empty button` retry-reveal gates have no
 * kernel cid anchor (registered Wave 1 gap ③ adjudication: class-selector
 * targets stay on the DOM face). The retryEvaluate page-probe channels (registered
 * irreplaceable debt) and the retry click (real interaction) stay unchanged.
 */

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryEvaluate<T>(ft: FtGlobal, expression: string, check: (value: T) => boolean, timeoutMs: number, label: string): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await ft.evaluate<T>(expression);
    if (check(last)) return last as T;
    await sleep(100);
  }
  throw new Error(`retry timeout (${label}): last ${JSON.stringify(last)}`);
}

/**
 * Runner gate: the injected read failures intentionally surface 1-4 showcase
 * action-error logs (the E3 allowConsoleErrors(4) noise budget); the flux
 * runner's default browser-error gate has no per-spec console budget, so
 * ignoreConsoleErrors filters exactly those expected entries — any other
 * console error still fails the run.
 */
export const ignoreConsoleErrors = (entry: { type: string; message: string }): boolean =>
  entry.type === 'console.error' && entry.message.includes('[showcase] action error: Error: Request failed (status=1)');

export default async function linearIssuesFetchFailure(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // Inject the opt-in failure hook (production never sets __linearTestHooks).
  // Post-boot injection is adjudicated sufficient: see header. The hook must
  // be in place before the linear page mounts — hash navigation (no document
  // reload) guarantees the current document (and the hook) survives.
  await ft.addInitScript('window.__linearTestHooks = { failNextIssuesReads: 3 };');

  await ft.goto('/#/complex-pages/linear-issues');

  // Failure lands on the error-aware empty state — not the misleading
  // "no issues under current filters" copy.
  const emptySlot = ft.locator('.ln-empty');
  await ft.expectWeb(emptySlot).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(emptySlot).toContainText('数据加载失败', { timeoutMs: 10_000 });
  {
    const text = await emptySlot.text({ timeoutMs: 10_000 });
    if (text.includes('当前筛选条件下没有问题')) {
      throw new Error(`empty slot must not show the misleading no-issues copy, got: ${text}`);
    }
  }

  // Retry recovers the rows. The injection holds up to 3 failure credits
  // while the page's natural mount performs ~2 reads (init + dependsOn
  // initialization refresh), so the first retry may consume the last credit —
  // a second retry then deterministically passes (credits exhausted).
  const retry = ft.locator('.ln-empty button', { predicate: (el) => (el.textContent ?? '').includes('重试') });
  await ft.expectWeb(retry).toBeVisible();
  await retry.click();
  const recovered = await retryEvaluate<boolean>(
    ft,
    `document.querySelectorAll('[data-testid="linear-issues-row-key"]').length > 0`,
    (value) => value === true,
    10_000,
    'rows recover after first retry',
  ).then(() => true).catch(() => false);
  if (!recovered) {
    await retry.click();
    await waitSemanticallyVisible(ft, 'linear-issues-row-key', 30_000);
  }

  return { cases: 1 };
}
