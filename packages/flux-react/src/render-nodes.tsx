import React, {
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  BaseSchema,
  CompiledNode,
  CompileSchemaOptions,
  CompiledSchema,
  NodeInstance,
  RenderFragmentOptions,
  RenderNodeInput,
  RendererComponentProps,
  RendererResolvedProps,
  RendererRuntime,
  ScopeRef,
  SchemaInput,
  TemplateNode,
} from '@nop-chaos/flux-core';
import {
  extractCompiledRoots,
  isCompiledNode,
  isSchema,
  isSchemaArray,
  isTemplateNode,
  shouldFailOnSchemaDiagnostics,
} from '@nop-chaos/flux-core';
import {
  useCurrentActionScope,
  useCurrentComponentRegistry,
  useRenderInstancePath,
} from './context-hooks.js';
import { useRenderScopeContext, useRendererRuntimeContext } from './runtime-context-hooks.js';
import { sanitizeSnapshot } from '@nop-chaos/flux-runtime';
import { NodeMetaContext, RenderInstancePathContext } from './contexts.js';
import { createFragmentScopeChange } from './fragment-scope.js';
import { createDefaultSchemaDiagnosticReporter } from './schema-diagnostics-reporter.js';
import { NodeRenderer } from './node-renderer.js';
import { CompileErrorPlaceholder } from './compile-error-placeholder.js';

/**
 * Bridge resolved props to schema type for complex nested properties.
 *
 * This utility provides a type-safe way to access complex schema properties
 * (like `items`, `columns`, `fields`) from `props.props`. The runtime props
 * are `Record<string, unknown>` because they are dynamically resolved;
 * this function makes the type bridge explicit and centralized.
 *
 * @example
 * ```tsx
 * function TabsRenderer(props: RendererComponentProps<TabsSchema>) {
 *   const schemaProps = useSchemaProps(props);
 *   const items = schemaProps.items; // TypeScript knows this is TabsItemSchema[]
 * }
 * ```
 */
export function useSchemaProps<S extends BaseSchema>(
  props: RendererComponentProps<S>,
): Readonly<RendererResolvedProps<S>> {
  return props.props;
}

function getOwnerTemplatePath(input: {
  ownerNodeInstance?: import('@nop-chaos/flux-core').NodeInstance;
}): string | undefined {
  return input.ownerNodeInstance?.templateNode.templatePath;
}

function isCompiledSchema(input: unknown): input is CompiledSchema {
  if (!input || typeof input !== 'object') {
    return false;
  }

  return 'node' in input && 'arity' in input;
}

function extractTemplateNodes(schema: CompiledSchema): TemplateNode | readonly TemplateNode[] {
  // error/empty kinds carry no renderable roots; their fallback wiring lands
  // with the Phase 3 error-domain split.
  return extractCompiledRoots(schema);
}

function disposeFragmentScopeEntry(
  runtime: RendererRuntime,
  entry: FragmentScopeCacheEntry | undefined,
): void {
  if (!entry) {
    return;
  }

  runtime.disposeScope(entry.scope.id);
}

type FragmentScopeCacheEntry = {
  scope: ScopeRef;
  parent: ScopeRef;
  runtime: RendererRuntime;
  isolate: boolean | undefined;
  pathSuffix: string | undefined;
  scopeKey: string | undefined;
};

const fragmentScopeCacheByRuntime = new WeakMap<
  RendererRuntime,
  Map<string, FragmentScopeCacheEntry>
>();

function getFragmentScopeCache(runtime: RendererRuntime): Map<string, FragmentScopeCacheEntry> {
  let cache = fragmentScopeCacheByRuntime.get(runtime);

  if (!cache) {
    cache = new Map();
    fragmentScopeCacheByRuntime.set(runtime, cache);
  }

  return cache;
}

function matchesFragmentScopeEntry(
  entry: FragmentScopeCacheEntry | undefined,
  input: {
    parent: ScopeRef;
    runtime: RendererRuntime;
    isolate: boolean | undefined;
    pathSuffix: string | undefined;
    scopeKey: string | undefined;
  },
): entry is FragmentScopeCacheEntry {
  return Boolean(
    entry &&
    entry.parent === input.parent &&
    entry.runtime === input.runtime &&
    entry.isolate === input.isolate &&
    entry.pathSuffix === input.pathSuffix &&
    entry.scopeKey === input.scopeKey,
  );
}

