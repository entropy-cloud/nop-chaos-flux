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
  ScopeRef,
  TemplateNode,
} from '@nop-chaos/flux-core';
import { mergeClassAliases, resolveClassAliases, shallowEqual } from '@nop-chaos/flux-core';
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
import { createNodeResolutionFallbackSubscribe } from './node-resolution-fallback-subscribe.js';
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
import { useWatchSelection } from './use-watch-selection.js';

function isCompiledActionProgram(
  action: import('@nop-chaos/flux-core').CompiledActionProgram | undefined,
): action is import('@nop-chaos/flux-core').CompiledActionProgram {
  return Boolean(action);
}

/**
 * WI7 internal structural view: the ScopeView `computed` extension attached by
 * flux-runtime's state-kernel module (design §2.2). Not a public export —
 * resolved structurally off the scope object; `undefined` results mean the
 * store carries no kernel and the caller falls back.
 */
interface NodeResolutionComputed {
  get(): NodeResolution;
  subscribe(listener: () => void): () => void;
}

interface ScopeComputedView {
  computed?(
    fn: () => NodeResolution,
    equals?: (a: NodeResolution, b: NodeResolution) => boolean,
  ): NodeResolutionComputed | undefined;
}

type NodeResolution = { meta: ResolvedNodeMeta; resolvedProps: ResolvedNodeProps };

// `ResolvedNodeMeta.changed` is resolveNodeMeta's internal reuse signal — the
// reuse branch mutates it on every re-resolution (characterization: this is
// what makes meta identity flip-flop), so it must not participate in the
// renderer-facing stability decision.
function metaContent(meta: ResolvedNodeMeta): Omit<ResolvedNodeMeta, 'changed'> {
  const { changed: _changed, ...content } = meta;
  return content;
}

function nodeResolutionEquals(prev: NodeResolution, next: NodeResolution): boolean {
  return (
    shallowEqual(metaContent(prev.meta), metaContent(next.meta)) &&
    shallowEqual(
      prev.resolvedProps.value as Record<string, unknown>,
      next.resolvedProps.value as Record<string, unknown>,
    )
  );
}

// WI5 migration: module-level stable identity so the watch-bridge selection
// cache does not reset per render (the former inline eq lambda did).
function nodeResolutionSelectionEquals(
  prev: NodeResolution | null,
  next: NodeResolution,
): boolean {
  if (!prev) return false;
  return prev.meta === next.meta && prev.resolvedProps.value === next.resolvedProps.value;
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

  // WI7 (design §2.4 DerivedCell): props/meta resolution moves onto the
  // ScopeView `computed` channel with an explicit equals, replacing the
  // hand-written dependency-hit filter over the full-store
  // subscription. The equals merges the two legacy pruning layers
  // (`_lastPropsResult` shallowEqual reuse + the selector eq below) into one
  // explicit predicate: meta shallowEqual (characterization: meta identity
  // flip-flops every other re-resolution, so reference equality would
  // notify half the time even on content-identical re-resolutions) and
  // resolvedProps.value shallowEqual. Scopes whose store carries no kernel
  // (form/page adapter stores) get `undefined` here and fall back to the
  // legacy dependency-filtered subscription (extracted module) below, so the
  // adapter-scope hot path keeps its exact zero-recompute contract.
  const resolutionComputed = useMemo(() => {
    if (isStatic) {
      return undefined;
    }
    // CF-1 (docs/bugs/181): row/item cells sit on kernel-owning isolated
    // scopes; their computed subscriptions interact with the payload re-sync
    // path. Gate them to the fallback channel.
    if ((props.scope as { source?: string }).source === 'row') {
      return undefined;
    }
    const computed = (props.scope as ScopeComputedView).computed;
    if (typeof computed !== 'function') {
      return undefined;
    }
    const cell = computed.call(props.scope, () => ({
      meta: runtime.resolveNodeMeta(props.node, props.scope, nodeState),
      resolvedProps: runtime.resolveNodeProps(props.node, props.scope, nodeState),
    }), nodeResolutionEquals);
    if (!cell) {
      return undefined;
    }
    // Reference-stable snapshot view: the kernel recomputes lazily (also while
    // the computed has no active kernel entry yet, e.g. between render and
    // subscribe), and equal recomputes produce equal-content fresh objects.
    // Applying the same explicit equals at the snapshot boundary keeps
    // `getSnapshot()` referentially stable — the exact `_lastPropsResult`
    // reuse semantics this migration replaces, now carried by the explicit
    // equals end to end.
    let cached: NodeResolution | undefined;
    return {
      get() {
        const next = cell.get();
        if (cached !== undefined && nodeResolutionEquals(cached, next)) {
          return cached;
        }
        cached = next;
        return cached;
      },
      subscribe(listener: () => void) {
        return cell.subscribe(listener);
      },
    };
  }, [isStatic, props.scope, props.node, nodeState, runtime]);

  const getNodeResolution = () =>
    resolutionComputed
      ? resolutionComputed.get()
      : {
          meta: runtime.resolveNodeMeta(props.node, props.scope, nodeState),
          resolvedProps: runtime.resolveNodeProps(props.node, props.scope, nodeState),
        };
  // eslint-disable-next-line react-hooks/preserve-manual-memoization -- WI7: the subscribe memo bridges the kernel computed channel and the legacy filtered fallback (extracted module); identity is hand-memoized via the deps below
  const subscribe = useMemo<(listener: () => void) => () => void>(() => {
    if (isStatic) {
      return () => () => undefined;
    }
    if (resolutionComputed) {
      return (listener: () => void) => resolutionComputed.subscribe(listener);
    }
    // Fallback (no kernel on the store — form/page adapter scopes): keep the
    // legacy dependency-hit filter verbatim (extracted module) so unrelated
    // writes still skip props/meta recomputation on this hot path.
    return createNodeResolutionFallbackSubscribe(props.scope, nodeState);
  }, [isStatic, resolutionComputed, props.scope, nodeState]);
  // Snapshot token: on the computed channel it IS the resolution value; on the
  // fallback channel it stays the lastChange token (selector output is derived
  // in getNodeResolution, exactly as before the migration).
  const getSnapshot = useMemo<() => NodeResolution | null>(
    () =>
      isStatic
        ? () => null
        : resolutionComputed
          ? () => resolutionComputed.get()
          : () => (props.scope.store?.getLastChange() ?? null) as NodeResolution | null,
    [isStatic, resolutionComputed, props.scope],
  );

  const { meta: baseMeta, resolvedProps: baseResolvedProps } = useWatchSelection(
    subscribe,
    getSnapshot,
    getNodeResolution,
    nodeResolutionSelectionEquals,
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
