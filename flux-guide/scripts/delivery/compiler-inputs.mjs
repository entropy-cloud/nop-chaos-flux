import { isAbsolute } from 'node:path';
import { equal, exactKeys, isObject, own, requireThat, sha, stable } from './io.mjs';

export const MAX_DIAGNOSTICS = 1000;
export const COMPILER_PLUGIN_HOOKS = ['beforeCompile', 'afterCompile'];
export const escapePointer = (key) => String(key).replaceAll('~', '~0').replaceAll('/', '~1');

export function walk(value, visitor, pointer = '') {
  visitor(value, pointer);
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value))
      walk(child, visitor, `${pointer}/${escapePointer(key)}`);
  }
}

export function indexAssets(assets) {
  requireThat(Array.isArray(assets) && assets.length > 0, 'Missing comparison assets');
  const index = new Map();
  for (const asset of assets) {
    exactKeys(asset, ['id', 'schema'], 'asset');
    requireThat(
      typeof asset.id === 'string' && asset.id.trim() && !index.has(asset.id),
      'Missing or duplicate asset ID',
    );
    requireThat(
      isObject(asset.schema) || (Array.isArray(asset.schema) && asset.schema.length > 0),
      `Invalid schema root: ${asset.id}`,
    );
    index.set(asset.id, asset);
  }
  return index;
}

export function registration(config, core, defaultRegistry) {
  exactKeys(config, ['defaults', 'renderers', 'plugins'], 'registration');
  requireThat(
    typeof config.defaults === 'boolean' &&
      Array.isArray(config.renderers) &&
      Array.isArray(config.plugins),
    'Invalid registration',
  );
  const pluginIds = new Set();
  for (const plugin of config.plugins) {
    const keys = Object.keys(plugin).sort();
    requireThat(
      equal(keys, ['hooks', 'id', 'path']) ||
        (plugin.exports !== undefined && equal(keys, ['exports', 'hooks', 'id', 'path'])),
      'Invalid compiler plugin lock entry fields',
    );
    requireThat(
      typeof plugin.id === 'string' &&
        plugin.id.trim() &&
        typeof plugin.path === 'string' &&
        plugin.path.trim() &&
        !isAbsolute(plugin.path) &&
        !plugin.path.split(/[\\/]/).includes('..') &&
        (plugin.exports === undefined ||
          (typeof plugin.exports === 'string' && plugin.exports.trim())) &&
        Array.isArray(plugin.hooks) &&
        plugin.hooks.length > 0 &&
        new Set(plugin.hooks).size === plugin.hooks.length &&
        plugin.hooks.every((hook) => COMPILER_PLUGIN_HOOKS.includes(hook)),
      'Invalid compiler plugin lock entry',
    );
    requireThat(!pluginIds.has(plugin.id), `Duplicate compiler plugin id: ${plugin.id}`);
    pluginIds.add(plugin.id);
  }
  const registry = config.defaults ? defaultRegistry : core.createRendererRegistry();
  requireThat(
    registry && typeof registry.list === 'function',
    'Locked facade default registry is not available',
  );
  for (const input of config.renderers) {
    requireThat(
      isObject(input) && typeof input.type === 'string' && input.type,
      'Invalid renderer definition',
    );
    const { hostContract, ...definition } = input;
    if (hostContract !== undefined) {
      const { manifests, ...contract } = hostContract;
      exactKeys(
        hostContract,
        ['family', 'defaultVersion', 'capabilityPublication', 'manifests'],
        'host contract',
      );
      requireThat(
        isObject(manifests) &&
          typeof contract.family === 'string' &&
          typeof contract.defaultVersion === 'string' &&
          own(manifests, contract.defaultVersion),
        `Invalid host manifest registration: ${input.type}`,
      );
      for (const manifest of Object.values(manifests)) {
        requireThat(
          manifest?.family === contract.family &&
            typeof manifest.version === 'string' &&
            isObject(manifest.projection?.fields) &&
            typeof manifest.capabilities?.namespace === 'string' &&
            isObject(manifest.capabilities.methods),
          `Invalid host manifest: ${input.type}`,
        );
      }
      const publication = contract.capabilityPublication;
      requireThat(
        isObject(publication) &&
          ['region-scoped', 'whole-owner'].includes(publication.mode) &&
          (publication.mode === 'whole-owner' ||
            (Array.isArray(publication.capableRegions) &&
              publication.capableRegions.every((region) => typeof region === 'string'))),
        `Invalid publication: ${input.type}`,
      );
      definition.hostContract = {
        ...contract,
        resolveManifest: (selector) => (own(manifests, selector) ? manifests[selector] : undefined),
      };
    }
    registry.register(definition, { override: true });
  }
  return registry;
}

function importKey(asset, from, options) {
  return stable([asset, from, options ?? null]);
}

export function indexImports(input) {
  requireThat(Array.isArray(input), 'Missing resolved import list');
  const index = new Map();
  for (const row of input) {
    exactKeys(
      row,
      ['asset', 'from', 'options', 'resolved', 'content', 'staticMeta'],
      'resolved import',
    );
    const key = importKey(row.asset, row.from, row.options);
    requireThat(
      typeof row.asset === 'string' &&
        typeof row.from === 'string' &&
        typeof row.resolved === 'string' &&
        row.resolved.length > 0 &&
        typeof row.content === 'string' &&
        !index.has(key) &&
        (row.staticMeta === null || isObject(row.staticMeta)),
      'Invalid or duplicate resolved import',
    );
    index.set(key, row);
  }
  return index;
}

export async function prepareAsset(compiler, asset, imports) {
  const schemaUrl = `https://flux.invalid/${encodeURIComponent(asset.id)}`;
  const used = new Map();
  function lookup(from, options) {
    const row = imports.get(importKey(asset.id, from, options));
    requireThat(row, `Unlocked import ${asset.id}: ${from}`);
    used.set(importKey(asset.id, from, options), row);
    return row;
  }
  walk(asset.schema, (value) => {
    if (isObject(value) && Array.isArray(value['xui:imports'])) {
      for (const entry of value['xui:imports']) {
        if (typeof entry?.from === 'string' && typeof entry.as === 'string')
          lookup(entry.from, entry.options);
      }
    }
  });
  const resolved = await compiler.prepare(asset.schema, {
    schemaUrl,
    resolveImportUrl: (_url, from, options) => lookup(from, options).resolved,
  });
  requireThat(
    resolved?.preparedImports instanceof Map && resolved.schema,
    `Invalid compiler import preparation for ${asset.id}`,
  );
  const preparedImports = new Map();
  for (const [key, item] of resolved.preparedImports) {
    const row = lookup(item.spec.from, item.spec.options);
    preparedImports.set(key, row.staticMeta ? { ...item, staticMeta: row.staticMeta } : item);
  }
  return {
    schema: resolved.schema,
    options: {
      schemaUrl,
      preparedImports,
      diagnostics: { enabled: true, continueOnError: true, maxIssues: MAX_DIAGNOSTICS },
    },
    imports: [...used.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, row]) => ({
        from: row.from,
        options: row.options,
        resolved: row.resolved,
        sha256: sha(row.content),
        staticMeta: row.staticMeta,
      })),
  };
}