// P14 (plan 2026-09-28-6): schema compiles are deterministic per (input
// identity, options fingerprint) — memoize them so callers whose useMemo deps
// churn (re-created compileOptions objects) reuse the compiled nodes instead
// of re-running the full compiler. Keyed on input identity via WeakMap; fresh
// expression-produced arrays simply miss (no worse than before).
// FM-2 plan 643 P1-1: the inner key is per-RUNTIME — compiled nodes carry the
// renderer-definition provider plans (scope/registry/action policies), so a
// cache shared across runtimes with divergent registries would apply the first
// runtime's plans to the second.
const normalizedInputCompileCache = new WeakMap<
  object,
  WeakMap<
    RendererRuntime,
    { key: string; result: TemplateNode | readonly TemplateNode[] | CompiledNode | null }
  >
>();

function getRuntimeCacheSlot(
  input: object,
): WeakMap<
  RendererRuntime,
  { key: string; result: TemplateNode | readonly TemplateNode[] | CompiledNode | null }
> {
  let slot = normalizedInputCompileCache.get(input);
  if (!slot) {
    slot = new WeakMap();
    normalizedInputCompileCache.set(input, slot);
  }
  return slot;
}

// FW-14 subtree-supply (plan 2026-12-28-fw14): per-runtime raw-schema →
// compiled-node index from the most recent normalizeNodeInput compile. Fed as
// `subtreeSupply` into the next compile so unchanged immutable-edit subtrees
// reuse their TemplateNodes instead of being re-walked.
const runtimeSubtreeSupplyIndex = new WeakMap<RendererRuntime, WeakMap<object, TemplateNode>>();

function normalizeInputCacheKey(
  runtime: RendererRuntime,
  compileOptions: CompileSchemaOptions | undefined,
): string {
  // FW-14: normalizeNodeInput compiles always run in subtree-supply mode (the
  // per-runtime supply index is maintained unconditionally), so the key marks
  // that mode statically — no key transition between the first compile and
  // later ones.
  return `${runtime.strictMode ? 'strict' : 'lenient'}:${JSON.stringify(
    compileOptions ?? null,
  )}:fw14-supply`;
}

function compileWithSubtreeSupply(
  runtime: RendererRuntime,
  input: SchemaInput,
  strictOptions: CompileSchemaOptions | undefined,
  supplyIndex: WeakMap<object, TemplateNode> | undefined,
): ReturnType<RendererRuntime['schemaCompiler']['compile']> {
  const collect = new WeakMap<object, TemplateNode>();
  const compiled = runtime.schemaCompiler.compile(
    input,
    supplyIndex
      ? { ...strictOptions, subtreeSupply: supplyIndex, subtreeSupplyCollect: collect }
      : { ...strictOptions, subtreeSupplyCollect: collect },
  );
  runtimeSubtreeSupplyIndex.set(runtime, collect);
  return compiled;
}

const fallbackSchemaDiagnosticReporter = createDefaultSchemaDiagnosticReporter();

