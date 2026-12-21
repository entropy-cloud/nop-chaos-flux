import { afterEach, describe, expect, it } from 'vitest';
import { createManagedSurfaceRuntime, traceSurfaceEvent } from './surface-runtime.js';

type Host = {
  __FLUX_SURFACE_TRACE_HOOK__?: unknown;
  __FLUX_SURFACE_TRACE__?: Array<Record<string, unknown>>;
  __FLUX_SURFACE_TRACE_SEQ__?: number;
};

const host = globalThis as unknown as Host;

afterEach(() => {
  delete host.__FLUX_SURFACE_TRACE_HOOK__;
  delete host.__FLUX_SURFACE_TRACE__;
  delete host.__FLUX_SURFACE_TRACE_SEQ__;
});

function makeScope(id: string) {
  return {
    id,
    path: id,
    readOwn: () => ({}),
    parent: undefined,
  } as unknown as Parameters<ReturnType<typeof createManagedSurfaceRuntime>['open']>[0]['scope'];
}

describe('kernel-test-mode surface trace', () => {
  it('records open/close/closeTop in order with monotonic t when the hook is armed', () => {
    host.__FLUX_SURFACE_TRACE_HOOK__ = true;
    const runtime = createManagedSurfaceRuntime();
    const surface = { title: 'one' } as Parameters<
      ReturnType<typeof createManagedSurfaceRuntime>['open']
    >[0]['surface'];

    const idA = runtime.open({ kind: 'dialog', surface, scope: makeScope('a') });
    const idB = runtime.open({ kind: 'drawer', surface, scope: makeScope('b') });
    runtime.close(idA);
    runtime.closeTop();

    const trace = host.__FLUX_SURFACE_TRACE__ ?? [];
    expect(trace.map((event) => event.kind)).toEqual(['open', 'open', 'close', 'closeTop']);
    expect(trace.map((event) => event.surfaceKind)).toEqual(['dialog', 'drawer', 'dialog', 'drawer']);
    expect(trace.map((event) => event.surfaceId)).toEqual([idA, idB, idA, idB]);
    for (let i = 1; i < trace.length; i += 1) {
      expect(trace[i]!.t as number).toBeGreaterThanOrEqual(trace[i - 1]!.t as number);
      expect(trace[i]!.seq as number).toBeGreaterThan(trace[i - 1]!.seq as number);
    }
  });

  it('writes nothing when the hook is off (mode-off byte-identical behavior)', () => {
    const runtime = createManagedSurfaceRuntime();
    const surface = { title: 'two' } as Parameters<
      ReturnType<typeof createManagedSurfaceRuntime>['open']
    >[0]['surface'];
    const id = runtime.open({ kind: 'dialog', surface, scope: makeScope('c') });
    runtime.closeTop();
    traceSurfaceEvent({ kind: 'close', surfaceId: id, surfaceKind: 'dialog' });
    expect(host.__FLUX_SURFACE_TRACE__).toBeUndefined();
    expect(runtime.store.getState().entries).toHaveLength(0);
  });

  it('traceSurfaceEvent caps the ring at 1000 entries', () => {
    host.__FLUX_SURFACE_TRACE_HOOK__ = true;
    for (let i = 0; i < 1_200; i += 1) {
      traceSurfaceEvent({ kind: 'open', surfaceId: `s-${i}`, surfaceKind: 'dialog' });
    }
    expect((host.__FLUX_SURFACE_TRACE__ ?? []).length).toBeLessThanOrEqual(1000);
  });
});
