import { toCompiledRendererContract } from '@nop-chaos/flux-core';
import type {
  ActionSchema,
  BaseSchema,
  CompiledActionProgram,
  CompiledReactionPlan,
  CompiledRuntimeValue,
  CompileNodeOptions,
  DataSourceSchema,
  ExpressionCompiler,
  PreparedImportSpec,
  ReactionSchema,
  ScopePlan,
  TemplateNode,
} from '@nop-chaos/flux-core';
import { createNodeId } from '@nop-chaos/flux-core';
import { buildMetaProgram } from './fields.js';
import { collectValidationModel } from './validation-collection.js';
import { inspectSchemaNodeFields } from './shape-validation.js';
import { extractLifecycleActions } from './target-enrichment.js';
import type { SchemaCompilerDiagnosticsContext } from './diagnostics.js';
import { schemaPathToJsonPointer } from './diagnostics.js';
import {
  normalizeImportSpecKey,
  pushImportSymbols,
  pushPreparedImportSymbols,
  pushInjectedLocalSymbols,
  pushNamedActionSymbols,
} from './symbol-helpers.js';
import { buildWrapProvidersClosure, computeStaticAnalysis } from './static-analysis.js';
import { compileRuntimeValueTree } from './runtime-value-compilation.js';
import { isImportSpecCandidate } from './node-compiler-helpers.js';
import type {
  CompileSingleNodeFn,
  CompileSchemaToTemplateNodesFn,
} from './node-compiler-helpers.js';
import { compileActions } from '../action-compiler.js';
import { compileDataSource } from '../source-compiler.js';
import { compileReaction } from '../reaction-compiler.js';
import { createBaseCompileSymbolTable } from '../compile-symbol-table.js';
import {
  normalizeValidationTriggers,
  normalizeValidationVisibilityTriggers,
} from '../validation-lowering.js';
import { normalizeHiddenFieldPolicy } from '@nop-chaos/flux-core';
import { compileNodePropEntries } from './node-props-compilation.js';

// [R2.4] Utility functions (isImportSpecCandidate, isSourceCarrier,
// normalizeBooleanLikeCandidate, createCompileFailureNode) and types
// (CompileSingleNodeFn, CompileSchemaToTemplateNodesFn) extracted to
// node-compiler-helpers.ts.
// The prop/region/event-plan collection loop is extracted to
// node-props-compilation.ts; compileSingleNode keeps the node assembly.
// [R2.4] Utility functions (isImportSpecCandidate, isSourceCarrier,
// normalizeBooleanLikeCandidate, createCompileFailureNode) and types
// (CompileSingleNodeFn, CompileSchemaToTemplateNodesFn) extracted to
// node-compiler-helpers.ts.

