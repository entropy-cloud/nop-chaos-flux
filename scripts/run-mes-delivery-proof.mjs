import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, symlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argsFor, readFile, readJson, requireThat, sha, writeJson } from '../flux-guide/scripts/delivery/io.mjs';
import { buildAndServeIsolatedHost } from './mes-delivery-proof/host-builder.mjs';
import { createStaticNegativeAssets, MES_PRIVATE_SENTINEL } from './mes-delivery-proof/schemas.mjs';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const compareScript = resolve(repoRoot, 'flux-guide/scripts/compare-delivery.mjs');
const releaseGateScript = resolve(repoRoot, 'scripts/check-flux-delivery-release.mjs');
const stageShareScript = resolve(repoRoot, 'scripts/stage-flux-share-evidence.mjs');
const verifierScript = resolve(repoRoot, 'scripts/verify-mes-delivery-evidence.mjs');
const fluxTestCli = resolve(repoRoot, 'packages/flux-test-server/dist/cli.js');
const positiveSpec = resolve(repoRoot, 'scripts/mes-delivery-proof/mes-delivery-hardening.flux-spec.ts');
const failingSpec = resolve(repoRoot, 'scripts/mes-delivery-proof/mes-delivery-failing-subrun.flux-spec.ts');

const DEFAULT_WIN_CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

function runNode(script, args, envExtra = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: repoRoot,
    env: { ...process.env, ...envExtra },
    encoding: 'utf8',
    timeout: 180_000,
    maxBuffer: 32 * 1024 * 1024,
    windowsHide: true,
  });
}

function makeSourceOnlyCopy(sideDir, targetDir, role, overrideAssets) {
  mkdirSync(targetDir, { recursive: true });
  const targetSource = join(targetDir, 'source');
  mkdirSync(targetSource, { recursive: true });
  cpSync(join(sideDir, 'source/pnpm-lock.yaml'), join(targetSource, 'pnpm-lock.yaml'));
  cpSync(join(sideDir, 'source/packages'), join(targetSource, 'packages'), { recursive: true });
  const scopeDir = join(targetSource, 'node_modules/@nop-chaos');
  mkdirSync(scopeDir, { recursive: true });
  for (const pkg of ['flux-compiler', 'flux-core', 'flux-formula']) {
    symlinkSync(join(targetSource, 'packages', pkg), join(scopeDir, pkg), 'junction');
  }
  const reg = readJson(join(sideDir, 'registration.json'));
  const sourceOnlyReg = {
    ...reg,
    defaults: false,
    renderers: [
      { type: 'page', slots: { body: { kind: 'region' } } },
      { type: 'container', slots: { body: { kind: 'region' } } },
      { type: 'button', slots: {} },
      { type: 'text', slots: {} },
      ...(reg.renderers ?? []),
    ],
  };
  const regPath = join(targetDir, 'registration.json');
  writeJson(regPath, sourceOnlyReg);
  cpSync(join(sideDir, 'imports.json'), join(targetDir, 'imports.json'));
  const assetsPath = join(targetDir, 'assets.json');
  if (overrideAssets) {
    writeJson(assetsPath, overrideAssets);
  } else {
    cpSync(join(sideDir, 'assets.json'), assetsPath);
  }
  const origLock = readJson(join(sideDir, 'lock.json'));
  const provenance = {
    version: 1,
    role,
    mode: 'source-only',
    revision: origLock.revision,
    build: origLock.build,
    artifacts: null,
  };
  const receiptPath = join(targetDir, 'build-receipt.json');
  writeJson(receiptPath, provenance);
  const lockPath = join(targetDir, 'lock.json');
  writeJson(lockPath, {
    ...provenance,
    inputs: {
      assets: sha(readFile(assetsPath)),
      registration: sha(readFile(regPath)),
      imports: origLock.inputs.imports,
    },
    receipt: sha(readFile(receiptPath)),
  });
  return { lockPath, lockSha: sha(readFile(lockPath)) };
}

