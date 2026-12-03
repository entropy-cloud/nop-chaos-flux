import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const repoRoot = resolve(import.meta.dirname, '../..');
const verifier = resolve(repoRoot, 'scripts/verify-mes-delivery-evidence.mjs');
const ftsRequire = createRequire(resolve(repoRoot, 'packages/flux-test-server/package.json'));
const { strToU8, zipSync } = ftsRequire('fflate') as typeof import('fflate');

const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const writeJson = (path: string, value: unknown) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2));
};

const SENTINEL = 'MES_PRIVATE_SENTINEL_DO_NOT_LEAK_9f8e7d';
const BASELINE_REV = '1'.repeat(40);
const CANDIDATE_REV = '2'.repeat(40);
const RUN_ID = 'mes-fail-subrun-20261201-01';

let workDir: string;

function makeLock(role: 'baseline' | 'candidate', revision: string) {
  const dir = join(workDir, `lock-${role}`);
  const facade = sha(`facade-${role}-${revision}`);
  const ui = sha(`ui-${role}-${revision}`);
  const hostLock = sha(`hostLock-${role}-${revision}`);
  const hostState = sha(`hostState-${role}-${revision}`);
  const assets = sha(`assets-${role}-${revision}`);
  const registration = sha(`registration-${role}-${revision}`);
  const imports = sha(`imports-${role}-${revision}`);
  const lock = {
    version: 1,
    role,
    mode: 'artifact',
    revision,
    build: {
      dependencies: sha(`deps-${role}`),
      compiler: sha(`compiler-${role}`),
      core: sha(`core-${role}`),
      formula: sha(`formula-${role}`),
    },
    artifacts: { facade, ui, hostLock, hostState },
    inputs: { assets, registration, imports },
    receipt: sha(`receipt-${role}`),
  };
  const lockPath = join(dir, 'lock.json');
  writeJson(lockPath, lock);
  return { lock, lockPath, lockSha: sha(readFileSync(lockPath)) };
}