export function normalizeNodeInput(
  runtime: RendererRuntime,
  input: RenderNodeInput,
  compileOptions?: CompileSchemaOptions,
): TemplateNode | readonly TemplateNode[] | CompiledNode | null {
  if (!input) {
    return null;
  }

  // Plan 595: when the strict-validation switch is on, the render path runs the
  // compiler's diagnostics pass for real — every diagnostic goes out through
  // `env.reportSchemaDiagnostics` (fallback routes by severity: error ->
  // console.error, warning/info -> console.warn — P1-MA4.5-002). Lowering stays
  // tolerant (`continueOnError: true` — honest degradation for unknown types is
  // a feature, e.g. the condition-builder's broken-editor drop); fail-fast is a
  // post-compile check on the collected error diagnostics instead, so it never
  // changes lowering semantics.
  const failOnDiagnostics = runtime.strictMode && shouldFailOnSchemaDiagnostics();
  const collectedErrors: import('@nop-chaos/flux-core').SchemaDiagnostic[] = [];
  const strictOptions: CompileSchemaOptions | undefined = runtime.strictMode
    ? {
        ...compileOptions,
        validation: { strictMode: true, ...compileOptions?.validation },
        diagnostics: {
          enabled: true,
          continueOnError: true,
          collector: failOnDiagnostics
            ? { add: (issue) => collectedErrors.push(issue) }
            : undefined,
          reporter: runtime.env.reportSchemaDiagnostics ?? fallbackSchemaDiagnosticReporter,
          ...compileOptions?.diagnostics,
        },
      }
    : compileOptions;

  function finishCompile(
    compiled: CompiledSchema,
  ): TemplateNode | readonly TemplateNode[] | CompiledNode {
    const errors = collectedErrors.filter((issue) => issue.severity === 'error');
    if (failOnDiagnostics && errors.length > 0) {
      const first = errors[0];
      const location = first.sourceLocation?.file ? `${first.sourceLocation.file} ` : '';
      throw new Error(
        `Schema compile diagnostics failed: ${location}${first.path} ${first.code} ${first.message}`.trim(),
        { cause: errors },
      );
    }
    // M2 Phase 3: a root-level `error` node passes through so the render tail
    // can apply the consumer contract (strict fail-fast / monitor + placeholder).
    if (compiled.node !== null && compiled.node.kind === 'error') {
      return compiled.node;
    }
    return extractTemplateNodes(compiled);
  }

  if (Array.isArray(input)) {
    if (input.length === 0) {
      return [];
    }

    if (input.every((item) => isTemplateNode(item))) {
      return input as TemplateNode[];
    }

    if (isSchemaArray(input)) {
      const supplyIndex = runtimeSubtreeSupplyIndex.get(runtime);
      const cacheKey = normalizeInputCacheKey(runtime, compileOptions);
      const slot = getRuntimeCacheSlot(input);
      const cached = slot.get(runtime);
      if (cached && cached.key === cacheKey) {
        return cached.result;
      }
      const result = finishCompile(compileWithSubtreeSupply(runtime, input, strictOptions, supplyIndex));
      slot.set(runtime, { key: cacheKey, result });
      return result;
    }

    if (runtime.strictMode) {
      console.warn('[flux] normalizeNodeInput: unrecognized input', input);
    }

    return null;
  }

  if (isTemplateNode(input)) {
    return input;
  }

  if (isCompiledSchema(input)) {
    // M2 Phase 3: root-level error nodes flow to the render tail for the
    // consumer contract instead of being silently extracted away.
    if (input.node !== null && input.node.kind === 'error') {
      return input.node;
    }
    return extractTemplateNodes(input);
  }

  if (isSchema(input)) {
    const supplyIndex = runtimeSubtreeSupplyIndex.get(runtime);
    const cacheKey = normalizeInputCacheKey(runtime, compileOptions);
    const slot = getRuntimeCacheSlot(input);
    const cached = slot.get(runtime);
    if (cached && cached.key === cacheKey) {
      return cached.result;
    }
    const result = finishCompile(compileWithSubtreeSupply(runtime, input, strictOptions, supplyIndex));
    slot.set(runtime, { key: cacheKey, result });
    return result;
  }

  if (runtime.strictMode) {
    console.warn('[flux] normalizeNodeInput: unrecognized input', input);
  }

  return null;
}

export function resolveRendererSlotContent(
  props: Pick<RendererComponentProps, 'props' | 'meta' | 'regions'>,
  slotKey: string,
  options?: {
    metaKey?: string;
    fallback?: React.ReactNode;
  },
): React.ReactNode {
  const regionContent = props.regions[slotKey]?.render();

  if (regionContent !== undefined && regionContent !== null) {
    return regionContent as React.ReactNode;
  }

  const propValue = (props.props as Record<string, unknown>)[slotKey] as
    | React.ReactNode
    | undefined;

  if (propValue !== undefined && propValue !== null) {
    return propValue;
  }

  if (options?.metaKey) {
    const metaValue = (props.meta as unknown as Record<string, unknown>)[options.metaKey] as
      | React.ReactNode
      | undefined;

    if (metaValue !== undefined && metaValue !== null) {
      return metaValue;
    }
  }

  return options?.fallback;
}

