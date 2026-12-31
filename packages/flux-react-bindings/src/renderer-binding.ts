import React from 'react';
import type {
  BaseSchema,
  RendererDefinition,
  RendererRegistry,
  SnapshotId,
} from '@nop-chaos/flux-core';
import { getSnapshotRegistry } from '@nop-chaos/flux-core';
import type { RendererBinding, RendererComponent } from './react-contracts.js';

/**
 * DOM structure contract (renderer-markers-and-selectors.md "Universal Root
 * Anchors"): the root of the `component:` channel is drawn by the component
 * itself and the props channel cannot reach it — clone-stamp `data-renderer`
 * onto the rendered root (a component-provided value is never overridden;
 * Fragment / structural output is skipped). `wrap: true` field families are
 * NOT stamped here: their visible root is the FieldFrame (the frame root
 * carries the anchor triple), and stamping the inner root would produce a
 * double marker on the same node; a schema `frameWrap:false` that explicitly
 * opts out of the frame contract exempts the instance anchor accordingly
 * (registered in the audit cards).
 */
const REACT_PROVIDER_TYPE = Symbol.for('react.provider');
const REACT_CONTEXT_TYPE = Symbol.for('react.context');

function isContextProviderElement(output: React.ReactElement): boolean {
  const elementType = output.type as { $$typeof?: symbol } | string | symbol;
  return (
    typeof elementType === 'object' &&
    elementType !== null &&
    (elementType.$$typeof === REACT_PROVIDER_TYPE || elementType.$$typeof === REACT_CONTEXT_TYPE)
  );
}

/**
 * Drill through context Provider chains to the host element, then stamp.
 * Exported (as stampRendererRootElement) for the flux-react lazy-renderer
 * mechanism: a lazy renderer's output root only exists after the dynamic
 * chunk resolves, so the resolve-time clone-stamp on the Suspense boundary
 * cannot reach it — the post-load wrapper stamps at render time of the
 * resolved implementation component (FW-4 lazy plan).
 */
export function stampRendererRootElement(
  output: React.ReactElement | null,
  rendererType: string,
): React.ReactElement | null {
  if (!output || output.type === React.Fragment) return output;
  if (typeof output.type === 'string') {
    if ((output.props as Record<string, unknown>)['data-renderer'] !== undefined) {
      return output;
    }
    return React.cloneElement(output as React.ReactElement<Record<string, unknown>>, {
      'data-renderer': rendererType,
    });
  }
  if (isContextProviderElement(output)) {
    const children = (output.props as Record<string, unknown>).children;
    if (!React.isValidElement(children)) return output;
    const stampedChildren = stampRendererRootElement(children, rendererType);
    if (stampedChildren === children) return output;
    return React.cloneElement(output as React.ReactElement<Record<string, unknown>>, {
      children: stampedChildren,
    });
  }
  // Component-element root (e.g. ui Button/Badge): clone-stamp; pass-through
  // components land it on the DOM, non-pass-through components (e.g. Base UI
  // Tooltip.Root) silently drop it. For the dropping case, drill the
  // root-delegation chain so the anchor still reaches the visible root
  // (post-terminal audit B2): `props.render` (render-prop trigger pattern)
  // or a first child that itself delegates via `render` (Tooltip.Root →
  // TooltipTrigger). Content children (no render prop) are never stamped —
  // a fake renderer root inside the subtree would break [data-renderer]
  // targeting's one-root-per-instance assumption.
  if ((output.props as Record<string, unknown>)['data-renderer'] !== undefined) return output;
  const props = output.props as Record<string, unknown>;
  let result: React.ReactElement = React.cloneElement(
    output as React.ReactElement<Record<string, unknown>>,
    { 'data-renderer': rendererType },
  );
  const renderEl = props.render;
  if (React.isValidElement(renderEl)) {
    const stamped = stampRendererRootElement(renderEl, rendererType);
    if (stamped !== renderEl) {
      result = React.cloneElement(result as React.ReactElement<Record<string, unknown>>, {
        render: stamped,
      });
    }
    return result;
  }
  const children = props.children;
  const firstChild = Array.isArray(children)
    ? children.find((child): child is React.ReactElement => React.isValidElement(child))
    : React.isValidElement(children)
      ? children
      : undefined;
  if (firstChild && React.isValidElement((firstChild.props as Record<string, unknown>).render)) {
    const childProps = firstChild.props as Record<string, unknown>;
    const stampedRender = stampRendererRootElement(
      childProps.render as React.ReactElement,
      rendererType,
    );
    const stampedChild = React.cloneElement(
      firstChild as React.ReactElement<Record<string, unknown>>,
      { render: stampedRender },
    );
    result = React.cloneElement(result as React.ReactElement<Record<string, unknown>>, {
      children: Array.isArray(children)
        ? (children as unknown[]).map((child, index) => {
            const next = child === firstChild ? stampedChild : child;
            return React.isValidElement(next) && next.key === null
              ? // eslint-disable-next-line react/no-array-index-key -- rebuilt arrays must carry keys (Tooltip.Root/TooltipTrigger drill lands here — unkeyed children trip React's key warning); positional keys mirror the implicit-index reconciliation the source JSX array already had, so identity is preserved.
                React.cloneElement(next, { key: index })
              : next;
          })
        : stampedChild,
    });
  }
  return result;
}

