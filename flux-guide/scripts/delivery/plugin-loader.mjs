import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { inside, requireThat } from './io.mjs';

// P1-MA1.1r6-001: the cache key must include the resolved plugin path, not just
// plugin.id — a single worker processes multiple jobs whose registrations may
// point the same plugin id at different locked files (rename migrations), and
// an id-only key would silently reuse the first job's implementation.
const pluginLoads = new Map();

export async function loadPlugin(plugin, root) {
  const target = realpathSync(join(root, plugin.path));
  requireThat(inside(realpathSync(root), target), `Plugin outside locked root: ${plugin.id}`);
  const key = `${plugin.id}\u0000${target}`;
  const cached = pluginLoads.get(key);
  if (cached) {
    // The cached impl was validated against the first job's declaration; the
    // current job's hooks/exports claims must still hold for it.
    verifyContract(plugin, cached);
    return cached;
  }
  // Inline the locked source as a data URL: it is read from the already-pinned input tree and
  // never fetched from outside the root, so the offline/fs-read sandbox stays intact.
  const source = readFileSync(target, 'utf8');
  const specifier = `data:text/javascript;base64,${Buffer.from(source, 'utf8').toString('base64')}`;
  const module = await import(specifier);
  const grow = plugin.exports === undefined ? 'default' : plugin.exports;
  const factory = grow === 'default' ? module.default : module[grow];
  requireThat(typeof factory === 'function', `Invalid compiler plugin export: ${plugin.id}`);
  const loaded = await factory();
  verifyContract(plugin, loaded);
  pluginLoads.set(key, loaded);
  return loaded;
}

function verifyContract(plugin, loaded) {
  requireThat(
    loaded && typeof loaded === 'object' && loaded.name === plugin.id,
    `Compiler plugin identity mismatch: ${plugin.id}`,
  );
  for (const hook of plugin.hooks)
    requireThat(
      typeof loaded[hook] === 'function',
      `Missing compiler plugin hook: ${plugin.id}.${hook}`,
    );
}
