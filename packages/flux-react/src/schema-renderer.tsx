import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { BaseSchema, SchemaRendererProps } from '@nop-chaos/flux-core';
import {
  createRendererRegistry,
  isStrictValidationEnabled,
  releaseSnapshotRegistry,
  reportImportFailure,
  shouldFailOnSchemaDiagnostics,
} from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createRendererRuntime, sanitizeSnapshot } from '@nop-chaos/flux-runtime';
import { installBindings } from '@nop-chaos/flux-react-bindings';
import { PortalScopeBridge } from '@nop-chaos/ui';
import type { RendererBinding } from '@nop-chaos/flux-react-bindings';
import { createDefaultSchemaDiagnosticReporter } from './schema-diagnostics-reporter.js';
import {
  ActionScopeContext,
  ComponentRegistryContext,
  MonitorContext,
  NO_VALIDATION_OWNER,
  PageContext,
  RuntimeContext,
  ScopeContext,
  SurfaceContext,
  ValidationContext,
  type ValidationContextValue,
} from './contexts.js';
import { RenderNodes, EMPTY_SCOPE_DATA } from './helpers.js';
import { emitMonitorError } from './monitor-emit.js';
import { DialogHost } from './dialog-host.js';
import { PageAmbientProvider } from './page-ambient-provider.js';
import { collectSchemaImports } from './node-renderer-utils.js';
import {
  SchemaRootCompileError,
  SchemaRootError,
  SchemaRootErrorBoundary,
  SchemaRootStatus,
} from './node-error-boundary.js';
import { useDeferredDispose } from './use-deferred-dispose.js';

const EMPTY_PREPARED_IMPORTS = new Map<string, import('@nop-chaos/flux-core').PreparedImportSpec>();

type PageRuntimeWithExternalSync = import('@nop-chaos/flux-core').PageRuntime & {
  __attachExternalPageStoreSync?: () => () => void;
};

function getSingleRootNode(
  schema: import('@nop-chaos/flux-core').CompiledSchema | null,
): import('@nop-chaos/flux-core').TemplateNode | undefined {
  if (!schema || schema.arity !== 'single' || schema.node === null) {
    return undefined;
  }

  return schema.node.kind === 'render' ? schema.node : undefined;
}

function requireOwned<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error(`[SchemaRenderer] ${label} unavailable in a successful creation`);
  }
  return value;
}

