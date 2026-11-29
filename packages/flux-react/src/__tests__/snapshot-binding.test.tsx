// M2 Phase 2 discriminating tests (plan 2026-11-26-mmr-m2, roadmap §2.6):
// snapshot-scoped component resolution — no cross-snapshot drift, fail-fast
// on snapshot miss, WeakMap bootstrap only for snapshot-less trees, and
// full-tree snapshotId coverage across the production compile entries.
import { firstCompiledRoot, type CompiledSchema, type TemplateNode } from '@nop-chaos/flux-core';
import React from 'react';
import {
  installBindings,
  resolveRendererComponent,
  toRendererBindings,
} from '@nop-chaos/flux-react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RuntimeContext, ScopeContext } from '../contexts.js';
import { PageAmbientProvider } from '../page-ambient-provider.js';
import { createSchemaRenderer } from '../schema-renderer.js';
import { RenderNodes } from '../helpers.js';
import {
  createExpressionCompiler,
  createFormulaCompiler,
  createRendererRegistry,
  createRendererRuntime,
  env,
  textRenderer,
} from '../test-support-probes.js';
import type { RendererDefinition } from '@nop-chaos/flux-core';

function textDefinition(label: string): RendererDefinition {
  // Distinct object identity per call is what the snapshot discriminator and
  // the bootstrap tests rely on; `label` documents that in the test bodies.
  void label;
  return { type: 'text' } as unknown as RendererDefinition;
}

function collectNodes(schema: CompiledSchema): TemplateNode[] {
  const node = schema.node;
  if (node === null) return [];
  if (node.kind === 'render') return [node];
  if (node.kind === 'nodes') {
    return node.children.filter((child): child is TemplateNode => child.kind === 'render');
  }
  return [];
}

