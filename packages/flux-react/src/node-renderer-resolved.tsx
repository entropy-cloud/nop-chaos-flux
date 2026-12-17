import { useContext, useEffect, useLayoutEffect, useMemo, memo } from 'react';
import type React from 'react';
import type {
  ActionScope,
  ComponentHandleRegistry,
  NodeRuntimeState,
  ReactionHandle,
  RenderFragmentOptions,
  RenderNodeInput,
  RendererComponentProps,
  ResolvedNodeMeta,
  ResolvedNodeProps,
  ScopeChange,
  ScopeRef,
  TemplateNode,
} from '@nop-chaos/flux-core';
import { mergeClassAliases, resolveClassAliases } from '@nop-chaos/flux-core';
import { scopeChangeHitsDependencies } from '@nop-chaos/flux-runtime';
import type { RenderOutput } from '@nop-chaos/flux-react-bindings';
import { ClassAliasesContext, ValidationContext } from './contexts.js';
import { useCurrentPickerRuntime, usePageAmbientContexts, useRenderInstancePath } from './context-hooks.js';
import {
  deriveValidationScope,
  useCurrentForm,
} from './hooks/use-form-hooks.js';
import { NodeFrameWrapper } from './node-frame-wrapper.js';
import { resolveRendererComponent } from '@nop-chaos/flux-react-bindings';
import { createNodeInstance, createTemplateNodeRuntimeState } from './node-instance.js';
import { useNodeDebugData } from './use-node-debug-data.js';
import { useNodeSourceProps } from './use-node-source-props.js';
import { useNodeLifecycleActions } from './node-renderer-effects.js';
import { NodeRendererProviders } from './node-renderer-providers.js';
import {
  createNormalizedActionEvent,
  applySchemaDrivenPrevention,
  createRendererHelpers,
} from './renderer-helpers.js';
import { createReactionHandleProxy, type ReactionHandleProxy } from './reaction-handle-proxy.js';
import { buildSlotFrame, readSlotFrame, SLOT_KEY } from './slot-frame.js';
import { useSyncExternalStoreWithSelector } from './use-sync-external-store-with-selector.js';

function isCompiledActionProgram(
  action: import('@nop-chaos/flux-core').CompiledActionProgram | undefined,
): action is import('@nop-chaos/flux-core').CompiledActionProgram {
  return Boolean(action);
}

const EMPTY_REACTIONS: Readonly<Record<string, import('@nop-chaos/flux-core').ReactionHandle>> = {};
const EMPTY_REACTION_PROXY_ENTRIES: { key: string; proxy: ReactionHandleProxy }[] = [];