function CompiledSchemaTree(props: {
  runtime: import('@nop-chaos/flux-core').RendererRuntime;
  schema: SchemaRendererProps['schema'];
  schemaUrl: string;
  schemaRevision?: string;
  env: SchemaRendererProps['env'];
  preparedImports: ReadonlyMap<string, import('@nop-chaos/flux-core').PreparedImportSpec>;
  strictMode: boolean;
  renderScope: import('@nop-chaos/flux-core').ScopeRef;
  page: import('@nop-chaos/flux-core').PageRuntime;
  rootValidationOwner: ValidationContextValue;
  surfaceRuntime: import('@nop-chaos/flux-core').SurfaceRuntime;
  rootActionScope: import('@nop-chaos/flux-core').ActionScope;
  rootComponentRegistry: import('@nop-chaos/flux-core').ComponentHandleRegistry;
}) {
  // The compile memo keys on just the two env functions it consumes — an
  // inline `env={{ notify, ... }}` object from the host must not re-trigger a
  // full schema recompile on every host render. Compilation failure is reported
  // from an effect (where reading props.env is legal) so the memo stays pure.
  // Plan 595: strict renders run the compiler diagnostics pass — diagnostics go
  // out through `env.reportSchemaDiagnostics` (fallback routes by severity:
  // error -> console.error, warning/info -> console.warn — P1-MA4.5-002); in
  // fail-fast environments (VITEST/PLAYWRIGHT/fail flag) collected error
  // diagnostics turn the compile into an error result after the fact, which the
  // catch below surfaces through reportImportFailure/env.notify. Lowering stays
  // tolerant (continueOnError: true) so honest degradation semantics are
  // unchanged; with the strict switch off the legacy diagnostics envelope runs.
  const fallbackReporter = useMemo(createDefaultSchemaDiagnosticReporter, []);
  const compileResult = useMemo<{
    schema: import('@nop-chaos/flux-core').CompiledSchema | null;
    error: Error | null;
  }>(() => {
    const failOnDiagnostics = props.strictMode && shouldFailOnSchemaDiagnostics();
    const collected: import('@nop-chaos/flux-core').SchemaDiagnostic[] = [];
    const diagnostics: import('@nop-chaos/flux-core').CompileSchemaOptions['diagnostics'] =
      props.strictMode
        ? {
            enabled: true,
            continueOnError: true,
            collector: failOnDiagnostics ? { add: (issue) => collected.push(issue) } : undefined,
            reporter: props.env.reportSchemaDiagnostics ?? fallbackReporter,
          }
        : {
            enabled: true,
            continueOnError: true,
          };
    try {
      const rawSchemaInput = props.schema; // raw-schema: retained(#1)
      const compiled = props.runtime.schemaCompiler.compile(rawSchemaInput, {
        schemaUrl: props.schemaUrl,
        schemaRevision: props.schemaRevision,
        importLoader: props.env.importLoader,
        resolveImportUrl: props.env.resolveImportUrl,
        resolveImportRevision: props.env.resolveImportRevision,
        preparedImports: props.preparedImports,
        validation: {
          strictMode: props.strictMode,
        },
        diagnostics,
      });
      if (failOnDiagnostics) {
        const errors = collected.filter((issue) => issue.severity === 'error');
        const first = errors[0];
        if (first) {
          const location = first.sourceLocation?.file ? `${first.sourceLocation.file} ` : '';
          throw new Error(
            `Schema compile diagnostics failed: ${location}${first.path} ${first.code} ${first.message}`.trim(),
            { cause: errors },
          );
        }
      }
      return { schema: compiled, error: null };
    } catch (compilationError) {
      return {
        schema: null,
        error:
          compilationError instanceof Error
            ? compilationError
            : new Error(String(compilationError)),
      };
    }
  }, [
    props.runtime,
    props.schema, // raw-schema: retained(#1)
    props.schemaUrl,
    props.schemaRevision,
    props.env.importLoader,
    props.env.resolveImportUrl,
    props.env.resolveImportRevision,
    props.env.reportSchemaDiagnostics,
    props.preparedImports,
    props.strictMode,
    fallbackReporter,
  ]);
  const compiledRoot = compileResult.schema;

  // P1-MA1.1-001: the compiler records one authoritative snapshot-index entry
  // per compile() call. This is the compiled tree's lifecycle endpoint — when
  // the compile memo produces a replacement tree or the component unmounts, the
  // previous tree's index entry is released, so the index tracks live trees
  // instead of growing with compile count. useDeferredDispose keeps StrictMode's
  // simulated unmount/remount cycle from releasing an entry the live tree still
  // resolves through.
  useDeferredDispose({
    value: compiledRoot?.snapshotId,
    dispose: (snapshotId) => releaseSnapshotRegistry(snapshotId),
  });

  useEffect(() => {
    if (!compileResult.error) {
      return;
    }
    reportImportFailure({
      env: props.env,
      error: compileResult.error,
      message: 'Schema compilation failed',
      phase: 'compile',
      path: props.schemaUrl,
    });
  }, [compileResult, props.env, props.schemaUrl]);

  useEffect(() => {
    const rootNode = getSingleRootNode(compiledRoot);
    props.page.validationOwner?.refreshCompiledModel(rootNode?.validationPlan);
  }, [compiledRoot, props.page]);

  // RM-7 (plan 609): modalContainer is read from the compiled root node's
  // canonical schema copy (compile-once snapshot) instead of the host-live
  // `props.schema` input. Compile failure assigns `undefined` (observed-
  // equivalent to unset on a fresh page; a same-page recompile failure
  // clears any prior value).
  useEffect(() => {
    const rootNode = getSingleRootNode(compiledRoot);
    const rootSchema = rootNode?.schema as (BaseSchema & { modalContainer?: string }) | undefined;
    props.page.modalContainer = rootSchema?.modalContainer;
  }, [compiledRoot, props.page]);

  if (!compiledRoot) {
    // A compile failure must not look like a pending load: render the
    // destructive variant so users see the failure, not a spinner look-alike.
    if (compileResult.error) {
      return <SchemaRootCompileError error={compileResult.error} />;
    }
    return <SchemaRootStatus message="Schema is preparing." />;
  }

  return (
    <RuntimeContext value={props.runtime}>
      <ActionScopeContext value={props.rootActionScope}>
        <ComponentRegistryContext value={props.rootComponentRegistry}>
          <ScopeContext value={props.renderScope}>
            <PageContext value={props.page}>
              <ValidationContext value={props.rootValidationOwner}>
                <SurfaceContext value={props.surfaceRuntime}>
                  <PageAmbientProvider
                    runtime={props.runtime}
                    page={props.page}
                    surfaceRuntime={props.surfaceRuntime}
                  >
                    <PortalScopeBridge portal={<DialogHost />}>
                      <RenderNodes
                        input={compiledRoot}
                        options={{
                          scope: props.renderScope,
                          actionScope: props.rootActionScope,
                          componentRegistry: props.rootComponentRegistry,
                        }}
                      />
                    </PortalScopeBridge>
                  </PageAmbientProvider>
                </SurfaceContext>
              </ValidationContext>
            </PageContext>
          </ScopeContext>
        </ComponentRegistryContext>
      </ActionScopeContext>
    </RuntimeContext>
  );
}

