import type {
  ActionContext,
  ActionScope,
  ActionSchema,
  ComponentHandleRegistry,
  ExpressionCompiler,
  PageRuntime,
  RendererEnv,
  RendererRuntime,
  ScopeRef,
  StabilityTracker,
  StoreWriteObserver,
  SurfaceRuntime,
  PreparedImportSpec,
  ValidationScopeRuntime,
  FormRuntime,
  XuiImportSpec,
} from '@nop-chaos/flux-core';
import { createSchemaCompiler } from '@nop-chaos/flux-compiler';
import { createCompiledCidState } from '@nop-chaos/flux-core';
import { createFormulaCompiler, createRevisionScopedExpressionCompiler } from './eval-context-cache.js';
import { createActionDispatcher } from '@nop-chaos/flux-action-core';
import { compileActions } from '@nop-chaos/flux-compiler';
import { createActionRuntimeAdapter } from './action-adapter.js';
import { createActionScope } from './action-scope.js';
import { createApiCacheStore } from './async-data/api-cache.js';
import { createRequestInFlightRegistry } from './async-data/request-in-flight-registry.js';
import { createAsyncGovernanceStore } from './async-data/async-governance.js';
import { createComponentHandleRegistry } from './component-handle-registry.js';
import {
  createDataSourceController,
  createSourceExecutor,
  createSourceObserver,
} from './async-data/data-source-runtime.js';
import { createImportManager } from './imports.js';
import { createImportStack, loadSharedImportedModule } from './import-stack.js';
import { createFormStoreDiagnosticsBridge } from './form-store-diagnostics-bridge.js';
import { createHostProjectionScope } from './runtime-host-projection-scope.js';
import { createNodeRuntime } from './node-runtime.js';
import { createRuntimeNodeResolver } from './node-resolver.js';
import { createRuntimeReactionRegistry } from './async-data/reaction-runtime.js';
import { createRendererReactionHandle } from './renderer-reaction-handle.js';
import { createApiRequestExecutor } from './async-data/request-runtime.js';
import { createRuntimeEvalHelpers } from './runtime-eval-helpers.js';
import { wireRuntimeOwnedFactories } from './runtime-owned-factories-wiring.js';
import { sortRendererPlugins } from './runtime-plugins.js';
import { createModuleCache } from './module-cache.js';
import { createScopeRef, createScopeStore, toRecord } from './scope.js';
import { __registerSurfaceChildScopeFactory } from './state-kernel/surface.js';
import {
  beginKernelActionWriteWindow,
  endKernelActionWriteWindow,
} from './state-kernel/kernel.js';
import { createRuntimeDebugInstrumentation } from './debug-instrumentation.js';
import type { CreateRendererRuntimeInput } from './runtime-factory-input.js';
import type { ActionDispatcherRef, ExecuteSourceRef } from './runtime-owned-factories-wiring.js';
import { createRuntimeSourceRegistry } from './async-data/source-registry.js';
import { createBuiltInValidationRegistry } from './validation/index.js';


