import { copyFileSync, cpSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argsFor, readFile, sha, writeJson } from '../flux-guide/scripts/delivery/io.mjs';
import { buildDigests, compilerPackages } from '../flux-guide/scripts/delivery/lock.mjs';
import { command, pnpm, soleTarball } from './flux-delivery-prep/commands.mjs';
import { installHost } from './flux-delivery-prep/host.mjs';
import { createMesRegistration, createMesSchema } from './mes-delivery-proof/schemas.mjs';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));

function copyCompilerBuild(sideRoot) {
  const srcRoot = join(sideRoot, 'source');
  mkdirSync(srcRoot, { recursive: true });
  copyFileSync(join(repoRoot, 'pnpm-lock.yaml'), join(srcRoot, 'pnpm-lock.yaml'));
  const scopeDir = join(srcRoot, 'node_modules/@nop-chaos');
  mkdirSync(scopeDir, { recursive: true });
  for (const pkgName of Object.values(compilerPackages)) {
    const pkgDir = join(srcRoot, 'packages', pkgName);
    const fromDist = join(repoRoot, 'packages', pkgName, 'dist');
    const fromPkgJson = join(repoRoot, 'packages', pkgName, 'package.json');
    mkdirSync(pkgDir, { recursive: true });
    copyFileSync(fromPkgJson, join(pkgDir, 'package.json'));
    cpSync(fromDist, join(pkgDir, 'dist'), { recursive: true });
    const nmPkgDir = join(scopeDir, pkgName);
    symlinkSync(pkgDir, nmPkgDir, 'junction');
  }
}

function buildSide(sideRoot, role, revision, facadeTarball, uiTarball) {
  mkdirSync(sideRoot, { recursive: true });
  const log = join(sideRoot, 'preparation.log');
  copyCompilerBuild(sideRoot);

  const assets = [{ id: 'mes-work-reporting.page.json', schema: createMesSchema(role) }];
  const registration = createMesRegistration(role);
  const imports = [];

  writeJson(join(sideRoot, 'assets.json'), assets);
  writeJson(join(sideRoot, 'registration.json'), registration);
  writeJson(join(sideRoot, 'imports.json'), imports);

  const inputDigests = {
    assets: sha(readFile(join(sideRoot, 'assets.json'))),
    registration: sha(readFile(join(sideRoot, 'registration.json'))),
    imports: sha(readFile(join(sideRoot, 'imports.json'))),
  };

  const build = buildDigests(sideRoot);
  const artifacts = installHost(sideRoot, repoRoot, revision, facadeTarball, uiTarball, log);

  const provenance = {
    version: 1,
    role,
    mode: 'artifact',
    revision,
    build,
    artifacts,
  };
  const receiptPath = join(sideRoot, 'build-receipt.json');
  const lockPath = join(sideRoot, 'lock.json');
  writeJson(receiptPath, provenance);
  writeJson(lockPath, {
    ...provenance,
    inputs: inputDigests,
    receipt: sha(readFile(receiptPath)),
  });
  return {
    path: lockPath,
    sha256: sha(readFile(lockPath)),
    receipt: receiptPath,
  };
}

try {
  const args = argsFor(process.argv.slice(2), ['out']);
  mkdirSync(args.out, { recursive: true });
  const root = realpathSync(args.out);
  const revision = command('git', ['rev-parse', 'HEAD'], repoRoot);
  const packLog = join(root, 'pack.log');

  pnpm(
    repoRoot,
    packLog,
    'exec',
    'turbo',
    'run',
    'build',
    '--filter=@nop-chaos/flux',
    '--filter=@nop-chaos/flux-compiler',
    '--filter=@nop-chaos/nop-debugger',
    '--filter=@nop-chaos/flux-test-server',
    '--cache=local:rw',
  );
  pnpm(repoRoot, packLog, 'pack:flux-bundle');
  const facadeTarball = soleTarball(join(repoRoot, 'dist-packages'));
  const uiPackDir = join(root, 'ui-pack');
  mkdirSync(uiPackDir, { recursive: true });
  pnpm(join(repoRoot, 'packages/ui'), packLog, 'pack', '--pack-destination', uiPackDir.replace(/\\/g, '/'));
  const uiTarball = soleTarball(uiPackDir);

  const result = {
    revision,
    baseline: buildSide(join(root, 'baseline'), 'baseline', revision, facadeTarball, uiTarball),
    candidate: buildSide(join(root, 'candidate'), 'candidate', revision, facadeTarball, uiTarball),
  };
  writeJson(join(root, 'prepared-inputs.json'), result);
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(`MES worktree lock preparation failed: ${error.message}`);
  process.exitCode = 2;
}
