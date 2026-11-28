import { describe, expect, it, vi } from 'vitest';
import { createDebuggerStore } from './store.js';
import { createNopDebugger } from './controller.js';
import type { NopDebuggerController } from './types.js';
import {
  captureCdpKeyframeSupplements,
  CDP_FRAME_TAG,
  createCdpChannelRegistry,
} from './capture/cdp-channel.js';
import { collectDiagnosticBundle, type DiagnosticBundleDeps } from './diagnostic-bundle.js';

function makeDeps(overrides: Partial<DiagnosticBundleDeps> = {}) {
  const store = createDebuggerStore({
    enabled: true, sessionId: 's', maxEvents: 100, defaultOpen: false, defaultTab: 'overview',
    position: { x: 0, y: 0 }, errorBufferKeepEarliest: 5, errorBufferKeepLatest: 5,
  });
  store.append({ kind: 'assertion', group: 'assertion', level: 'error', source: 'waitFor', summary: 'why:disabled failed after 3 attempts', screenshotId: 'shot-why-1' });
  return {
    sessionId: 'diag-session',
    store,
    collector: null,
    buildSession: () => ({
      version: 1,
      meta: { startedAt: 1 },
      clock: { origin: 1, events: [] },
      inputs: [],
      envFrames: [],
      checkpoints: [],
      logs: [],
    }),
    screenshotTagRefs: () => [],
    redact: (value) => value,
    ...overrides,
  } as DiagnosticBundleDeps;
}

describe('cdp channel registry', () => {
  it('registers once, returns an unregister that detaches, and rejects duplicates', () => {
    const registry = createCdpChannelRegistry();
    expect(registry.active()).toBeNull();
    const hook = vi.fn();
    const unregister = registry.register(hook);
    expect(registry.active()).toBe(hook);
    expect(() => registry.register(vi.fn())).toThrow(/already registered/);
    unregister();
    expect(registry.active()).toBeNull();
    const next = registry.register(vi.fn());
    expect(registry.active()).not.toBe(hook);
    next();
  });

  it('stale unregister does not detach a newer hook', () => {
    const registry = createCdpChannelRegistry();
    const first = vi.fn();
    const unregisterFirst = registry.register(first);
    unregisterFirst();
    const second = vi.fn();
    registry.register(second);
    unregisterFirst();
    expect(registry.active()).toBe(second);
  });
});

describe('cdp keyframe supplements (capture design §2.1 channel A)', () => {
  it('captures a supplement per keyframe with the diag:cdp tag', async () => {
    const hook = vi.fn().mockResolvedValue({ base64: 'QUJD', mime: 'image/png' });
    const result = await captureCdpKeyframeSupplements({ keyframeTags: ['first', 'last'], hook });
    expect(result.degraded).toHaveLength(0);
    expect(result.frames).toEqual([
      { tag: CDP_FRAME_TAG, keyframe: 'first', base64: 'QUJD', mime: 'image/png' },
      { tag: CDP_FRAME_TAG, keyframe: 'last', base64: 'QUJD', mime: 'image/png' },
    ]);
    expect(hook).toHaveBeenCalledWith({ tag: CDP_FRAME_TAG });
  });

  it('degrades to a skip on hook error and timeout without blocking collection', async () => {
    const hook = vi.fn()
      .mockRejectedValueOnce(new Error('cdp detached'))
      .mockImplementation(() => new Promise(() => {}));
    const result = await captureCdpKeyframeSupplements({ keyframeTags: ['first', 'last'], hook, timeoutMs: 5 });
    expect(result.frames).toHaveLength(0);
    expect(result.degraded[0]).toContain('first');
    expect(result.degraded[0]).toContain('cdp detached');
    expect(result.degraded[1]).toContain('last');
    expect(result.degraded[1]).toContain('timed out');
  });

  it('registered hook: bundle carries diag:cdp supplement frames for all keyframes', async () => {
    const hook = vi.fn().mockResolvedValue({ base64: 'QUJD', mime: 'image/png' });
    const bundle = await collectDiagnosticBundle(makeDeps({ cdpCapture: hook }));
    expect(bundle.cdpFrames).toBeDefined();
    expect(bundle.cdpFrames!.every((frame) => frame.tag === 'diag:cdp')).toBe(true);
    expect(bundle.cdpFrames!.map((frame) => frame.keyframe)).toEqual(bundle.keyframes.map((frame) => frame.tag));
    expect(bundle.cdpFrames!.some((frame) => frame.keyframe.includes('why:'))).toBe(true);
    expect(bundle.degraded).toBeUndefined();
  });

  it('hook failure: degraded markers land in bundle metadata and S2 frames stay untouched', async () => {
    const hook = vi.fn().mockRejectedValue(new Error('cdp unavailable'));
    const bundle = await collectDiagnosticBundle(makeDeps({ cdpCapture: hook, cdpTimeoutMs: 5 }));
    expect(bundle.cdpFrames).toHaveLength(0);
    expect(bundle.degraded).toHaveLength(bundle.keyframes.length);
    expect(bundle.keyframes.some((frame) => frame.screenshotId === 'shot-why-1')).toBe(true);
  });

  it('no hook registered: bundle key shape matches the pre-channel form', async () => {
    const bundle = await collectDiagnosticBundle(makeDeps());
    expect('cdpFrames' in bundle).toBe(false);
    expect('degraded' in bundle).toBe(false);
    expect(Object.keys(bundle).sort()).toEqual(
      ['createdAt', 'keyframes', 'patchAudit', 'sessionId', 'session', 'uploadPath', 'version'].sort(),
    );
  });

  it('controller registerCdpChannel feeds diagnostic-bundle collection end to end', async () => {
    const controller: NopDebuggerController = createNopDebugger({ id: 'cdp-e2e', enabled: true });
    controller.onActionError(new Error('boom'), { runtime: {} as never, scope: {} as never } as never);
    const hook = vi.fn().mockResolvedValue({ base64: 'QUJD', mime: 'image/png' });
    const unregister = controller.registerCdpChannel(hook);
    const bundle = (await controller.automation.collectDiagnosticBundle!({
      version: 1,
      meta: { startedAt: 1 },
      clock: { origin: 1, events: [] },
      inputs: [],
      envFrames: [],
      checkpoints: [],
      logs: [],
    } as never)) as { cdpFrames?: Array<{ tag: string; keyframe: string }> };
    expect(hook).toHaveBeenCalled();
    expect(bundle.cdpFrames!.length).toBeGreaterThan(0);
    unregister();
    const hookAgain = vi.fn().mockResolvedValue({ base64: 'QUJD', mime: 'image/png' });
    controller.registerCdpChannel(hookAgain);
    expect(hookAgain).not.toHaveBeenCalled();
  });
});