function invokeRendererComponent(
  component: unknown,
  componentProps: Record<string, unknown>,
): React.ReactElement | null {
  if (typeof component === 'function') {
    return (component as unknown as (p: Record<string, unknown>) => React.ReactElement | null)(
      componentProps,
    );
  }
  const exotic = component as { render?: (p: unknown, ref?: unknown) => React.ReactElement | null };
  if (typeof exotic?.render === 'function') {
    return exotic.render(componentProps, (componentProps as { ref?: unknown }).ref);
  }
  return React.createElement(
    component as React.ComponentType<Record<string, unknown>>,
    componentProps,
  );
}

type InstalledBinding = RendererBinding<BaseSchema, Record<string, unknown>>;

/**
 * Installs bindings into a registry: the only place a `RendererDefinition`
 * meets its component. The WeakMap below is the **bootstrap cache** (plan
 * 2026-11-22-mmr-m1a Phase 2, roadmap §2.6): registration assembly, tests,
 * and snapshot-less trees only. The authoritative mapping is the
 * per-snapshot registry index (`getSnapshotRegistry`, flux-core snapshot
 * index — recorded by the compiler on every `compile()` call): a node with a
 * `snapshotId` resolves snapshot-scoped through {@link resolveRendererComponent}'s
 * dual-param form and never falls back to this WeakMap. Demotion condition
 * (roadmap §2.6, M2 Phase 2): all production compile paths produce
 * `snapshotId`, so the WeakMap is assembly-time/test-only — no read path
 * falls back to it once a snapshot id exists. Renderers must resolve
 * components through `resolveRendererComponent` — the single accessor — and
 * never by reading this WeakMap directly.
 *
 * Snapshot-index lifecycle (P1-MA1.1-001): entries recorded by the compiler on
 * every `compile()` call are released at the compiled tree's lifecycle endpoint
 * (schema-renderer effect cleanup). After release, snapshot-scoped resolution
 * through this module fails fast on the missing index entry — correct, since no
 * live tree references that snapshot anymore.
 */
const installedBindings = new WeakMap<RendererDefinition, InstalledBinding>();

export function installBindings(
  registry: RendererRegistry,
  bindings: readonly RendererBinding[],
): RendererRegistry {
  for (const binding of bindings) {
    registry.register(binding.definition);
    installedBindings.set(binding.definition, binding as unknown as InstalledBinding);
  }
  return registry;
}

