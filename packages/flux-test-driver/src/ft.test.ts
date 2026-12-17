import { afterEach, describe, expect, it } from 'vitest';
import { buildFtGlobal, requireKernel } from './ft.js';
import type { DebuggerApiView } from './types.js';

function makeApi(overrides: Partial<DebuggerApiView> = {}): DebuggerApiView {
  return {
    controllerId: 'c-9',
    sessionId: 's-9',
    getSnapshot: () => ({ scopes: { orderForm: { total: 9900 } } }),
    getStability: () => ({ stable: true, counters: {} }),
    dispatch: async () => 'dispatched',
    getSnapshotAt: (epoch: number) => ({ epoch }),
    getSnapshotEpochs: () => [1, 2, 3],
    screenshot: async () => ({ contentHash: 'abc' }),
    ...overrides,
  } as DebuggerApiView;
}

describe('requireKernel', () => {
  it('throws kernel-not-attached without api', () => {
    expect(() => requireKernel(undefined)).toThrow(/kernel-not-attached/);
  });
});

describe('buildFtGlobal', () => {
  it('kernel block reflects attachment state', () => {
    const attached = buildFtGlobal(() => makeApi());
    expect(attached.kernel).toMatchObject({ attached: true, controllerId: 'c-9', sessionId: 's-9' });
    const detached = buildFtGlobal(() => undefined);
    expect(detached.kernel.attached).toBe(false);
  });

  it('byCid resolves numeric cid via inspectByCid', () => {
    const ft = buildFtGlobal(() => makeApi({ inspectByCid: (cid: number) => ({ cid, mounted: true }) }));
    expect(ft.byCid(7)).toMatchObject({ cid: 7 });
  });

  it('byCid resolves testid via element inspection', () => {
    const element = { tagName: 'BUTTON' } as Element;
    const inspected = { cid: 3, mounted: true };
    const ft = buildFtGlobal(() =>
      makeApi({
        inspectByElement: (el: Element) => (el === element ? inspected : undefined),
      }),
    );
    const originalDocument = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = {
      querySelector: (selector: string) => (selector.includes('submit') ? element : null),
    };
    try {
      expect(ft.byCid('submit-btn')).toEqual(inspected);
    } finally {
      (globalThis as { document?: unknown }).document = originalDocument;
    }
  });

  it('waitFor delegates to kernel waitFor predicate', async () => {
    const ft = buildFtGlobal(() => makeApi({ waitFor: async () => ({ ok: true, attempts: 2, durationMs: 5 }) }));
    const result = await ft.waitFor({ type: 'stability' }, { timeoutMs: 100 });
    expect(result).toMatchObject({ ok: true, attempts: 2 });
  });

  it('waitFor reports failure when kernel lacks waitFor', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const result = await ft.waitFor({ type: 'stability' });
    expect(result.ok).toBe(false);
    expect(result.lastError).toContain('not wired');
  });

  it('scope reads nested snapshot path', () => {
    const ft = buildFtGlobal(() => makeApi());
    expect(ft.scope('orderForm.total')).toBe(9900);
    expect(() => ft.scope('nope.nothing')).toThrow(/kernel-not-attached|not found/);
  });

  it('snapshotAt delegates to collector', () => {
    const ft = buildFtGlobal(() => makeApi());
    expect(ft.snapshotAt(2)).toEqual({ epoch: 2 });
  });

  it('screenshot delegates to capture channel', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const result = (await ft.screenshot()) as { contentHash: string };
    expect(result.contentHash).toBe('abc');
  });

  it('screenshot without capture channel throws', async () => {
    const ft = buildFtGlobal(() => makeApi({ screenshot: undefined }));
    await expect(ft.screenshot()).rejects.toThrow(/not wired/);
  });

  it('evaluate runs the expression', async () => {
    const ft = buildFtGlobal(() => undefined);
    expect(await ft.evaluate('1 + 1')).toBe(2);
  });
});

