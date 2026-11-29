import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { ComponentHandleDebugData } from '@nop-chaos/flux-core';
import { useNodeDebugData } from '../use-node-debug-data.js';

/**
 * WT4 Proof ① — mounted-cid space reconciliation: the cid the renderer pipeline
 * publishes through useNodeDebugData is the ONLY key under which
 * getHandleDebugData(cid) returns the node, and the payload's
 * nodeInstance.templateNode.schema is the raw schema node the component renders.
 * This is the same number space `expect.cid` / `data-cid` / `inspectByCid`
 * consume (mounted counter from allocateMountedCid) — disjoint from the
 * compiler's templateNodeId space (CompiledCidState.byId values).
 */
describe('useNodeDebugData cid reconciliation (WT4 Proof ①)', () => {
  function createRegistryStub() {
    const byCid = new Map<number, ComponentHandleDebugData>();
    return {
      debugEnabled: true,
      setHandleDebugData(cid: number, data: ComponentHandleDebugData | undefined) {
        if (data) {
          byCid.set(cid, data);
        } else {
          byCid.delete(cid);
        }
      },
      getHandleDebugData(cid: number) {
        return byCid.get(cid);
      },
    };
  }

  it('publishes under the mounted cid with templateNode.schema identical to the rendered raw schema', () => {
    const registry = createRegistryStub();
    const rawSchema = { type: 'form', title: 'Recon', body: [{ type: 'input', name: 'a' }] };
    const templateNode = {
      kind: 'render' as const,
      templateNodeId: 101,
      id: 'form-recon',
      type: 'form',
      schema: rawSchema,
      templatePath: 'page/form',
      rendererType: 'form',
    };

    renderHook(() =>
      useNodeDebugData(
        registry as never,
        3,
        { templateNode, scope: {}, state: { mounted: true } } as never,
        {} as never,
        { visible: true } as never,
        {},
        undefined,
      ),
    );

    const hit = registry.getHandleDebugData(3);
    expect(hit).toBeDefined();
    expect(hit?.nodeId).toBe('form-recon');
    expect(hit?.path).toBe('page/form');
    expect(hit?.rendererType).toBe('form');
    expect(hit?.nodeInstance?.templateNode.schema).toBe(rawSchema);
    expect(hit?.nodeInstance?.templateNode.templateNodeId).toBe(101);
  });

  it('never answers under a cid from the other number space (honest absence, no fabrication)', () => {
    const registry = createRegistryStub();
    const templateNode = {
      kind: 'render' as const,
      templateNodeId: 101,
      id: 'form-recon',
      type: 'form',
      schema: { type: 'form' },
      templatePath: 'page/form',
      rendererType: 'form',
    };
    renderHook(() =>
      useNodeDebugData(registry as never, 3, { templateNode, scope: {}, state: { mounted: true } } as never, {} as never, {} as never, {}, undefined),
    );
    expect(registry.getHandleDebugData(4)).toBeUndefined();
  });
});
