import React from 'react';
import type {
  BaseSchema,
  RendererDefinition,
  RendererRegistry,
} from '@nop-chaos/flux-core';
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

/** Drill through context Provider chains to the host element, then stamp. */
function stampRenderedRoot(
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
    const stampedChildren = stampRenderedRoot(children, rendererType);
    if (stampedChildren === children) return output;
    return React.cloneElement(output as React.ReactElement<Record<string, unknown>>, {
      children: stampedChildren,
    });
  }
  // Component-element root (e.g. ui Button/Badge): clone-stamp; pass-through
  // components land it on the DOM, non-pass-through components silently drop
  // it (harmless).
  if ((output.props as Record<string, unknown>)['data-renderer'] !== undefined) return output;
  return React.cloneElement(output as React.ReactElement<Record<string, unknown>>, {
    'data-renderer': rendererType,
  });
}

function invokeRendererComponent(
  component: unknown,
  componentProps: Record<string, unknown>,
): React.ReactElement | null {
  if (typeof component === 'function') {
    return (
      component as unknown as (p: Record<string, unknown>) => React.ReactElement | null
    )(componentProps);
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
 * meets its component. The WeakMap below is a **bootstrap cache** (plan
 * 2026-11-22-mmr-m1a Phase 2, roadmap §2.6): registration assembly, tests,
 * and snapshot-less fallback paths. The authoritative mapping is the
 * per-snapshot `Map<SnapshotId, Map<type, RendererBinding>>` that M2
 * introduces — M2 must state the conditions under which this WeakMap is
 * retired or demoted. This is the bindings-form successor of the former core
 * `registerRendererDefinitions` family (no equivalent old-signature entry is
 * kept). Renderers must resolve components through `resolveRendererComponent`
 * — the single-param form of M2's planned dual-param accessor — and never by
 * reading this WeakMap directly.
 */
const installedBindings = new WeakMap<RendererDefinition, InstalledBinding>();

export function installBindings(
  registry: RendererRegistry,
  bindings: readonly RendererBinding[],
): RendererRegistry {
  for (const binding of bindings) {
    registry.register(binding.definition);
    installedBindings.set(
      binding.definition,
      binding as unknown as InstalledBinding,
    );
  }
  return registry;
}

/**
 * Resolve the renderable component for a registered definition.
 *
 * Stamping semantics absorbed from the former `ensureRendererComponent`:
 * `wrap: true` field families render through the FieldFrame anchor and are
 * returned unstamped; everything else is wrapped once (memoized per
 * definition, so repeated resolves preserve component identity and no
 * remount storms occur) with the `data-renderer` root stamp.
 */
export function resolveRendererComponent(
  definition: RendererDefinition,
): RendererComponent<BaseSchema, Record<string, unknown>> | undefined {
  const binding = installedBindings.get(definition);
  if (!binding) return undefined;
  if (definition.wrap) return binding.component;

  let stamped = stampedComponents.get(definition);
  if (!stamped) {
    const rendererType: string = definition.type;
    const component = binding.component;
    stamped = (props) =>
      stampRenderedRoot(
        invokeRendererComponent(component, props as unknown as Record<string, unknown>),
        rendererType,
      );
    stampedComponents.set(definition, stamped);
  }
  return stamped;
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
export function toRendererBindings(
  entries: readonly RendererBindingInput[],
): RendererBinding[] {
  return entries.map((entry): RendererBinding => {
    if ('definition' in entry) return entry;
    const { component, ...definition } = entry;
    return { definition, component };
  });
}