describe('special bridges (E3 wave 12): addInitScript / grantPermissions / waitForDownload', () => {
  type BridgeFn = (method: string, params: Record<string, unknown>) => Promise<Record<string, unknown>>;
  function installBridge(fn: BridgeFn): { calls: Array<{ method: string; params: Record<string, unknown> }> } {
    const calls: Array<{ method: string; params: Record<string, unknown> }> = [];
    (globalThis as { __fluxTestRealInput?: BridgeFn }).__fluxTestRealInput = async (method, params) => {
      calls.push({ method, params });
      return fn(method, params);
    };
    return { calls };
  }
  function removeBridge(): void {
    delete (globalThis as { __fluxTestRealInput?: BridgeFn }).__fluxTestRealInput;
  }

  it('throws without the gateway bridge', async () => {
    removeBridge();
    const ft = buildFtGlobal(() => makeApi());
    await expect(ft.addInitScript('x')).rejects.toThrow(/addInitScript: real-input bridge unavailable/);
    await expect(ft.grantPermissions(['clipboard-read'])).rejects.toThrow(/grantPermissions: real-input bridge unavailable/);
    await expect(ft.waitForDownload()).rejects.toThrow(/waitForDownload: real-input bridge unavailable/);
  });

  it('addInitScript relays registration then evaluates immediately (adjudicated post-boot semantics)', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async () => ({ ok: true }));
    const evaluated: string[] = [];
    Object.assign(ft, { evaluate: async (expr: string) => { evaluated.push(expr); return undefined; } });
    await ft.addInitScript('window.__hook = 1');
    expect(calls).toEqual([{ method: 'bridge.addInitScript', params: { source: 'window.__hook = 1' } }]);
    expect(evaluated).toEqual(['window.__hook = 1']);
    removeBridge();
  });

  it('grantPermissions relays permissions to bridge.grantPermissions', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async () => ({ ok: true }));
    await ft.grantPermissions(['clipboard-read', 'clipboard-write']);
    expect(calls).toEqual([{ method: 'bridge.grantPermissions', params: { permissions: ['clipboard-read', 'clipboard-write'] } }]);
    removeBridge();
  });

  it('waitForDownload arms first, runs trigger, then returns suggestedFilename', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async (method) => {
      if (method === 'bridge.waitForDownload') {
        // discriminative: the trigger must already have run when the wait resolves
        expect(calls.some((entry) => entry.method === 'bridge.trigger.ran')).toBe(true);
        return { suggestedFilename: 'export-7.csv' };
      }
      return { ok: true };
    });
    const download = await ft.waitForDownload(() => {
      calls.push({ method: 'bridge.trigger.ran', params: {} });
    });
    expect(download.suggestedFilename).toBe('export-7.csv');
    expect(calls[0].method).toBe('bridge.armDownload');
    expect(calls.at(-1)!.method).toBe('bridge.waitForDownload');
    removeBridge();
  });
});