export const NodeRendererResolved = memo(function NodeRendererResolved(props: {
  node: TemplateNode;
  renderFragment: (input: RenderNodeInput, options?: RenderFragmentOptions) => RenderOutput;
  scope: ScopeRef;
  actionScope?: ActionScope;
  componentRegistry?: ComponentHandleRegistry;
  importFrame?: import('@nop-chaos/flux-core').ImportFrame;
  mountedCid: number;
}) {
  // mmr M4b: the page-stable ambient channels (runtime/page/surfaceRuntime)
  // arrive through one aggregate read; form / validation-scope / picker stay
  // granular because their providers sit at renderer-node boundaries
  // (nearest-boundary semantics), and instancePath / classAliases stay granular
  // per-node (deep channels).
  const ambient = usePageAmbientContexts();
  if (!ambient?.runtime) {
    throw new Error('RendererRuntime is unavailable outside SchemaRenderer.');
  }
  const runtime = ambient.runtime;
  const currentPage = ambient.page;
  const currentSurfaceRuntime = ambient.surfaceRuntime;
  const instancePath = useRenderInstancePath();
  const parentClassAliases = useContext(ClassAliasesContext);
  const currentForm = useCurrentForm();
  const currentValidationScope = deriveValidationScope({
    currentForm,
    validationScope: useContext(ValidationContext),
    page: currentPage,
  });
  const currentPickerRuntime = useCurrentPickerRuntime();
  const mountedCid = props.mountedCid;
  const instanceStateKey = useMemo(
    () => (instancePath ?? []).map((f) => `${f.repeatedTemplateId}:${f.instanceKey}`).join('/'),
    [instancePath],
  );
  const nodeState = useMemo<NodeRuntimeState>(
    () => createTemplateNodeRuntimeState(props.node, instanceStateKey),
    [props.node, instanceStateKey],
  );

  const propsProgram = props.node.propsProgram;
  const metaProgram = props.node.metaProgram;
  const isStatic = useMemo(
    () =>
      propsProgram.kind === 'static' &&
      Object.keys(metaProgram).every((key) => {
        const v = metaProgram[key as keyof typeof metaProgram];
        return !v || (v as { kind?: string }).kind !== 'dynamic';
      }),
    [propsProgram, metaProgram],
  );

  const getNodeResolution = () => ({
    meta: runtime.resolveNodeMeta(props.node, props.scope, nodeState),
    resolvedProps: runtime.resolveNodeProps(props.node, props.scope, nodeState),
  });
  const subscribe = useMemo(
    () =>
      isStatic
        ? () => () => undefined
        : (listener: () => void) =>
            props.scope.store?.subscribe((change: ScopeChange) => {
              const metaHit = scopeChangeHitsDependencies(change, nodeState.metaDependencies);
              const propsHit = scopeChangeHitsDependencies(change, nodeState.propsDependencies);

              if (metaHit || propsHit) {
                listener();
              }
            }) ?? (() => undefined),
    [isStatic, props.scope, nodeState],
  );
  const getSnapshot = useMemo(
    () => (isStatic ? () => null : () => props.scope.store?.getLastChange() ?? null),
    [isStatic, props.scope],
  );

  const { meta: baseMeta, resolvedProps: baseResolvedProps } = useSyncExternalStoreWithSelector(
    subscribe,
    getSnapshot,
    getSnapshot,
    getNodeResolution,
    (
      prev: { meta: ResolvedNodeMeta; resolvedProps: ResolvedNodeProps } | null,
      next: { meta: ResolvedNodeMeta; resolvedProps: ResolvedNodeProps },
    ) => {
      if (!prev) return false;
      return prev.meta === next.meta && prev.resolvedProps.value === next.resolvedProps.value;
    },
  );

  const nodeClassAliases = props.node.classAliasesPlan?.aliases;
  const hasNodeClassAliases = Boolean(nodeClassAliases);
  const hasParentClassAliases = Boolean(parentClassAliases);
  const mergedClassAliases = useMemo(
    () =>
      hasParentClassAliases || hasNodeClassAliases
        ? mergeClassAliases(parentClassAliases, nodeClassAliases)
        : undefined,
    [hasNodeClassAliases, hasParentClassAliases, parentClassAliases, nodeClassAliases],
  );
  const resolvedMeta = useMemo(() => {
    const resolvedClassName = mergedClassAliases
      ? resolveClassAliases(baseMeta.className, mergedClassAliases)
      : baseMeta.className;
    const resolvedFrameClassName = mergedClassAliases
      ? resolveClassAliases(baseMeta.frameClassName, mergedClassAliases)
      : baseMeta.frameClassName;
    const nextMeta =
      resolvedClassName !== baseMeta.className || resolvedFrameClassName !== baseMeta.frameClassName
        ? {
            ...baseMeta,
            className: resolvedClassName,
            frameClassName: resolvedFrameClassName,
          }
        : baseMeta;

    return nextMeta.cid === mountedCid ? nextMeta : { ...nextMeta, cid: mountedCid };
  }, [baseMeta, mergedClassAliases, mountedCid]);

  const activeActionScope = props.actionScope;
  const activeComponentRegistry = props.componentRegistry;
  const renderScope = props.scope;
  const templateNode = props.node;
  const renderFragment = props.renderFragment;
  const finalResolvedMeta = resolvedMeta;
  const sourceActionContext = useMemo(
    () => ({
      actionScope: activeActionScope,
      componentRegistry: activeComponentRegistry,
      form: currentForm,
      page: currentPage,
      surfaceRuntime: currentSurfaceRuntime,
    }),
    [activeActionScope, activeComponentRegistry, currentForm, currentPage, currentSurfaceRuntime],
  );
  const resolvedComponentProps = useNodeSourceProps(
    templateNode,
    baseResolvedProps.value,
    renderScope,
    sourceActionContext,
  );
  const nodeInstance = useMemo(
    () =>
      createNodeInstance({
        templateNode,
        scope: renderScope,
        state: nodeState,
        cid: finalResolvedMeta.cid,
        instancePath,
        mounted: true,
      }),
    [templateNode, renderScope, nodeState, finalResolvedMeta.cid, instancePath],
  );

  useNodeDebugData(
    activeComponentRegistry,
    finalResolvedMeta.cid,
    nodeInstance,
    renderScope,
    finalResolvedMeta,
    resolvedComponentProps,
    currentForm,
  );

  const helpers = useMemo(
    () =>
      createRendererHelpers(
        {
          runtime,
          scope: renderScope,
          actionScope: activeActionScope,
          componentRegistry: activeComponentRegistry,
          form: currentForm,
          page: currentPage,
          surfaceRuntime: currentSurfaceRuntime,
          picker: currentPickerRuntime,
          nodeInstance,
        },
        (renderInput, options) =>
          renderFragment(renderInput, {
            ...options,
            ownerNodeInstance: options?.ownerNodeInstance ?? nodeInstance,
          }),
      ),
    [
      runtime,
      renderScope,
      activeActionScope,
      activeComponentRegistry,
      currentForm,
      currentPage,
      currentSurfaceRuntime,
      currentPickerRuntime,
      nodeInstance,
      renderFragment,
    ],
  );
  const lifecycleActions = templateNode.lifecycleActions;
  const eventPlans = templateNode.eventPlans;
  const reactionPlans = templateNode.reactionPlans;
  const nodeRegions = templateNode.regions;

  const events = useMemo(() => {
    return Object.fromEntries(
      Object.entries(eventPlans).map(([key, action]) => {
        if (!isCompiledActionProgram(action)) {
          return [key, undefined];
        }

        return [
          key,
          (
            event?: unknown,
            eventContext?: Partial<import('@nop-chaos/flux-core').ActionContext>,
          ) => {
            const dispatchScope = eventContext?.scope ?? nodeInstance.scope;
            const normalizedEvent = createNormalizedActionEvent(event);
            applySchemaDrivenPrevention({
              program: action,
              normalizedEvent,
              scope: dispatchScope,
              evaluateCompiled: helpers.evaluateCompiled,
            });
            return helpers.dispatch(action, {
              ...eventContext,
              scope: dispatchScope,
              nodeInstance: eventContext?.nodeInstance ?? nodeInstance,
              event: normalizedEvent,
            });
          },
        ];
      }),
    );
  }, [eventPlans, helpers, nodeInstance]);

  const regions = useMemo(() => {
    return Object.fromEntries(
      Object.entries(nodeRegions).map(([key, region]) => {
        const params = region.params;
        const regionIsolate = region.isolate;

        function instantiateRegion(options?: import('@nop-chaos/flux-core').RenderFragmentOptions) {
          const rawBindings = options?.bindings;

          if (params && params.length > 0 && rawBindings) {
            const parentScope = options?.scope ?? renderScope;
            const currentScopeData =
              (parentScope.readVisible?.() as Record<string, unknown> | undefined) ?? {};
            const outerSlotFrame = readSlotFrame(currentScopeData);
            const slotFrame = buildSlotFrame(rawBindings, outerSlotFrame);
            return renderFragment(region.node, {
              ...options,
              actionScope: options?.actionScope ?? activeActionScope,
              componentRegistry: options?.componentRegistry ?? activeComponentRegistry,
              bindings: { [SLOT_KEY]: slotFrame },
              isolate: options?.isolate ?? regionIsolate,
              ownerNodeInstance: options?.ownerNodeInstance ?? nodeInstance,
            });
          }

          return renderFragment(region.node, {
            ...options,
            actionScope: options?.actionScope ?? activeActionScope,
            componentRegistry: options?.componentRegistry ?? activeComponentRegistry,
            ownerNodeInstance: options?.ownerNodeInstance ?? nodeInstance,
          });
        }

        return [
          key,
          {
            key,
            templateNode: region.node,
            params,
            render: instantiateRegion,
          },
        ];
      }),
    );
  }, [
    activeActionScope,
    activeComponentRegistry,
    nodeRegions,
    nodeInstance,
    renderFragment,
    renderScope,
  ]);

  // Reaction channel: one lazy proxy per `kind: 'reaction'` field. Proxy
  // identity is stable across re-renders; `useLayoutEffect` activates (creating
  // the real handle via `runtime.registerRendererReaction`) and cleanup
  // disposes. The layout-effect timing guarantees that by the time child
  // components' `useEffect` runs (and may call `handle.dispatch()`), the real
  // handle already exists. StrictMode mount→unmount→mount is handled by
  // `__activate` re-creating the real handle and draining buffered calls.
  const reactionProxyEntries = useMemo<
    {
      key: string;
      proxy: ReactionHandleProxy;
    }[]
  >(() => {
    if (!reactionPlans) {
      return EMPTY_REACTION_PROXY_ENTRIES;
    }
    return Object.keys(reactionPlans).map((key) => ({
      key,
      proxy: createReactionHandleProxy(),
    }));
  }, [reactionPlans]);

  const reactions = useMemo<Readonly<Record<string, ReactionHandle>>>(() => {
    if (reactionProxyEntries.length === 0) {
      return EMPTY_REACTIONS;
    }
    const entries: Record<string, ReactionHandle> = {};
    for (const entry of reactionProxyEntries) {
      entries[entry.key] = entry.proxy;
    }
    return entries;
  }, [reactionProxyEntries]);

  useLayoutEffect(() => {
    if (reactionProxyEntries.length === 0) {
      return;
    }
    for (const entry of reactionProxyEntries) {
      const plan = reactionPlans![entry.key];
      entry.proxy.__activate(() =>
        runtime.registerRendererReaction({
          id: `${templateNode.id}:${entry.key}`,
          compiledReactionPlan: plan,
          scope: nodeInstance.scope,
          dispatch: (action, ctx) =>
            helpers.dispatch(action, {
              ...ctx,
              scope: ctx?.scope ?? nodeInstance.scope,
              nodeInstance: ctx?.nodeInstance ?? nodeInstance,
            }),
        }),
      );
    }
    return () => {
      for (const entry of reactionProxyEntries) {
        entry.proxy.__dispose();
      }
    };
  }, [reactionProxyEntries, reactionPlans, runtime, helpers, nodeInstance, templateNode.id]);

  // Adjudication P2-F: this container literal is rebuilt every render by
  // design — harmless micro-allocation. The only consumer spreads it
  // field-by-field onto <Comp>, every field above is identity-stable
  // (useMemo/selector), and downstream renderers are plain function
  // components without props comparison, so memoizing the container would be
  // an unobservable no-op (plan 637).
  const componentProps: RendererComponentProps = {
    id: templateNode.id,
    path: templateNode.templatePath,
    // M3 (plan 2026-11-27-mmr-m3 Phase 3): the props-assembly row carrying the
    // former #7 `schema` projection is deleted with the public contract
    // member — TemplateNode.schema remains a compile-artifact-internal field.
    templateNode,
    node: nodeInstance,
    props: resolvedComponentProps,
    meta: finalResolvedMeta,
    regions,
    events,
    reactions,
    helpers,
  };

  const ResolvedComp = resolveRendererComponent(
    templateNode.component.definition,
    templateNode.snapshotId,
  );
  if (!ResolvedComp) {
    // M1a Phase 2: the definition reference replaced the embedded callable.
    // A definition without an installed binding is a registration-assembly
    // bug, not a render-time soft state — throw so the root error boundary
    // surfaces it instead of React crashing on an undefined element type.
    throw new Error(
      `No installed component for renderer "${templateNode.rendererType}" (type "${templateNode.type}"). ` +
        'Register it via installBindings/createDefaultRegistry with a RendererBinding.',
    );
  }
  // Renderer components return the React-agnostic `RendererRenderOutput`;
  // this is the single render-path bridge to the JSX component type.
  const Comp = ResolvedComp as unknown as React.ComponentType<RendererComponentProps>;
  const lifecycleActionsValue = lifecycleActions
    ? {
        onMount: lifecycleActions.onMount,
        onUnmount: lifecycleActions.onUnmount,
      }
    : undefined;

  useNodeLifecycleActions({
    lifecycleActions: lifecycleActionsValue,
    helpers,
    nodeInstance,
    enabled:
      finalResolvedMeta.when !== false && finalResolvedMeta.visible && !finalResolvedMeta.hidden,
  });

  // RM-7 (plan 609): read the field name from the resolved props bag (same
  // channel as the frame) instead of the raw retained schema. Expression-form
  // names now contribute their evaluated result rather than the raw string.
  const resolvedName = resolvedComponentProps.name;
  const fieldName = typeof resolvedName === 'string' ? resolvedName : undefined;
  const isFieldHidden = Boolean(!finalResolvedMeta.visible || finalResolvedMeta.hidden);
  const hiddenOwner = currentForm ?? currentValidationScope;

  useEffect(() => {
    if (!hiddenOwner || !fieldName) {
      return;
    }

    hiddenOwner.notifyFieldHidden(fieldName, isFieldHidden);

    return () => {
      hiddenOwner.notifyFieldHidden(fieldName, false);
    };
  }, [hiddenOwner, fieldName, isFieldHidden]);

  if (finalResolvedMeta.when === false || !finalResolvedMeta.visible || finalResolvedMeta.hidden) {
    return null;
  }

  const element = <Comp {...componentProps} />;

  const content = (
    <NodeFrameWrapper
      templateNode={props.node}
      definitionWrap={props.node.component.definition.wrap}
      definitionFrameWrap={props.node.component.definition.frameWrap}
      resolvedMeta={finalResolvedMeta}
      resolvedPropsValue={resolvedComponentProps}
      regions={regions}
      dispatchAction={(action) =>
        helpers.dispatch(action, { scope: nodeInstance.scope, nodeInstance })
      }
    >
      {element}
    </NodeFrameWrapper>
  );

  return (
    <NodeRendererProviders
      templateNode={props.node}
      nodeInstance={nodeInstance}
      actionScope={activeActionScope}
      provideActionScope={
        props.node.component.definition.actionScopePolicy !== 'new' &&
        (Boolean(props.node.importsPlan?.preparedImports.length) ||
          Boolean(
            props.node.namedActionPlans && Object.keys(props.node.namedActionPlans).length > 0,
          ))
      }
      componentRegistry={activeComponentRegistry}
      importFrame={props.importFrame}
      scope={renderScope}
      classAliases={mergedClassAliases}
    >
      {content}
    </NodeRendererProviders>
  );
});
