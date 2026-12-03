import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { equal, isRevision, isSha, requireThat } from '../flux-guide/scripts/delivery/io.mjs';
import { readShareRun } from '../packages/flux-test-server/dist/run-share.js';

function parseCliArgs(argv) {
  const out = {};
  const required = ['baseline', 'candidate', 'run-dir', 'expect-run-id'];
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    const value = argv[i + 1];
    requireThat(
      typeof flag === 'string' && flag.startsWith('--') && typeof value === 'string' && value.length > 0 && !value.startsWith('--'),
      `Invalid argument pair at ${flag}`,
    );
    const key = flag.slice(2);
    requireThat(required.includes(key) && out[key] === undefined, `Unexpected or duplicate argument: ${flag}`);
    out[key] = key === 'expect-run-id' ? value : resolve(value);
  }
  for (const key of required) {
    requireThat(typeof out[key] === 'string' && out[key].length > 0, `Missing required argument: --${key}`);
  }
  return out;
}

const ftsRequire = createRequire(new URL('../packages/flux-test-server/package.json', import.meta.url));
const { strFromU8, unzipSync } = ftsRequire('fflate');

const sha = (data) => createHash('sha256').update(data).digest('hex');

function readRequiredBytes(path, label) {
  requireThat(existsSync(path), `Missing ${label}: ${path}`);
  return readFileSync(path);
}

function readRequiredJson(path, label) {
  const bytes = readRequiredBytes(path, label);
  try {
    return { data: JSON.parse(bytes.toString('utf8')), sha256: sha(bytes), bytes };
  } catch (error) {
    throw new Error(`Invalid JSON in ${label}: ${error.message}`);
  }
}

function validateLock(path, expectedRole) {
  const { data: lock, sha256 } = readRequiredJson(path, `${expectedRole} lock`);
  requireThat(
    lock.version === 1 &&
      lock.role === expectedRole &&
      lock.mode === 'artifact' &&
      isRevision(lock.revision) &&
      lock.artifacts &&
      isSha(lock.artifacts.facade) &&
      isSha(lock.artifacts.ui) &&
      isSha(lock.artifacts.hostLock) &&
      isSha(lock.artifacts.hostState) &&
      lock.inputs &&
      isSha(lock.inputs.assets) &&
      isSha(lock.inputs.registration) &&
      isSha(lock.inputs.imports),
    `Invalid ${expectedRole} artifact lock structure`,
  );
  return { lock, sha256 };
}

function assertDigestsMatchLock(loaded, lock, label) {
  requireThat(loaded && typeof loaded === 'object', `Missing loadedDigests for ${label}`);
  const expected = {
    facade: lock.artifacts.facade,
    ui: lock.artifacts.ui,
    assets: lock.inputs.assets,
    imports: lock.inputs.imports,
    registration: lock.inputs.registration,
  };
  for (const [key, digest] of Object.entries(expected)) {
    requireThat(
      loaded[key] === digest,
      `Artifact/input digest mismatch for ${label}.${key}: expected ${digest}, got ${loaded[key]}`,
    );
  }
}

function verifyComparison(runDir, baselineSha, candidateSha) {
  const { data: report } = readRequiredJson(
    join(runDir, 'comparison/report.json'),
    'comparison report',
  );
  requireThat(
    report.version === 1 && report.scope === 'artifact' && report.outcome === 'clear',
    `Comparison report must be artifact-scoped and clear (got scope=${report.scope}, outcome=${report.outcome})`,
  );
  requireThat(
    equal(report.locks, { baseline: baselineSha, candidate: candidateSha }),
    'Comparison report locks do not match the two locked inputs',
  );

  const { data: negatives } = readRequiredJson(
    join(runDir, 'comparison/static-negatives.json'),
    'static negative controls report',
  );
  requireThat(
    negatives.version === 1 &&
      typeof negatives.checkedBeforeBrowserAt === 'number' &&
      typeof negatives.browserStartedAt === 'number' &&
      negatives.checkedBeforeBrowserAt <= negatives.browserStartedAt,
    'Static negative controls must execute before browser launch',
  );
  requireThat(
    Array.isArray(negatives.staticNegativesRejected) &&
      negatives.staticNegativesRejected.length >= 2 &&
      negatives.staticNegativesRejected.every(
        (item) => item && item.exitCode === 1 && item.outcome === 'blocked',
      ),
    'Both static negative controls must be rejected before browser launch',
  );
  requireThat(
    negatives.dynamicSelectorIndeterminate &&
      negatives.dynamicSelectorIndeterminate.classification === 'unknown' &&
      negatives.dynamicSelectorIndeterminate.requiresEvidence === true,
    'Dynamic selector negative control must be marked unknown / requiresEvidence',
  );
}

