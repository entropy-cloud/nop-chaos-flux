import { toCompiledRendererContract, resolveRendererPropContracts } from '@nop-chaos/flux-core';
import type {
  ActionSchema,
  BaseSchema,
  CompiledActionProgram,
  CompiledReactionPlan,
  CompiledRuntimeValue,
  CompileNodeOptions,
  CompileSchemaOptions,
  DataSourceSchema,
  ExpressionCompiler,
  FieldCompileContext,
  PreparedImportSpec,
  ReactionSchema,
  ReactiveActionSchema,
  SchemaInput,
  ScopePlan,
  TemplateNode,
  TemplateRegion,
} from '@nop-chaos/flux-core';
import {
  createNodeId,
  createTemplateRegion,
  isSchemaInput,
  resolveExplicitFieldRules,
  slotRuleRequiresBooleanLiteral,
} from '@nop-chaos/flux-core';
import { classifyField, buildMetaProgram } from './fields.js';
import { collectValidationModel } from './validation-collection.js';
import { inspectSchemaNodeFields, isNamespacedSchemaKey } from './shape-validation.js';
import { extractLifecycleActions } from './target-enrichment.js';
import type { SchemaCompilerDiagnosticsContext } from './diagnostics.js';
import {
  normalizeImportSpecKey,
  pushImportSymbols,
  pushPreparedImportSymbols,
  pushInjectedLocalSymbols,
  pushRegionParamSymbols,
  pushNamedActionSymbols,
} from './symbol-helpers.js';
import { buildWrapProvidersClosure, computeStaticAnalysis } from './static-analysis.js';
import { SchemaCompileFailureError } from './compile-failure.js';
import { compileRuntimeValueTree } from './runtime-value-compilation.js';
import {
  isImportSpecCandidate,
  isSourceCarrier,
  normalizeBooleanLikeCandidate,
  createCompileFailureNode,
  findSchemaDefinitionShape,
  classifySchemaDefinitionValue,
} from './node-compiler-helpers.js';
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

// [R2.4] Utility functions (isImportSpecCandidate, isSourceCarrier,
// normalizeBooleanLikeCandidate, createCompileFailureNode) and types
// (CompileSingleNodeFn, CompileSchemaToTemplateNodesFn) extracted to
// node-compiler-helpers.ts.
// The main compileSingleNode closure remains here because it shares substantial
// mutable state (symbolTable, regions, compiledPropEntries, sourcePropKeys,
// rawEventPlans) across sections. Splitting would reduce clarity without
// improving maintainability.

const SLOT_RENAME_PROP_NAMES = ['itemName', 'indexName', 'keyName'] as const;

/**
 * Loop/recurse-style nodes expose dynamic `$slot` members to their body
 * regions: literal `itemName`/`indexName`/`keyName` props rename the default
 * `item`/`index`/`key` params, and a literal `itemData` object publishes its
 * keys into the loop scratch scope. Compile-time symbol analysis needs those
 * statically-knowable members so `$slot.<name>` expressions resolve (plan 595).
 */
