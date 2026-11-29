import React, { memo } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import type { RendererBindingInput } from '@nop-chaos/flux-react';
import { toRendererBindings } from '@nop-chaos/flux-react';
import type {
  ActionContextPicker,
  PageRuntime,
  RendererComponentProps,
  RendererRuntime,
  SurfaceRuntime,
} from '@nop-chaos/flux-core';

import { createSchemaRenderer } from '../schema-renderer.js';
import { env, pageRenderer, textRenderer } from '../test-support-core.js';
import {
  useCurrentPage,
  useCurrentPickerRuntime,
  usePageAmbientContexts,
} from '../context-hooks.js';
import { useCurrentValidationScope } from '../hooks/use-form-hooks.js';
import {
  PageContext,
  PickerRuntimeContext,
  RuntimeContext,
  ValidationContext,
} from '../contexts.js';
import { PageAmbientProvider } from '../page-ambient-provider.js';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';

const formulaCompiler = createFormulaCompiler();

// Stable human-readable identity labels for object members across renders —
// the discriminating probes assert identity movement, not deep equality.
// Counters live inside the factory closure (not module-top mutable state).
const label = (() => {
  const objectIds = new WeakMap<object, number>();
  let nextObjectId = 1;
  return (value: unknown): string => {
    if (value === undefined) {
      return 'none';
    }
    if (value !== null && typeof value === 'object') {
      let id = objectIds.get(value);
      if (id === undefined) {
        id = nextObjectId;
        nextObjectId += 1;
        objectIds.set(value, id);
      }
      return `#${id}`;
    }
    return String(value);
  };
})();

// Members are pass-through values for the provider discrimination — the net
// never invokes runtime behavior on them, so minimal casts are sufficient.
function stubRuntime(): RendererRuntime {
  return {} as unknown as RendererRuntime;
}
function stubPage(): PageRuntime {
  return {} as unknown as PageRuntime;
}
function stubSurface(): SurfaceRuntime {
  return {} as unknown as SurfaceRuntime;
}
function stubPicker(): ActionContextPicker {
  return {} as unknown as ActionContextPicker;
}

// Red-first history: cases ①②③ were recorded red against this exact file
// before the aggregate existed (missing PageAmbientProvider/usePageAmbientContexts
// → load failure), while ④⑤ ran green against the granular topology and pinned
// the before-state baseline. The file is now the permanent green net.
function AggregateProbe(props: { renders: number[]; valueRefs: unknown[] }) {
  const ambient = usePageAmbientContexts();
  props.renders.push(props.renders.length + 1);
  props.valueRefs.push(ambient);
  return (
    <span data-testid="aggregate-probe">
      {`runtime=${label(ambient?.runtime)};page=${label(ambient?.page)};surface=${label(ambient?.surfaceRuntime)}`}
    </span>
  );
}

const MemoAggregateProbe = memo(AggregateProbe);

const PageOnlyProbe = memo(function PageOnlyProbe(props: { renders: number[] }) {
  const page = useCurrentPage();
  props.renders.push(props.renders.length + 1);
  return <span data-testid="page-only-probe">{`page=${label(page)}`}</span>;
});

