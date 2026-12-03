import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { readFile, requireThat } from '../../flux-guide/scripts/delivery/io.mjs';

export function writeHostLock(host, source, dependencies, facade, ui) {
  const { parse, stringify } = createRequire(join(source, 'packages/ui/package.json'))('yaml');
  const workspace = parse(readFile(join(source, 'pnpm-lock.yaml')).toString('utf8'));
  requireThat(String(workspace.lockfileVersion) === '9.0', 'Unsupported workspace lockfile format');
  const uiImporter = workspace.importers['packages/ui'];
  const facadeImporter = workspace.importers['packages/flux-bundle'];
  const rootImporter = workspace.importers['.'];
  const packages = { ...workspace.packages };
  const snapshots = { ...workspace.snapshots };
  const imports = {};
  const refs = {};
  for (const [name, specifier] of Object.entries(dependencies)) {
    const ref = specifier.startsWith('file:')
      ? specifier
      : [facadeImporter, uiImporter, rootImporter]
          .map((row) => row?.dependencies?.[name] ?? row?.devDependencies?.[name])
          .find((row) => row?.version?.split('(')[0] === specifier)?.version;
    requireThat(
      typeof ref === 'string' && !ref.startsWith('link:'),
      `No pinned host dependency snapshot: ${name}`,
    );
    refs[name] = ref;
    imports[name] = { specifier, version: ref };
  }
  for (const manifest of [ui, facade]) {
    const ref = refs[manifest.name];
    const filename = ref.slice('file:'.length);
    const localDeps = Object.fromEntries(
      Object.keys(manifest.peerDependencies ?? {}).map((name) => {
        requireThat(refs[name], `No pinned runtime peer: ${name}`);
        return [name, refs[name]];
      }),
    );
    const importer = manifest === ui ? uiImporter : facadeImporter;
    for (const name of Object.keys(manifest.dependencies ?? {})) {
      const version = importer.dependencies?.[name]?.version;
      requireThat(
        typeof version === 'string' && !/^(?:link:|file:)/.test(version),
        `No pinned local package dependency: ${name}`,
      );
      localDeps[name] = version;
    }
    const key = `${manifest.name}@${ref}`;
    packages[key] = {
      resolution: {
        integrity: `sha512-${createHash('sha512')
          .update(readFile(join(host, filename)))
          .digest('base64')}`,
        tarball: ref,
      },
      name: manifest.name,
      version: manifest.version,
      peerDependencies: manifest.peerDependencies,
    };
    snapshots[key] = { dependencies: localDeps };
  }
  const included = new Set();
  function collect(name, ref) {
    const regular = `${name}@${ref}`;
    const key = Object.hasOwn(snapshots, regular) ? regular : ref;
    if (included.has(key)) return;
    const snapshot = snapshots[key];
    requireThat(snapshot, `Missing locked host dependency snapshot: ${key}`);
    included.add(key);
    for (const [dep, version] of Object.entries({
      ...snapshot.dependencies,
      ...snapshot.optionalDependencies,
    }))
      collect(dep, version);
  }
  for (const [name, ref] of Object.entries(refs)) collect(name, ref);
  const packageKeys = new Set([...included].map((key) => key.split('(')[0]));
  for (const key of packageKeys)
    requireThat(packages[key], `Missing package integrity entry: ${key}`);
  const select = (values, keys) =>
    Object.fromEntries([...keys].sort().map((key) => [key, values[key]]));
  const lock = {
    lockfileVersion: '9.0',
    settings: { autoInstallPeers: false, excludeLinksFromLockfile: false },
    importers: { '.': { dependencies: imports } },
    packages: select(packages, packageKeys),
    snapshots: select(snapshots, included),
  };
  writeFileSync(join(host, 'pnpm-lock.yaml'), stringify(lock, { lineWidth: 0 }), { flag: 'wx' });
}