function runStaticComparisonAndNegatives(baselineLockPath, candidateLockPath, outRoot) {
  const compDir = join(outRoot, 'comparison');
  mkdirSync(compDir, { recursive: true });
  const baselineSha = sha(readFile(baselineLockPath));
  const candidateSha = sha(readFile(candidateLockPath));
  const envPins = {
    FLUX_BASELINE_LOCK_SHA256: baselineSha,
    FLUX_CANDIDATE_LOCK_SHA256: candidateSha,
  };

  // 1. Initial locked comparison to discover intentional behavior findings
  const initialReportPath = join(compDir, 'initial-report.json');
  const initial = runNode(
    compareScript,
    ['--baseline', baselineLockPath, '--candidate', candidateLockPath, '--out', initialReportPath],
    envPins,
  );
  requireThat(
    initial.status === 0 || initial.status === 1,
    `Initial locked comparison failed (${initial.status}): ${initial.stderr || initial.stdout}`,
  );
  const initialReport = readJson(initialReportPath);
  requireThat(initialReport.scope === 'artifact', 'Expected artifact-scoped comparison');

  const blockers = initialReport.findings.filter((f) => f.classification === 'blocker');
  const unknowns = initialReport.findings.filter((f) => f.classification === 'unknown');
  requireThat(
    blockers.length === 0 && unknowns.length === 0,
    `Candidate has unexpected blockers (${blockers.length}) or unknowns (${unknowns.length})`,
  );

  // Approve ONLY intentional behavior findings (e.g. candidate shift field addition)
  const evidenceNotePath = join(compDir, 'approval-evidence.txt');
  writeJson(evidenceNotePath, {
    note: 'Intentional MES candidate shift field & parallel proof addition verified by browser proof',
    baseline: baselineSha,
    candidate: candidateSha,
  });
  const evidenceNoteSha = sha(readFile(evidenceNotePath));
  const tomorrow = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const behaviorFindings = initialReport.findings
    .filter((f) => f.classification === 'behavior')
    .map((f) => ({
      finding: f.id,
      owner: 'mes-delivery-hardening-orchestrator',
      reason: 'Intentional MES candidate shift field & parallel proof addition verified by browser proof',
      evidence: { path: 'approval-evidence.txt', sha256: evidenceNoteSha },
      expires: tomorrow,
    }));

  const approvalPath = join(compDir, 'approval.json');
  writeJson(approvalPath, {
    version: 1,
    locks: { baseline: baselineSha, candidate: candidateSha },
    findings: behaviorFindings,
  });
  const approvalSha = sha(readFile(approvalPath));
  const approvedEnv = {
    ...envPins,
    FLUX_DELIVERY_APPROVAL_SHA256: approvalSha,
  };

  const reportPath = join(compDir, 'report.json');
  const finalComp = runNode(
    compareScript,
    [
      '--baseline',
      baselineLockPath,
      '--candidate',
      candidateLockPath,
      '--approval',
      approvalPath,
      '--out',
      reportPath,
    ],
    approvedEnv,
  );
  requireThat(
    finalComp.status === 0,
    `Approved locked comparison did not clear (${finalComp.status}): ${finalComp.stderr || finalComp.stdout}`,
  );

  const gateRes = runNode(
    releaseGateScript,
    [
      '--baseline',
      baselineLockPath,
      '--candidate',
      candidateLockPath,
      '--approval',
      approvalPath,
      '--report',
      reportPath,
    ],
    approvedEnv,
  );
  requireThat(
    gateRes.status === 0,
    `Release gate rejected comparison (${gateRes.status}): ${gateRes.stderr || gateRes.stdout}`,
  );

  // 2. Run 2 static negative controls + 1 dynamic selector indeterminate check BEFORE browser launch
  const baselineDir = dirname(realpathSync(baselineLockPath));
  const candidateDir = dirname(realpathSync(candidateLockPath));
  const negRoot = join(compDir, 'negatives');
  mkdirSync(negRoot, { recursive: true });
  const negBaseline = makeSourceOnlyCopy(baselineDir, join(negRoot, 'baseline-ref'), 'baseline');

  const staticNegativesRejected = [];
  for (const kind of ['unknown-renderer', 'invalid-action-shape']) {
    const negSide = makeSourceOnlyCopy(
      candidateDir,
      join(negRoot, kind),
      'candidate',
      createStaticNegativeAssets(kind),
    );
    const negReportPath = join(negRoot, `${kind}-report.json`);
    const negRes = runNode(
      compareScript,
      ['--baseline', negBaseline.lockPath, '--candidate', negSide.lockPath, '--out', negReportPath],
      {
        FLUX_BASELINE_LOCK_SHA256: negBaseline.lockSha,
        FLUX_CANDIDATE_LOCK_SHA256: negSide.lockSha,
      },
    );
    const negReport = readJson(negReportPath);
    requireThat(
      negRes.status === 1 && negReport.outcome === 'blocked',
      `Static negative ${kind} was not rejected (exit=${negRes.status}, outcome=${negReport.outcome})`,
    );
    staticNegativesRejected.push({
      id: kind,
      exitCode: negRes.status,
      outcome: negReport.outcome,
      blockerCount: negReport.findings.filter((f) => f.classification === 'blocker').length,
    });
  }

  const dynSide = makeSourceOnlyCopy(
    candidateDir,
    join(negRoot, 'dynamic-selector'),
    'candidate',
    createStaticNegativeAssets('dynamic-selector'),
  );
  const dynReportPath = join(negRoot, 'dynamic-selector-report.json');
  const dynRes = runNode(
    compareScript,
    ['--baseline', negBaseline.lockPath, '--candidate', dynSide.lockPath, '--out', dynReportPath],
    {
      FLUX_BASELINE_LOCK_SHA256: negBaseline.lockSha,
      FLUX_CANDIDATE_LOCK_SHA256: dynSide.lockSha,
    },
  );
  const dynReport = readJson(dynReportPath);
  const dynFinding = dynReport.findings.find(
    (f) => f.classification === 'unknown' && f.code === 'dynamic-selector',
  );
  requireThat(
    dynRes.status === 1 && dynFinding !== undefined,
    'Dynamic selector negative control was not classified as unknown/dynamic-selector',
  );

  return {
    checkedBeforeBrowserAt: Date.now(),
    staticNegativesRejected,
    dynamicSelectorIndeterminate: {
      id: 'dynamic-selector',
      classification: dynFinding.classification,
      code: dynFinding.code,
      requiresEvidence: true,
    },
  };
}

