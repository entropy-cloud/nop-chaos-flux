// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { RendererRuntime } from '@nop-chaos/flux-core';
import { createNopDebugger } from './index.js';

describe('WT6 reactionSnapshot automation api (three-place chain)', () => {
  it('exposes reactionSnapshot on the automation api face and returns the runtime registry snapshot', async () => {
    const ctrl = createNopDebugger({ id: 'wt6-reaction-runtime', enabled: true });
    const registry = {
      reactions: [
        { id: 'r1', scopeId: 'scope-a', when: 'form.valid', watch: undefined, dependencies: ['form.valid'], disposed: false, fireCount: 3 },
        { id: 'r2', scopeId: 'scope-b', watch: ['user.name'], dependencies: ['user.name'], disposed: true, fireCount: 0 },
      ],
    };
    ctrl.setRuntime({ runtimeId: 'rt-wt6', getReactionDebugSnapshot: () => registry } as unknown as RendererRuntime);
    const snapshot = await ctrl.automation.reactionSnapshot?.();
    expect(snapshot).toBeDefined();
    expect(snapshot?.reactions).toHaveLength(2);
    expect(snapshot?.reactions[0]).toMatchObject({ id: 'r1', scopeId: 'scope-a', when: 'form.valid', fireCount: 3, disposed: false, dependencies: ['form.valid'] });
    expect(snapshot?.reactions[1]).toMatchObject({ id: 'r2', disposed: true, fireCount: 0 });
  });

  it('returns an empty registry (not a hang/throw) when no runtime is attached', async () => {
    const ctrl = createNopDebugger({ id: 'wt6-reaction-no-runtime', enabled: true });
    const snapshot = await ctrl.automation.reactionSnapshot?.();
    expect(snapshot).toEqual({ reactions: [] });
  });

  it('keeps the mapping explicit through createAutomationApi (input → api face)', async () => {
    // Direct three-place contract check: the automation factory must forward
    // reactionSnapshot, otherwise the controller mount never reaches
    // window.__NOP_DEBUGGER_API__.
    const ctrl = createNopDebugger({ id: 'wt6-reaction-mapping', enabled: true });
    expect(typeof ctrl.automation.reactionSnapshot).toBe('function');
    expect(typeof ctrl.automation.queryDependencyImpact).toBe('function');
    expect(typeof ctrl.automation.explainNodeValue).toBe('function');
    expect(typeof ctrl.automation.explainNodeMeta).toBe('function');
  });
});
