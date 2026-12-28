import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import {
  createSnapshotId,
  recordSnapshotRegistry,
  releaseSnapshotsOfOwner,
  releaseSnapshotRegistry,
  shouldFailOnSchemaDiagnostics,
} from '@nop-chaos/flux-core';
import type {
  BaseSchema,
  CompileSchemaOptions,
  ExpressionCompiler,
  RendererPlugin,
  RendererRegistry,
  SchemaCompiler,
  SchemaInput,
  TemplateNode,
} from '@nop-chaos/flux-core';
import {
  createCompilerPluginAppliers,
  MAX_COMPILE_DEPTH,
  prepareSchemaImports,
  prepareSchemaRoot,
} from './schema-compiler-helpers.js';
import { canonicalizeSchemaInput } from './schema-compiler/authoring-transform.js';
import {
  applyWrapComponentPlugins,
  analyzeSchemaInput,
} from './schema-compiler/shape-validation.js';
import { enrichTemplateNodeIds } from './schema-compiler/target-enrichment.js';
import { createSchemaCompilerDiagnosticsContext } from './schema-compiler/diagnostics.js';
import {
  collectComponentTargets,
  createDefaultValidationTraversalState,
} from './schema-compiler/shape-validation-traversal.js';
import { createFormulaAwareCompileSymbolTable } from './compile-symbol-table.js';
import { createCompileSingleNode } from './schema-compiler/node-compiler.js';
import { createValidateSchemaInput } from './schema-compiler/validation-compiler.js';
import { SchemaCompileFailureError } from './schema-compiler/compile-failure.js';

