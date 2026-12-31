import type { FtGlobal } from '@nop-chaos/flux-test-driver';

/**
 * HARNESS-ONLY SPEC (e2e23-p3 adjudication): this spec drives the isolated
 * MES delivery host built by `host-builder.mjs` and served by
 * `scripts/run-mes-delivery-proof.mjs` (baseUrl = that host, `/#mes` hash).
 * The playground dev server has no `mes` route (`parseRoute` falls back to
 * home) and no `mes-isolated-host` mount point, so under the generic
 * tests/e2e/flux sweep the first assertion can never pass — the spec lived
 * in the wrong directory and was permanently red by construction there
 * (DIAG 2026-12-29 "首屏 surface 未出现 15s"). It now lives next to its
 * sibling `mes-delivery-failing-subrun.flux-spec.ts` and runs only via the
 * orchestrator.
 */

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
    await sleep(80);
  }
  throw new Error(`retry timeout (${label}): last=${JSON.stringify(last)}`);
}

export default async function mesDeliveryHardening(ft: FtGlobal): Promise<{ phase: string }> {
  await ft.goto('/#mes');
  await ft.expectWeb(ft.locator('[data-testid="mes-isolated-host"]')).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('[data-testid="mes-report-region"]')).toBeVisible({ timeoutMs: 15_000 });

  const envCheck = await ft.evaluate<{
    debuggerPresent: boolean;
    strictModeActive: boolean;
    phase: string;
    mockSessionId: string;
    loadedDigests: Record<string, string>;
  }>(`(() => {
    const api = window.__NOP_DEBUGGER_API__;
    const state = window.__MES_PROOF_STATE__;
    return {
      debuggerPresent: Boolean(api && typeof api.exportShareEvidence === 'function' && typeof api.queryExecutionProvenance === 'function'),
      strictModeActive: Boolean(state?.strictModeActive),
      phase: String(state?.phase ?? ''),
      mockSessionId: String(state?.mockSessionId ?? ''),
      loadedDigests: state?.loadedDigests ?? {},
    };
  })()`);

  if (!envCheck.debuggerPresent) {
    throw new Error('Debugger API missing in isolated MES host');
  }
  if (!envCheck.strictModeActive) {
    throw new Error('Strict validation flags inactive in isolated MES host');
  }

  // 1. Valid report submit
  await ft.locator('[data-testid="mes-btn-submit-valid"]').click();
  await retryEvaluate<number>(
    ft,
    `window.__MES_PROOF_STATE__.mockWriteCount`,
    (count) => count === 1,
    10_000,
    'valid submit mockWriteCount === 1',
  );
  const card4AfterSubmit = await ft.evaluate<{ completedQty: number } | null>(
    `window.__MES_PROOF_STATE__.getCard('job-card-0004')`,
  );
  if (!card4AfterSubmit || card4AfterSubmit.completedQty !== 45) {
    throw new Error(`Expected job-card-0004 completedQty=45, got ${JSON.stringify(card4AfterSubmit)}`);
  }

  // 2. Illegal transition (job-card-0001 RELEASED -> completeJob => ILLEGAL_TRANSITION)
  await ft.locator('[data-testid="mes-btn-illegal-transition"]').click();
  const illegalCode = await retryEvaluate<string>(
    ft,
    `window.__MES_PROOF_STATE__.lastErrorCode`,
    (code) => code === 'ILLEGAL_TRANSITION',
    10_000,
    'ILLEGAL_TRANSITION rejection',
  );
  const card1AfterIllegal = await ft.evaluate<{ status: string } | null>(
    `window.__MES_PROOF_STATE__.getCard('job-card-0001')`,
  );
  if (!card1AfterIllegal || card1AfterIllegal.status !== 'RELEASED') {
    throw new Error(`Expected job-card-0001 status unchanged (RELEASED), got ${JSON.stringify(card1AfterIllegal)}`);
  }

  // 3. Conservation guard (50 + 20 > 60 => GUARD_CONSERVATION, mockWriteCount stays 1)
  const card2Before = await ft.evaluate<{ completedQty: number } | null>(
    `window.__MES_PROOF_STATE__.getCard('job-card-0002')`,
  );
  await ft.locator('[data-testid="mes-btn-submit-conservation"]').click();
  const conservationCode = await retryEvaluate<string>(
    ft,
    `window.__MES_PROOF_STATE__.lastErrorCode`,
    (code) => code === 'GUARD_CONSERVATION',
    10_000,
    'GUARD_CONSERVATION rejection',
  );
  const card2After = await ft.evaluate<{ completedQty: number } | null>(
    `window.__MES_PROOF_STATE__.getCard('job-card-0002')`,
  );
  const writeCountAfterGuard = await ft.evaluate<number>(
    `window.__MES_PROOF_STATE__.mockWriteCount`,
  );
  if (
    !card2Before ||
    !card2After ||
    card2Before.completedQty !== card2After.completedQty ||
    writeCountAfterGuard !== 1
  ) {
    throw new Error('Conservation guard did not preserve state or incremented write count');
  }

  // 4. Variant check: candidate has shift field + conditional validation; baseline/restored does not
  const shiftCount = await ft.evaluate<number>(
    `document.querySelectorAll('[data-testid="mes-shift-input"]').length`,
  );
  const isCandidate = envCheck.phase === 'candidate';
  let conditionalValidationActive = false;
  if (isCandidate) {
    if (shiftCount !== 1) {
      throw new Error(`Candidate must render shift field, found ${shiftCount}`);
    }
    await ft.locator('[data-testid="mes-shift-night-btn"]').click();
    await ft.expectWeb(ft.locator('[data-testid="mes-shift-warning"]')).toBeVisible({ timeoutMs: 5_000 });
    conditionalValidationActive = true;
  } else if (shiftCount !== 0) {
    throw new Error(`Baseline/restored must not render shift field, found ${shiftCount}`);
  }

  // Record browser-observed evidence back to isolated host server
  await ft.evaluate(`(async () => {
    await fetch('/__proof__/record', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        version: 1,
        phase: ${JSON.stringify(envCheck.phase)},
        status: 'passed',
        navigated: true,
        debuggerPresent: true,
        strictModeActive: ${JSON.stringify(envCheck.strictModeActive)},
        mockSessionId: ${JSON.stringify(envCheck.mockSessionId)},
        loadedDigests: ${JSON.stringify(envCheck.loadedDigests)},
        assertions: {
          submitSuccess: true,
          illegalTransitionRejected: true,
          illegalTransitionCode: ${JSON.stringify(illegalCode)},
          conservationGuardRejected: true,
          conservationGuardCode: ${JSON.stringify(conservationCode)},
          shiftFieldPresent: ${JSON.stringify(shiftCount === 1)},
          conditionalValidationActive: ${JSON.stringify(conditionalValidationActive)},
        },
      }),
    });
  })()`);

  return { phase: envCheck.phase };
}