function collectRenamedSlotParams(schema: BaseSchema): string[] {
  const members: string[] = [];
  for (const prop of SLOT_RENAME_PROP_NAMES) {
    const value = (schema as Record<string, unknown>)[prop];
    if (typeof value === 'string' && value.length > 0) {
      members.push(value);
    }
  }
  const itemData = (schema as Record<string, unknown>).itemData;
  if (itemData && typeof itemData === 'object' && !Array.isArray(itemData)) {
    for (const key of Object.keys(itemData as Record<string, unknown>)) {
      if (key.length > 0) {
        members.push(key);
      }
    }
  }
  return members;
}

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
    const contracts = resolveRendererPropContracts(renderer);
    const path = options.path;
    const fieldInspection = inspectSchemaNodeFields(schema, renderer, path, diagnostics, false);
    const metaProgram = buildMetaProgram(schema, renderer, expressionCompiler);
    const structuralWhen = metaProgram.when;
    const compiledPropEntries: Record<string, CompiledRuntimeValue<unknown>> = {};
    const sourcePropKeys = new Set<string>();
    const sourceStatePropKeys: Record<string, string> = {};
    const regions: Record<string, TemplateRegion> = {};
    const rawLifecycleActions = extractLifecycleActions(schema);
    const rawEventPlans: Record<string, ActionSchema | ActionSchema[]> = {};
    const rawReactionPlans: Record<string, ReactiveActionSchema> = {};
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

    const lazyEvalRules = resolveExplicitFieldRules(renderer).filter((f) => f.lazyEval && f.key);
    const lazyEvalKeys = new Set(lazyEvalRules.map((f) => f.key as string));

    const structuralFields: Record<
      string,
      import('@nop-chaos/flux-core').CompiledRuntimeValue<unknown>
    > = {};
    for (const rule of lazyEvalRules) {
      const rawValue = (schema as Record<string, unknown>)[rule.key as string];
      if (rawValue === undefined) continue;

      const params = rule.params;
      const lazySymbolTable = params?.length
        ? symbolTable.push({
            id: `${path}.${rule.key}:lazy-eval`,
            kind: 'region',
            symbols: Object.fromEntries(
              params.map((p) => [p, { name: p, kind: 'ambient' as const }]),
            ),
          })
        : symbolTable;

      structuralFields[rule.key as string] = expressionCompiler.compileValue(rawValue, {
        symbolTable: lazySymbolTable,
        sourcePath: `${path}.${rule.key}`,
        reportDiagnostic: (issue) => diagnostics.emit(issue),
      });
    }

    for (const key of Object.keys(schema)) {
      if (fieldInspection.skippedPropKeys.has(key) || isNamespacedSchemaKey(key)) {
        // M2 Phase 3: the skip channel must not be fully silent — undiagnosed
        // skips surface as warning-level diagnostics (compile behavior is not
        // flipped; shape-validation and unknown-property errors keep their own
        // error-severity diagnostics, so live channels see no duplicates).
        if (!isNamespacedSchemaKey(key) && !fieldInspection.diagnosedSkipKeys.has(key)) {
          diagnostics.emit({
            code: 'invalid-property-value' as import('@nop-chaos/flux-core').SchemaDiagnosticCode,
            path: `${path}.${key}`,
            message: `Property "${key}" was skipped during compilation (failed declared shape validation) for renderer type "${renderer.type}".`,
            severity: 'warning',
          });
        }
        continue;
      }

      const rule = classifyField(renderer, key);
      const value = schema[key];

      if (rule.kind === 'raw' || rule.kind === 'meta') {
        continue;
      }

      if (rule.kind === 'event') {
        rawEventPlans[key] = value as ActionSchema | ActionSchema[];
        continue;
      }

      if (rule.kind === 'reaction') {
        rawReactionPlans[key] = value as ReactiveActionSchema;
        continue;
      }

      if (lazyEvalKeys.has(key)) {
        continue;
      }

      // Merged region gate (M1a: `value-or-region` folded into `region`):
      // extraction happens only for schema-input values, with the
      // source-carrier escape (`allowSource`) preserved at compile time. A
      // region rule with a non-schema value falls through to the prop path —
      // the former value-or-region prop fallback.
      const treatAsRegion =
        rule.kind === 'region' &&
        isSchemaInput(value) &&
        !(rule.allowSource && isSourceCarrier(value));

      if (treatAsRegion) {
        const regionMeta = { params: rule.params, isolate: rule.isolate };
        // Loop/recurse rename channel: literal `itemName`/`indexName`/`keyName`
        // props rename the default `item`/`index`/`key` slot params at runtime,
        // so compile-time symbol analysis must accept the renamed members too
        // (plan 595: otherwise every renamed loop body fails fail-fast with a
        // false `unknown-slot-param`).
        const regionSlotParams = [...(rule.params ?? []), ...collectRenamedSlotParams(schema)];
        const compileAtNextDepth = (s: SchemaInput, o?: CompileSchemaOptions) =>
          compileSchemaToTemplateNodes(s, o ?? {}, depth + 1);
        regions[rule.regionKey ?? key] = createTemplateRegion(
          rule.regionKey ?? key,
          value,
          `${path}.${rule.regionKey ?? key}`,
          (inputValue, regionOptions) =>
            compileAtNextDepth(inputValue, {
              ...regionOptions,
              schemaUrl: regionOptions?.schemaUrl ?? options.schemaUrl,
              preparedImports: options.preparedImports,
              diagnostics: diagnostics.enabled
                ? {
                    enabled: true,
                    continueOnError: diagnostics.continueOnError,
                    maxIssues: diagnostics.maxIssues,
                    reporter: (issue) => diagnostics.emit(issue),
                  }
                : regionOptions?.diagnostics,
              symbolTable: pushRegionParamSymbols(
                symbolTable,
                regionSlotParams,
                `${path}.${rule.regionKey ?? key}:slot`,
              ),
            }),
          regionMeta,
        );
        continue;
      }

      if (rule.compile) {
        const fieldContext: FieldCompileContext = {
          expressionCompiler,
          symbolTable,
          sourcePath: `${path}.${key}`,
          compileValue: <T = unknown>(
            input: T,
            sourcePathOverride?: string,
            compileValueOptions?: Omit<
              import('@nop-chaos/flux-core').ExpressionCompileOptions,
              'sourcePath'
            >,
          ) =>
            expressionCompiler.compileValue(input, {
              ...compileValueOptions,
              symbolTable: compileValueOptions?.symbolTable ?? symbolTable,
              sourcePath: sourcePathOverride ?? `${path}.${key}`,
              reportDiagnostic:
                compileValueOptions?.reportDiagnostic ?? ((issue) => diagnostics.emit(issue)),
            }),
          compileActions: (
            input: ActionSchema | ActionSchema[],
            sourcePathOverride?: string,
            compileActionOptions?: Omit<
              import('@nop-chaos/flux-core').ExpressionCompileOptions,
              'sourcePath'
            >,
          ) =>
            compileActions(input, expressionCompiler, {
              ...compileActionOptions,
              symbolTable: compileActionOptions?.symbolTable ?? symbolTable,
              sourcePath: sourcePathOverride ?? `${path}.${key}`,
              basePath: sourcePathOverride ?? `${path}.${key}`,
              reportDiagnostic:
                compileActionOptions?.reportDiagnostic ?? ((issue) => diagnostics.emit(issue)),
            }),
          compileSchema: (input: SchemaInput, compileOptions?: CompileSchemaOptions) =>
            compileSchemaToTemplateNodes(
              input,
              {
                ...compileOptions,
                schemaUrl: compileOptions?.schemaUrl ?? options.schemaUrl,
                preparedImports: compileOptions?.preparedImports ?? options.preparedImports,
                symbolTable: compileOptions?.symbolTable ?? symbolTable,
              },
              depth + 1,
            ),
        };

        try {
          compiledPropEntries[key] = compileRuntimeValueTree(rule.compile(value, fieldContext));
        } catch (error) {
          const message =
            error instanceof Error
              ? `Custom field compilation failed: ${error.message}`
              : 'Custom field compilation failed.';
          const fieldPath = `${path}.${key}`;
          diagnostics.emit({
            code: 'invalid-schema' as import('@nop-chaos/flux-core').SchemaDiagnosticCode,
            path: fieldPath,
            message,
            severity: 'error',
          });

          if (!diagnostics.continueOnError) {
            throw new SchemaCompileFailureError(fieldPath, [
              {
                code: 'invalid-schema' as import('@nop-chaos/flux-core').SchemaDiagnosticCode,
                path: fieldPath,
                message,
                severity: 'error',
                source: 'core',
              },
            ]);
          }

          return createCompileFailureNode({
            schema,
            path,
            message,
            schemaUrl: (options as CompileNodeOptions & { schemaUrl?: string }).schemaUrl,
          });
        }
        continue;
      }

      // Schema-definition classification pipeline (propContracts.shape):
      // the single nested-handling entry point. The classified value keeps
      // event/action/literal fields as preserve-literal envelopes and
      // region/schema fields as extracted regions, so the props program never
      // expression-evaluates nested action/schema templates.
      const schemaDefinitionMatch = findSchemaDefinitionShape(contracts[key]);
      const classifiedValue = schemaDefinitionMatch
        ? classifySchemaDefinitionValue({
            value,
            match: schemaDefinitionMatch,
            path: `${path}.${key}`,
            key,
            regions,
            registry,
            emitDiagnostic: (issue) =>
              diagnostics.emit({
                ...issue,
                source: 'core',
                sourceLocation: options.schemaUrl ? { file: options.schemaUrl } : undefined,
              }),
            compileSchema: (
              s: SchemaInput,
              o?: CompileSchemaOptions,
              regionMeta?: { params?: readonly string[]; isolate?: boolean },
            ) =>
              compileSchemaToTemplateNodes(
                s,
                {
                  ...o,
                  schemaUrl: o?.schemaUrl ?? options.schemaUrl,
                  preparedImports: o?.preparedImports ?? options.preparedImports,
                  diagnostics: diagnostics.enabled
                    ? {
                        enabled: true,
                        continueOnError: diagnostics.continueOnError,
                        maxIssues: diagnostics.maxIssues,
                        reporter: (issue) => diagnostics.emit(issue),
                      }
                    : o?.diagnostics,
                  symbolTable: regionMeta?.params?.length
                    ? pushRegionParamSymbols(
                        o?.symbolTable ?? symbolTable,
                        [...regionMeta.params, ...collectRenamedSlotParams(schema)],
                        `${path}.${key}:slot`,
                      )
                    : (o?.symbolTable ?? symbolTable),
                },
                depth + 1,
              ),
          })
        : value;

      compiledPropEntries[key] = expressionCompiler.compileValue(classifiedValue, {
        symbolTable,
        sourcePath: `${path}.${key}`,
        transform: slotRuleRequiresBooleanLiteral(rule) ? normalizeBooleanLikeCandidate : undefined,
        reportDiagnostic: (issue) => diagnostics.emit(issue),
      });

      if (rule.allowSource) {
        sourcePropKeys.add(key);

        if (rule.sourceStateKey) {
          sourceStatePropKeys[key] = rule.sourceStateKey;
        }
      }
    }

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

    const eventPlans: Record<string, CompiledActionProgram> = {};
    for (const [key, rawActions] of Object.entries(rawEventPlans)) {
      eventPlans[key] = compileActions(rawActions, expressionCompiler, {
        ...compileOptions,
        basePath: `${path}.${key}`,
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
                basePath: `${path}.xui:actions.${name}`,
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