describe('capability bridges (E3 wave 14): setInputFiles / setTimezone / touchscreen / axe / clock', () => {
  type BridgeFn = (method: string, params: Record<string, unknown>) => Promise<Record<string, unknown>>;
  function installBridge(fn: BridgeFn): { calls: Array<{ method: string; params: Record<string, unknown> }> } {
    const calls: Array<{ method: string; params: Record<string, unknown> }> = [];
    (globalThis as { __fluxTestRealInput?: BridgeFn }).__fluxTestRealInput = async (method, params) => {
      calls.push({ method, params });
      return fn(method, params);
    };
    return { calls };
  }
  function removeBridge(): void {
    delete (globalThis as { __fluxTestRealInput?: BridgeFn }).__fluxTestRealInput;
  }
  afterEach(() => removeBridge());

  it('setInputFiles serializes buffer payloads to base64 over bridge.setInputFiles', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async () => ({ ok: true }));
    await ft.setInputFiles('[data-testid="upload"]', [{ name: 'scene-1.png', mimeType: 'image/png', buffer: new Uint8Array([1, 2, 3]) }]);
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('bridge.setInputFiles');
    expect(calls[0].params.selector).toBe('[data-testid="upload"]');
    const files = calls[0].params.files as Array<{ name: string; mimeType: string; bufferBase64: string }>;
    expect(files).toHaveLength(1);
    expect(files[0].name).toBe('scene-1.png');
    expect(files[0].mimeType).toBe('image/png');
    // 1,2,3 → AQID
    expect(files[0].bufferBase64).toBe('AQID');
  });

  it('setInputFiles accepts multi-file arrays and bare paths', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async () => ({ ok: true }));
    await ft.setInputFiles('input[type=file]', ['/tmp/a.png', { name: 'b.png', buffer: new Uint8Array([9]) }]);
    const files = calls[0].params.files as Array<Record<string, unknown>>;
    expect(files).toHaveLength(2);
    expect(files[0]).toEqual({ path: '/tmp/a.png' });
    expect(files[1].bufferBase64).toBe(btoa(String.fromCharCode(9)));
    expect(files[1].name).toBe('b.png');
  });

  it('setInputFiles / setTimezone throw without the gateway bridge', async () => {
    removeBridge();
    const ft = buildFtGlobal(() => makeApi());
    await expect(ft.setInputFiles('input', [{ name: 'x', buffer: new Uint8Array(0) }])).rejects.toThrow(/setInputFiles: real-input bridge unavailable/);
    await expect(ft.setTimezone('Asia/Shanghai')).rejects.toThrow(/setTimezone: real-input bridge unavailable/);
    await expect(ft.touchscreen.tap(1, 2)).rejects.toThrow(/touchscreen\.tap: real-input bridge unavailable/);
    await expect(ft.axe.run()).rejects.toThrow(/axe\.run: real-input bridge unavailable/);
    await expect(ft.clock.setFixedTime(1)).rejects.toThrow(/clock\.setFixedTime: real-input bridge unavailable/);
  });

  it('setTimezone relays timezoneId over bridge.setTimezoneOverride', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async () => ({ ok: true }));
    await ft.setTimezone('America/New_York');
    expect(calls).toEqual([{ method: 'bridge.setTimezoneOverride', params: { timezoneId: 'America/New_York' } }]);
  });

  it('touchscreen.tap relays input.touch.tap coordinates', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async () => ({ ok: true }));
    await ft.touchscreen.tap(120, 240);
    expect(calls).toEqual([{ method: 'input.touch.tap', params: { x: 120, y: 240 } }]);
  });

  it('touchscreen.drag relays from/to plus steps over input.touch.drag', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async () => ({ ok: true }));
    await ft.touchscreen.drag({ x: 10, y: 20 }, { x: 110, y: 320 }, { steps: 12 });
    expect(calls).toEqual([{ method: 'input.touch.drag', params: { from: { x: 10, y: 20 }, to: { x: 110, y: 320 }, steps: 12 } }]);
    await ft.touchscreen.drag({ x: 0, y: 0 }, { x: 5, y: 5 });
    expect(calls[1]!.params.steps).toBe(8);
  });

  it('axe.run relays options and normalizes the violations summary shape', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async () => ({
      violations: [{ id: 'image-alt', impact: 'critical', tags: ['wcag2a'], nodeCount: 2, nodes: [{ target: ['img'], html: '<img>' }] }],
      passes: 7,
      incomplete: 1,
      inapplicable: 40,
    }));
    const summary = await ft.axe.run({ withRules: ['image-alt'] });
    expect(calls[0]).toEqual({ method: 'bridge.axeRun', params: { withTags: undefined, withRules: ['image-alt'] } });
    expect(summary.violations).toHaveLength(1);
    expect(summary.violations[0]).toMatchObject({ id: 'image-alt', nodeCount: 2 });
    expect(summary.passes).toBe(7);
    expect(summary.incomplete).toBe(1);
  });

  it('clock.setFixedTime resolves number/string/Date to epochMs over bridge.clockSetFixedTime', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async () => ({ fixed: 1 }));
    await ft.clock.setFixedTime(1_700_000_000_000);
    expect(calls[0]).toEqual({ method: 'bridge.clockSetFixedTime', params: { epochMs: 1_700_000_000_000 } });
    await ft.clock.setFixedTime('2026-09-03T02:00:00+08:00');
    expect(calls[1]!.params.epochMs).toBe(Date.parse('2026-09-03T02:00:00+08:00'));
    await ft.clock.setFixedTime(new Date(123_456));
    expect(calls[2]!.params.epochMs).toBe(123_456);
    await expect(ft.clock.setFixedTime('not-a-date')).rejects.toThrow(/cannot resolve time/);
  });

  it('clock.restore relays bridge.clockRestore', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async () => ({ restored: true }));
    await ft.clock.restore();
    expect(calls).toEqual([{ method: 'bridge.clockRestore', params: {} }]);
  });

  it('screenshot export: flag off skips bridge round-trip; flag on with tag relays bridge.saveScreenshot', async () => {
    const g = globalThis as { __FLUX_TEST_EXPORT_SCREENSHOTS__?: boolean };
    const prevFlag = g.__FLUX_TEST_EXPORT_SCREENSHOTS__;
    try {
      const api = makeApi({
        screenshot: async () => ({ id: 'cap-99', contentHash: 'abc' }),
      });
      const ft = buildFtGlobal(() => api);
      const { calls } = installBridge(async () => ({ ok: true, path: '/tmp/x.png' }));

      delete g.__FLUX_TEST_EXPORT_SCREENSHOTS__;
      await ft.screenshot({ tag: 'ai-capability-m2:01-stopped' });
      expect(calls).toHaveLength(0);

      g.__FLUX_TEST_EXPORT_SCREENSHOTS__ = false;
      await ft.screenshot({ tag: 'ai-capability-m2:01-stopped' });
      expect(calls).toHaveLength(0);

      g.__FLUX_TEST_EXPORT_SCREENSHOTS__ = true;
      await ft.screenshot();
      expect(calls).toHaveLength(0);

      await ft.screenshot({ tag: 'deepseek-harness-visual:01-frame' });
      expect(calls).toEqual([
        {
          method: 'bridge.saveScreenshot',
          params: { tag: 'deepseek-harness-visual:01-frame', id: 'cap-99' },
        },
      ]);

      await ft.screenshot({ tag: '...', fullPage: true });
      expect(calls[1]).toEqual({
        method: 'bridge.saveScreenshot',
        params: { tag: '...', id: 'cap-99', fullPage: true },
      });
    } finally {
      removeBridge();
      if (prevFlag === undefined) delete g.__FLUX_TEST_EXPORT_SCREENSHOTS__;
      else g.__FLUX_TEST_EXPORT_SCREENSHOTS__ = prevFlag;
    }
  });
});

