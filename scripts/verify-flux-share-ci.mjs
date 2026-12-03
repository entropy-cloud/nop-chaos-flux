import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const input = path.resolve('_tmp/flux-share-run');
const staged = path.resolve('_tmp/flux-share-staging');
const args = process.argv.slice(2);
function missing(filename) {
  try { lstatSync(filename); return false; } catch (error) { return error.code === 'ENOENT'; }
}

if (!args.includes('--spec') || args.some((arg) => arg === '--share-out' || arg === '--runs-dir') || !missing(input) || !missing(staged)) {
  process.stderr.write('no-compliant-evidence code=share-arguments\n');
  process.exitCode = 2;
} else {
  mkdirSync(path.dirname(input), { recursive: true });
  const env = { ...process.env };
  delete env.VITEST;
  const runner = fileURLToPath(new URL('../packages/flux-test-server/dist/cli.js', import.meta.url));
  const stager = fileURLToPath(new URL('./stage-flux-share-evidence.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [runner, ...args,
    '--runs-dir', '_tmp/flux-share-local', '--share-out', input], { env, stdio: 'inherit' });
  const stage = spawnSync(process.execPath, [stager, '--input', input, '--out', staged], { env, stdio: 'inherit' });
  process.exitCode = (run.status ?? 2) || (stage.status ?? 2);
}