/**
 * Resolve the renderable component for a registered definition.
 *
 * Dual-param accessor (M2 Phase 2, roadmap §2.6/§8.3 single entry): with a
 * `snapshotId`, resolution goes through the authoritative per-snapshot
 * registry index only — an unknown snapshot or a definition that is not the
 * one this snapshot's registry held for the type fails fast (cross-snapshot
 * resolution would mask compile/render registry drift; there is deliberately
 * no WeakMap fallback on this path). Without a `snapshotId` (hand-assembled
 * trees, tests, assembly-time probes) the bootstrap WeakMap resolves.
 *
 * Stamping semantics absorbed from the former `ensureRendererComponent`:
 * `wrap: true` field families render through the FieldFrame anchor and are
 * returned unstamped; everything else is wrapped once (memoized per
 * definition, so repeated resolves preserve component identity and no
 * remount storms occur) with the `data-renderer` root stamp.
 */
export function resolveRendererComponent(
  definition: RendererDefinition,
  snapshotId?: SnapshotId,
): RendererComponent<BaseSchema, Record<string, unknown>> | undefined {
  const binding = resolveInstalledBinding(definition, snapshotId);
  if (!binding) return undefined;
  if (definition.wrap) return binding.component;

  let stamped = stampedComponents.get(definition);
  if (!stamped) {
    const rendererType: string = definition.type;
    const component = binding.component;
    stamped = (props) =>
      stampRendererRootElement(
        invokeRendererComponent(component, props as unknown as Record<string, unknown>),
        rendererType,
      );
    stampedComponents.set(definition, stamped);
  }
  return stamped;
}

function resolveInstalledBinding(
  definition: RendererDefinition,
  snapshotId?: SnapshotId,
): InstalledBinding | undefined {
  if (snapshotId === undefined) {
    return installedBindings.get(definition);
  }

  const registry = getSnapshotRegistry(snapshotId);
  if (!registry) {
    throw new Error(
      `Unknown snapshot ${snapshotId}: no registry recorded for it (compile-time ` +
        'index miss). Snapshot-scoped component resolution never falls back to ' +
        'the bootstrap WeakMap.',
    );
  }

  const snapshotDefinition = registry.get(definition.type);
  if (snapshotDefinition !== definition) {
    throw new Error(
      `Snapshot ${snapshotId} does not hold the definition passed for type ` +
        `"${definition.type}" (registry drift between compile and render). ` +
        'Resolution is snapshot-scoped; cross-snapshot lookups fail fast.',
    );
  }

  return installedBindings.get(definition);
}

const stampedComponents = new WeakMap<
  RendererDefinition,
  RendererComponent<BaseSchema, Record<string, unknown>>
>();

/**
 * Pairs a bare definition with a component into a `RendererBinding`. Exists
 * so call sites that register a definition without the package-level
 * bindings array stay explicit about the pairing.
 *
 * Erased on purpose (S = BaseSchema): concrete-schema definitions carry
 * S-generic members (`authoringTransform`, `ValidationContributor<S>`) that
 * measure S invariantly across instantiations, so a generic return would
 * force every package-level bindings array back into `as` casts — exactly the
 * casts the former `RegisteredRendererDefinition` aggregates needed.
 */
export function bindComponent(
  definition: RendererDefinition,
  component: RendererComponent,
): RendererBinding {
  return { definition, component };
}

/**
 * Inline definition+component pair as accepted by {@link toRendererBindings}.
 * Test/assembly shape only — production packages export explicit
 * `xxxRendererBindings` arrays built with {@link bindComponent}.
 */
export type RendererBindingInput =
  | RendererBinding
  | (RendererDefinition & { component: RendererComponent });

/**
 * Normalizes a mixed list of pre-built bindings and inline
 * definition+component pairs into a `RendererBinding[]`. Assembly/test
 * bridge: keeps ad-hoc call sites (tests, demos) readable while the
 * registration surface itself stays bindings-only.
 */
export function toRendererBindings(entries: readonly RendererBindingInput[]): RendererBinding[] {
  return entries.map((entry): RendererBinding => {
    if ('definition' in entry) return entry;
    const { component, ...definition } = entry;
    return { definition, component };
  });
}