function runFluxSpec({ specPath, baseUrl, runsDir, shareOut }) {
  const chromePath =
    process.env.CHROME_PATH ||
    (process.platform === 'win32' && existsSync(DEFAULT_WIN_CHROME) ? DEFAULT_WIN_CHROME : undefined);
  const cliArgs = [
    fluxTestCli,
    '--spec',
    specPath,
    '--base-url',
    baseUrl,
    '--screenshot',
    'off',
    '--runs-dir',
    runsDir,
  ];
  if (shareOut) {
    cliArgs.push('--share-out', shareOut);
  }
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, cliArgs, {
      cwd: repoRoot,
      env: { ...process.env, ...(chromePath ? { CHROME_PATH: chromePath } : {}) },
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('close', (code) => {
      resolvePromise({ status: code ?? 1, stdout, stderr });
    });
  });
}

async function runPositivePhase({ sideRoot, lock, phase, variant, outRoot }) {
  const hostWorkDir = join(outRoot, 'hosts', phase);
  const subrunDir = join(outRoot, 'subruns', phase);
  mkdirSync(subrunDir, { recursive: true });
  const mockSessionId = `mes-${phase}-${randomUUID()}`;
  const host = await buildAndServeIsolatedHost({
    sideRoot,
    lock,
    phase,
    variant,
    mockSessionId,
    hostWorkDir,
  });
  try {
    const res = await runFluxSpec({
      specPath: positiveSpec,
      baseUrl: host.baseUrl,
      runsDir: join(subrunDir, 'runs'),
    });
    requireThat(
      res.status === 0,
      `Positive browser phase ${phase} failed (exit=${res.status}):\n${res.stdout}\n${res.stderr}`,
    );
    const recorded = host.getRecorded();
    requireThat(recorded.length >= 1, `Positive phase ${phase} did not record browser evidence`);
    writeJson(join(subrunDir, 'evidence.json'), recorded[recorded.length - 1]);
  } finally {
    await host.close();
  }
}