function verifyPositivePhases(runDir, baselineLock, candidateLock) {
  const sessions = new Set();
  const specs = [
    { phase: 'baseline', lock: baselineLock, expectShift: false },
    { phase: 'candidate', lock: candidateLock, expectShift: true },
    { phase: 'restored-baseline', lock: baselineLock, expectShift: false },
  ];
  for (const { phase, lock, expectShift } of specs) {
    const { data: ev } = readRequiredJson(
      join(runDir, `subruns/${phase}/evidence.json`),
      `${phase} subrun evidence`,
    );
    requireThat(
      ev.version === 1 &&
        ev.phase === phase &&
        ev.status === 'passed' &&
        ev.navigated === true &&
        ev.debuggerPresent === true &&
        ev.strictModeActive === true,
      `Positive phase ${phase} failed browser/debugger/strict prerequisites`,
    );
    requireThat(
      typeof ev.mockSessionId === 'string' && ev.mockSessionId.length > 0 && !sessions.has(ev.mockSessionId),
      `Positive phase ${phase} must use a fresh isolated mock session`,
    );
    sessions.add(ev.mockSessionId);
    assertDigestsMatchLock(ev.loadedDigests, lock, phase);
    const a = ev.assertions;
    requireThat(
      a &&
        a.submitSuccess === true &&
        a.illegalTransitionRejected === true &&
        a.illegalTransitionCode === 'ILLEGAL_TRANSITION' &&
        a.conservationGuardRejected === true &&
        a.conservationGuardCode === 'GUARD_CONSERVATION' &&
        a.shiftFieldPresent === expectShift &&
        a.conditionalValidationActive === expectShift,
      `Positive phase ${phase} business/variant assertions incomplete`,
    );
  }
}