function makeShareRun(overrides?: {
  packageId?: string;
  commitExecution?: number;
  commitAttempt?: number;
  extraCommit?: boolean;
  htmlOverride?: string;
}) {
  const packageId = overrides?.packageId ?? randomUUID();
  const srcRef1 = randomUUID();
  const srcRef2 = randomUUID();
  const commits: Array<Record<string, unknown>> = [
    {
      id: 1,
      execution: overrides?.commitExecution ?? 1,
      attempt: overrides?.commitAttempt ?? 1,
      ownerKind: 'scope',
      origin: 'action',
      attribution: 'attributed',
      pathCount: 1,
      lateWrite: false,
    },
  ];
  if (overrides?.extraCommit) {
    commits.push({
      id: 2,
      execution: 2,
      attempt: 1,
      ownerKind: 'scope',
      origin: 'action',
      attribution: 'attributed',
      pathCount: 1,
      lateWrite: false,
    });
  }
  const shareEvidence = {
    format: 'flux-share-evidence',
    version: 1,
    packageId,
    events: [
      { id: 1, kind: 'action:start', level: 'info', code: null, durationMs: 5, parent: null, source: null },
      { id: 2, kind: 'action:end', level: 'success', code: null, durationMs: 12, parent: 1, source: null },
      { id: 3, kind: 'action:start', level: 'info', code: null, durationMs: 4, parent: null, source: null },
      { id: 4, kind: 'error', level: 'error', code: 'runtime-error', durationMs: 18, parent: 3, source: null },
    ],
    summary: { eventCount: 4, errorCount: 1, latestError: 4, earliestError: 4, omitted: 0 },
    extensions: {
      'execution-provenance/v1': {
        executions: [
          {
            id: 1,
            parent: null,
            event: 2,
            attempt: 1,
            scope: 'step',
            status: 'success',
            reason: null,
            transportAttempts: null,
            lateResult: false,
            source: srcRef1,
            definitionSource: null,
          },
          {
            id: 2,
            parent: null,
            event: 4,
            attempt: 1,
            scope: 'step',
            status: 'failed',
            reason: 'error',
            transportAttempts: null,
            lateResult: false,
            source: srcRef2,
            definitionSource: null,
          },
        ],
        commits,
        evictedExecutions: 0,
        evictedCommits: 0,
      },
    },
  };
  const run = {
    format: 'flux-share-run',
    version: 1,
    status: 'shared',
    exitCode: 1,
    passed: 0,
    failed: 1,
    packages: [shareEvidence],
  };
  const runText = JSON.stringify(run);
  const html =
    overrides?.htmlOverride ??
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>Flux share evidence</title><h1>shared</h1><p>0 passed · 1 failed</p><table><tbody></tbody></table></html>`;
  return { packageId, runText, html, runSha: sha(runText) };
}

function buildValidFixture() {
  const baseline = makeLock('baseline', BASELINE_REV);
  const candidate = makeLock('candidate', CANDIDATE_REV);
  const runDir = join(workDir, 'run');

  writeJson(join(runDir, 'comparison/report.json'), {
    version: 1,
    scope: 'artifact',
    outcome: 'clear',
    locks: { baseline: baseline.lockSha, candidate: candidate.lockSha },
    findings: [],
  });
  writeJson(join(runDir, 'comparison/static-negatives.json'), {
    version: 1,
    checkedBeforeBrowserAt: 1000,
    browserStartedAt: 2000,
    staticNegativesRejected: [
      { id: 'removed-slot-prop', exitCode: 1, outcome: 'blocked' },
      { id: 'invalid-action-shape', exitCode: 1, outcome: 'blocked' },
    ],
    dynamicSelectorIndeterminate: {
      id: 'dynamic-selector-expression',
      classification: 'unknown',
      requiresEvidence: true,
    },
  });

  const makePhaseEvidence = (
    phase: 'baseline' | 'candidate' | 'restored-baseline',
    lockObj: ReturnType<typeof makeLock>['lock'],
    sessionId: string,
  ) => {
    writeJson(join(runDir, `subruns/${phase}/evidence.json`), {
      version: 1,
      phase,
      status: 'passed',
      navigated: true,
      debuggerPresent: true,
      strictModeActive: true,
      mockSessionId: sessionId,
      loadedDigests: {
        facade: lockObj.artifacts.facade,
        ui: lockObj.artifacts.ui,
        assets: lockObj.inputs.assets,
        imports: lockObj.inputs.imports,
        registration: lockObj.inputs.registration,
      },
      assertions: {
        submitSuccess: true,
        illegalTransitionRejected: true,
        illegalTransitionCode: 'ILLEGAL_TRANSITION',
        conservationGuardRejected: true,
        conservationGuardCode: 'GUARD_CONSERVATION',
        shiftFieldPresent: phase === 'candidate',
        conditionalValidationActive: phase === 'candidate',
      },
    });
  };

  makePhaseEvidence('baseline', baseline.lock, 'mock-session-baseline-1');
  makePhaseEvidence('candidate', candidate.lock, 'mock-session-candidate-2');
  makePhaseEvidence('restored-baseline', baseline.lock, 'mock-session-restored-3');

  const share = makeShareRun();
  mkdirSync(join(runDir, 'share/raw'), { recursive: true });
  mkdirSync(join(runDir, 'share/staged'), { recursive: true });
  writeFileSync(join(runDir, 'share/raw/run.json'), share.runText);
  writeFileSync(join(runDir, 'share/staged/run.json'), share.runText);
  writeFileSync(join(runDir, 'share/staged/index.html'), share.html);
  const zip = zipSync({ 'index.html': strToU8(share.html), 'run.json': strToU8(share.runText) });
  writeFileSync(join(runDir, 'share/staged/flux-share.zip'), zip);

  writeJson(join(runDir, 'subruns/failing-candidate/evidence.json'), {
    version: 1,
    phase: 'failing-candidate',
    runId: RUN_ID,
    spec: 'tests/e2e/flux/mes-delivery-failing-subrun.flux-spec.ts',
    runnerExitCode: 1,
    passedCount: 0,
    failedCount: 1,
    navigated: true,
    debuggerPresent: true,
    strictModeActive: true,
    faultCode: 'MES_PROOF_PARALLEL_FAILURE',
    privateSentinel: SENTINEL,
    mockWriteCount: 1,
    extraDispatchCountDuringCapture: 0,
    sharePackageId: share.packageId,
    shareBundleSha256: share.runSha,
    loadedDigests: {
      facade: candidate.lock.artifacts.facade,
      ui: candidate.lock.artifacts.ui,
      assets: candidate.lock.inputs.assets,
      imports: candidate.lock.inputs.imports,
      registration: candidate.lock.inputs.registration,
    },
    provenance: {
      writerExecutionId: 'exec-writer-1',
      writerAttempt: 1,
      writerActionType: 'mes:submitReport',
      writerFinishedAt: 200,
      failingExecutionId: 'exec-fail-2',
      failingAttempt: 1,
      failingActionType: 'mes:submitReport',
      failingFinishedAt: 150,
      commits: [
        {
          commitId: 'commit-1',
          executionId: 'exec-writer-1',
          attempt: 1,
          ownerKind: 'scope',
          origin: 'action',
        },
      ],
    },
    localReverseLookup: {
      authorized: true,
      matchedRevision: CANDIDATE_REV,
      unauthorizedRejected: true,
      wrongRevisionRejected: true,
      privateMapPublished: false,
    },
  });

  return { baseline, candidate, runDir, share };
}

function runVerifier(baselinePath: string, candidatePath: string, runDir: string, expectRunId = RUN_ID) {
  return spawnSync(
    process.execPath,
    [
      verifier,
      '--baseline',
      baselinePath,
      '--candidate',
      candidatePath,
      '--run-dir',
      runDir,
      '--expect-run-id',
      expectRunId,
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
}

describe('verify-mes-delivery-evidence negative controls', () => {
  beforeEach(() => {
    workDir = mkdtempSync(join(tmpdir(), 'mes-delivery-evidence-'));
  });

  afterEach(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  it('passes for a complete, reconciled, leak-free delivery evidence bundle', () => {
    const { baseline, candidate, runDir } = buildValidFixture();
    const res = runVerifier(baseline.lockPath, candidate.lockPath, runDir);
    expect(res.status, res.stderr || res.stdout).toBe(0);
  });

  it('rejects missing comparison report', () => {
    const { baseline, candidate, runDir } = buildValidFixture();
    unlinkSync(join(runDir, 'comparison/report.json'));
    const res = runVerifier(baseline.lockPath, candidate.lockPath, runDir);
    expect(res.status).not.toBe(0);
  });

  it('rejects missing share bundle', () => {
    const { baseline, candidate, runDir } = buildValidFixture();
    unlinkSync(join(runDir, 'share/staged/flux-share.zip'));
    const res = runVerifier(baseline.lockPath, candidate.lockPath, runDir);
    expect(res.status).not.toBe(0);
  });

  it('rejects wrong fault code', () => {
    const { baseline, candidate, runDir } = buildValidFixture();
    const p = join(runDir, 'subruns/failing-candidate/evidence.json');
    const ev = JSON.parse(readFileSync(p, 'utf8'));
    ev.faultCode = 'WRONG_FAULT_CODE';
    writeJson(p, ev);
    const res = runVerifier(baseline.lockPath, candidate.lockPath, runDir);
    expect(res.status).not.toBe(0);
  });

  it('rejects missing debugger', () => {
    const { baseline, candidate, runDir } = buildValidFixture();
    const p = join(runDir, 'subruns/failing-candidate/evidence.json');
    const ev = JSON.parse(readFileSync(p, 'utf8'));
    ev.debuggerPresent = false;
    writeJson(p, ev);
    const res = runVerifier(baseline.lockPath, candidate.lockPath, runDir);
    expect(res.status).not.toBe(0);
  });

  it('rejects navigation-only failure or passing runner exit code', () => {
    const { baseline, candidate, runDir } = buildValidFixture();
    const p = join(runDir, 'subruns/failing-candidate/evidence.json');
    const ev = JSON.parse(readFileSync(p, 'utf8'));
    ev.navigated = false;
    writeJson(p, ev);
    expect(runVerifier(baseline.lockPath, candidate.lockPath, runDir).status).not.toBe(0);

    ev.navigated = true;
    ev.runnerExitCode = 0;
    writeJson(p, ev);
    expect(runVerifier(baseline.lockPath, candidate.lockPath, runDir).status).not.toBe(0);
  });

  it('rejects stale or wrong artifact digest', () => {
    const { baseline, candidate, runDir } = buildValidFixture();
    const p = join(runDir, 'subruns/candidate/evidence.json');
    const ev = JSON.parse(readFileSync(p, 'utf8'));
    ev.loadedDigests.facade = sha('stale-facade');
    writeJson(p, ev);
    const res = runVerifier(baseline.lockPath, candidate.lockPath, runDir);
    expect(res.status).not.toBe(0);
  });

  it('rejects share bundle from another run of the same candidate revision', () => {
    const { baseline, candidate, runDir } = buildValidFixture();
    const otherShare = makeShareRun();
    writeFileSync(join(runDir, 'share/raw/run.json'), otherShare.runText);
    writeFileSync(join(runDir, 'share/staged/run.json'), otherShare.runText);
    writeFileSync(
      join(runDir, 'share/staged/flux-share.zip'),
      zipSync({ 'index.html': strToU8(otherShare.html), 'run.json': strToU8(otherShare.runText) }),
    );
    expect(runVerifier(baseline.lockPath, candidate.lockPath, runDir).status).not.toBe(0);
    expect(runVerifier(baseline.lockPath, candidate.lockPath, runDir, 'other-run-id').status).not.toBe(0);
  });

  it('rejects wrong execution -> attempt -> commit causal edge', () => {
    const { baseline, candidate, runDir } = buildValidFixture();
    const badEdgeShare = makeShareRun({ commitExecution: 2, commitAttempt: 1 });
    writeFileSync(join(runDir, 'share/raw/run.json'), badEdgeShare.runText);
    writeFileSync(join(runDir, 'share/staged/run.json'), badEdgeShare.runText);
    writeFileSync(
      join(runDir, 'share/staged/flux-share.zip'),
      zipSync({ 'index.html': strToU8(badEdgeShare.html), 'run.json': strToU8(badEdgeShare.runText) }),
    );
    const p = join(runDir, 'subruns/failing-candidate/evidence.json');
    const ev = JSON.parse(readFileSync(p, 'utf8'));
    ev.sharePackageId = badEdgeShare.packageId;
    ev.shareBundleSha256 = badEdgeShare.runSha;
    writeJson(p, ev);
    const res = runVerifier(baseline.lockPath, candidate.lockPath, runDir);
    expect(res.status).not.toBe(0);
  });

  it('rejects unexpected second write or extra diagnostic dispatch', () => {
    const { baseline, candidate, runDir } = buildValidFixture();
    const p = join(runDir, 'subruns/failing-candidate/evidence.json');
    const ev = JSON.parse(readFileSync(p, 'utf8'));
    ev.mockWriteCount = 2;
    writeJson(p, ev);
    expect(runVerifier(baseline.lockPath, candidate.lockPath, runDir).status).not.toBe(0);

    ev.mockWriteCount = 1;
    ev.extraDispatchCountDuringCapture = 1;
    writeJson(p, ev);
    expect(runVerifier(baseline.lockPath, candidate.lockPath, runDir).status).not.toBe(0);
  });

  it('rejects sentinel leak in staged share output or archive', () => {
    const { baseline, candidate, runDir } = buildValidFixture();
    const leakedHtml = `<!doctype html><html><body>${SENTINEL}</body></html>`;
    const share = makeShareRun({ htmlOverride: leakedHtml });
    writeFileSync(join(runDir, 'share/raw/run.json'), share.runText);
    writeFileSync(join(runDir, 'share/staged/run.json'), share.runText);
    writeFileSync(join(runDir, 'share/staged/index.html'), leakedHtml);
    writeFileSync(
      join(runDir, 'share/staged/flux-share.zip'),
      zipSync({ 'index.html': strToU8(leakedHtml), 'run.json': strToU8(share.runText) }),
    );
    const p = join(runDir, 'subruns/failing-candidate/evidence.json');
    const ev = JSON.parse(readFileSync(p, 'utf8'));
    ev.sharePackageId = share.packageId;
    ev.shareBundleSha256 = share.runSha;
    writeJson(p, ev);
    const res = runVerifier(baseline.lockPath, candidate.lockPath, runDir);
    expect(res.status).not.toBe(0);
  });
});
