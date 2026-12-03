import { realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  equal,
  exactKeys,
  inside,
  isRevision,
  isSha,
  pinnedFile,
  readFile,
  requireThat,
  sha,
  treeDigest,
} from './io.mjs';

export const compilerPackages = {
  compiler: 'flux-compiler',
  core: 'flux-core',
  formula: 'flux-formula',
};
export const inputs = ['assets', 'registration', 'imports'];
const provenanceKeys = ['version', 'role', 'mode', 'revision', 'build', 'artifacts'];

export function buildDigests(root) {
  const build = { dependencies: sha(readFile(join(root, 'source/pnpm-lock.yaml'))) };
  for (const [key, name] of Object.entries(compilerPackages)) {
    const path = join(root, 'source/packages', name, 'dist');
    requireThat(realpathSync(path) === path, `Unexpected linked ${key} dist`);
    build[key] = treeDigest(path);
  }
  return build;
}

export function loadSide(path, role) {
  const pin = process.env[`FLUX_${role.toUpperCase()}_LOCK_SHA256`];
  requireThat(isSha(pin), `Missing independent ${role} lock trust digest`);
  const bytes = readFile(path);
  requireThat(sha(bytes) === pin, `${role} lock trust digest mismatch`);
  const lock = JSON.parse(bytes.toString('utf8'));
  exactKeys(lock, [...provenanceKeys, 'inputs', 'receipt'], `${role} lock`);
  requireThat(lock.version === 1 && lock.role === role, `${role} lock version or role mismatch`);
  requireThat(isRevision(lock.revision), `Invalid ${role} source revision`);
  requireThat(['source-only', 'artifact'].includes(lock.mode), `Invalid ${role} input mode`);
  exactKeys(lock.build, ['dependencies', ...Object.keys(compilerPackages)], 'build');
  exactKeys(lock.inputs, inputs, 'inputs');
  const root = dirname(realpathSync(path));
  const receipt = JSON.parse(
    pinnedFile(root, 'build-receipt.json', lock.receipt, 'build receipt').toString('utf8'),
  );
  exactKeys(receipt, provenanceKeys, 'build receipt');
  for (const key of provenanceKeys)
    requireThat(equal(lock[key], receipt[key]), `Build receipt ${key} mismatch`);
  const actual = buildDigests(root);
  for (const key of Object.keys(actual))
    requireThat(actual[key] === lock.build[key], `${role} ${key} digest mismatch`);
  if (lock.mode === 'artifact') {
    exactKeys(lock.artifacts, ['facade', 'ui', 'hostLock', 'hostState'], 'artifacts');
    for (const [key, name] of Object.entries({
      facade: 'facade.tgz',
      ui: 'ui.tgz',
      hostLock: 'pnpm-lock.yaml',
    })) {
      pinnedFile(root, `host/${name}`, lock.artifacts[key], `${role} ${key}`);
    }
    pinnedFile(
      root,
      'host/installed-evidence.json',
      lock.artifacts.hostState,
      `${role} installed host evidence`,
    );
  } else {
    requireThat(lock.artifacts === null, 'source-only cannot carry artifact claims');
  }
  const data = {};
  for (const name of inputs)
    data[name] = JSON.parse(
      pinnedFile(root, `${name}.json`, lock.inputs[name], `${role} ${name}`).toString('utf8'),
    );
  return { root, lock, digest: pin, ...data };
}

export function loadPair(baseline, candidate) {
  const before = loadSide(baseline, 'baseline');
  const after = loadSide(candidate, 'candidate');
  requireThat(
    !inside(before.root, after.root) && !inside(after.root, before.root),
    'Delivery sides must occupy separate directories',
  );
  return [before, after];
}