describe('expectVisualSnapshot (visual three-state)', () => {
  type BridgeFn = (method: string, params: Record<string, unknown>) => Promise<Record<string, unknown>>;
  function installBridge(fn: BridgeFn): { calls: Array<{ method: string; params: Record<string, unknown> }> } {
    const calls: Array<{ method: string; params: Record<string, unknown> }> = [];
    (globalThis as { __fluxTestRealInput?: BridgeFn }).__fluxTestRealInput = async (method, params) => {
      calls.push({ method, params });
      return fn(method, params);
    };
    return { calls };
  }
  function removeBridge(): void {
    delete (globalThis as { __fluxTestRealInput?: BridgeFn }).__fluxTestRealInput;
  }
  function setVisual(mode: string | undefined): void {
    const g = globalThis as { __FLUX_TEST_VISUAL__?: { mode?: string; threshold?: number } };
    if (mode === undefined) delete g.__FLUX_TEST_VISUAL__;
    else g.__FLUX_TEST_VISUAL__ = { mode, threshold: 0.1 };
  }

  afterEach(() => {
    removeBridge();
    setVisual(undefined);
  });

  it('mode none: no-op skipped AssertCheck, zero bridge IO', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async () => ({ ok: true }));
    const notified: unknown[] = [];
    (globalThis as { __fluxTestNotifyAssert?: (r: unknown) => void }).__fluxTestNotifyAssert = (r) =>
      notified.push(r);
    try {
      setVisual(undefined);
      const check = await ft.expectVisualSnapshot('case01-grid');
      expect(check).toMatchObject({ passed: true, kind: 'expectVisualSnapshot', actual: 'skipped', expected: 'case01-grid' });
      setVisual('none');
      const check2 = await ft.expectVisualSnapshot('case01-grid');
      expect(check2.actual).toBe('skipped');
      expect(calls).toHaveLength(0);
      expect(notified).toHaveLength(2);
    } finally {
      delete (globalThis as { __fluxTestNotifyAssert?: unknown }).__fluxTestNotifyAssert;
    }
  });

  it('mode write/compare relays bridge.visualExpect with options and reports pass', async () => {
    const ft = buildFtGlobal(() => makeApi());
    const { calls } = installBridge(async () => ({ ok: true, mode: 'compare', pass: true, diffRatio: 0 }));
    setVisual('compare');
    const check = await ft.expectVisualSnapshot('grid', {
      threshold: 0.2,
      maxDiffRatio: 0.01,
      fullPage: true,
      ignoreRegions: [{ x: 0, y: 0, width: 10, height: 10 }],
    });
    expect(check.passed).toBe(true);
    expect(check.actual).toContain('diffRatio=0');
    expect(calls).toEqual([
      {
        method: 'bridge.visualExpect',
        params: {
          tag: 'grid',
          fullPage: true,
          threshold: 0.2,
          maxDiffRatio: 0.01,
          ignoreRegions: [{ x: 0, y: 0, width: 10, height: 10 }],
        },
      },
    ]);
  });

  it('compare failure: failed AssertCheck recorded, then throws with bridge message', async () => {
    const ft = buildFtGlobal(() => makeApi());
    installBridge(async () => {
      throw new Error('visual-diff-exceeded: diffRatio=0.4');
    });
    setVisual('write');
    const notified: Array<{ passed: boolean; kind: string; because?: string }> = [];
    (globalThis as { __fluxTestNotifyAssert?: (r: { passed: boolean; kind: string; because?: string }) => void }).__fluxTestNotifyAssert =
      (r) => notified.push(r);
    try {
      await expect(ft.expectVisualSnapshot('grid', { fullPage: true })).rejects.toThrow(
        /expectVisualSnapshot\(grid\) failed: visual-diff-exceeded/,
      );
      expect(notified).toHaveLength(1);
      expect(notified[0]).toMatchObject({ passed: false, kind: 'expectVisualSnapshot' });
      expect(notified[0]!.because).toContain('visual-diff-exceeded');
    } finally {
      delete (globalThis as { __fluxTestNotifyAssert?: unknown }).__fluxTestNotifyAssert;
    }
  });
});
