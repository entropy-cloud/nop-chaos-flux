import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { exactKeys, inside, isSha, readFile, readJson, requireThat, sha, stable } from './io.mjs';

export const hostFixture = `import { createFluxRendererRegistry, createFluxSchemaRendererWithRegistry } from '@nop-chaos/flux';
import type { FluxSchema } from '@nop-chaos/flux';
import { Button } from '@nop-chaos/ui';
const schema: FluxSchema = { type: 'page' };
export const smoke = { schema, Button, Render: createFluxSchemaRendererWithRegistry(createFluxRendererRegistry()) };
`;

export const hostTsconfig = {
  compilerOptions: {
    noEmit: true,
    strict: true,
    module: 'nodenext',
    target: 'es2022',
    types: ['node'],
  },
  files: ['smoke.ts'],
};

export const hostFixtureDigest = sha(stable([hostFixture, hostTsconfig]));

export function installedDigest(host) {
  const root = join(host, 'node_modules');
  requireThat(
    realpathSync(root) === root,
    'Installed host node_modules must not be a workspace link',
  );
  const entries = [];
  function walk(dir, base) {
    const children = readdirSync(dir, { withFileTypes: true });
    children.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of children) {
      const { name } = entry;
      const path = join(dir, name);
      const rel = `${base}${name}`;
      if (entry.isSymbolicLink()) {
        const target = realpathSync(path);
        requireThat(inside(root, target), `Installed host link escapes local dependencies: ${rel}`);
        entries.push([rel, 'link', relative(root, target).split(sep).join('/')]);
      } else if (entry.isDirectory()) walk(path, `${rel}/`);
      else {
        requireThat(entry.isFile(), `Expected installed regular file: ${rel}`);
        entries.push([rel, 'file', sha(readFileSync(path))]);
      }
    }
  }
  walk(root, '');
  requireThat(entries.length > 0, 'Empty installed host');
  return sha(stable(entries));
}

export function verifyHost(root, lock) {
  const host = join(root, 'host');
  const evidence = readJson(join(host, 'installed-evidence.json'));
  exactKeys(
    evidence,
    ['version', 'revision', 'facade', 'ui', 'lock', 'installed', 'fixture', 'typescript'],
    'host evidence',
  );
  requireThat(
    evidence.version === 1 &&
      evidence.revision === lock.revision &&
      evidence.facade === lock.artifacts.facade &&
      evidence.ui === lock.artifacts.ui &&
      evidence.lock === lock.artifacts.hostLock &&
      evidence.fixture === hostFixtureDigest &&
      sha(readFile(join(host, 'smoke.ts'))) === sha(hostFixture) &&
      stable(readJson(join(host, 'tsconfig.json'))) === stable(hostTsconfig) &&
      evidence.typescript === 'pass' &&
      isSha(evidence.installed),
    'Mismatched installed host evidence',
  );
  requireThat(
    installedDigest(host) === evidence.installed,
    'Installed host dependency digest mismatch',
  );
}

export async function inspectHost(root) {
  const host = join(root, 'host');
  const requireHost = createRequire(join(host, 'package.json'));
  const rootModules = join(host, 'node_modules');
  function locate(name) {
    const entry = realpathSync(requireHost.resolve(name));
    const installed = realpathSync(join(rootModules, name));
    requireThat(
      inside(rootModules, installed) && inside(installed, entry),
      `Resolved ${name} outside its clean installation`,
    );
    return { entry, installed, manifest: readJson(join(installed, 'package.json')) };
  }
  const ui = locate('@nop-chaos/ui');
  const facade = locate('@nop-chaos/flux');
  requireThat(
    ui.manifest.name === '@nop-chaos/ui' && facade.manifest.name === '@nop-chaos/flux',
    'Unexpected installed package identity',
  );
  const uiModule = await import(pathToFileURL(ui.entry).href);
  const flux = await import(pathToFileURL(facade.entry).href);
  requireThat(
    typeof uiModule.Button === 'function' &&
      typeof flux.createFluxRendererRegistry === 'function' &&
      typeof flux.createFluxSchemaRendererWithRegistry === 'function',
    'Facade or private UI runtime smoke failed',
  );
  const registry = flux.createFluxRendererRegistry();
  const defaults = registry
    .list()
    .map(({ type }) => type)
    .sort();
  requireThat(
    defaults.includes('page') &&
      typeof flux.createFluxSchemaRendererWithRegistry(registry) === 'function',
    'Facade default registry runtime smoke failed',
  );
  const peers = {};
  for (const name of Object.keys({
    ...ui.manifest.peerDependencies,
    ...facade.manifest.peerDependencies,
  }).sort()) {
    const peer = realpathSync(join(rootModules, name));
    requireThat(inside(rootModules, peer), `Peer ${name} escaped clean installation`);
    peers[name] = readJson(join(peer, 'package.json')).version;
  }
  const types = join(facade.installed, facade.manifest.types);
  requireThat(
    inside(facade.installed, realpathSync(types)),
    'Facade declarations escaped clean installation',
  );
  return {
    registry,
    integration: {
      version: facade.manifest.version,
      exports: Object.keys(flux).sort(),
      entrypoints: facade.manifest.exports,
      declarations: sha(readFile(types)),
      peers,
      peerRequirements: facade.manifest.peerDependencies,
      uiVersion: ui.manifest.version,
      defaultRenderers: defaults,
      typescript: 'pass',
      runtimeSmoke: 'headless import and registration; no browser mount',
    },
  };
}
