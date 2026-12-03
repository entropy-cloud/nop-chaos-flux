import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireThat, writeJson } from '../flux-guide/scripts/delivery/io.mjs';
import { command } from './flux-delivery-prep/commands.mjs';
import { verifySyntheticVerdicts } from './flux-delivery-prep/ci-verdicts.mjs';

const repository = fileURLToPath(new URL('../', import.meta.url));
const scratch = join(repository, '_tmp');
mkdirSync(scratch, { recursive: true });
const root = mkdtempSync(join(scratch, 'flux-delivery-ci-'));
const revision = command('git', ['rev-parse', 'HEAD'], repository);

function cli(script, args, expected, pins = {}) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: repository,
    env: { ...process.env, ...pins },
    stdio: 'inherit',
    windowsHide: true,
  });
  requireThat(
    !result.error && result.status === expected,
    `${script}: expected exit ${expected}, got ${result.status ?? result.error ?? result.signal}`,
  );
}

try {
  writeJson(join(root, 'assets.json'), [
    {
      id: 'release-smoke.page.json',
      schema: { type: 'page', body: { type: 'tpl', tpl: 'Flux delivery smoke' } },
    },
  ]);
  writeJson(join(root, 'registration.json'), { defaults: true, renderers: [], plugins: [] });
  writeJson(join(root, 'imports.json'), []);
  for (const role of ['baseline', 'candidate']) {
    writeJson(join(root, `${role}.json`), {
      version: 1,
      role,
      mode: 'artifact',
      revision,
      distributed: null,
      inputs: { assets: 'assets.json', registration: 'registration.json', imports: 'imports.json' },
    });
  }
  const prepared = join(root, 'prepared');
  cli(
    'scripts/prepare-flux-delivery-inputs.mjs',
    [
      '--baseline',
      join(root, 'baseline.json'),
      '--candidate',
      join(root, 'candidate.json'),
      '--out',
      prepared,
    ],
    0,
  );
  verifySyntheticVerdicts(prepared, root, cli);
} catch (error) {
  console.error(`Flux delivery CI smoke failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  console.log(`Synthetic delivery evidence: ${root}`);
}