function verifyFailingSubrunAndShare(runDir, candidateLock, expectRunId) {
  const { data: ev } = readRequiredJson(
    join(runDir, 'subruns/failing-candidate/evidence.json'),
    'failing candidate subrun evidence',
  );
  requireThat(
    ev.version === 1 && ev.phase === 'failing-candidate',
    'Invalid failing-candidate evidence header',
  );
  requireThat(
    ev.runId === expectRunId,
    `Failing subrun runId mismatch: expected ${expectRunId}, got ${ev.runId}`,
  );
  requireThat(
    typeof ev.runnerExitCode === 'number' && ev.runnerExitCode !== 0 && ev.failedCount >= 1 && ev.passedCount === 0,
    'Failing subrun must fail the runner itself (non-zero exit, >=1 failed, 0 passed)',
  );
  requireThat(ev.navigated === true, 'Failing subrun failed before navigation completed');
  requireThat(ev.debuggerPresent === true, 'Failing subrun missing debugger API');
  requireThat(ev.strictModeActive === true, 'Failing subrun strict mode inactive');
  requireThat(
    ev.faultCode === 'MES_PROOF_PARALLEL_FAILURE',
    `Unexpected faultCode: expected MES_PROOF_PARALLEL_FAILURE, got ${ev.faultCode}`,
  );
  requireThat(
    ev.mockWriteCount === 1,
    `Expected exactly 1 mock write in failing subrun, got ${ev.mockWriteCount}`,
  );
  requireThat(
    ev.extraDispatchCountDuringCapture === 0,
    `Detected ${ev.extraDispatchCountDuringCapture} extra diagnostic dispatches during capture`,
  );
  requireThat(
    typeof ev.privateSentinel === 'string' && ev.privateSentinel.length >= 8,
    'Failing subrun must record its private sentinel for leak verification',
  );
  assertDigestsMatchLock(ev.loadedDigests, candidateLock, 'failing-candidate');

  // Local provenance record reconciliation
  const p = ev.provenance;
  requireThat(
    p &&
      typeof p.writerExecutionId === 'string' &&
      typeof p.failingExecutionId === 'string' &&
      p.writerExecutionId !== p.failingExecutionId &&
      p.writerActionType === p.failingActionType &&
      typeof p.writerAttempt === 'number' &&
      p.writerAttempt >= 1 &&
      typeof p.failingAttempt === 'number' &&
      p.failingAttempt >= 1 &&
      typeof p.writerFinishedAt === 'number' &&
      typeof p.failingFinishedAt === 'number' &&
      p.writerFinishedAt !== p.failingFinishedAt,
    'Failing subrun provenance must contain two distinct same-name parallel executions finishing out of order',
  );
  requireThat(
    Array.isArray(p.commits) &&
      p.commits.length === 1 &&
      p.commits[0].executionId === p.writerExecutionId &&
      p.commits[0].attempt === p.writerAttempt,
    'Failing subrun local provenance must have exactly 1 commit attributed to the writer execution and attempt',
  );

  // Local authorized reverse lookup check
  const rev = ev.localReverseLookup;
  requireThat(
    rev &&
      rev.authorized === true &&
      rev.matchedRevision === candidateLock.revision &&
      rev.unauthorizedRejected === true &&
      rev.wrongRevisionRejected === true &&
      rev.privateMapPublished === false,
    'Local authorized reverse lookup check failed or private map was published',
  );

  // Share raw + staged + zip verification
  const rawRunBytes = readRequiredBytes(join(runDir, 'share/raw/run.json'), 'raw share run.json');
  const stagedRunBytes = readRequiredBytes(join(runDir, 'share/staged/run.json'), 'staged share run.json');
  const stagedHtmlBytes = readRequiredBytes(join(runDir, 'share/staged/index.html'), 'staged share index.html');
  const zipBytes = readRequiredBytes(join(runDir, 'share/staged/flux-share.zip'), 'staged flux-share.zip');

  const stagedRunText = stagedRunBytes.toString('utf8');
  const stagedRunSha = sha(stagedRunBytes);
  requireThat(
    stagedRunSha === ev.shareBundleSha256,
    `Share bundle SHA-256 mismatch: expected ${ev.shareBundleSha256}, got ${stagedRunSha}`,
  );
  requireThat(
    Buffer.compare(rawRunBytes, stagedRunBytes) === 0,
    'Staged run.json diverges from raw runner share output',
  );

  const shareRun = readShareRun(stagedRunText);
  requireThat(
    shareRun.status === 'shared' && shareRun.exitCode !== 0 && shareRun.failed >= 1 && shareRun.packages.length >= 1,
    'Share run must have status=shared with at least one failure package',
  );
  const pkg = shareRun.packages.find((item) => item.packageId === ev.sharePackageId);
  requireThat(
    pkg !== undefined,
    `Share packageId mismatch: expected ${ev.sharePackageId} not found in staged share run`,
  );

  const provExt = pkg.extensions?.['execution-provenance/v1'];
  requireThat(provExt !== undefined, 'Share package missing execution-provenance/v1 extension');
  const successExecs = provExt.executions.filter((e) => e.status === 'success');
  const failedExecs = provExt.executions.filter((e) => e.status === 'failed');
  requireThat(
    successExecs.length >= 1 && failedExecs.length >= 1,
    'Share execution-provenance/v1 must contain both succeeding and failing executions',
  );
  const attributedCommits = provExt.commits.filter((c) => c.attribution === 'attributed');
  requireThat(
    attributedCommits.length === 1 && provExt.commits.length === 1,
    `Share execution-provenance/v1 must contain exactly 1 attributed commit (got ${provExt.commits.length})`,
  );
  const commit = attributedCommits[0];
  const linkedExec = provExt.executions.find((e) => e.id === commit.execution);
  requireThat(
    linkedExec !== undefined &&
      linkedExec.status === 'success' &&
      commit.attempt === linkedExec.attempt,
    'Share commit execution -> attempt edge does not point to a succeeding execution',
  );

  // Unzip flux-share.zip and verify exact copies + sentinel scan
  const unzipped = unzipSync(new Uint8Array(zipBytes));
  requireThat(
    unzipped['run.json'] !== undefined && unzipped['index.html'] !== undefined,
    'flux-share.zip missing run.json or index.html',
  );
  requireThat(
    Buffer.compare(Buffer.from(unzipped['run.json']), stagedRunBytes) === 0 &&
      Buffer.compare(Buffer.from(unzipped['index.html']), stagedHtmlBytes) === 0,
    'flux-share.zip contents do not match staged copies',
  );

  const sentinel = ev.privateSentinel;
  const payloads = [
    ['raw/run.json', rawRunBytes.toString('utf8')],
    ['staged/run.json', stagedRunText],
    ['staged/index.html', stagedHtmlBytes.toString('utf8')],
    ['zip:run.json', strFromU8(unzipped['run.json'])],
    ['zip:index.html', strFromU8(unzipped['index.html'])],
  ];
  for (const [label, text] of payloads) {
    requireThat(!text.includes(sentinel), `Private sentinel leaked in ${label}`);
  }
}

try {
  const args = parseCliArgs(process.argv.slice(2));
  const baseline = validateLock(args.baseline, 'baseline');
  const candidate = validateLock(args.candidate, 'candidate');
  const runDir = args['run-dir'];
  const expectRunId = args['expect-run-id'];

  verifyComparison(runDir, baseline.sha256, candidate.sha256);
  verifyPositivePhases(runDir, baseline.lock, candidate.lock);
  verifyFailingSubrunAndShare(runDir, candidate.lock, expectRunId);

  console.log(
    JSON.stringify(
      {
        status: 'pass',
        baselineLockSha256: baseline.sha256,
        candidateLockSha256: candidate.sha256,
        expectRunId,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(`MES delivery evidence verification failed: ${error.message}`);
  process.exitCode = 1;
}