export function createSchemaCompiler(input: {
  registry: RendererRegistry;
  expressionCompiler?: ExpressionCompiler;
  plugins?: RendererPlugin[];
  defaultCidState?: import('@nop-chaos/flux-core').CompiledCidState;
}): SchemaCompiler {
  const expressionCompiler =
    input.expressionCompiler ?? createExpressionCompiler(createFormulaCompiler());
  const { applyBeforeCompilePlugins, applyAfterCompilePlugins } = createCompilerPluginAppliers(
    input.plugins,
  );

  function throwIfSchemaDiagnosticsFailed(
    options: CompileSchemaOptions | undefined,
    diagnostics: ReturnType<typeof createSchemaCompilerDiagnosticsContext>,
  ) {
    if (!diagnostics.enabled || diagnostics.continueOnError || !shouldFailOnSchemaDiagnostics()) {
      return;
    }

    const errorDiagnostics = diagnostics.diagnostics.filter((issue) => issue.severity === 'error');
    if (errorDiagnostics.length === 0) {
      return;
    }

    const first = errorDiagnostics[0];
    const location = first.sourceLocation?.file ? `${first.sourceLocation.file} ` : '';
    throw new Error(
      `Schema compile diagnostics failed: ${location}${first.path} ${first.code} ${first.message}`.trim(),
      {
        cause: errorDiagnostics,
      },
    );
  }

  function compileSchemaToTemplateNodes(
    schema: SchemaInput,
    options: CompileSchemaOptions = {},
    depth = 0,
  ): TemplateNode | TemplateNode[] {
    if (depth > MAX_COMPILE_DEPTH) {
      throw new SchemaCompileFailureError(options.basePath ?? '$', [
        {
          code: 'invalid-schema' as import('@nop-chaos/flux-core').SchemaDiagnosticCode,
          path: options.basePath ?? '$',
          message: `Schema compilation exceeded maximum nesting depth (${MAX_COMPILE_DEPTH}). Check for circular region references or overly deep nesting at path: ${options.basePath ?? '$'}`,
          severity: 'error',
          source: 'core',
        },
      ]);
    }

    const prepared = applyBeforeCompilePlugins(schema);
    const symbolTable =
      options.symbolTable ?? createFormulaAwareCompileSymbolTable(expressionCompiler);
    const { diagnostics, cidState, canonicalPrepared, nodeOrigin } = prepareSchemaRoot({
      schema: prepared,
      options: {
        ...options,
        cidState: options.cidState ?? input.defaultCidState,
      },
      registry: input.registry,
      plugins: input.plugins,
    });

    // Component-target contracts: an explicit `options.componentTargets` (a
    // derived sub-compile re-declaring its owner's contracts, e.g. the crud
    // carrier) wins; otherwise collect from this compile's full tree. Nested
    // depth>0 calls inherit the root map through their node options.
    const componentTargets =
      options.componentTargets ?? collectComponentTargets(canonicalPrepared, input.registry);

    // Only analyze at the root level (depth === 0) to preserve componentTargets
    // across the full tree. Child region compilations skip analyzeSchemaInput
    // since the root pass already validated all descendants.
    if (diagnostics.enabled && depth === 0) {
      const traversalState = createDefaultValidationTraversalState(
        diagnostics,
        canonicalPrepared,
        input.registry,
        componentTargets,
      );
      traversalState.symbolTable = symbolTable;
      analyzeSchemaInput(
        canonicalPrepared,
        options.basePath ?? '$',
        input.registry,
        input.plugins,
        diagnostics,
        traversalState,
      );
    }

    const compileSingleNode = createCompileSingleNode(
      expressionCompiler,
      compileSchemaToTemplateNodes,
      input.registry,
    );

    if (Array.isArray(canonicalPrepared)) {
      const compiled = canonicalPrepared
        .map((item, index) => {
          const path = options.basePath ? `${options.basePath}[${index}]` : `$[${index}]`;
          // FW-14 subtree-supply: reuse the previously compiled node when the
          // exact raw schema object re-appears at the same template path
          // (immutable-edit unchanged subtree). Path mismatch (sibling
          // insert/remove, move) falls back to full recompile.
          const rawItem = nodeOrigin?.get(item);
          const supplied = rawItem !== undefined ? options.subtreeSupply?.get(rawItem) : undefined;
          if (
            supplied &&
            !Array.isArray(supplied) &&
            supplied.templatePath === path
          ) {
            if (rawItem !== undefined) options.subtreeSupplyCollect?.set(rawItem, supplied);
            return supplied;
          }
          const renderer = input.registry.get(item.type);

          if (!renderer) {
            if (diagnostics.enabled && diagnostics.continueOnError) {
              return undefined;
            }

            throw new SchemaCompileFailureError(path, [
              {
                code: 'unknown-renderer-type',
                path,
                message: `Renderer not found for type: ${item.type}`,
                severity: 'error',
                source: 'core',
              },
            ]);
          }

          const wrappedRenderer = applyWrapComponentPlugins(renderer, input.plugins);

          const compiledItem = compileSingleNode(
            item,
            {
              path,
              parentPath: options.parentPath,
              schemaUrl: options.schemaUrl,
              schemaRevision: options.schemaRevision,
              sourcePositions: options.sourcePositions,
              namedActionOrigins: options.namedActionOrigins,
              symbolTable,
              preparedImports: options.preparedImports,
              componentTargets,
              subtreeSupply: options.subtreeSupply,
              subtreeSupplyCollect: options.subtreeSupplyCollect,
              originMap: nodeOrigin,
              renderer: wrappedRenderer,
            },
            diagnostics,
            depth,
          );
          if (rawItem !== undefined && !Array.isArray(compiledItem)) {
            options.subtreeSupplyCollect?.set(rawItem, compiledItem);
          }
          return compiledItem;
        })
        .filter((node): node is TemplateNode => node != null);

      const nodes = enrichTemplateNodeIds(compiled, cidState, diagnostics, options.snapshotId);
      throwIfSchemaDiagnosticsFailed(options, diagnostics);
      return nodes;
    }

    const path = options.basePath ?? '$';
    const renderer = input.registry.get(canonicalPrepared.type);

    if (!renderer) {
      if (diagnostics.enabled && diagnostics.continueOnError) {
        return [];
      }

      throw new SchemaCompileFailureError(path, [
        {
          code: 'unknown-renderer-type',
          path,
          message: `Renderer not found for type: ${canonicalPrepared.type}`,
          severity: 'error',
          source: 'core',
        },
      ]);
    }

    const wrappedRenderer = applyWrapComponentPlugins(renderer, input.plugins);

    const rawSchema = nodeOrigin?.get(canonicalPrepared);
    const supplied = rawSchema !== undefined ? options.subtreeSupply?.get(rawSchema) : undefined;
    if (supplied && !Array.isArray(supplied) && supplied.templatePath === path) {
      if (rawSchema !== undefined) options.subtreeSupplyCollect?.set(rawSchema, supplied);
      throwIfSchemaDiagnosticsFailed(options, diagnostics);
      return supplied;
    }

    const node = enrichTemplateNodeIds(
      compileSingleNode(
        canonicalPrepared,
        {
          path,
          parentPath: options.parentPath,
          schemaUrl: options.schemaUrl,
          schemaRevision: options.schemaRevision,
          sourcePositions: options.sourcePositions,
          namedActionOrigins: options.namedActionOrigins,
          symbolTable,
          preparedImports: options.preparedImports,
          componentTargets,
          subtreeSupply: options.subtreeSupply,
          subtreeSupplyCollect: options.subtreeSupplyCollect,
          originMap: nodeOrigin,
          renderer: wrappedRenderer,
        },
        diagnostics,
        depth,
      ),
      cidState,
      diagnostics,
      options.snapshotId,
    );

    throwIfSchemaDiagnosticsFailed(options, diagnostics);
    return node;
  }

  const validateSchemaInput = createValidateSchemaInput(
    input.registry,
    input.plugins,
    compileSchemaToTemplateNodes,
  );

  // arm4 R1 (P1-MA2.1-001): per-compiler-owner token for the snapshot-index
  // reverse index. Registry identity is NOT a safe group key (the default
  // createSchemaRenderer pattern shares one registry across runtime
  // recreations), so releaseSnapshots() must reclaim exactly this compiler's
  // ids.
  const snapshotOwnerToken = {};

  async function prepareSchemaInput(schema: SchemaInput, options: CompileSchemaOptions = {}) {
    return prepareSchemaImports(schema, options);
  }

  const compileSingleNodeForExternal = createCompileSingleNode(
    expressionCompiler,
    compileSchemaToTemplateNodes,
    input.registry,
  );

  return {
    compile(schema, options) {
      // M2 Phase 2 (roadmap §2.6): one SnapshotId per compile() call — the
      // natural snapshot boundary. The producing registry is recorded so the
      // render layer resolves components snapshot-scoped (fail-fast on miss).
      const snapshotId = createSnapshotId();
      recordSnapshotRegistry(snapshotId, input.registry, snapshotOwnerToken);
      let node: TemplateNode | TemplateNode[];
      try {
        node = compileSchemaToTemplateNodes(schema, { ...options, snapshotId });
      } catch (error) {
        // M2 Phase 3 error domain split: locatable compile failures become
        // `error` CompiledNodes; contract errors keep throwing. Error nodes
        // bypass afterCompile plugins — those transform compiled trees, not
        // failure carriers. Error results carry no snapshotId for the render
        // layer to release, so the just-recorded index entry is reclaimed here
        // (P1-MA1.1-001).
        releaseSnapshotRegistry(snapshotId);
        if (error instanceof SchemaCompileFailureError) {
          return {
            node: { kind: 'error', path: error.path, diagnostics: error.diagnostics },
            arity: 'single',
          };
        }
        throw error;
      }
      const schemaIdentity = {
        ...(options?.schemaUrl !== undefined ? { schemaUrl: options.schemaUrl } : {}),
        ...(options?.schemaRevision !== undefined ? { schemaRevision: options.schemaRevision } : {}),
      };
      if (Array.isArray(node)) {
        if (node.length === 0) {
          // Empty array root: no renderable input (Phase 3 adjudication of the
          // Phase 1 deferred mapping) — the `empty` kind carries the reason.
          return { node: { kind: 'empty', reason: 'no-input' }, arity: 'many', snapshotId, ...schemaIdentity };
        }
        return applyAfterCompilePlugins({
          node: { kind: 'nodes', children: Array.from(node) },
          arity: 'many',
          snapshotId,
          ...schemaIdentity,
        });
      }
      return applyAfterCompilePlugins({ node, arity: 'single', snapshotId, ...schemaIdentity });
    },
    async prepare(schema, options) {
      return prepareSchemaInput(schema, options);
    },
    compileNode(schema, options) {
      const diagnostics = createSchemaCompilerDiagnosticsContext(
        {
          schemaUrl: options.schemaUrl,
          diagnostics: { enabled: options?.diagnostics?.enabled ?? false },
        },
        'compile',
        options.schemaUrl,
      );
      const canonicalSchema = canonicalizeSchemaInput(
        schema,
        {
          basePath: options.path,
          schemaUrl: options.schemaUrl,
          registry: input.registry,
          plugins: input.plugins,
          maxDepth: MAX_COMPILE_DEPTH,
        },
        diagnostics,
      ) as BaseSchema;

      const renderer = input.registry.get(canonicalSchema.type);
      if (!renderer) {
        throw new Error(`Renderer not found for type: ${canonicalSchema.type}`);
      }

      const wrappedRenderer = applyWrapComponentPlugins(renderer, input.plugins);

      return compileSingleNodeForExternal(
        canonicalSchema,
        { ...options, renderer: wrappedRenderer },
        diagnostics,
        0,
      );
    },
    validate(schema, options) {
      return validateSchemaInput(schema, options ?? {});
    },
    releaseSnapshots() {
      releaseSnapshotsOfOwner(snapshotOwnerToken);
    },
  };
}

export function validateSchema(input: {
  schema: SchemaInput;
  registry: RendererRegistry;
  expressionCompiler?: ExpressionCompiler;
  plugins?: RendererPlugin[];
  options?: CompileSchemaOptions;
}) {
  const compiler = createSchemaCompiler({
    registry: input.registry,
    expressionCompiler: input.expressionCompiler,
    plugins: input.plugins,
  });

  return compiler.validate?.(input.schema, input.options) ?? [];
}
