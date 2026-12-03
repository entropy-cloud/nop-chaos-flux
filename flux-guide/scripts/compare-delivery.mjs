import { existsSync, realpathSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { compareDelivery } from './delivery/compare.mjs';
import { argsFor, inside, readJson, requireThat, writeJson } from './delivery/io.mjs';

let destination;
try {
  const args = argsFor(process.argv.slice(2), ['baseline', 'candidate', 'out'], ['approval']);
  const target = join(realpathSync(dirname(args.out)), basename(args.out));
  const protectedPaths = [args.baseline, args.candidate].map((path) => realpathSync(path));
  requireThat(
    !protectedPaths.some((path) => inside(dirname(path), target)) &&
      (!args.approval || !inside(realpathSync(args.approval), target)),
    'Report must be outside locked input directories',
  );
  if (existsSync(target)) {
    const current = readJson(target);
    requireThat(
      current.version === 1 && ['incomplete', 'blocked', 'clear'].includes(current.outcome),
      'Refusing to overwrite an unrelated file',
    );
  }
  destination = target;
  const report = compareDelivery(args);
  writeJson(destination, report);
  process.exitCode = report.outcome === 'clear' ? 0 : 1;
  console.log(`Flux upgrade comparison: ${report.scope}, ${report.outcome}`);
} catch (error) {
  process.exitCode = 2;
  console.error(`Flux upgrade comparison incomplete: ${error.message}`);
  if (destination) {
    try {
      writeJson(destination, { version: 1, outcome: 'incomplete', reason: error.message });
    } catch (writeError) {
      console.error(`Could not write incomplete report: ${writeError.message}`);
    }
  }
}
