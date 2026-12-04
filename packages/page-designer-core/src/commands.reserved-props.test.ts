import { createRendererRegistry } from '@nop-chaos/flux-core';
import type { RendererDefinition, RendererRegistry } from '@nop-chaos/flux-core';
import { describe, expect, it } from 'vitest';
import { createPageDesignerSession } from './session.js';
import { createSeededRandom } from './round-trip.js';
import { findNodeById } from './tree-navigation.js';

function def(partial: Partial<RendererDefinition> & { type: string }): RendererDefinition {
  return { component: () => null, ...partial } as unknown as RendererDefinition;
}

function buildMinimalRegistry(): RendererRegistry {
  const registry = createRendererRegistry();
  const defs = [
    def({
      type: 'page',
      defaultSchema: { type: 'page', body: [] },
      slots: { body: { key: 'body', kind: 'region', regionKey: 'body' } },
    }),
    def({
      type: 'input-text',
      defaultSchema: { type: 'input-text', name: 'field' },
    }),
  ];
  for (const d of defs) registry.register(d);
  return registry;
}

describe('page-designer-core updateProps reserved identity key guard (arm6 P1-MA1.5-008)', () => {
  it('rejects mutating or deleting xui:sid / type while allowing unchanged pass-through writes', () => {
    const session = createPageDesignerSession({
      registry: buildMinimalRegistry(),
      env: { fetcher: async () => ({ status: 0, data: {} }), notify: () => {} },
      sidRandom: createSeededRandom(42),
    });
    session.dispatch({
      kind: 'importDocument',
      doc: { type: 'page', body: [{ type: 'input-text', name: 'a' }] },
    });
    const body = (session.getSnapshot().working as unknown as { body: Array<Record<string, unknown>> }).body;
    const atomSid = body[0]!['xui:sid'] as string;

    expect(
      session.dispatch({ kind: 'updateProps', nodeId: atomSid, props: { 'xui:sid': 'dup' } }).error,
    ).toBe('reserved-prop');
    expect(
      session.dispatch({ kind: 'updateProps', nodeId: atomSid, props: { 'xui:sid': undefined } })
        .error,
    ).toBe('reserved-prop');
    expect(
      session.dispatch({
        kind: 'updateProps',
        nodeId: atomSid,
        props: { 'xui:sid': atomSid, type: 'input-text', label: 'kept' },
      }).ok,
    ).toBe(true);
    expect(
      session.dispatch({ kind: 'updateProps', nodeId: atomSid, props: { type: 'other' } }).error,
    ).toBe('reserved-prop');

    const atom = findNodeById(
      session.getSnapshot().working,
      atomSid,
      session.registry,
    ) as Record<string, unknown>;
    expect(atom['xui:sid']).toBe(atomSid);
    expect(atom.type).toBe('input-text');
    expect(atom.label).toBe('kept');
  });
});
