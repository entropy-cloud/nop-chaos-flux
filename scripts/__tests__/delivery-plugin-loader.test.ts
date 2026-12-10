import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { loadPlugin } from '../../flux-guide/scripts/delivery/plugin-loader.mjs';

// P1-MA1.1r6-001: the worker plugin cache must not key on plugin.id alone.
// A worker processes multiple jobs with different per-side registrations; when
// a candidate registration renames the locked path for the same plugin id and
// both files exist under the worker root, the second job must load the plugin
// from ITS OWN path, not silently reuse the first job's implementation.

interface LockedPlugin {
  id: string;
  path: string;
  hooks: string[];
  exports?: string;
}

const roots: string[] = [];

function stageRoot(): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'flux-delivery-worker-')));
  roots.push(root);
  return root;
}

function writePlugin(root: string, relPath: string, name: string, marker: string): void {
  const target = join(root, relPath);
  mkdirSync(join(target, '..'), { recursive: true });
  writeFileSync(
    target,
    `export default async function () { return { name: ${JSON.stringify(name)}, beforeCompile: (schema) => ({ ...schema, marker: ${JSON.stringify(marker)} }) }; }\n`,
    'utf8',
  );
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('delivery worker plugin cache (P1-MA1.1r6-001)', () => {
  it('loads each locked path for the same plugin id instead of reusing the first job implementation', async () => {
    const root = stageRoot();
    writePlugin(root, 'plugins/legacy.mjs', 'rename-plugin', 'legacy');
    writePlugin(root, 'plugins/renamed.mjs', 'rename-plugin', 'renamed');

    const legacy: LockedPlugin = { id: 'rename-plugin', path: 'plugins/legacy.mjs', hooks: ['beforeCompile'] };
    const renamed: LockedPlugin = { id: 'rename-plugin', path: 'plugins/renamed.mjs', hooks: ['beforeCompile'] };

    const legacyImpl = await loadPlugin(legacy, root);
    expect(legacyImpl.name).toBe('rename-plugin');
    expect(legacyImpl.beforeCompile({})).toMatchObject({ marker: 'legacy' });

    const renamedImpl = await loadPlugin(renamed, root);
    expect(renamedImpl.beforeCompile({})).toMatchObject({ marker: 'renamed' });
  });

  it('still serves cache hits for the identical plugin id + resolved path', async () => {
    const root = stageRoot();
    writePlugin(root, 'plugins/same.mjs', 'same-plugin', 'same');
    const locked: LockedPlugin = { id: 'same-plugin', path: 'plugins/same.mjs', hooks: ['beforeCompile'] };

    const first = await loadPlugin(locked, root);
    const second = await loadPlugin(locked, root);
    expect(second).toBe(first);
  });

  it('rejects a plugin resolved outside the locked root even on a cached id', async () => {
    const root = stageRoot();
    const outside = stageRoot();
    writePlugin(outside, 'plugins/escape.mjs', 'escape-plugin', 'escape');
    mkdirSync(join(root, 'plugins'), { recursive: true });
    symlinkSync(join(outside, 'plugins/escape.mjs'), join(root, 'plugins/escape.mjs'));
    const locked: LockedPlugin = { id: 'escape-plugin', path: 'plugins/escape.mjs', hooks: ['beforeCompile'] };

    await expect(loadPlugin(locked, root)).rejects.toThrow(/outside locked root/);
  });
});
