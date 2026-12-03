import { compareDelivery } from '../flux-guide/scripts/delivery/compare.mjs';
import { addApprovals } from '../flux-guide/scripts/delivery/findings.mjs';
import {
  argsFor,
  equal,
  readFile,
  readJson,
  requireThat,
  sha,
} from '../flux-guide/scripts/delivery/io.mjs';

try {
  const args = argsFor(process.argv.slice(2), ['baseline', 'candidate', 'report'], ['approval']);
  const actual = readJson(args.report);
  requireThat(
    actual.version === 1 &&
      actual.scope === 'artifact' &&
      ['clear', 'blocked'].includes(actual.outcome),
    'Release rejects source-only, missing, or incomplete comparison reports',
  );
  requireThat(
    equal(actual.locks, {
      baseline: sha(readFile(args.baseline)),
      candidate: sha(readFile(args.candidate)),
    }),
    'Report does not match the two locked inputs',
  );
  if (args.approval) addApprovals(actual.findings, args.approval, actual.locks);
  const replay = compareDelivery(args);
  requireThat(
    replay.scope === 'artifact' && equal(actual, replay),
    'Report does not match replayed locked artifacts, coverage, or approval evidence',
  );
  process.exitCode = replay.outcome === 'clear' ? 0 : 1;
  console.log(`Flux manual distribution gate: ${replay.outcome}`);
} catch (error) {
  console.error(`Flux manual distribution refused: ${error.message}`);
  process.exitCode = 2;
}
