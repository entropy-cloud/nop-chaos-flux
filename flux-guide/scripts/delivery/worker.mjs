import { readFileSync, realpathSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  indexAssets,
  indexImports,
  prepareAsset,
  registration,
  MAX_DIAGNOSTICS,
} from './compiler-inputs.mjs';
import { inspectHost } from './installed-host.mjs';
import { inside, requireThat, stable } from './io.mjs';
import { compilerPackages } from './lock.mjs';
import { collectAuthored, compiledSurface, diagnosticsFor } from './surfaces.mjs';

const output = process.stdout.write.bind(process.stdout);
const info = process.stderr.write.bind(process.stderr);
for (const key of ['log', 'info', 'warn', 'error', 'debug'])
  console[key] = (...args) => info(`${args.join(' ')}\n`);

const pluginLoads = new Map();

async function loadPlugin(plugin, root) {
  const target = realpathSync(join(root, plugin.path));
  requireThat(inside(realpathSync(root), target), `Plugin outside locked root: ${plugin.id}`);
  const cached = pluginLoads.get(plugin.id);
  if (cached) return cached;
  // Inline the locked source as a data URL: it is read from the already-pinned input tree and
  // never fetched from outside the root, so the offline/fs-read sandbox stays intact.
  const source = readFileSync(target, 'utf8');
  const specifier = `data:text/javascript;base64,${Buffer.from(source, 'utf8').toString('base64')}`;
  const module = await import(specifier);
  const grow = plugin.exports === undefined ? 'default' : plugin.exports;
  const factory = grow === 'default' ? module.default : module[grow];
  requireThat(typeof factory === 'function', `Invalid compiler plugin export: ${plugin.id}`);
  const loaded = await factory();
  requireThat(
    loaded && typeof loaded === 'object' && loaded.name === plugin.id,
    `Compiler plugin identity mismatch: ${plugin.id}`,
  );
  for (const hook of plugin.hooks)
    requireThat(
      typeof loaded[hook] === 'function',
      `Missing compiler plugin hook: ${plugin.id}.${hook}`,
    );
  pluginLoads.set(plugin.id, loaded);
  return loaded;
}

function applyPlugins(plugins, hook, value) {
  let next = value;
  for (const plugin of plugins) {
    if (!plugin.locked.hooks.includes(hook)) continue;
    const applied = plugin.impl[hook](next);
    requireThat(
      applied !== undefined,
      `Compiler plugin ${plugin.locked.id} returned no ${hook} result`,
    );
    next = applied;
  }
  return next;
}

async function main() {
  requireThat(
    process.permission && !process.permission.has('net') && !process.permission.has('child'),
    'Comparison workers require offline process permissions',
  );
  const request = JSON.parse(readFileSync(0, 'utf8'));
  const { root, artifact, jobs } = request;
  const source = join(root, 'source');
  const host = join(root, 'host');
  const distRoots = Object.values(compilerPackages).map((name) =>
    join(source, 'packages', name, 'dist'),
  );
  registerHooks({
    resolve(specifier, context, next) {
      const result = next(specifier, context);
      const parent = context.parentURL?.startsWith('file:')
        ? fileURLToPath(context.parentURL)
        : null;
      const boundary = parent && [source, host].find((dir) => inside(dir, parent));
      if (boundary && !result.url.startsWith('node:')) {
        requireThat(
          result.url.startsWith('file:') &&
            (boundary === source
              ? distRoots.some((dir) => inside(dir, fileURLToPath(result.url)))
              : inside(host, fileURLToPath(result.url))),
          `Dependency resolution escaped locked input: ${specifier}`,
        );
      }
      return result;
    },
    load(url, context, next) {
      if (url.startsWith('file:') && url.endsWith('.css'))
        return { format: 'module', source: 'export {};', shortCircuit: true };
      return next(url, context);
    },
  });
  const [engine, core, formula] = await Promise.all(
    Object.values(compilerPackages).map(
      (name) => import(pathToFileURL(join(root, 'source/packages', name, 'dist/index.js')).href),
    ),
  );
  if (artifact) {
    await import('../env-stub.mjs');
    const documentEvents = new EventTarget();
    document.addEventListener = documentEvents.addEventListener.bind(documentEvents);
    document.removeEventListener = documentEvents.removeEventListener.bind(documentEvents);
  }
  const installed = artifact ? await inspectHost(root) : null;
  const scenarios = [];
  for (const job of jobs) {
    const registry = registration(
      job.registration,
      core,
      job.registration.defaults ? newRegistry(installed) : null,
    );
    const plugins = [];
    for (const locked of job.registration.plugins)
      plugins.push({ locked, impl: await loadPlugin(locked, root) });
    const compiler = engine.createSchemaCompiler({
      registry,
      expressionCompiler: formula.createExpressionCompiler(formula.createFormulaCompiler()),
    });
    requireThat(
      ['prepare', 'validate', 'compile'].every((name) => typeof compiler[name] === 'function'),
      'Unsupported locked compiler API',
    );
    const imports = indexImports(job.imports);
    const assets = [];
    for (const asset of indexAssets(job.assets).values()) {
      const { authored, references, dynamic } = collectAuthored(asset.schema);
      const input = await prepareAsset(compiler, asset, imports);
      const beforeCompiled = applyPlugins(plugins, 'beforeCompile', asset.schema);
      const evaluated =
        beforeCompiled === asset.schema
          ? input
          : await prepareAsset(compiler, { id: asset.id, schema: beforeCompiled }, imports);
      const validated = diagnosticsFor(
        compiler.validate(evaluated.schema, evaluated.options),
        authored,
        asset.id,
      );
      const compileIssues = [];
      const rawCompiled = compiler.compile(evaluated.schema, {
        ...evaluated.options,
        diagnostics: {
          ...evaluated.options.diagnostics,
          reporter: (issue) => compileIssues.push(issue),
        },
      });
      const compiled = applyPlugins(plugins, 'afterCompile', rawCompiled);
      requireThat(
        compileIssues.length < MAX_DIAGNOSTICS,
        `Compile diagnostics truncated: ${asset.id}`,
      );
      const lowered = diagnosticsFor(compileIssues, authored, asset.id);
      const issues = [
        ...new Map([...validated, ...lowered].map((issue) => [stable(issue), issue])).values(),
      ];
      const nodes = compiledSurface(compiled.node, registry, issues);
      if (compiled.snapshotId !== undefined) core.releaseSnapshotRegistry?.(compiled.snapshotId);
      assets.push({
        id: asset.id,
        schema: asset.schema,
        issues,
        imports: evaluated.imports,
        references,
        dynamic,
        nodes,
      });
    }
    scenarios.push({ id: job.id, assets });
  }
  output(
    JSON.stringify({ complete: true, scenarios, integration: installed?.integration ?? null }),
  );
}

function newRegistry(installed) {
  requireThat(installed, 'Default registry requires an installed, locked facade');
  const entries = new Map(
    installed.registry.list().map((definition) => [definition.type, definition]),
  );
  return {
    get: (name) => entries.get(name),
    has: (name) => entries.has(name),
    list: () => [...entries.values()],
    register: (definition) => entries.set(definition.type, definition),
  };
}

main().catch((error) => {
  info(`${error.message}\n`);
  process.exitCode = 2;
});
