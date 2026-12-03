import { copyFileSync, mkdirSync, realpathSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  argsFor,
  equal,
  exactKeys,
  isRevision,
  isSha,
  readFile,
  readJson,
  requireThat,
  sha,
  writeJson,
} from '../flux-guide/scripts/delivery/io.mjs';
import { buildDigests, inputs } from '../flux-guide/scripts/delivery/lock.mjs';
import { command, pnpm, soleTarball } from './flux-delivery-prep/commands.mjs';
import { installHost, packUI } from './flux-delivery-prep/host.mjs';

const repository = fileURLToPath(new URL('../', import.meta.url));

function readSpec(path, role) {
  const spec = readJson(path);
  exactKeys(
    spec,
    ['version', 'role', 'mode', 'revision', 'inputs', 'distributed'],
    'preparation spec',
  );
  exactKeys(spec.inputs, inputs, 'preparation inputs');
  requireThat(
    spec.version === 1 &&
      spec.role === role &&
      ['artifact', 'source-only'].includes(spec.mode) &&
      isRevision(spec.revision),
    `Invalid ${role} preparation spec`,
  );
  requireThat(
    command('git', ['cat-file', '-t', spec.revision], repository) === 'commit',
    `Not an exact commit: ${spec.revision}`,
  );
  if (spec.distributed !== null) {
    requireThat(
      spec.mode === 'artifact' && role === 'baseline',
      'Only artifact baseline can reference an already-distributed package',
    );
    exactKeys(spec.distributed, ['tarball', 'receipt'], 'distributed baseline');
  }
  return { ...spec, base: dirname(realpathSync(path)) };
}

function buildSide(root, spec) {
  mkdirSync(root);
  const source = join(root, 'source');
  mkdirSync(source);
  const archive = join(root, 'source.tar');
  const log = join(root, 'preparation.log');
  const copy = {};
  for (const input of inputs) {
    requireThat(
      typeof spec.inputs[input] === 'string' && spec.inputs[input],
      `Missing ${input} source input`,
    );
    const bytes = readFile(resolve(spec.base, spec.inputs[input]));
    JSON.parse(bytes.toString('utf8'));
    copyFileSync(resolve(spec.base, spec.inputs[input]), join(root, `${input}.json`));
    copy[input] = sha(bytes);
  }
  command(
    'git',
    ['archive', '--format=tar', `--output=${archive}`, spec.revision],
    repository,
    log,
  );
  command('tar', ['-xf', '../source.tar'], source, log);
  unlinkSync(archive);
  pnpm(source, log, 'install', '--offline', '--frozen-lockfile');
  pnpm(
    source,
    log,
    'exec',
    'turbo',
    'run',
    'build',
    '--filter=@nop-chaos/flux',
    '--filter=@nop-chaos/flux-compiler',
    '--cache=local:rw',
  );
  const build = buildDigests(root);
  let artifacts = null;
  if (spec.mode === 'artifact') {
    let tarball;
    let distributed;
    if (spec.distributed) {
      distributed = readJson(resolve(spec.base, spec.distributed.receipt));
      exactKeys(
        distributed,
        ['version', 'revision', 'build', 'facade', 'ui'],
        'original distribution build receipt',
      );
      tarball = resolve(spec.base, spec.distributed.tarball);
      requireThat(
        distributed.version === 1 &&
          distributed.revision === spec.revision &&
          equal(distributed.build, build) &&
          isSha(distributed.facade) &&
          sha(readFile(tarball)) === distributed.facade,
        'Original distribution receipt does not match exact facade and compiler build inputs',
      );
    } else {
      pnpm(source, log, 'pack:flux-bundle');
      tarball = soleTarball(join(source, 'dist-packages'));
    }
    const ui = packUI(root, source, log);
    requireThat(
      !distributed || (isSha(distributed.ui) && sha(readFile(ui)) === distributed.ui),
      'Original distribution UI digest mismatch',
    );
    artifacts = installHost(root, source, spec.revision, tarball, ui, log);
  }
  const provenance = {
    version: 1,
    role: spec.role,
    mode: spec.mode,
    revision: spec.revision,
    build,
    artifacts,
  };
  const receiptPath = join(root, 'build-receipt.json');
  const lockPath = join(root, 'lock.json');
  writeJson(receiptPath, provenance);
  writeJson(lockPath, { ...provenance, inputs: copy, receipt: sha(readFile(receiptPath)) });
  return {
    path: lockPath,
    sha256: sha(readFile(lockPath)),
    evidence: { receipt: receiptPath, preparation: log },
  };
}

try {
  const args = argsFor(process.argv.slice(2), ['baseline', 'candidate', 'out']);
  const before = readSpec(args.baseline, 'baseline');
  const after = readSpec(args.candidate, 'candidate');
  mkdirSync(args.out);
  const root = realpathSync(args.out);
  const result = {
    baseline: buildSide(join(root, 'baseline'), before),
    candidate: buildSide(join(root, 'candidate'), after),
  };
  writeJson(join(root, 'prepared-inputs.json'), result);
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(`Flux delivery preparation failed: ${error.message}`);
  process.exitCode = 2;
}