export function createRendererRuntime(input: CreateRendererRuntimeInput): RendererRuntime {
    // Deliberately not flux-core genId: no timestamp, prefixed 8-char random.
  const runtimeId = `runtime-${Math.random().toString(36).slice(2, 10)}`;
  // WI6 (design §2.6): surface child scopes are created through this
  // runtime's `createChildScope` (owned-scope dispose bookkeeping + debug
  // scope-store registry stay intact), keyed by the runtime id.
  __registerSurfaceChildScopeFactory(runtimeId, (request) =>
    runtime.createChildScope(request.parent, request.patch, {
      scopeKey: request.scopeKey,
      pathSuffix: request.pathSuffix,
      isolate: request.isolate,
      source: request.source,
    }),
  );
  const plugins = sortRendererPlugins(input.plugins);
  const expressionCompiler =
    input.expressionCompiler ?? createRevisionScopedExpressionCompiler(createFormulaCompiler(input.formulaRegistry));
  const defaultCidState = createCompiledCidState();
  const schemaCompiler =
    input.schemaCompiler ??
    createSchemaCompiler({
      registry: input.registry,
      expressionCompiler,
      plugins,
      defaultCidState,
    });
  const envRef: { current: RendererEnv } = {
    current: input.env,
  };
  const getEnv = () => envRef.current;
  const apiCache = createApiCacheStore();
  const requestInFlight = createRequestInFlightRegistry();
  const schemaFetchSharing = { apiCache, inFlight: requestInFlight };
  const asyncGovernance = createAsyncGovernanceStore();
  const executeApiRequest = createApiRequestExecutor(getEnv);
  const sourceRegistryRef: { current?: ReturnType<typeof createRuntimeSourceRegistry> } = {};
  const reactionRegistryRef: { current?: ReturnType<typeof createRuntimeReactionRegistry> } = {};
  const validationRegistry = createBuiltInValidationRegistry();
  let actionScopeCounter = 0;
  let componentRegistryCounter = 0;
  let nextMountedCid = defaultCidState.nextCid;
  const ownedActionScopes = new Set<ActionScope>();
  const ownedScopeDisposers = new Map<string, () => void>();

  function disposeOwnedScope(scopeId: string) {
    ownedScopeDisposers.get(scopeId)?.();
    sourceRegistryRef.current?.disposeScopeTree(scopeId);
    reactionRegistryRef.current?.disposeScopeTree(scopeId);
  }
  const runtimeRef: { current?: RendererRuntime } = {};
  const nodeRuntime = createNodeRuntime({
    expressionCompiler,
    getEnv,
  });
  const runtimeNodeResolverRef: { current?: ReturnType<typeof createRuntimeNodeResolver> } = {};
  const ownedPages = new Set<PageRuntime>();
  const ownedSurfaceRuntimes = new Set<SurfaceRuntime>();
  const ownedValidationScopes = new Set<ValidationScopeRuntime>();
  const ownedFormRuntimes = new Set<FormRuntime>();
  const formStoreDiagnosticsBridge = createFormStoreDiagnosticsBridge(ownedFormRuntimes);
  let disposed = false;
  const moduleCache = input.moduleCache ?? createModuleCache();
  const ownsModuleCache = !input.moduleCache;
  const importStack = createImportStack({
    moduleCache,
    getLoader: () => getEnv().importLoader,
    getRuntime: () => {
      if (!runtimeRef.current) {
        throw new Error('Renderer runtime is not initialized yet');
      }

      return runtimeRef.current;
    },
    getEnv,
  });

  function createModuleKey(spec: XuiImportSpec): string {
    return JSON.stringify({
      from: spec.from,
      options: spec.options ?? null,
    });
  }

  function createOwnedActionScope(scopeInput: { id?: string; parent?: ActionScope } = {}) {
    actionScopeCounter += 1;
    const actionScope = createActionScope({
      id: scopeInput.id ?? `action-scope-${actionScopeCounter}`,
      parent: scopeInput.parent,
    });

    ownedActionScopes.add(actionScope);
    return actionScope;
  }

  function releaseOwnedActionScope(actionScope: ActionScope) {
    for (const namespace of actionScope.listNamespaces()) {
      actionScope.unregisterNamespace(namespace);
    }
    ownedActionScopes.delete(actionScope);
  }

  function createOwnedComponentRegistry(
    registryInput: { id?: string; parent?: ComponentHandleRegistry } = {},
  ) {
    componentRegistryCounter += 1;
    return createComponentHandleRegistry({
      id: registryInput.id ?? `component-registry-${componentRegistryCounter}`,
      parent: registryInput.parent,
    });
  }

  const importManager = createImportManager({
    getLoader: () => getEnv().importLoader,
    getRuntime: () => {
      if (!runtimeRef.current) {
        throw new Error('Renderer runtime is not initialized yet');
      }

      return runtimeRef.current;
    },
    getEnv,
    moduleCache,
    importStack,
  });

  const { evaluate, compileValue, evaluateCompiled } = createRuntimeEvalHelpers(
    expressionCompiler,
    getEnv,
  );
  const actionRootScope = createScopeRef({
    id: `${runtimeId}:action-root`,
    path: '$',
    runtimeId,
    initialData: {},
  });

  const debug = createRuntimeDebugInstrumentation({
    runtimeId,
    plugins,
    actionRootScope,
    debugExpressionSamplingRate: input.debugExpressionSamplingRate,
    debugScopeDebounceMs: input.debugScopeDebounceMs,
  });
  const { stabilityTracker } = debug;
  const resolveNodePropsWithSpan = debug.resolveNodePropsWithSpan(nodeRuntime.resolveNodeProps);
  const evaluateWithSamplingFn = debug.evaluateWithSampling(evaluate);

  const actionDispatcherRef: ActionDispatcherRef = {};
  const runtimeOwnedFactories = wireRuntimeOwnedFactories(
    {
      runtimeId,
      pageStore: input.pageStore,
      getEnv,
      ownedPages,
      ownedSurfaceRuntimes,
      ownedValidationScopes,
      ownedFormRuntimes,
      validationRegistry,
      disposeScope: disposeOwnedScope,
    },
    {
      actionDispatcherRef,
      sourceRegistryRef,
      reactionRegistryRef,
      createValidationScopeRuntime: (inputValue) =>
        runtimeOwnedFactories.createValidationScopeRuntime(inputValue),
    },
  );

  const executeSourceRef = {} as ExecuteSourceRef;

  const runtime: RendererRuntime = {
    runtimeId,
    registry: input.registry,
    get env() {
      return getEnv();
    },
    expressionCompiler,
    schemaCompiler,
    plugins,
    importStack,
    strictMode: input.strictMode ?? false,
    moduleCache,
    compile(schema) {
      return schemaCompiler.compile(schema);
    },
    async prepareSchema(schema, options) {
      const prepare = schemaCompiler.prepare;
      if (!prepare) {
        return { preparedImports: new Map() };
      }

      const result = await prepare(schema, {
        schemaUrl: options?.schemaUrl,
        signal: options?.signal,
        importLoader: getEnv().importLoader,
        resolveImportUrl: getEnv().resolveImportUrl,
      });

      const importLoader = getEnv().importLoader;

      if (result.preparedImports.size > 0 && !importLoader) {
        throw new Error(
          'Schema preparation requires env.importLoader when xui:imports are present.',
        );
      }

      const preparedEntries = await Promise.all(
        Array.from(result.preparedImports.entries()).map(async ([key, prepared]) => {
          const moduleKey = createModuleKey(prepared.resolvedSpec);

          try {
            let loadedModule = moduleCache.get(moduleKey);

            if (!loadedModule && importLoader) {
              loadedModule = await loadSharedImportedModule({
                moduleCache,
                moduleKey,
                loader: importLoader,
                spec: prepared.resolvedSpec,
                signal: options?.signal,
              });
            }

            if (!loadedModule) {
              throw new Error(`Prepared import missing cached module for ${prepared.spec.as}`);
            }

            return [
              key,
              {
                ...prepared,
                staticMeta: await loadedModule.getStaticMeta?.(),
              } satisfies PreparedImportSpec,
            ] as const;
          } catch (error) {
            const wrappedError = new Error(
              `Imported namespace ${prepared.spec.as} failed to load: ${error instanceof Error ? error.message : String(error)}`,
              { cause: error },
            );
            if (error instanceof Error && error.stack) {
              wrappedError.stack = error.stack;
            }
            throw wrappedError;
          }
        }),
      );

      return { preparedImports: new Map(preparedEntries) };
    },
    evaluate: evaluateWithSamplingFn,
    evaluateCompiled,
    allocateMountedCid() {
      nextMountedCid += 1;
      return nextMountedCid;
    },
    resolveTarget(target, ctx) {
      if (!runtimeNodeResolverRef.current) {
        throw new Error('Runtime node resolver is not initialized yet');
      }

      return runtimeNodeResolverRef.current.resolveTarget(target, ctx);
    },
    resolveNodeMeta: nodeRuntime.resolveNodeMeta,
    resolveNodeProps: resolveNodePropsWithSpan,
    getStabilityTracker(): StabilityTracker {
      return stabilityTracker;
    },
    registerStoreWriteObserver(observer: StoreWriteObserver): () => void {
      return debug.registerStoreWriteObserver(observer);
    },
    getLiveScopeIds(): string[] {
      return debug.getLiveScopeIds();
    },
    getActionRootScope(): ScopeRef {
      return debug.getActionRootScope();
    },
    createChildScope(parent, patch, options) {
      const data = toRecord(patch);
      const store = createScopeStore(data, {
        runtimeId,
        deferInActionWriteWindow: !options?.syncWritesInActionWindow,
      });
      const scopeBaseId = options?.scopeKey ?? `${parent.id}:${options?.pathSuffix ?? 'child'}`;
            // Deliberately not flux-core genId: `${baseId}:${rand}` scope shape.
      const scopeId = `${scopeBaseId}:${Math.random().toString(36).slice(2, 10)}`;
      const scope = createScopeRef({
        id: scopeId,
        path: options?.pathSuffix ? `${parent.path}.${options.pathSuffix}` : `${parent.path}.child`,
        runtimeId,
        parent,
        store,
        isolate: options?.isolate,
        source: options?.source,
        // P1-MA4.1-007 / bug 163 (plan 737): imports overlay scopes delegate
        // writes to the parent — the overlay is transparent for writes so
        // schema-event setValue reaches the hosting scope. Other child scopes
        // (dialogs/drawers) retain write isolation.
        ...(options?.delegateWrites
          ? {
              update: (path: string, value: unknown, _scope, meta) => {
                parent.update(path, value, meta);
              },
            }
          : {}),
        onDispose: () => {
          ownedScopeDisposers.delete(scopeId);
          debug.unregisterScopeStore(scopeId);
        },
      });

      debug.registerScopeStore(scopeId, scope.store ?? store);

      ownedScopeDisposers.set(scopeId, () => {
        (scope as ScopeRef & { dispose?: () => void }).dispose?.();
      });

      return scope;
    },
    disposeScope(scopeId) {
      disposeOwnedScope(scopeId);
    },
    createHostProjectionScope({
      parentScope,
      projection,
      path,
      scopeLabel,
    }: {
      parentScope: ScopeRef;
      projection: Record<string, unknown>;
      path: string;
      scopeLabel: string;
    }) {
      return createHostProjectionScope({
        parentScope,
        projection,
        path,
        scopeLabel,
        createChildScope: runtime.createChildScope,
      });
    },
    createActionScope: createOwnedActionScope,
    releaseActionScope: releaseOwnedActionScope,
    createComponentHandleRegistry: createOwnedComponentRegistry,
    resolvePreparedImports(inputValue) {
      const schemaUrl = inputValue.schemaUrl;
      return (inputValue.imports ?? []).map(
        (spec): PreparedImportSpec => ({
          schemaUrl,
          spec,
          resolvedSpec: {
            ...spec,
            from: getEnv().resolveImportUrl?.(schemaUrl, spec.from, spec.options) ?? spec.from,
          },
        }),
      );
    },
    ensureImportedNamespaces(args) {
      return importManager.ensureImportedNamespaces(args);
    },
    getImportedExpressionBindings(args) {
      return importManager.getImportedExpressionBindings(args);
    },
    releaseImportedNamespaces(args) {
      importManager.releaseImportedNamespaces(args);
    },
    dispatch(action, ctx) {
      return actionDispatcher.dispatch(action, ctx);
    },
    executeSource(inputValue) {
      if (!executeSourceRef.current) {
        throw new Error('Source executor is not initialized yet');
      }

      return executeSourceRef.current(inputValue.source, inputValue.scope, inputValue.ctx);
    },
    createSourceObserver() {
      return createSourceObserver(runtime);
    },
    createPageRuntime: runtimeOwnedFactories.createPageRuntime,
    disposeOwnedPage: runtimeOwnedFactories.disposeOwnedPage,
    createValidationScopeRuntime: runtimeOwnedFactories.createValidationScopeRuntime,
    createSurfaceRuntime: runtimeOwnedFactories.createSurfaceRuntime,
    createDataSourceController(inputValue) {
      return createDataSourceController({
        runtime,
        apiCache,
        asyncGovernance,
        ...inputValue,
        dispatch: (action, ctx) => runtime.dispatch(action, ctx),
      });
    },
    registerDataSource(inputValue: {
      id: string;
      compiledSource: import('@nop-chaos/flux-core').CompiledDataSource;
      scope: ScopeRef;
    }) {
      if (!sourceRegistryRef.current) {
        throw new Error('Runtime source registry is not initialized yet');
      }

      return sourceRegistryRef.current.registerDataSource({
        id: inputValue.id,
        scope: inputValue.scope,
        compiledSource: inputValue.compiledSource,
      });
    },
    refreshDataSource(inputValue: { name: string; scope?: ScopeRef }) {
      if (!sourceRegistryRef.current) {
        throw new Error('Runtime source registry is not initialized yet');
      }

      return sourceRegistryRef.current.refreshDataSource(inputValue);
    },
    findFirstInScope(scope: ScopeRef) {
      if (!sourceRegistryRef.current) {
        return undefined;
      }
      return sourceRegistryRef.current.findFirstInScope(scope);
    },
    registerReaction(inputValue: {
      id: string;
      compiledReaction: import('@nop-chaos/flux-core').CompiledReaction;
      scope: ScopeRef;
      dispatch: (
        action:
          | import('@nop-chaos/flux-core').ActionSchema
          | import('@nop-chaos/flux-core').ActionSchema[]
          | import('@nop-chaos/flux-core').CompiledActionProgram,
        ctx?: Partial<import('@nop-chaos/flux-core').ActionContext>,
      ) => Promise<import('@nop-chaos/flux-core').ActionResult>;
    }) {
      if (!reactionRegistryRef.current) {
        throw new Error('Runtime reaction registry is not initialized yet');
      }

      return reactionRegistryRef.current.registerReaction({
        id: inputValue.id,
        runtime,
        scope: inputValue.scope,
        asyncGovernance,
        compiledReaction: inputValue.compiledReaction,
        helpers: {
          dispatch: inputValue.dispatch,
        },
      });
    },
    registerRendererReaction(inputValue: {
      id: string;
      compiledReactionPlan: import('@nop-chaos/flux-core').CompiledReactionPlan;
      scope: ScopeRef;
      dispatch: (
        action:
          | import('@nop-chaos/flux-core').ActionSchema
          | import('@nop-chaos/flux-core').ActionSchema[]
          | import('@nop-chaos/flux-core').CompiledActionProgram,
        ctx?: Partial<import('@nop-chaos/flux-core').ActionContext>,
      ) => Promise<import('@nop-chaos/flux-core').ActionResult>;
    }) {
      return createRendererReactionHandle({
        id: inputValue.id,
        compiledReactionPlan: inputValue.compiledReactionPlan,
        scope: inputValue.scope,
        dispatch: inputValue.dispatch,
        runtime,
      });
    },
    getSourceDebugSnapshot() {
      return sourceRegistryRef.current?.getDebugSnapshot() ?? { sources: [] };
    },
    getReactionDebugSnapshot() {
      return reactionRegistryRef.current?.getDebugSnapshot() ?? { reactions: [] };
    },
    getAsyncOwnerDebugSnapshot() {
      return asyncGovernance.getSnapshot();
    },
    getFormStoreDiagnosticsBridge() {
      return formStoreDiagnosticsBridge;
    },
    setEnv(env: RendererEnv) {
      envRef.current = env;
    },
    dispose() {
      if (disposed) {
        return;
      }

      disposed = true;
      actionDispatcher.dispose();

      for (const page of ownedPages) {
        sourceRegistryRef.current?.disposeScopeTree(page.scope.id);
        reactionRegistryRef.current?.disposeScopeTree(page.scope.id);
        runtimeOwnedFactories.disposeOwnedPage(page);
      }

      for (const surfaceRuntime of ownedSurfaceRuntimes) {
        surfaceRuntime.dispose();
      }

      for (const validationScope of ownedValidationScopes) {
        if (
          !Array.from(ownedFormRuntimes).some(
            (formRuntime) => formRuntime.scopeId === validationScope.scopeId,
          )
        ) {
          validationScope.dispose();
        }
      }

      for (const formRuntime of ownedFormRuntimes) {
        formRuntime.dispose();
      }

      ownedPages.clear();
      ownedSurfaceRuntimes.clear();
      ownedValidationScopes.clear();
      ownedFormRuntimes.clear();
      importManager.dispose({ actionScopes: Array.from(ownedActionScopes) });
      importStack.dispose();
      for (const actionScope of Array.from(ownedActionScopes)) {
        releaseOwnedActionScope(actionScope);
      }
      ownedActionScopes.clear();
      executeApiRequest.dispose?.();
      requestInFlight.dispose();
      // WI10: drop this runtime's surface child-scope factory registration so
      // the module-level registry does not retain a disposed runtime (and its
      // full object graph) through the factory closure.
      __registerSurfaceChildScopeFactory(runtimeId, undefined);
      schemaCompiler.releaseSnapshots?.();
      if (ownsModuleCache) {
        moduleCache.clear();
      }
    },
    createFormRuntime: runtimeOwnedFactories.createFormRuntime,
  };

  const adapter = createActionRuntimeAdapter({
    getEnv,
    expressionCompiler,
    evaluate,
    executeApiRequest,
    sharing: schemaFetchSharing,
    runtime,
    createSurfaceScope: (kind, ctx, patch, isolate) => {
      const ownerInstanceKey = ctx.nodeInstance?.instancePath?.length
        ? ctx.nodeInstance.instancePath
            .map((frame) => `${frame.repeatedTemplateId}:${frame.instanceKey}`)
            .join('/')
        : undefined;
      const ownerId = ownerInstanceKey
        ? `${ctx.nodeInstance?.templateNode.id ?? ctx.scope.id}:${ownerInstanceKey}`
        : (ctx.nodeInstance?.templateNode.id ?? ctx.scope.id);

      // WI6 (design §2.6): one `scope.surface()` call creates the single
      // child scope (the legacy opening+real double `createChildScope` and
      // its double-dispose compensation are gone); the lifecycle id is
      // published through the `$surface` locals channel by the action
      // adapter after `surfaceRuntime.open` returns — never as a business
      // field.
      return (ctx.scope as ScopeRef & {
        surface?: (
          kind: 'dialog' | 'drawer' | 'sheet',
          options?: { data?: Record<string, unknown>; isolate?: boolean; scopeKey?: string },
        ) => ScopeRef;
      }).surface!(kind, {
        data: patch ?? {},
        isolate,
        scopeKey: `${ownerId}:${kind}-scope`,
      });
    },
  });

  const actionDispatcher = createActionDispatcher({
    getEnv,
    plugins,
    onActionError: input.onActionError,
    monitor: input.monitor,
    evaluator: { evaluate, compileValue, evaluateCompiled },
    adapter,
    expressionCompiler,
    // FW-6: framework-level action write-batching window backed by the state
    // kernel module (kernel.ts) — multi-write action sequences notify once.
    writeBatch: {
      begin: beginKernelActionWriteWindow,
      end: endKernelActionWriteWindow,
    },
    actionProgramCompiler: {
      compile: (action: ActionSchema | ActionSchema[], compiler: ExpressionCompiler) =>
        compileActions(action, compiler),
    },
  });

  actionDispatcherRef.current = (action, ctx) => {
    if (!ctx) {
      return actionDispatcher.dispatch(action, {
        runtime,
        scope: actionRootScope,
      });
    }

    return actionDispatcher.dispatch(action, {
      runtime,
      scope: ctx.scope ?? actionRootScope,
      instancePath: ctx.instancePath,
      nodeInstance: ctx.nodeInstance,
      getInstanceKey: ctx.getInstanceKey,
      interactionId: ctx.interactionId,
      signal: ctx.signal,
      actionScope: ctx.actionScope,
      componentRegistry: ctx.componentRegistry,
      event: ctx.event,
      form: ctx.form,
      page: ctx.page,
      surfaceRuntime: ctx.surfaceRuntime,
      dialogId: ctx.dialogId,
      prevResult: ctx.prevResult,
      evaluationBindings: ctx.evaluationBindings,
    } satisfies ActionContext);
  };

  sourceRegistryRef.current = createRuntimeSourceRegistry({
    runtime,
    apiCache,
    asyncGovernance,
  });
  reactionRegistryRef.current = createRuntimeReactionRegistry();

  executeSourceRef.current = createSourceExecutor({
    runtime,
    executeAction: (action, ctx) => actionDispatcher.dispatch(action, ctx),
  });

  runtimeRef.current = runtime;
  runtimeNodeResolverRef.current = createRuntimeNodeResolver(runtime);

  return runtime;
}
