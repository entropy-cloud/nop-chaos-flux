import {
  createCompiledCidState,
  isSchemaInput,
  type CompiledSchema,
  type CompileSchemaOptions,
  type PreparedImportSpec,
  type RendererPlugin,
  type RendererRegistry,
  type SchemaInput,
  type XuiImportSpec,
} from '@nop-chaos/flux-core';
import {
  createSchemaCompilerDiagnosticsContext,
  schemaPathToJsonPointer,
} from './schema-compiler/diagnostics.js';
import { canonicalizeSchemaInput } from './schema-compiler/authoring-transform.js';
import {
  collectSchemaImportSpecs,
  normalizeImportSpecKey,
} from './schema-compiler/symbol-helpers.js';
import { SchemaCompileFailureError } from './schema-compiler/compile-failure.js';

export const MAX_COMPILE_DEPTH = 64;

export function createCompilerPluginAppliers(plugins?: RendererPlugin[]) {
  function applyBeforeCompilePlugins(schema: SchemaInput): SchemaInput {
    return (plugins ?? []).reduce(
      (current, plugin) => plugin.beforeCompile?.(current) ?? current,
      schema,
    );
  }

  function applyAfterCompilePlugins(schema: CompiledSchema): CompiledSchema {
    return (plugins ?? []).reduce(
      (current, plugin) => plugin.afterCompile?.(current) ?? current,
      schema,
    );
  }

  return {
    applyBeforeCompilePlugins,
    applyAfterCompilePlugins,
  };
}

export function prepareSchemaRoot(args: {
  schema: SchemaInput;
  options: CompileSchemaOptions;
  registry: RendererRegistry;
  plugins?: RendererPlugin[];
}) {
  const prepared = args.schema;
  const diagnostics = createSchemaCompilerDiagnosticsContext(
    args.options,
    'compile',
    args.options.schemaUrl,
  );
  const cidState = args.options.cidState ?? createCompiledCidState();

  if (!isSchemaInput(prepared)) {
    const rootPath = args.options.basePath ?? '$';
    diagnostics.emit({
      code: 'invalid-root',
      path: schemaPathToJsonPointer(rootPath),
      message: 'Schema root must be an object or an array of schema objects.',
    });
    throw new SchemaCompileFailureError(rootPath, [
      {
        code: 'invalid-root',
        path: schemaPathToJsonPointer(rootPath),
        message: 'Schema root must be an object or an array of schema objects.',
        severity: 'error',
        source: 'core',
      },
    ]);
  }

  const wantsSubtreeSupply =
    args.options.subtreeSupply !== undefined || args.options.subtreeSupplyCollect !== undefined;
  const nodeOrigin = wantsSubtreeSupply ? new Map<object, object>() : undefined;
  const canonicalPrepared = canonicalizeSchemaInput(
    prepared,
    {
      basePath: args.options.basePath ?? '$',
      schemaUrl: args.options.schemaUrl,
      registry: args.registry,
      plugins: args.plugins,
      maxDepth: MAX_COMPILE_DEPTH,
    },
    diagnostics,
    0,
    nodeOrigin,
  );

  // FW-14: nested region compiles re-canonicalize already-canonical region
  // values; compose the local pairing through the inherited origin map so
  // lookups land on the caller's raw schema objects.
  let effectiveOrigin = nodeOrigin;
  if (nodeOrigin && args.options.originMap) {
    const inherited = args.options.originMap;
    effectiveOrigin = new Map<object, object>();
    for (const [canonical, parent] of nodeOrigin) {
      effectiveOrigin.set(canonical, inherited.get(parent) ?? parent);
    }
  }

  return {
    diagnostics,
    cidState,
    canonicalPrepared,
    nodeOrigin: effectiveOrigin,
  };
}

export async function prepareSchemaImports(
  schema: SchemaInput,
  options: CompileSchemaOptions = {},
) {
  const schemaUrl = options.schemaUrl ?? '$inline';
  const imports = collectSchemaImportSpecs(schema, schemaUrl);
  const preparedImports = new Map<string, PreparedImportSpec>();

  if (imports.length === 0) {
    return {
      schema,
      preparedImports,
    };
  }

  const resolveImportUrl = (
    options as CompileSchemaOptions & {
      resolveImportUrl?: (
        schemaUrl: string,
        from: string,
        options?: Record<string, unknown>,
      ) => string;
    }
  ).resolveImportUrl;

  const resolveImportRevision = options.resolveImportRevision;

  for (const spec of imports) {
    const resolvedSpec: XuiImportSpec = {
      ...spec,
      from: resolveImportUrl?.(schemaUrl, spec.from, spec.options) ?? spec.from,
    };
    const revision = resolveImportRevision?.(schemaUrl, spec.from, resolvedSpec.from, spec.options);

    preparedImports.set(normalizeImportSpecKey(schemaUrl, spec), {
      schemaUrl,
      spec,
      resolvedSpec,
      ...(revision !== undefined ? { revision } : {}),
    });
  }

  return {
    schema,
    preparedImports,
  };
}