describe('ambient context convergence discrimination net', () => {
  it('① aggregate members sync identity per mutated channel and consumers re-render', () => {
    const renders: number[] = [];
    const valueRefs: unknown[] = [];
    const rtA = stubRuntime();
    const pageA = stubPage();
    const surfaceA = stubSurface();
    const rtB = stubRuntime();
    const pageB = stubPage();
    const surfaceB = stubSurface();

    const tree = (runtime: RendererRuntime, page: PageRuntime, surface: SurfaceRuntime) => (
      <PageAmbientProvider runtime={runtime} page={page} surfaceRuntime={surface}>
        <AggregateProbe renders={renders} valueRefs={valueRefs} />
      </PageAmbientProvider>
    );

    const view = render(tree(rtA, pageA, surfaceA));
    expect(screen.getByTestId('aggregate-probe').textContent).toBe(
      `runtime=${label(rtA)};page=${label(pageA)};surface=${label(surfaceA)}`,
    );

    view.rerender(tree(rtB, pageB, surfaceB));
    // Identity-sync: every mutated member is visible to the aggregate consumer
    // after a single provider re-render.
    expect(screen.getByTestId('aggregate-probe').textContent).toBe(
      `runtime=${label(rtB)};page=${label(pageB)};surface=${label(surfaceB)}`,
    );
    expect(renders.length).toBe(2);
  });

  it('② granular-only consumers get zero re-render on unrelated aggregate member change', () => {
    const granularRenders: number[] = [];
    const aggregateRenders: number[] = [];
    const valueRefs: unknown[] = [];
    const rtA = stubRuntime();
    const rtB = stubRuntime();
    const pageA = stubPage();
    const surfaceA = stubSurface();
    const surfaceB = stubSurface();

    const tree = (runtime: RendererRuntime, surface: SurfaceRuntime) => (
      <RuntimeContext value={runtime}>
        <PageContext value={pageA}>
          <PageAmbientProvider runtime={runtime} page={pageA} surfaceRuntime={surface}>
            <PageOnlyProbe renders={granularRenders} />
            <AggregateProbe renders={aggregateRenders} valueRefs={valueRefs} />
          </PageAmbientProvider>
        </PageContext>
      </RuntimeContext>
    );

    const view = render(tree(rtA, surfaceA));
    expect(granularRenders.length).toBe(1);

    // Mutate ONLY the surfaceRuntime member; the granular PageContext channel
    // keeps its value. The memo-boundaried granular-only consumer must see ZERO
    // re-renders (non-coarsening), while the aggregate consumer observes the
    // changed member.
    view.rerender(tree(rtB, surfaceB));
    expect(granularRenders.length).toBe(1);
    expect(screen.getByTestId('page-only-probe').textContent).toBe(`page=${label(pageA)}`);
    expect(screen.getByTestId('aggregate-probe').textContent).toContain(
      `surface=${label(surfaceB)}`,
    );
  });

  it('③ aggregate value identity stays stable when provider re-renders with identical members', () => {
    const renders: number[] = [];
    const valueRefs: unknown[] = [];
    const rtA = stubRuntime();
    const pageA = stubPage();
    const surfaceA = stubSurface();

    const tree = (
      <PageAmbientProvider runtime={rtA} page={pageA} surfaceRuntime={surfaceA}>
        <MemoAggregateProbe renders={renders} valueRefs={valueRefs} />
      </PageAmbientProvider>
    );
    const view = render(tree);
    view.rerender(tree);
    view.rerender(tree);

    // Provider re-rendered three times with identical member identities: the
    // aggregate value reference must not churn, and a memo'd context consumer
    // subscribed only to the aggregate must not re-render at all.
    expect(valueRefs.length).toBe(1);
    expect(valueRefs[0]).toBeTruthy();
    expect(renders.length).toBe(1);
  });

  it('④ nested ≥2-level tree: instancePath and classAliases per-level equivalence', () => {
    const captured: {
      level: string;
      className: string | undefined;
    }[] = [];

    const ambientNodeRenderer: RendererBindingInput = {
      type: 'ambient-node-probe',
      slots: {},
      component: function AmbientNodeProbe(props: RendererComponentProps<any>) {
        captured.push({
          level: String(props.id),
          className: props.meta.className,
        });
        return (
          <span
            data-testid={`probe-${props.id}`}
            data-instance-path={JSON.stringify(props.node.instancePath ?? null)}
          >
            {props.meta.className ?? ''}
          </span>
        );
      },
    };

    const depthNodeRenderer: RendererBindingInput = {
      type: 'depth-node',
      slots: {
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
        },
      },
      component: function DepthNodeProbe(props: RendererComponentProps<any>) {
        captured.push({
          level: String(props.id),
          className: props.meta.className,
        });
        const deeperPath = [
          ...(props.node.instancePath ?? []),
          { repeatedTemplateId: `depth:${String(props.id)}`, instanceKey: 'inner' },
        ];
        return (
          <div
            data-testid={`depth-${props.id}`}
            data-instance-path={JSON.stringify(props.node.instancePath ?? null)}
          >
            {(props.regions.body?.render({ instancePath: deeperPath }) ??
              null) as unknown as React.ReactNode}
          </div>
        );
      },
    };

    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([pageRenderer, textRenderer, ambientNodeRenderer, depthNodeRenderer]),
    );

    render(
      <SchemaRenderer
        schemaUrl="test://ambient-convergence/nested"
        schema={{
          type: 'page',
          classAliases: { outer: 'page-outer' },
          body: [
            {
              type: 'depth-node',
              id: 'depth-a',
              className: 'outer inner',
              classAliases: { outer: 'container-outer', inner: 'container-inner' },
              body: [
                {
                  type: 'depth-node',
                  id: 'depth-b',
                  className: 'outer inner',
                  classAliases: { inner: 'probe-inner' },
                  body: [
                    {
                      type: 'ambient-node-probe',
                      id: 'leaf',
                      className: 'outer inner leaf',
                    },
                  ],
                },
              ],
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    // Per-level instancePath equivalence: each depth level extends the path by
    // exactly its own frame; the leaf sees the full two-frame chain.
    expect(screen.getByTestId('depth-depth-a').getAttribute('data-instance-path')).toBe('null');
    expect(screen.getByTestId('depth-depth-b').getAttribute('data-instance-path')).toBe(
      JSON.stringify([{ repeatedTemplateId: 'depth:depth-a', instanceKey: 'inner' }]),
    );
    expect(screen.getByTestId('probe-leaf').getAttribute('data-instance-path')).toBe(
      JSON.stringify([
        { repeatedTemplateId: 'depth:depth-a', instanceKey: 'inner' },
        { repeatedTemplateId: 'depth:depth-b', instanceKey: 'inner' },
      ]),
    );

    // Per-level classAliases shadowing equivalence: deeper alias definitions
    // shadow same-key outer ones (mergeClassAliases `{...parent, ...child}`).
    expect(captured.find((entry) => entry.level === 'depth-a')?.className).toBe(
      'container-outer container-inner',
    );
    expect(captured.find((entry) => entry.level === 'depth-b')?.className).toBe(
      'container-outer probe-inner',
    );
    expect(captured.find((entry) => entry.level === 'leaf')?.className).toBe(
      'container-outer probe-inner leaf',
    );
  });

  it('⑤ retained granular channels keep nearest-boundary semantics (validation scope / picker)', () => {
    const seen: { level: string; validation: string; picker: string }[] = [];
    const nestedOwner = { ownerId: 'nested-validation-owner' } as never;
    const nestedPicker = stubPicker();

    function BoundaryProbe(props: RendererComponentProps<any>) {
      const validationScope = useCurrentValidationScope();
      const picker = useCurrentPickerRuntime();
      seen.push({
        level: String(props.id),
        validation: label(validationScope),
        picker: label(picker),
      });
      return <span data-testid={`boundary-${props.id}`} />;
    }

    function OwnerBoundary(props: RendererComponentProps<any>) {
      return (
        <ValidationContext value={nestedOwner}>
          <PickerRuntimeContext value={nestedPicker}>
            {(props.regions.body?.render() ?? null) as unknown as React.ReactNode}
          </PickerRuntimeContext>
        </ValidationContext>
      );
    }

    const boundaryProbeRenderer: RendererBindingInput = {
      type: 'boundary-probe',
      slots: {},
      component: BoundaryProbe,
    };

    const ownerBoundaryRenderer: RendererBindingInput = {
      type: 'owner-boundary',
      slots: {
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
        },
      },
      component: OwnerBoundary,
    };

    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([
        pageRenderer,
        textRenderer,
        boundaryProbeRenderer,
        ownerBoundaryRenderer,
      ]),
    );

    render(
      <SchemaRenderer
        schemaUrl="test://ambient-convergence/boundaries"
        schema={{
          type: 'page',
          body: [
            { type: 'boundary-probe', id: 'outer' },
            {
              type: 'owner-boundary',
              body: [{ type: 'boundary-probe', id: 'inner' }],
            },
          ],
        }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    // The probe outside the boundary sees the page-level validation owner
    // (provided by the real SchemaRenderer chain) and no picker; the probe
    // inside sees the nearest-boundary owner/picker. This pins the retained
    // granular channels that the consumer-side convergence must not flatten.
    const outer = seen.find((entry) => entry.level === 'outer');
    const inner = seen.find((entry) => entry.level === 'inner');
    expect(outer).toBeTruthy();
    expect(inner).toBeTruthy();
    expect(outer!.picker).toBe(label(undefined));
    expect(inner!.picker).toBe(label(nestedPicker));
    expect(outer!.validation).not.toBe(label(nestedOwner));
    expect(outer!.validation).not.toBe(label(undefined));
    expect(inner!.validation).toBe(label(nestedOwner));
  });
});
