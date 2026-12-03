import { createRendererRegistry } from '@nop-chaos/flux-core';
import type { RendererDefinition, RendererRegistry } from '@nop-chaos/flux-core';
import { describe, expect, it } from 'vitest';
import { createPageDesignerSession } from '../session.js';
import { collectSessionIds, getSessionId, injectSessionIds } from '../round-trip.js';

function def(partial: Partial<RendererDefinition> & { type: string }): RendererDefinition {
  return { component: () => null, ...partial } as unknown as RendererDefinition;
}

function buildRegistry(): RendererRegistry {
  const registry = createRendererRegistry();
  registry.register(
    def({
      type: 'page',
      defaultSchema: { type: 'page', body: [] },
      slots: { body: { key: 'body', kind: 'region', regionKey: 'body' } },
    }),
  );
  registry.register(
    def({
      type: 'text',
      defaultSchema: { type: 'text', value: '' },
    }),
  );
  return registry;
}

describe('P1-MA1.5-018: page-designer-core SID collision retry, insertNode([]), and importDocument errors', () => {
  it('injectSessionIds tracks used sids across the tree and retries on RNG collision (INV-D)', () => {
    // First 6 calls produce "000000", next 6 calls ALSO produce "000000" (collision!),
    // third 6 calls produce "111111".
    const sequence = [
      0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0,
      1 / 36, 1 / 36, 1 / 36, 1 / 36, 1 / 36, 1 / 36,
    ];
    let index = 0;
    const rng = () => sequence[index++] ?? 0.5;

    const injected = injectSessionIds(
      { type: 'page', body: [{ type: 'text', value: 'a' }] },
      rng,
    );
    const sids = collectSessionIds(injected);
    expect(sids).toHaveLength(2);
    expect(new Set(sids).size).toBe(2);
  });

  it('insertNode avoids colliding with existing document sids', () => {
    // Initial page gets "psid-000000". Next insertNode starts with "000000" again
    // and must retry to "psid-111111" instead of duplicating the root sid.
    const sequence = [
      0, 0, 0, 0, 0, 0, // initial page load
      0, 0, 0, 0, 0, 0, // collision attempt on insertNode
      1 / 36, 1 / 36, 1 / 36, 1 / 36, 1 / 36, 1 / 36, // retry succeeds
    ];
    let index = 0;
    const session = createPageDesignerSession({
      registry: buildRegistry(),
      env: {} as never,
      sidRandom: () => sequence[index++] ?? 0.5,
    });
    const rootSid = getSessionId(session.getSnapshot().working)!;
    const res = session.dispatch({
      kind: 'insertNode',
      parentId: rootSid,
      regionKey: 'body',
      node: { type: 'text', value: 'hello' },
    });
    expect(res.ok).toBe(true);
    expect(res.nodeId).toBeDefined();
    expect(res.nodeId).not.toBe(rootSid);
    const allSids = collectSessionIds(session.getSnapshot().working);
    expect(allSids).toHaveLength(2);
    expect(new Set(allSids).size).toBe(2);
  });

  it('insertNode([]) returns invalid-node instead of throwing TypeError', () => {
    const session = createPageDesignerSession({
      registry: buildRegistry(),
      env: {} as never,
    });
    const rootSid = getSessionId(session.getSnapshot().working)!;
    const res = session.dispatch({
      kind: 'insertNode',
      parentId: rootSid,
      regionKey: 'body',
      node: [],
    });
    expect(res).toEqual({ ok: false, error: 'invalid-node' });
  });

  it('importDocument preserves real validation errors instead of collapsing all to unknown-type', () => {
    const session = createPageDesignerSession({
      registry: buildRegistry(),
      env: {} as never,
    });

    const badBody = session.dispatch({
      kind: 'importDocument',
      doc: { type: 'page', body: 'not-an-array' } as never,
    });
    expect(badBody.ok).toBe(false);
    expect(badBody.error).not.toBe('unknown-type');
    expect(badBody.error).toContain('body');

    const badProps = session.dispatch({
      kind: 'importDocument',
      doc: { type: 'page', body: [{ type: 'text', props: 'oops' }] } as never,
    });
    expect(badProps.ok).toBe(false);
    expect(badProps.error).not.toBe('unknown-type');
    expect(badProps.error).toContain('props');

    const nonSchema = session.dispatch({
      kind: 'importDocument',
      doc: { notASchema: true } as never,
    });
    expect(nonSchema.ok).toBe(false);
    expect(nonSchema.error).not.toBe('unknown-type');
    expect(nonSchema.error).toContain('SchemaInput');

    // Unregistered type still reports 'unknown-type'
    const unknownType = session.dispatch({
      kind: 'importDocument',
      doc: { type: 'page', body: [{ type: 'unregistered-widget' }] },
    });
    expect(unknownType).toEqual({ ok: false, error: 'unknown-type' });
  });
});