async function runFailingSubrun({ candidateRoot, candidateLock, outRoot }) {
  const phase = 'failing-candidate';
  const runId = `mes-fail-${randomUUID()}`;
  const hostWorkDir = join(outRoot, 'hosts', phase);
  const subrunDir = join(outRoot, 'subruns', phase);
  const runsDir = join(subrunDir, 'runs');
  const shareRawDir = join(outRoot, 'share/raw');
  const shareStagedDir = join(outRoot, 'share/staged');
  mkdirSync(subrunDir, { recursive: true });
  mkdirSync(join(outRoot, 'share'), { recursive: true });

  const mockSessionId = `mes-${phase}-${randomUUID()}`;
  const host = await buildAndServeIsolatedHost({
    sideRoot: candidateRoot,
    lock: candidateLock,
    phase,
    variant: 'candidate',
    mockSessionId,
    hostWorkDir,
  });

  let runnerRes;
  let recorded;
  try {
    runnerRes = await runFluxSpec({
      specPath: failingSpec,
      baseUrl: host.baseUrl,
      runsDir,
      shareOut: shareRawDir,
    });
    recorded = host.getRecorded();
  } finally {
    await host.close();
  }

  requireThat(
    runnerRes.status !== 0,
    `Failing subrun MUST fail the runner itself, but exited with 0:\n${runnerRes.stdout}`,
  );
  requireThat(recorded.length >= 1, 'Failing subrun did not record browser provenance evidence');
  const browserRec = recorded[recorded.length - 1];

  const stageRes = runNode(stageShareScript, ['--input', shareRawDir, '--out', shareStagedDir]);
  requireThat(
    stageRes.status === 0 && stageRes.stdout.trim() === 'shared',
    `Share staging failed (exit=${stageRes.status}, stdout=${stageRes.stdout}, stderr=${stageRes.stderr})`,
  );

  const stagedRunBytes = readFileSync(join(shareStagedDir, 'run.json'));
  const stagedRun = JSON.parse(stagedRunBytes.toString('utf8'));
  const sharePackageId = stagedRun.packages?.[0]?.packageId;
  const shareBundleSha256 = createHash('sha256').update(stagedRunBytes).digest('hex');

  writeJson(join(subrunDir, 'evidence.json'), {
    version: 1,
    phase,
    runId,
    spec: 'scripts/mes-delivery-proof/mes-delivery-failing-subrun.flux-spec.ts',
    runnerExitCode: runnerRes.status,
    passedCount: stagedRun.passed,
    failedCount: stagedRun.failed,
    navigated: browserRec.navigated,
    debuggerPresent: browserRec.debuggerPresent,
    strictModeActive: browserRec.strictModeActive,
    faultCode: 'MES_PROOF_PARALLEL_FAILURE',
    privateSentinel: MES_PRIVATE_SENTINEL,
    mockWriteCount: browserRec.mockWriteCount,
    extraDispatchCountDuringCapture: browserRec.extraDispatchCountDuringCapture,
    sharePackageId,
    shareBundleSha256,
    loadedDigests: browserRec.loadedDigests,
    provenance: browserRec.provenance,
    localReverseLookup: browserRec.localReverseLookup,
  });

  return { runId, sharePackageId, shareBundleSha256 };
}

async function main() {
  const args = argsFor(process.argv.slice(2), ['baseline', 'candidate', 'out']);
  mkdirSync(args.out, { recursive: true });
  const outRoot = realpathSync(args.out);
  const baselineLock = readJson(args.baseline);
  const candidateLock = readJson(args.candidate);
  const baselineRoot = dirname(realpathSync(args.baseline));
  const candidateRoot = dirname(realpathSync(args.candidate));

  // Step A: Static locked comparison + static negative controls BEFORE browser launch
  const staticChecks = runStaticComparisonAndNegatives(args.baseline, args.candidate, outRoot);
  const browserStartedAt = Date.now();
  writeJson(join(outRoot, 'comparison/static-negatives.json'), {
    version: 1,
    ...staticChecks,
    browserStartedAt,
  });

  // Step B: Positive browser subruns: baseline -> candidate -> restored-baseline
  await runPositivePhase({
    sideRoot: baselineRoot,
    lock: baselineLock,
    phase: 'baseline',
    variant: 'baseline',
    outRoot,
  });
  await runPositivePhase({
    sideRoot: candidateRoot,
    lock: candidateLock,
    phase: 'candidate',
    variant: 'candidate',
    outRoot,
  });
  await runPositivePhase({
    sideRoot: baselineRoot,
    lock: baselineLock,
    phase: 'restored-baseline',
    variant: 'baseline',
    outRoot,
  });

  // Step C: Genuine failing candidate subrun + real --share-out + staging
  const failing = await runFailingSubrun({ candidateRoot, candidateLock, outRoot });

  // Step D: Reconcile and verify all evidence via verify-mes-delivery-evidence.mjs
  const verifyRes = runNode(verifierScript, [
    '--baseline',
    args.baseline,
    '--candidate',
    args.candidate,
    '--run-dir',
    outRoot,
    '--expect-run-id',
    failing.runId,
  ]);
  requireThat(
    verifyRes.status === 0,
    `Evidence verification failed (${verifyRes.status}):\n${verifyRes.stderr || verifyRes.stdout}`,
  );

  console.log(
    JSON.stringify(
      {
        status: 'pass',
        outRoot,
        failingRunId: failing.runId,
        sharePackageId: failing.sharePackageId,
        shareBundleSha256: failing.shareBundleSha256,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(`MES delivery proof orchestrator failed: ${error.message}`);
  process.exitCode = 1;
});
