import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  readFile,
  readJson,
  requireThat,
  sha,
  writeJson,
} from '../../flux-guide/scripts/delivery/io.mjs';

const compare = 'flux-guide/scripts/compare-delivery.mjs';
const gate = 'scripts/check-flux-delivery-release.mjs';

export function verifySyntheticVerdicts(prepared, evidence, cli) {
  const { baseline, candidate } = readJson(join(prepared, 'prepared-inputs.json'));
  const args = ['--baseline', baseline.path, '--candidate', candidate.path];
  const pins = {
    FLUX_BASELINE_LOCK_SHA256: baseline.sha256,
    FLUX_CANDIDATE_LOCK_SHA256: candidate.sha256,
  };
  const report = join(evidence, 'report.json');
  cli(compare, [...args, '--out', report], 0, pins);
  cli(gate, [...args, '--report', report], 0, pins);
  const incomplete = join(evidence, 'truncated.json');
  writeFileSync(incomplete, '{"version":1,"scope":"artifact"');
  cli(gate, [...args, '--report', incomplete], 2, pins);
  const mismatch = join(evidence, 'mismatched.json');
  const saved = readJson(report);
  writeJson(mismatch, {
    ...saved,
    locks: { baseline: candidate.sha256, candidate: baseline.sha256 },
  });
  cli(gate, [...args, '--report', mismatch], 2, pins);
  verifyExpiredDecision(candidate.path, args, evidence, cli, pins);
}

function verifyExpiredDecision(lockPath, args, evidence, cli, pins) {
  const assetsPath = join(dirname(lockPath), 'assets.json');
  const originalAssets = readFile(assetsPath);
  const originalLock = readFile(lockPath);
  const riskReport = join(evidence, 'ordered-risk.json');
  const approvalPath = join(evidence, 'expired.json');
  const proofPath = join(evidence, 'synthetic-retest.txt');
  const retest = 'Synthetic approval negative test; not business evidence.\n';
  try {
    const assets = readJson(assetsPath);
    assets[0].schema.body.tpl += ' (changed)';
    writeJson(assetsPath, assets);
    const lock = readJson(lockPath);
    lock.inputs.assets = sha(readFile(assetsPath));
    writeJson(lockPath, lock);
    const testPins = { ...pins, FLUX_CANDIDATE_LOCK_SHA256: sha(readFile(lockPath)) };
    cli(compare, [...args, '--out', riskReport], 1, testPins);
    cli(gate, [...args, '--report', riskReport], 1, testPins);
    const blocked = readJson(riskReport);
    const risks = blocked.findings.filter(
      (f) => f.classification === 'behavior' || f.classification === 'unknown',
    );
    requireThat(risks.length > 0, 'Withheld behavior evidence did not block');
    writeFileSync(proofPath, retest);
    writeJson(approvalPath, {
      version: 1,
      locks: blocked.locks,
      findings: risks.map(({ id }) => ({
        finding: id,
        owner: 'synthetic test owner',
        reason: 'assert expiry enforcement',
        evidence: { path: 'synthetic-retest.txt', sha256: sha(retest) },
        expires: '2000-01-01',
      })),
    });
    cli(gate, [...args, '--report', riskReport, '--approval', approvalPath], 2, {
      ...testPins,
      FLUX_DELIVERY_APPROVAL_SHA256: sha(readFile(approvalPath)),
    });
  } finally {
    writeFileSync(assetsPath, originalAssets);
    writeFileSync(lockPath, originalLock);
  }
}