export function createSchemaRenderer(bindings: RendererBinding[] = []) {
  const registry = installBindings(createRendererRegistry(), bindings);

  // plan 841 Phase 1: creation failure is a typed variant, not an
  // undefined-cast runtime fake — the old side-channel ref left render-time
  // derefs (`page.scope` etc.) unguarded, so a creation failure crashed the
  // render before the root error card could ever be reached.
  type SchemaRendererCreation =
    | {
        ok: true;
        runtime: import('@nop-chaos/flux-core').RendererRuntime;
        page: import('@nop-chaos/flux-core').PageRuntime;
        surface: import('@nop-chaos/flux-core').SurfaceRuntime;
        initialData: Record<string, any>;
      }
    | { ok: false; error: unknown };

  return function SchemaRenderer(props: SchemaRendererProps) {
    const onRuntimeChange = props.onRuntimeChange;
    const onComponentRegistryChange = props.onComponentRegistryChange;
    const onActionScopeChange = props.onActionScopeChange;
    const envRef = useRef(props.env);
    envRef.current = props.env;
    const onActionErrorRef = useRef(props.onActionError);
    onActionErrorRef.current = props.onActionError;
    // Same delegation pattern as onActionError: a stable wrapper so a monitor
    // prop swap never re-creates the runtime, while dispatch-time reads stay
    // current.
    const monitorRef = useRef(props.monitor);
    monitorRef.current = props.monitor;

    const pageData = props.data ?? EMPTY_SCOPE_DATA;
    const latestPageDataRef = useRef(pageData);
    latestPageDataRef.current = pageData;
    const lastSyncedRef = useRef<{
      page: import('@nop-chaos/flux-core').PageRuntime | undefined;
      data: unknown;
    }>({ page: undefined, data: undefined });

    const creation = useMemo<SchemaRendererCreation>(() => {
      try {
        const resolvedRegistry = props.registry ?? registry;
        const expressionCompiler = createExpressionCompiler(
          props.formulaCompiler ?? createFormulaCompiler(),
        );

        const createdRuntime = createRendererRuntime({
          registry: resolvedRegistry,
          env: envRef.current,
          expressionCompiler,
          plugins: props.plugins,
          pageStore: props.pageStore,
          moduleCache: props.moduleCache,
          strictMode: isStrictValidationEnabled(props.strictValidation),
          onActionError: (error, ctx) => onActionErrorRef.current?.(error, ctx),
          monitor: (event) => monitorRef.current?.(event),
        });
        const initialData = latestPageDataRef.current;
        const createdPage = createdRuntime.createPageRuntime(initialData);
        const createdSurface = createdRuntime.createSurfaceRuntime();
        return {
          ok: true,
          runtime: createdRuntime,
          page: createdPage,
          surface: createdSurface,
          initialData,
        };
        // Errors routed through import error state — creation failure caught and
        // surfaced through the typed failure variant (root error card).
      } catch (error) {
        return { ok: false, error };
      }
    }, [
      props.formulaCompiler,
      props.plugins,
      props.registry,
      props.pageStore,
      props.moduleCache,
      props.strictValidation,
    ]);
    const runtime = creation.ok ? creation.runtime : undefined;
    const page = creation.ok ? creation.page : undefined;

    // plan 841: creation failures emit one monitor event per distinct failure
    // (phase 'render'), via an effect so render stays pure — the failure render
    // happens outside the MonitorContext provider, hence the direct ref read.
    const reportedCreationErrorRef = useRef<unknown>(null);

    useEffect(() => {
      if (creation.ok || creation.error === reportedCreationErrorRef.current) {
        return;
      }
      reportedCreationErrorRef.current = creation.error;
      emitMonitorError(monitorRef.current, {
        type: 'error',
        phase: 'render',
        error: creation.error,
        details: { source: 'runtime-creation' },
      });
    }, [creation]);

    useEffect(() => {
      if (!page) {
        return;
      }
      const attachExternalPageStoreSync = (page as PageRuntimeWithExternalSync)
        .__attachExternalPageStoreSync;
      if (!attachExternalPageStoreSync) {
        return;
      }

      return attachExternalPageStoreSync();
    }, [page]);

    useEffect(() => {
      if (!page) {
        return;
      }
      if (lastSyncedRef.current.page !== page) {
        const initialData = creation.ok ? creation.initialData : undefined;
        lastSyncedRef.current = { page, data: initialData };
        if (Object.is(initialData, pageData)) {
          return;
        }
      }

      // Only sync when the host-authored page data actually changed. The
      // snapshot comparison must use the last-synced value, not the live scope
      // snapshot: page-scope writes (statusPath publication, page.data init
      // patch, action writes) would otherwise be clobbered by a no-op replace
      // on the StrictMode re-run.
      if (Object.is(lastSyncedRef.current.data, pageData)) {
        return;
      }
      lastSyncedRef.current = { page, data: pageData };
      // P1-MA2.1-002: direct setSnapshot bypasses the write sanitizer —
      // sanitize host-authored page data before it enters the scope snapshot.
      page.scope.store?.setSnapshot(sanitizeSnapshot(pageData), {
        paths: ['*'],
        sourceScopeId: page.scope.id,
        kind: 'replace',
      });
    }, [creation, page, pageData]);

    useEffect(() => {
      if (!runtime || !page) {
        return;
      }
      // FM-028 F3: setEnv is a ref swap (runtime env consumers read lazily at
      // dispatch/action time), and page.refresh() only bumps the page store's
      // refreshTick — a counter with zero subscribers whose store fan-out is
      // gated off by the unchanged-data check. The bump per host render was
      // the entire inline-env cost; removal changes no observable behavior,
      // while keeping props.env in deps preserves real env replacement.
      runtime.setEnv(props.env);
    }, [page, props.env, runtime]);

    useDeferredDispose({
      value: runtime,
      dispose: (disposedRuntime) => {
        disposedRuntime.dispose();
      },
    });

    const rootActionScope = useMemo(
      () =>
        creation.ok
          ? (props.actionScope ?? creation.runtime.createActionScope({ id: 'root-action-scope' }))
          : undefined,
      [creation, props.actionScope],
    );
    const ownsRootActionScope = props.actionScope == null;
    const rootComponentRegistry = useMemo(
      () =>
        creation.ok
          ? (props.componentRegistry ??
            creation.runtime.createComponentHandleRegistry({ id: 'root-component-registry' }))
          : undefined,
      [creation, props.componentRegistry],
    );
    const ownsRootComponentRegistry = props.componentRegistry == null;

    useDeferredDispose({
      value: rootActionScope,
      isEnabled: ownsRootActionScope,
      dispose: (disposedScope) => {
        for (const namespace of disposedScope.listNamespaces()) {
          disposedScope.unregisterNamespace(namespace);
        }
        runtime?.releaseActionScope(disposedScope);
      },
    });

    useDeferredDispose({
      value: rootComponentRegistry,
      isEnabled: ownsRootComponentRegistry,
      dispose: (disposedRegistry) => {
        disposedRegistry.dispose?.();
      },
    });

    useEffect(() => {
      onRuntimeChange?.(runtime ?? null);

      return () => {
        onRuntimeChange?.(null);
      };
    }, [onRuntimeChange, runtime]);

    useEffect(() => {
      onComponentRegistryChange?.(rootComponentRegistry ?? null);
      page?.refresh();

      return () => {
        onComponentRegistryChange?.(null);
      };
    }, [onComponentRegistryChange, rootComponentRegistry, page]);

    useEffect(() => {
      onActionScopeChange?.(rootActionScope ?? null);

      return () => {
        onActionScopeChange?.(null);
      };
    }, [onActionScopeChange, rootActionScope]);
    const hasSchemaImports = useMemo(
      () => collectSchemaImports(props.schema).length > 0, // raw-schema: retained(#12)
      [props.schema], // raw-schema: retained(#12)
    );
    const [preparedImports, setPreparedImports] = useState<ReadonlyMap<
      string,
      import('@nop-chaos/flux-core').PreparedImportSpec
    > | null>(hasSchemaImports ? null : EMPTY_PREPARED_IMPORTS);
    const [prepareError, setPrepareError] = useState<unknown>(null);
    const prepareRequestIdRef = useRef(0);

    useEffect(() => {
      const controller = new AbortController();
      const requestId = ++prepareRequestIdRef.current;

      setPreparedImports(hasSchemaImports ? null : EMPTY_PREPARED_IMPORTS);
      setPrepareError(null);

      if (!hasSchemaImports) {
        return () => {
          controller.abort();
        };
      }

      if (!runtime) {
        return () => {
          controller.abort();
        };
      }

      const prepare = runtime.prepareSchema;
      if (!prepare) {
        setPreparedImports(EMPTY_PREPARED_IMPORTS);
        return;
      }

      const { signal } = controller;

      const prepareSchemaInput = props.schema; // raw-schema: retained(#12)
      const schemaUrl = props.schemaUrl;
      void prepare(prepareSchemaInput, {
        // raw-schema: retained(#12)
        schemaUrl,
        schemaRevision: props.schemaRevision,
        resolveImportRevision: props.env.resolveImportRevision,
        signal,
      })
        .then((result) => {
          if (signal.aborted || prepareRequestIdRef.current !== requestId) {
            return;
          }
          setPreparedImports(result.preparedImports);
        })
        .catch((error) => {
          if (signal.aborted || prepareRequestIdRef.current !== requestId) {
            return;
          }
          if (
            (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env?.NODE_ENV !==
            'production'
          ) {
            console.warn('[flux-react] Schema import preload failed', error);
          }
          const reportedError =
            error instanceof Error ? error : new Error(String(error), { cause: error });
          reportImportFailure({
            env: envRef.current,
            error: reportedError,
            message: reportedError.message,
            phase: 'compile',
            path: schemaUrl,
          });
          setPrepareError(error);
        });

      return () => {
        controller.abort();
      };
      // arm4 R3 (P1-MA2.1-003): deps track the env *members* the prepare path
      // reads (importLoader, resolveImportUrl, resolveImportRevision) rather
      // than the env object identity — inline `env={{...}}` hosts must not
      // reset preparedImports (full recompile + remount flicker) on every host
      // render. Mirrors the compile memo above.
    }, [
      runtime,
      props.schema, // raw-schema: retained(#12)
      props.schemaUrl,
      props.schemaRevision,
      props.env.importLoader,
      props.env.resolveImportUrl,
      props.env.resolveImportRevision,
      hasSchemaImports,
    ]);

    const strictMode = isStrictValidationEnabled(props.strictValidation);

    if (!creation.ok) {
      return <SchemaRootError error={creation.error} />;
    }

    if (prepareError) {
      return <SchemaRootError error={prepareError} />;
    }

    if (!preparedImports) {
      return <SchemaRootStatus message="Preparing schema imports." />;
    }

    // Below this line `creation` is the ok variant, so the owned values are
    // defined by construction; `requireOwned` narrows the memo results whose
    // declared type still carries the failure-render `undefined`.
    return (
      <div data-runtime-id={creation.runtime.runtimeId} className="contents">
        <MonitorContext value={props.monitor}>
          <SchemaRootErrorBoundary>
            <CompiledSchemaTree
              runtime={creation.runtime}
              schema={props.schema} // raw-schema: retained(#1)
              schemaUrl={props.schemaUrl}
              schemaRevision={props.schemaRevision}
              env={props.env}
              preparedImports={preparedImports}
              strictMode={strictMode}
              renderScope={props.parentScope ?? creation.page.scope}
              page={creation.page}
              rootValidationOwner={
                props.parentScope ? NO_VALIDATION_OWNER : creation.page.validationOwner
              }
              surfaceRuntime={props.surfaceRuntime ?? creation.surface}
              rootActionScope={requireOwned(rootActionScope, 'root action scope')}
              rootComponentRegistry={requireOwned(rootComponentRegistry, 'root component registry')}
            />
          </SchemaRootErrorBoundary>
        </MonitorContext>
      </div>
    );
  };
}