export function hasRendererSlotContent(content: React.ReactNode): boolean {
  if (content === null || content === undefined || content === false) {
    return false;
  }

  if (Array.isArray(content)) {
    return content.some((item): boolean => hasRendererSlotContent(item));
  }

  return true;
}

export function RenderNodes(props: { input: RenderNodeInput; options?: RenderFragmentOptions }) {
  'use no memo';
  const runtime = useRendererRuntimeContext();
  const currentScope = useRenderScopeContext();
  const currentActionScope = useCurrentActionScope();
  const currentComponentRegistry = useCurrentComponentRegistry();
  const currentNodeMeta = useContext(NodeMetaContext);
  const currentInstancePath = useRenderInstancePath();
  const fragmentScopeCacheKey = useId();
  const options = props.options;
  const explicitScope = options?.scope;
  const fragmentBindings = options?.bindings;
  const isolate = options?.isolate;
  const pathSuffix = options?.pathSuffix;
  const scopeKey = options?.scopeKey;
  const ownerNodeInstance = options?.ownerNodeInstance ?? currentNodeMeta?.node ?? undefined;
  const compileOptions = useMemo<CompileSchemaOptions | undefined>(() => {
    const ownerTemplatePath = getOwnerTemplatePath({ ownerNodeInstance });
    const extra = options?.compileOptions;

    if (!ownerTemplatePath) {
      return extra;
    }

    const basePath = `${ownerTemplatePath}.${pathSuffix ?? 'fragment'}`;

    return {
      ...extra,
      basePath: extra?.basePath ?? basePath,
      parentPath: extra?.parentPath ?? ownerTemplatePath,
    };
  }, [ownerNodeInstance, pathSuffix, options?.compileOptions]);
  const compiled = useMemo(
    () => normalizeNodeInput(runtime, props.input, compileOptions),
    [runtime, props.input, compileOptions],
  );
  const fragmentScopeParent = explicitScope ?? currentScope;
  const shouldUseFragmentScope = !!fragmentBindings;
  const fragmentScopeCache = useMemo(() => getFragmentScopeCache(runtime), [runtime]);
  const fragmentScopeIdentity = useMemo(
    () => ({
      parent: fragmentScopeParent,
      runtime,
      isolate,
      pathSuffix,
      scopeKey,
    }),
    [fragmentScopeParent, runtime, isolate, pathSuffix, scopeKey],
  );
  const [fragmentScopeVersion, setFragmentScopeVersion] = useState(0);
  const [committedFragmentScopeVersion, setCommittedFragmentScopeVersion] = useState(0);
  const pendingFragmentScopeVersionRef = useRef<number | undefined>(undefined);
  const fragmentScopeVersionRef = useRef(0);
  const committedFragmentScopeVersionRef = useRef(0);
  const activeFragmentScopeOwnerRef = useRef<
    { runtime: RendererRuntime; cacheKey: string } | undefined
  >(undefined);
  const cachedFragmentScope = fragmentScopeCache.get(fragmentScopeCacheKey);
  const fragmentScopeEntry = matchesFragmentScopeEntry(cachedFragmentScope, fragmentScopeIdentity)
    ? cachedFragmentScope
    : undefined;
  const fragmentScope = shouldUseFragmentScope ? fragmentScopeEntry?.scope : undefined;
  const activeFragmentScopeVersion =
    shouldUseFragmentScope && fragmentScope ? fragmentScopeVersion : 0;
  const effectiveCommittedVersion = shouldUseFragmentScope ? committedFragmentScopeVersion : 0;
  const hasCommittedFragmentScope =
    !shouldUseFragmentScope ||
    (fragmentScope !== undefined && effectiveCommittedVersion === activeFragmentScopeVersion);

  useEffect(() => {
    fragmentScopeVersionRef.current = fragmentScopeVersion;
  }, [fragmentScopeVersion]);

  useEffect(() => {
    committedFragmentScopeVersionRef.current = committedFragmentScopeVersion;
  }, [committedFragmentScopeVersion]);

  useLayoutEffect(() => {
    if (!shouldUseFragmentScope || !fragmentBindings) {
      pendingFragmentScopeVersionRef.current = undefined;
      return;
    }

    let nextEntry = fragmentScopeCache.get(fragmentScopeCacheKey);
    if (!matchesFragmentScopeEntry(nextEntry, fragmentScopeIdentity)) {
      disposeFragmentScopeEntry(runtime, nextEntry);
      nextEntry = {
        scope: runtime.createChildScope(fragmentScopeParent, fragmentBindings, {
          isolate,
          pathSuffix,
          scopeKey,
          source: 'fragment',
        }),
        parent: fragmentScopeParent,
        runtime,
        isolate,
        pathSuffix,
        scopeKey,
      };
      fragmentScopeCache.set(fragmentScopeCacheKey, nextEntry);
    }

    const currentOwnSnapshot = nextEntry.scope.readOwn();
    if (currentOwnSnapshot !== fragmentBindings) {
      // P1-MA31b-008: the reconciliation used to REPLACE the fragment scope's
      // own snapshot with the raw bindings. Anything else living in the same
      // fragment scope — e.g. a data source whose targetPath lands here
      // (crm-customer-360 calendar tab) — was wiped on every host re-render
      // (tab switch), deterministically emptying the view with no refetch.
      // Re-assert only the binding roots: merge over the current snapshot so
      // runtime-owned keys survive; dropped/changed binding roots still report
      // through the change set.
      const sanitizedBindings = sanitizeSnapshot(fragmentBindings);
      const nextSnapshot = { ...currentOwnSnapshot, ...sanitizedBindings };
      const change = createFragmentScopeChange(currentOwnSnapshot, nextSnapshot);
      if (change) {
        // P1-MA2.1-002: this direct setSnapshot bypasses the scope-store write
        // sanitizer — host-authored bindings could carry `__proto__`/`constructor`
        // keys into the snapshot and poison the composed visible view.
        nextEntry.scope.store?.setSnapshot(sanitizeSnapshot(nextSnapshot), change);
      }
    }
  }, [
    fragmentScopeParent,
    fragmentBindings,
    fragmentScopeCache,
    fragmentScopeCacheKey,
    fragmentScopeIdentity,
    isolate,
    pathSuffix,
    runtime,
    scopeKey,
    shouldUseFragmentScope,
  ]);

  useLayoutEffect(() => {
    if (!shouldUseFragmentScope || !fragmentBindings) {
      pendingFragmentScopeVersionRef.current = undefined;
      return;
    }

    if (!fragmentScope) {
      const nextVersion = fragmentScopeVersionRef.current + 1;
      if (pendingFragmentScopeVersionRef.current !== nextVersion) {
        pendingFragmentScopeVersionRef.current = nextVersion;
        fragmentScopeVersionRef.current = nextVersion;
        committedFragmentScopeVersionRef.current = 0;
        setFragmentScopeVersion(nextVersion);
        setCommittedFragmentScopeVersion(0);
      }
      return;
    }

    const cachedEntry = fragmentScopeCache.get(fragmentScopeCacheKey);
    if (!matchesFragmentScopeEntry(cachedEntry, fragmentScopeIdentity)) {
      const nextVersion = fragmentScopeVersionRef.current + 1;
      pendingFragmentScopeVersionRef.current = nextVersion;
      fragmentScopeVersionRef.current = nextVersion;
      committedFragmentScopeVersionRef.current = 0;
      setFragmentScopeVersion(nextVersion);
      setCommittedFragmentScopeVersion(0);
      return;
    }

    const pendingVersion = pendingFragmentScopeVersionRef.current;
    if (
      pendingVersion !== undefined &&
      committedFragmentScopeVersionRef.current !== pendingVersion
    ) {
      committedFragmentScopeVersionRef.current = pendingVersion;
      setCommittedFragmentScopeVersion(pendingVersion);
    }
  }, [
    fragmentBindings,
    fragmentScopeCache,
    fragmentScopeCacheKey,
    fragmentScopeIdentity,
    fragmentScope,
    shouldUseFragmentScope,
  ]);

  useEffect(() => {
    activeFragmentScopeOwnerRef.current = { runtime, cacheKey: fragmentScopeCacheKey };

    return () => {
      const disposedRuntime = runtime;
      const disposedCacheKey = fragmentScopeCacheKey;
      const cache = getFragmentScopeCache(disposedRuntime);
      const cachedEntry = cache.get(disposedCacheKey);

      activeFragmentScopeOwnerRef.current = undefined;

      queueMicrotask(() => {
        const activeOwner = activeFragmentScopeOwnerRef.current;
        if (activeOwner?.runtime === disposedRuntime && activeOwner.cacheKey === disposedCacheKey) {
          return;
        }

        pendingFragmentScopeVersionRef.current = undefined;
        if (cache.get(disposedCacheKey) !== cachedEntry) {
          return;
        }

        cache.delete(disposedCacheKey);
        disposeFragmentScopeEntry(disposedRuntime, cachedEntry);
      });
    };
  }, [fragmentScopeCacheKey, runtime]);

  const actionScope = options?.actionScope ?? currentActionScope;
  const componentRegistry = options?.componentRegistry ?? currentComponentRegistry;
  const scope = fragmentScope ?? explicitScope ?? currentScope;
  const ownerInstancePath = ownerNodeInstance?.instancePath;
  const explicitInstancePath = options?.instancePath;
  const instancePath = useMemo(
    () => explicitInstancePath ?? ownerInstancePath ?? currentInstancePath,
    [explicitInstancePath, ownerInstancePath, currentInstancePath],
  );
  const renderFragment = React.useCallback(
    (renderInput: RenderNodeInput, renderOptions?: RenderFragmentOptions) => {
      const nextOwnerNodeInstance =
        renderOptions?.ownerNodeInstance ?? ownerNodeInstance ?? getInputNodeInstance(renderInput);

      return React.createElement(RenderNodes, {
        input: renderInput,
        options: {
          ...renderOptions,
          ownerNodeInstance: nextOwnerNodeInstance,
        },
      });
    },
    [ownerNodeInstance],
  );

  if (!compiled) {
    if (runtime.strictMode && props.input) {
      return <div style={{ opacity: 0.3 }}>{'unknown type'}</div>;
    }
    return null;
  }

  if (shouldUseFragmentScope && !hasCommittedFragmentScope) {
    return null;
  }

  if (Array.isArray(compiled)) {
    return (
      <RenderInstancePathContext value={instancePath}>
        <>
          {compiled.map((node) => (
            <NodeRenderer
              key={node.id}
              node={node}
              renderFragment={renderFragment}
              scope={scope}
              actionScope={actionScope}
              componentRegistry={componentRegistry}
            />
          ))}
        </>
      </RenderInstancePathContext>
    );
  }

  if (!isTemplateNode(compiled)) {
    // M2 Phase 3 consumer contract for a root-level `error` node
    // (roadmap r6 three branches): ② dev/strict fail-fast — the same
    // `runtime.strictMode && shouldFailOnSchemaDiagnostics()` gate as the
    // collected-diagnostics branch; ① monitor emit + ③ `data-flux-compile-error`
    // placeholder happen inside the placeholder component (effect-scoped emit,
    // diagnostic data-* attributes).
    if (isCompiledNode(compiled) && compiled.kind === 'error') {
      if (runtime.strictMode && shouldFailOnSchemaDiagnostics()) {
        const first = compiled.diagnostics[0];
        const location = first?.sourceLocation?.file ? `${first.sourceLocation.file} ` : '';
        throw new Error(
          `Schema compile failed: ${location}${compiled.path} ${first?.code ?? ''} ${first?.message ?? ''}`.trim(),
          { cause: compiled.diagnostics },
        );
      }
      return <CompileErrorPlaceholder errorNode={compiled} />;
    }
    return null;
  }

  return (
    <RenderInstancePathContext value={instancePath}>
      <NodeRenderer
        key={compiled.templateNodeId}
        node={compiled}
        renderFragment={renderFragment}
        scope={scope}
        actionScope={actionScope}
        componentRegistry={componentRegistry}
      />
    </RenderInstancePathContext>
  );
}

function getInputNodeInstance(input: RenderNodeInput): NodeInstance | undefined {
  return input && typeof input === 'object' && 'nodeInstance' in input
    ? ((input as { nodeInstance?: NodeInstance }).nodeInstance ?? undefined)
    : undefined;
}
