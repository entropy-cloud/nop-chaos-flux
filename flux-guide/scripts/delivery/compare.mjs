import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { indexAssets } from './compiler-inputs.mjs';
import {
  addApprovals,
  compareIntegration,
  compareScenario,
  migrationPreviews,
  rollback,
} from './findings.mjs';
import { verifyHost } from './installed-host.mjs';
import { equal, requireThat } from './io.mjs';
import { loadPair } from './lock.mjs';

const worker = fileURLToPath(new URL('./worker.mjs', import.meta.url));
const domStub = fileURLToPath(new URL('../env-stub.mjs', import.meta.url));

function job(id, contract, corpus) {
  return {
    id,
    registration: contract.registration,
    assets: corpus.assets,
    imports: corpus.imports,
  };
}

function analyze(side, jobs) {
  const artifact = side.lock.mode === 'artifact';
  if (artifact) verifyHost(side.root, side.lock);
  requireThat(
    process.allowedNodeEnvironmentFlags.has('--allow-net'),
    'Locked comparison requires Node with offline network permissions (Node 25+)',
  );
  const options = [
    '--permission',
    '--no-global-search-paths',
    ...[dirname(worker), domStub, side.root].map((dir) => `--allow-fs-read=${dir}`),
    worker,
  ];
  const env = Object.fromEntries(
    ['SYSTEMROOT', 'WINDIR', 'PATH']
      .filter((key) => process.env[key])
      .map((key) => [key, process.env[key]]),
  );
  const result = spawnSync(process.execPath, options, {
    cwd: side.root,
    env,
    input: JSON.stringify({ root: side.root, artifact, jobs }),
    encoding: 'utf8',
    timeout: 60_000,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  requireThat(
    result.status === 0 && !result.error && !result.signal,
    `${side.lock.role} compiler failed: ${result.error?.message || result.stderr || result.signal || result.status}`,
  );
  const payload = JSON.parse(result.stdout);
  requireThat(
    payload.complete === true &&
      equal(
        payload.scenarios?.map((item) => item.id),
        jobs.map((item) => item.id),
      ) &&
      Boolean(payload.integration) === artifact,
    `${side.lock.role} incomplete compiler coverage`,
  );
  const scenarios = new Map();
  for (const [index, scenario] of payload.scenarios.entries()) {
    const expected = [...indexAssets(jobs[index].assets).keys()];
    requireThat(
      equal(
        scenario.assets?.map((asset) => asset.id),
        expected,
      ),
      `${side.lock.role} incomplete asset coverage: ${scenario.id}`,
    );
    scenarios.set(scenario.id, scenario.assets);
  }
  return { scenarios, integration: payload.integration };
}

export function compareDelivery({ baseline, candidate, approval }) {
  const [before, after] = loadPair(baseline, candidate);
  const old = analyze(before, [
    job('baseline', before, before),
    job('contract-only', after, before),
  ]);
  const next = analyze(after, [
    job('artifact-only', before, before),
    job('same-corpus', after, before),
    job('candidate', after, after),
  ]);
  const scope =
    before.lock.mode === 'artifact' && after.lock.mode === 'artifact' ? 'artifact' : 'source-only';
  const locks = { baseline: before.digest, candidate: after.digest };
  const compiledBaseline = old.scenarios.get('baseline');
  const findings = [];
  const coverage = [];
  for (const [comparison, compiled] of [...old.scenarios, ...next.scenarios]) {
    if (comparison !== 'baseline')
      compareScenario(findings, comparison, compiledBaseline, compiled);
    coverage.push({
      comparison,
      assets: compiled.map(({ id, issues, imports, references, nodes }) => ({
        id,
        diagnosticCount: issues.length,
        imports,
        references,
        nodeCount: nodes.length,
      })),
    });
  }
  compareIntegration(findings, old.integration, next.integration);
  const migration = migrationPreviews(findings, next.scenarios.get('candidate'));
  const approvals = addApprovals(findings, approval, locks);
  const approved = new Set(approvals.map((item) => item.finding));
  const blocked = findings.some(
    (finding) =>
      finding.classification === 'blocker' ||
      (['behavior', 'unknown'].includes(finding.classification) && !approved.has(finding.id)),
  );
  return {
    version: 1,
    scope,
    outcome: blocked ? 'blocked' : 'clear',
    locks,
    inputs: { baseline: before.lock, candidate: after.lock },
    coverage,
    integration: { baseline: old.integration, candidate: next.integration },
    findings,
    approvals,
    migration,
    rollback,
    limitations: [
      'Offline static assessment only; no page actions were executed and no host behavior equivalence is inferred.',
    ],
  };
}
