import type { FtGlobal } from '@nop-chaos/flux-test-driver';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryEvaluate<T>(
  ft: FtGlobal,
  expression: string,
  check: (value: T) => boolean,
  timeoutMs: number,
  label: string,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await ft.evaluate<T>(expression);
    if (check(last)) return last as T;
    await sleep(60);
  }
  throw new Error(`retry timeout (${label}): last=${JSON.stringify(last)}`);
}

export default async function mesDeliveryFailingSubrun(ft: FtGlobal): Promise<never> {
  await ft.goto('/#mes-fail');
  await ft.expectWeb(ft.locator('[data-testid="mes-isolated-host"]')).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('[data-testid="mes-btn-parallel-fail"]')).toBeVisible({ timeoutMs: 15_000 });

  await ft.locator('[data-testid="mes-btn-parallel-fail"]').click();

  // Wait until both parallel branches (fail at ~20ms, write at ~80ms) have settled
  await retryEvaluate<number>(
    ft,
    `window.__MES_PROOF_STATE__.parallelTimings.length`,
    (len) => len >= 2,
    10_000,
    'both parallel branches settled',
  );
  // Give microtask scope-write observer a brief settle tick
  await sleep(150);

  // Record browser-observed provenance, digests, mock write count, and local reverse lookup
  // (using a preview export to populate the local private store for lookup check without
  // dispatching any runtime actions).
  await ft.evaluate(`(async () => {
    const api = window.__NOP_DEBUGGER_API__;
    const state = window.__MES_PROOF_STATE__;
    const prov = api.queryExecutionProvenance({});
    const timings = state.parallelTimings;
    const writerTiming = timings.find((t) => t.mode === 'write-parallel');
    const failTiming = timings.find((t) => t.mode === 'fail-parallel');
    const previewShare = api.exportShareEvidence();
    const localReverseLookup = state.verifyLocalReverseLookup(JSON.stringify(previewShare));
    await fetch('/__proof__/record', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        navigated: true,
        debuggerPresent: Boolean(api && typeof api.exportShareEvidence === 'function'),
        strictModeActive: Boolean(state.strictModeActive),
        mockSessionId: state.mockSessionId,
        mockWriteCount: state.mockWriteCount,
        extraDispatchCountDuringCapture: state.extraDispatchCountDuringCapture,
        loadedDigests: state.loadedDigests,
        provenance: {
          writerExecutionId: writerTiming?.executionId ?? '',
          writerAttempt: writerTiming?.attempt ?? 1,
          writerActionType: 'mes:submitReport',
          writerFinishedAt: writerTiming?.finishedAt ?? 0,
          failingExecutionId: failTiming?.executionId ?? '',
          failingAttempt: failTiming?.attempt ?? 1,
          failingActionType: 'mes:submitReport',
          failingFinishedAt: failTiming?.finishedAt ?? 0,
          commits: (prov?.commits ?? []).map((c) => ({
            commitId: c.commitId,
            executionId: c.execution?.executionId ?? '',
            attempt: c.execution?.attempt ?? 0,
            ownerKind: c.ownerKind,
            origin: c.origin,
          })),
        },
        localReverseLookup,
      }),
    });
  })()`);

  // Genuine failure: do NOT swallow or mark expected-fail; runner must exit non-zero
  // and execute real --share-out failure capture.
  throw new Error('MES_PROOF_PARALLEL_FAILURE');
}