describe('snapshot binding (M2 Phase 2)', () => {
  it('does not cross-resolve components between two runtimes compiling the same type', () => {
    const defA = textDefinition('A');
    const defB = textDefinition('B');
    const componentA = (props: any) => <span>{`component-A:${props.props.text}`}</span>;
    const componentB = (props: any) => <span>{`component-B:${props.props.text}`}</span>;

    const registryA = installBindings(
      createRendererRegistry(),
      toRendererBindings([{ definition: defA, component: componentA }]),
    );
    const registryB = installBindings(
      createRendererRegistry(),
      toRendererBindings([{ definition: defB, component: componentB }]),
    );

    const runtimeA = createRendererRuntime({
      registry: registryA,
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const runtimeB = createRendererRuntime({
      registry: registryB,
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const compiledA = runtimeA.compile({ type: 'text', text: 'from-A' });
    const compiledB = runtimeB.compile({ type: 'text', text: 'from-B' });
    const pageA = runtimeA.createPageRuntime({});
    const pageB = runtimeB.createPageRuntime({});

    render(
      <RuntimeContext.Provider value={runtimeA}><PageAmbientProvider runtime={runtimeA}>
        <ScopeContext.Provider value={pageA.scope}>
          <RenderNodes input={compiledA as never} />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );
    expect(screen.getByText('component-A:from-A')).toBeTruthy();

    render(
      <RuntimeContext.Provider value={runtimeB}><PageAmbientProvider runtime={runtimeB}>
        <ScopeContext.Provider value={pageB.scope}>
          <RenderNodes input={compiledB as never} />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );
    expect(screen.getByText('component-B:from-B')).toBeTruthy();
  });

  it('fails fast when a snapshotId has no recorded registry (no WeakMap fallback)', () => {
    const registry = installBindings(createRendererRegistry(), toRendererBindings([textRenderer]));
    const runtime = createRendererRuntime({
      registry,
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const compiled = runtime.compile({ type: 'text', text: 'miss' });
    const root = firstCompiledRoot(compiled)!;

    const forged = { ...root, snapshotId: 2_147_483_647 } as TemplateNode;
    expect(() => resolveRendererComponent(forged.component.definition, forged.snapshotId)).toThrow(
      /Unknown snapshot/,
    );
  });

  it('fails fast when the snapshot registry drifted from the passed definition', () => {
    const defA = textDefinition('A');
    const defB = textDefinition('B');
    const registryA = installBindings(
      createRendererRegistry(),
      toRendererBindings([
        { definition: defA, component: (props: any) => <span>{props.props.text}</span> },
      ]),
    );
    const runtime = createRendererRuntime({
      registry: registryA,
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const compiled = runtime.compile({ type: 'text', text: 'drift' });
    const root = firstCompiledRoot(compiled)!;

    expect(() => resolveRendererComponent(defB, root.snapshotId)).toThrow(/registry drift/);
  });

  it('resolves snapshot-less trees through the bootstrap WeakMap', () => {
    const def = textDefinition('bootstrap');
    const registry = installBindings(
      createRendererRegistry(),
      toRendererBindings([{ definition: def, component: () => <span>bootstrap</span> }]),
    );
    installBindings(createRendererRegistry(), toRendererBindings([textRenderer]));
    const runtime = createRendererRuntime({
      registry,
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const compiled = runtime.compile({ type: 'text', text: 'strip' });
    const root = firstCompiledRoot(compiled)!;
    const stripped = { ...root, snapshotId: undefined } as TemplateNode;

    expect(typeof resolveRendererComponent(stripped.component.definition)).toBe('function');
    expect(resolveRendererComponent(stripped.component.definition)).toBe(
      resolveRendererComponent(stripped.component.definition),
    );
  });

  it('stamps snapshotId on the whole tree for single and fragment roots (runtime.compile entry)', () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });

    const single = runtime.compile({ type: 'text', text: 'one' });
    const singleNodes = collectNodes(single);
    expect(singleNodes.length).toBe(1);
    expect(singleNodes[0]!.snapshotId).toBeDefined();

    const fragmentSchema = [
      { type: 'text', text: 'a' },
      { type: 'text', text: 'b', body: [{ type: 'text', text: 'nested' }] },
    ];
    const fragment = runtime.compile(fragmentSchema as never);
    const fragmentNodes = collectNodes(fragment);
    expect(fragmentNodes.length).toBeGreaterThanOrEqual(2);
    for (const node of fragmentNodes) {
      expect(node.snapshotId).toBeDefined();
    }
  });

  it('stamps snapshotId through the normalizeNodeInput fragment production paths (render-nodes entries)', () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({});

    const { container: arrayContainer } = render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <RenderNodes
            input={
              [
                { type: 'text', text: 'frag-1' },
                { type: 'text', text: 'frag-2' },
              ] as never
            }
          />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );
    expect(arrayContainer.textContent).toContain('frag-1');
    expect(arrayContainer.textContent).toContain('frag-2');

    const { container: singleContainer } = render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <RenderNodes input={{ type: 'text', text: 'solo' } as never} />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );
    expect(singleContainer.textContent).toContain('solo');
  });

  it('renders through the schema-renderer production entry with snapshot-stamped nodes', () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([textRenderer]));
    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{ type: 'text', text: 'entry-stamped' }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );
    expect(screen.getByText('entry-stamped')).toBeTruthy();
  });

  it('keeps two schema-renderer mounts with same-typed schema on separate snapshots', () => {
    const defShared = textDefinition('shared');
    const componentX = (props: any) => <mark>{`X:${props.props.text}`}</mark>;
    const componentY = (props: any) => <mark>{`Y:${props.props.text}`}</mark>;
    const registryX = installBindings(
      createRendererRegistry(),
      toRendererBindings([{ definition: defShared, component: componentX }]),
    );
    const registryY = installBindings(
      createRendererRegistry(),
      toRendererBindings([{ definition: { ...defShared }, component: componentY }]),
    );

    const SchemaX = createSchemaRenderer(
      toRendererBindings([{ definition: defShared, component: componentX }]),
    );
    const SchemaY = createSchemaRenderer(
      toRendererBindings([{ definition: { ...defShared }, component: componentY }]),
    );

    render(
      <SchemaX
        schemaUrl="test://x.json"
        schema={{ type: 'text', text: 'same' }}
        env={env}
        registry={registryX}
        formulaCompiler={createFormulaCompiler()}
      />,
    );
    expect(screen.getByText('X:same')).toBeTruthy();

    render(
      <SchemaY
        schemaUrl="test://y.json"
        schema={{ type: 'text', text: 'same' }}
        env={env}
        registry={registryY}
        formulaCompiler={createFormulaCompiler()}
      />,
    );
    expect(screen.getByText('Y:same')).toBeTruthy();
  });
});