export function createCompileSingleNode(
  expressionCompiler: ExpressionCompiler,
  compileSchemaToTemplateNodes: CompileSchemaToTemplateNodesFn,
  registry: import('@nop-chaos/flux-core').RendererRegistry,
): CompileSingleNodeFn {
  return function compileSingleNode(
    schema: BaseSchema,
    options: CompileNodeOptions,
    diagnostics: SchemaCompilerDiagnosticsContext,
    depth: number,
  ): TemplateNode {
    const renderer = options.renderer;
    const path = options.path;
    const fieldInspection = inspectSchemaNodeFields(schema, renderer, path, diagnostics, false);
    const metaProgram = buildMetaProgram(schema, renderer, expressionCompiler);
    const structuralWhen = metaProgram.when;
    const rawLifecycleActions = extractLifecycleActions(schema);
    const nodeImports = Array.isArray(fieldInspection.extensions?.['xui:imports'])
      ? (fieldInspection.extensions?.['xui:imports'] as unknown[]).filter(isImportSpecCandidate)
      : undefined;

    let symbolTable = pushInjectedLocalSymbols(
      options.symbolTable ?? createBaseCompileSymbolTable(),
      renderer,
      `${path}:owner-symbols`,
    );
    symbolTable = options.schemaUrl
      ? pushPreparedImportSymbols(
          symbolTable,
          nodeImports,
          options.preparedImports,
          options.schemaUrl,
          `${path}:imports`,
        )
      : pushImportSymbols(symbolTable, nodeImports, `${path}:imports`);

    const rawXuiActions =
      typeof schema['xui:actions'] === 'object' &&
      schema['xui:actions'] !== null &&
      !Array.isArray(schema['xui:actions'])
        ? (schema['xui:actions'] as Record<string, ActionSchema>)
        : undefined;
    const xuiActionNames = rawXuiActions ? Object.keys(rawXuiActions) : [];
    if (xuiActionNames.length > 0) {
      symbolTable = pushNamedActionSymbols(symbolTable, xuiActionNames, `${path}:xui-actions`);
    }

    const nodePointerBase = schemaPathToJsonPointer(path);
    const joinNodePointer = (segment: string): string => {
      const escaped = segment.replace(/~/g, '~0').replace(/\//g, '~1');
      return nodePointerBase === '' || nodePointerBase === '/'
        ? `/${escaped}`
        : `${nodePointerBase}/${escaped}`;
    };

    const namedActionOrigins = new Map<string, import('@nop-chaos/flux-core').ActionSourceLocation>(
      options.namedActionOrigins ?? [],
    );
    if (rawXuiActions) {
      for (const name of xuiActionNames) {
        const defPointer = `${joinNodePointer('xui:actions')}/${name.replace(/~/g, '~0').replace(/\//g, '~1')}`;
        const pos = options.sourcePositions?.get(defPointer);
        namedActionOrigins.set(name, {
          ...(options.schemaUrl !== undefined ? { assetId: options.schemaUrl } : {}),
          ...(options.schemaRevision !== undefined
            ? { schemaRevision: options.schemaRevision }
            : { missingRevisionReason: 'unprovided' as const }),
          authorPointer: defPointer,
          compiledPath: `${path}.xui:actions.${name}`,
          ...(pos !== undefined ? { position: pos } : {}),
        });
      }
    }

    const importedNamespaceOrigins = new Map<string, import('@nop-chaos/flux-core').ActionSourceLocation>();
    if (options.preparedImports) {
      for (const prepared of options.preparedImports.values()) {
        importedNamespaceOrigins.set(prepared.spec.as, {
          assetId: prepared.resolvedSpec.from,
          ...(prepared.revision !== undefined
            ? { schemaRevision: prepared.revision }
            : { missingRevisionReason: 'import-unpinned' as const }),
        });
      }
    }
    if (nodeImports) {
      for (const spec of nodeImports) {
        if (!importedNamespaceOrigins.has(spec.as)) {
          importedNamespaceOrigins.set(spec.as, {
            assetId: spec.from,
            missingRevisionReason: 'import-unpinned',
          });
        }
      }
    }

    const propCompilation = compileNodePropEntries({
      schema,
      renderer,
      path,
      depth,
      diagnostics,
      expressionCompiler,
      symbolTable,
      options,
      namedActionOrigins,
      registry,
      fieldInspection,
      compileSchemaToTemplateNodes,
    });

    if (propCompilation.kind === 'node') {
      return propCompilation.node;
    }

    const {
      structuralFields,
      compiledPropEntries,
      regions,
      rawEventPlans,
      rawReactionPlans,
      sourcePropKeys,
      sourceStatePropKeys,
    } = propCompilation;

    const propsProgram = compileRuntimeValueTree(compiledPropEntries) as CompiledRuntimeValue<
      Record<string, unknown>
    >;
    const compileOptions = {
      symbolTable,
      sourcePath: path,
      reportDiagnostic: (issue: {
        code: import('@nop-chaos/flux-core').SchemaDiagnosticCode;
        message: string;
        path: string;
        severity?: import('@nop-chaos/flux-core').SchemaDiagnosticSeverity;
        source?: import('@nop-chaos/flux-core').SchemaDiagnosticSource;
      }) => diagnostics.emit(issue),
    };

    const actionOriginOptions = {
      ...(options.schemaUrl !== undefined ? { assetId: options.schemaUrl } : {}),
      ...(options.schemaRevision !== undefined ? { schemaRevision: options.schemaRevision } : {}),
      ...(options.sourcePositions ? { sourcePositions: options.sourcePositions } : {}),
      ...(namedActionOrigins.size > 0 ? { namedActionOrigins } : {}),
      ...(importedNamespaceOrigins.size > 0 ? { importedNamespaceOrigins } : {}),
    };

    const eventPlans: Record<string, CompiledActionProgram> = {};
    for (const [key, rawActions] of Object.entries(rawEventPlans)) {
      eventPlans[key] = compileActions(rawActions, expressionCompiler, {
        ...compileOptions,
        ...actionOriginOptions,
        basePath: `${path}.${key}`,
        authorPointer: joinNodePointer(key),
      });
    }

    let reactionPlans: Record<string, CompiledReactionPlan> | undefined;
    if (Object.keys(rawReactionPlans).length > 0) {
      reactionPlans = {};
      for (const [key, rawPlan] of Object.entries(rawReactionPlans)) {
        const dependsOn = Array.isArray(rawPlan.dependsOn)
          ? (rawPlan.dependsOn as readonly string[])
          : undefined;
        const ignoreWritesTo = Array.isArray(rawPlan.ignoreWritesTo)
          ? (rawPlan.ignoreWritesTo as readonly string[])
          : undefined;
        const compiledAction = compileActions(rawPlan, expressionCompiler, {
          ...compileOptions,
          basePath: `${path}.${key}`,
        });
        reactionPlans[key] = {
          action: compiledAction,
          dependsOn: dependsOn ?? [],
          ...(ignoreWritesTo ? { ignoreWritesTo } : {}),
        };
      }
    }

    const lifecycleActions:
      | {
          onMount?: CompiledActionProgram;
          onUnmount?: CompiledActionProgram;
        }
      | undefined = rawLifecycleActions
      ? {
          onMount: rawLifecycleActions.onMount
            ? compileActions(
                rawLifecycleActions.onMount as ActionSchema | ActionSchema[],
                expressionCompiler,
                {
                  ...compileOptions,
                  basePath: `${path}.onMount`,
                },
              )
            : undefined,
          onUnmount: rawLifecycleActions.onUnmount
            ? compileActions(
                rawLifecycleActions.onUnmount as ActionSchema | ActionSchema[],
                expressionCompiler,
                {
                  ...compileOptions,
                  basePath: `${path}.onUnmount`,
                },
              )
            : undefined,
        }
      : undefined;

    const scopePlan: ScopePlan =
      renderer.scopePolicy === 'form'
        ? { kind: 'form' }
        : nodeImports
          ? { kind: 'child' }
          : { kind: 'inherit' };

    const classAliasesPlan =
      schema.classAliases && Object.keys(schema.classAliases as Record<string, unknown>).length > 0
        ? {
            aliases: schema.classAliases as Record<string, string>,
          }
        : undefined;

    const preparedNodeImports =
      options.schemaUrl && nodeImports?.length
        ? nodeImports
            .map((spec) =>
              options.preparedImports?.get(normalizeImportSpecKey(options.schemaUrl!, spec)),
            )
            .filter((entry): entry is PreparedImportSpec => Boolean(entry))
        : [];

    const importsPlan = nodeImports?.length
      ? {
          imports: nodeImports,
          resolvedImports:
            preparedNodeImports.length > 0
              ? preparedNodeImports.map((entry) => entry.resolvedSpec)
              : nodeImports,
          preparedImports: preparedNodeImports,
          staticMeta:
            preparedNodeImports.length > 0
              ? Object.fromEntries(
                  preparedNodeImports.map((entry) => [entry.spec.as, entry.staticMeta ?? {}]),
                )
              : undefined,
        }
      : undefined;

    const providerPlan = {
      actionScope: renderer.actionScopePolicy === 'new',
      componentRegistry: renderer.componentRegistryPolicy === 'new',
      classAliases: Boolean(classAliasesPlan),
    };

    const providerWrap = buildWrapProvidersClosure(providerPlan);
    const explicitOwnerResolution = renderer.validation?.ownerResolution;
    const validationOwnerPlan =
      explicitOwnerResolution || renderer.scopePolicy === 'form'
        ? {
            boundary: (explicitOwnerResolution ?? 'create-owner') as
              | 'inherit-owner'
              | 'create-owner'
              | 'no-owner',
            childContractMode:
              renderer.validation?.childContractMode ??
              renderer.validationDefaults?.defaultChildContractMode ??
              'summary-gate',
          }
        : undefined;

    const namedActionPlans: Record<string, CompiledActionProgram> | undefined = rawXuiActions
      ? Object.fromEntries(
          Object.entries(rawXuiActions).map(([name, actionSchema]) => {
            if (typeof actionSchema !== 'object' || actionSchema === null) {
              diagnostics.emit({
                code: 'invalid-namespace-property' as import('@nop-chaos/flux-core').SchemaDiagnosticCode,
                path: `${path}.xui:actions.${name}`,
                message: `xui:actions entry "${name}" must be an ActionSchema object.`,
                severity: 'error',
              });
              return [name, compileActions({ action: 'noop' }, expressionCompiler, compileOptions)];
            }
            return [
              name,
              compileActions(actionSchema, expressionCompiler, {
                ...compileOptions,
                ...actionOriginOptions,
                basePath: `${path}.xui:actions.${name}`,
                authorPointer: `${joinNodePointer('xui:actions')}/${name.replace(/~/g, '~0').replace(/\//g, '~1')}`,
              }),
            ];
          }),
        )
      : undefined;

    const baseNode = {
      kind: 'render' as const,
      templateNodeId: 0,
      id: createNodeId(path, schema),
      type: schema.type,
      schema,
      templatePath: path,
      schemaUrl: (options as CompileNodeOptions & { schemaUrl?: string }).schemaUrl,
      ...(options.schemaRevision !== undefined ? { schemaRevision: options.schemaRevision } : {}),
      rendererType: renderer.type,
      component: toCompiledRendererContract(renderer),
      propsProgram,
      metaProgram,
      structuralWhen,
      structuralFields: Object.keys(structuralFields).length > 0 ? structuralFields : undefined,
      eventPlans,
      ...(reactionPlans ? { reactionPlans } : {}),
      lifecycleActions,
      regions,
      providerPlan,
      providerWrap,
      classAliasesPlan,
      importsPlan,
      scopePlan,
      validationOwnerPlan,
      validationPlan:
        renderer.scopePolicy === 'form' ||
        renderer.validationDefaults?.collectDescendantValidation === true
          ? collectValidationModel(
              Object.values(regions)
                .map((region) => region.node)
                .filter(
                  (candidate): candidate is TemplateNode | TemplateNode[] => candidate != null,
                ),
              {
                defaultTriggers: normalizeValidationTriggers(schema.validateOn, ['blur']),
                defaultShowErrorOn: normalizeValidationVisibilityTriggers(schema.showErrorOn, [
                  'touched',
                  'submit',
                ]),
                defaultHiddenFieldPolicy: normalizeHiddenFieldPolicy(
                  (schema as { hiddenFieldPolicy?: unknown }).hiddenFieldPolicy,
                ),
              },
            )
          : undefined,
      sourcePropKeys: Array.from(sourcePropKeys).sort(),
      sourceStatePropKeys,
      ...(namedActionPlans && Object.keys(namedActionPlans).length > 0 ? { namedActionPlans } : {}),
    };

    const staticAnalysis = computeStaticAnalysis(baseNode as TemplateNode, schema);

    let compiledSources: TemplateNode['compiledSources'];
    let compiledReactions: TemplateNode['compiledReactions'];
    for (const artifact of renderer.compilation?.artifacts ?? []) {
      if (artifact === 'data-source') {
        compiledSources = [
          compileDataSource(baseNode.id, schema as DataSourceSchema, expressionCompiler, {
            ...compileOptions,
            basePath: path,
          }),
        ];
        continue;
      }

      if (artifact === 'reaction') {
        compiledReactions = [
          compileReaction(baseNode.id, schema as ReactionSchema, expressionCompiler, {
            ...compileOptions,
            basePath: path,
          }),
        ];
      }
    }

    // RM-7 (plan 609): TemplateNode members are readonly — constructor-phase
    // artifacts are folded into the single literal instead of assigned after.
    const node: TemplateNode = {
      ...baseNode,
      staticAnalysis,
      ...(compiledSources ? { compiledSources } : {}),
      ...(compiledReactions ? { compiledReactions } : {}),
    };
    return node;
  };
}
