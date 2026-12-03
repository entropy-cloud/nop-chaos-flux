import { copyFileSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  hostFixture,
  hostFixtureDigest,
  hostTsconfig,
  installedDigest,
} from '../../flux-guide/scripts/delivery/installed-host.mjs';
import {
  inside,
  readFile,
  readJson,
  requireThat,
  sha,
  writeJson,
} from '../../flux-guide/scripts/delivery/io.mjs';
import { command, pnpm, soleTarball } from './commands.mjs';
import { writeHostLock } from './host-lock.mjs';

function manifestFromTarball(host, tarball) {
  return JSON.parse(command('tar', ['-xOf', tarball, 'package/package.json'], host));
}

function directVersions(source, manifest, ui) {
  const names = new Set([
    ...Object.keys(manifest.peerDependencies),
    ...Object.keys(ui.peerDependencies),
    '@types/react',
    '@types/react-dom',
    '@types/node',
  ]);
  names.delete('@nop-chaos/ui');
  const deps = { '@nop-chaos/flux': 'file:facade.tgz', '@nop-chaos/ui': 'file:ui.tgz' };
  for (const name of names) {
    const packages = ['packages/flux-bundle', 'packages/ui', '.'];
    let version;
    for (const pkg of packages) {
      try {
        version = readJson(join(source, pkg, 'node_modules', name, 'package.json')).version;
        break;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
    requireThat(
      typeof version === 'string' && /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version),
      `No exact revision-locked peer version for ${name}`,
    );
    deps[name] = version;
  }
  return deps;
}

export function packUI(root, source, log) {
  const ui = join(source, 'packages/ui');
  const dir = join(root, 'ui-pack');
  mkdirSync(dir);
  pnpm(ui, log, 'pack', '--pack-destination', '../../../ui-pack');
  return soleTarball(dir);
}

export function installHost(root, source, revision, facadeTarball, uiTarball, log) {
  const host = join(root, 'host');
  mkdirSync(host);
  copyFileSync(facadeTarball, join(host, 'facade.tgz'));
  copyFileSync(uiTarball, join(host, 'ui.tgz'));
  const facade = manifestFromTarball(host, 'facade.tgz');
  const ui = manifestFromTarball(host, 'ui.tgz');
  requireThat(
    facade.name === '@nop-chaos/flux' && ui.name === '@nop-chaos/ui',
    'Incorrect facade or UI tarball identity',
  );
  const dependencies = directVersions(source, facade, ui);
  writeJson(join(host, 'package.json'), {
    name: 'flux-delivery-host',
    type: 'module',
    private: true,
    dependencies,
  });
  writeFileSync(join(host, '.npmrc'), 'auto-install-peers=false\nstrict-peer-dependencies=true\n');
  writeHostLock(host, source, dependencies, facade, ui);
  pnpm(
    host,
    log,
    'install',
    '--offline',
    '--frozen-lockfile',
    '--ignore-scripts',
    '--ignore-workspace',
  );
  for (const [name, version] of Object.entries(dependencies)) {
    const path = realpathSync(join(host, 'node_modules', name));
    const manifest = readJson(join(path, 'package.json'));
    requireThat(
      inside(join(host, 'node_modules'), path) &&
        manifest.name === name &&
        (version.startsWith('file:') || manifest.version === version),
      `Host dependency drift: ${name}`,
    );
  }
  writeFileSync(join(host, 'smoke.ts'), hostFixture);
  writeJson(join(host, 'tsconfig.json'), hostTsconfig);
  const compilerRoot = realpathSync(join(source, 'node_modules/typescript'));
  const compilerManifest = readJson(join(compilerRoot, 'package.json'));
  const bin = compilerManifest.bin?.tsc ?? compilerManifest.bin?.tsc6;
  requireThat(typeof bin === 'string', 'Locked TypeScript package does not provide tsc');
  const ts = realpathSync(join(compilerRoot, bin));
  requireThat(
    inside(join(source, 'node_modules'), compilerRoot) && inside(compilerRoot, ts),
    'TypeScript compiler escaped the revision installation',
  );
  command(process.execPath, [ts, '-p', 'tsconfig.json'], host, log);
  const artifacts = {
    facade: sha(readFile(join(host, 'facade.tgz'))),
    ui: sha(readFile(join(host, 'ui.tgz'))),
    hostLock: sha(readFile(join(host, 'pnpm-lock.yaml'))),
  };
  const evidence = {
    version: 1,
    revision,
    facade: artifacts.facade,
    ui: artifacts.ui,
    lock: artifacts.hostLock,
    installed: installedDigest(host),
    fixture: hostFixtureDigest,
    typescript: 'pass',
  };
  writeJson(join(host, 'installed-evidence.json'), evidence);
  return { ...artifacts, hostState: sha(readFile(join(host, 'installed-evidence.json'))) };
}
