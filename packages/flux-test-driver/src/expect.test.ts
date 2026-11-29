import { describe, expect, it } from 'vitest';
import { createExpect } from './expect.js';
import type { AssertCheck, DebuggerApiView } from './types.js';

function makeApi(overrides: Partial<DebuggerApiView> = {}): DebuggerApiView {
  return {
    controllerId: 'c-1',
    sessionId: 's-1',
    getSnapshot: () => ({ scopes: { orderForm: { total: 9900, items: [1, 2] } } }),
    inspectByCid: (cid: number) =>
      cid === 7
        ? {
            cid: 7,
            mounted: true,
            metaSummary: { disabled: false, visible: true },
            propsSummary: { label: '提交订单' },
          }
        : undefined,
    inspectByElement: () => ({ cid: 7, mounted: true, metaSummary: { disabled: false }, propsSummary: {} }),
    queryEvents: (query?: { kind?: string }) =>
      (query?.kind === 'ajax:order/submit' ? [{ seq: 1, kind: 'ajax:order/submit', timestamp: Date.now(), summary: 'submit', status: 'passed' }] : []),
    getSnapshotAt: (epoch: number) => (epoch === 3 ? { scopes: { orderForm: { items: [1, 2] } } } : { scopes: {} }),
    ...overrides,
  } as DebuggerApiView;
}

function collect(overrides: Partial<DebuggerApiView> = {}): { checks: AssertCheck[]; ftExpect: ExpectApiShim } {
  const checks: AssertCheck[] = [];
  const expectApi = createExpect(() => makeApi(overrides), (c) => checks.push(c));
  return { checks, ftExpect: expectApi as unknown as ExpectApiShim };
}

type ExpectApiShim = ReturnType<typeof createExpect>;

describe('ft.expect.cid', () => {
  it('meta passes when all entries match', async () => {
    const { ftExpect, checks } = collect();
    const result = await ftExpect.cid('7').meta({ disabled: false });
    expect(result.passed).toBe(true);
    expect(checks).toHaveLength(1);
  });

  it('meta fails with mismatch keys and records actual', async () => {
    const { ftExpect } = collect();
    const result = await ftExpect.cid('7').meta({ disabled: true });
    expect(result.passed).toBe(false);
    expect(result.because).toContain('disabled');
  });

  it('prop passes/fails on evaluated prop value', async () => {
    const { ftExpect } = collect();
    expect((await ftExpect.cid('7').prop('label', '提交订单')).passed).toBe(true);
    expect((await ftExpect.cid('7').prop('label', 'x')).passed).toBe(false);
  });

  it('rendered and not.rendered read mount state', async () => {
    const { ftExpect } = collect();
    expect((await ftExpect.cid('7').rendered()).passed).toBe(true);
    expect((await ftExpect.cid('7').not.rendered({ because: 'region-inactive' })).passed).toBe(false);
  });

  it('rendered reports because on failure', async () => {
    const { ftExpect } = collect();
    const result = await ftExpect.cid('7').not.rendered({ because: 'region-inactive' });
    expect(result.passed).toBe(false);
    expect(result.because).toContain('mounted');
  });

  it('unknown cid yields failed rendered check, not throw', async () => {
    const { ftExpect } = collect();
    const result = await ftExpect.cid('999').rendered();
    expect(result.passed).toBe(false);
  });

  it('cid assertions carry semantic.cid (TR6)', async () => {
    const { ftExpect } = collect();
    for (const check of [
      await ftExpect.cid('7').rendered(),
      await ftExpect.cid('7').meta({ disabled: false }),
      await ftExpect.cid('7').prop('label', '提交订单'),
      await ftExpect.cid('7').visible(),
      await ftExpect.cid('7').hidden(),
    ]) {
      expect(check.semantic?.cid).toBe('7');
      expect(check.semantic?.why).toBeUndefined();
    }
  });

  it('cid assertions attach semantic.schemaFrame from inspectByCid when the kernel bridge covers the cid (WT4)', async () => {
    const schemaFrame = { cid: 7, nodeId: 'form-1', rendererType: 'form', regionPath: 'page/form', schemaFragment: '{"$schemaFrameHit": "form-1"}' };
    const { ftExpect, checks } = collect({
      inspectByCid: (cid: number) =>
        cid === 7
          ? { cid: 7, mounted: true, metaSummary: { visible: true }, propsSummary: {}, schemaFrame }
          : undefined,
    });
    for (const check of [
      await ftExpect.cid('7').rendered(),
      await ftExpect.cid('7').meta({ visible: true }),
      await ftExpect.cid('7').prop('label', undefined as unknown as string),
      await ftExpect.cid('7').visible(),
    ]) {
      expect(check.semantic?.schemaFrame).toEqual(schemaFrame);
    }
    expect(checks.every((c) => c.semantic?.schemaFrame === schemaFrame)).toBe(true);
  });

  it('cid assertions keep semantic.schemaFrame absent when the bridge does not cover the cid (honest absence)', async () => {
    const { ftExpect } = collect();
    const check = await ftExpect.cid('7').rendered();
    expect(check.passed).toBe(true);
    expect(check.semantic?.cid).toBe('7');
    expect(check.semantic?.schemaFrame).toBeUndefined();
  });

  it('non-semantic expectations carry no semantic field (byte-compat discriminator)', async () => {
    const { ftExpect } = collect();
    const event = await ftExpect.event('ajax:order/submit').ended({ status: 'passed' });
    expect(event.passed).toBe(true);
    expect(event.semantic).toBeUndefined();
  });
});

describe('ft.expect.why', () => {
  function makeWhyApi(overrides: Partial<DebuggerApiView> = {}): DebuggerApiView {
    return makeApi({
      inspectByCid: (cid: number) => (cid === 7 ? { cid: 7, mounted: false, metaSummary: {}, propsSummary: {} } : undefined),
      why: async (cid: number) =>
        cid === 7
          ? {
              verdict: 'not-rendered:region-inactive',
              confidence: 'high',
              parts: [
                { category: 'meta', verdict: 'meta-ok' },
                { category: 'unrendered', verdict: 'region-inactive' },
              ],
              evidence: [{ type: 'timeline', target: 'epoch:12', label: 'region toggle' }],
              screenshotTag: 'why:not-rendered',
            }
          : undefined,
      ...overrides,
    } as DebuggerApiView);
  }

  function collectWhy(overrides: Partial<DebuggerApiView> = {}): { checks: AssertCheck[]; ftExpect: ReturnType<typeof createExpect> } {
    const checks: AssertCheck[] = [];
    const expectApi = createExpect(() => makeWhyApi(overrides), (c) => checks.push(c));
    return { checks, ftExpect: expectApi };
  }

  it('verdict passes on exact match', async () => {
    const { ftExpect } = collectWhy();
    const result = await ftExpect.why('7').verdict('not-rendered:region-inactive');
    expect(result.passed).toBe(true);
    expect(result.kind).toBe('why');
    expect(result.actual).toBe('not-rendered:region-inactive');
  });

  it('verdict fails with actual verdict recorded', async () => {
    const { ftExpect } = collectWhy();
    const result = await ftExpect.why('7').verdict('meta:disabled');
    expect(result.passed).toBe(false);
    expect(result.because).toContain('not-rendered:region-inactive');
  });

  it('part matches by category', async () => {
    const { ftExpect } = collectWhy();
    expect((await ftExpect.why('7').part('unrendered', 'region-inactive')).passed).toBe(true);
    expect((await ftExpect.why('7').part('meta', 'meta-ok')).passed).toBe(true);
    expect((await ftExpect.why('7').part('unrendered', 'error-boundary')).passed).toBe(false);
    expect((await ftExpect.why('7').part('missing', 'x')).passed).toBe(false);
  });

  it('evidence asserts an evidence type is reachable', async () => {
    const { ftExpect } = collectWhy();
    expect((await ftExpect.why('7').evidenceType('timeline')).passed).toBe(true);
    expect((await ftExpect.why('7').evidenceType('snapshot')).passed).toBe(false);
  });

  it('unresolvable cid yields failed check, not throw', async () => {
    const { ftExpect } = collectWhy();
    const result = await ftExpect.why('999').verdict('anything');
    expect(result.passed).toBe(false);
    expect(result.because).toContain('999');
  });

  describe('semantic attachment (TR6)', () => {
    it('why verdict carries the full why summary as semantic.why', async () => {
      const { ftExpect } = collectWhy();
      const result = await ftExpect.why('7').verdict('not-rendered:region-inactive');
      expect(result.semantic?.why).toEqual({
        verdict: 'not-rendered:region-inactive',
        confidence: 'high',
        parts: [
          { category: 'meta', verdict: 'meta-ok' },
          { category: 'unrendered', verdict: 'region-inactive' },
        ],
        evidence: [{ type: 'timeline', target: 'epoch:12', label: 'region toggle' }],
        screenshotTag: 'why:not-rendered',
      });
      expect(result.semantic?.cid).toBeUndefined();
    });

    it('why failure keeps the semantic evidence and the failure detail', async () => {
      const { ftExpect } = collectWhy();
      const result = await ftExpect.why('7').verdict('meta:disabled');
      expect(result.passed).toBe(false);
      expect(result.because).toContain('not-rendered:region-inactive');
      expect(result.semantic?.why?.verdict).toBe('not-rendered:region-inactive');
    });

    it('why with unresolvable cid has no semantic field (evidence honestly absent)', async () => {
      const { ftExpect } = collectWhy();
      const result = await ftExpect.why('999').verdict('anything');
      expect(result.semantic).toBeUndefined();
    });

    it('truncates parts/evidence at 20 with the truncated marker', async () => {
      const { ftExpect } = collectWhy({
        why: async () => ({
          verdict: 'v',
          confidence: 'high',
          parts: Array.from({ length: 25 }, (_, i) => ({ category: `p${i}`, verdict: 'ok' })),
          evidence: Array.from({ length: 22 }, (_, i) => ({ type: 'timeline', target: `t${i}`, label: `l${i}` })),
        }),
      } as Partial<DebuggerApiView>);
      const result = await ftExpect.why('7').verdict('v');
      expect(result.semantic?.why?.parts).toHaveLength(20);
      expect(result.semantic?.why?.evidence).toHaveLength(20);
      expect(result.semantic?.why?.truncated).toBe(true);
    });
  });
});

describe('ft.expect top-level shortcuts', () => {
  it('meta(cid, expected) equals cid(cid).meta(expected)', async () => {
    const { ftExpect } = collect();
    expect((await ftExpect.meta('7', { disabled: false })).passed).toBe(true);
    expect((await ftExpect.meta('7', { disabled: true })).passed).toBe(false);
  });

  it('prop(cid, name, expected) equals cid(cid).prop(name, expected)', async () => {
    const { ftExpect } = collect();
    expect((await ftExpect.prop('7', 'label', '提交订单')).passed).toBe(true);
    expect((await ftExpect.prop('7', 'label', 'x')).passed).toBe(false);
  });

  it('cid().visible reads metaSummary.visible', async () => {
    const { ftExpect } = collect();
    expect((await ftExpect.cid('7').visible()).passed).toBe(true);
    const hidden = collect({
      inspectByCid: (cid: number) => (cid === 7 ? { cid: 7, mounted: true, metaSummary: { visible: false }, propsSummary: {} } : undefined),
    });
    expect((await hidden.ftExpect.cid('7').visible()).passed).toBe(false);
  });

  it('cid().hidden reads metaSummary.visible', async () => {
    const hidden = collect({
      inspectByCid: (cid: number) => (cid === 7 ? { cid: 7, mounted: true, metaSummary: { visible: false }, propsSummary: {} } : undefined),
    });
    expect((await hidden.ftExpect.cid('7').hidden()).passed).toBe(true);
    const { ftExpect } = collect();
    expect((await ftExpect.cid('7').hidden()).passed).toBe(false);
  });
});

describe('ft.expect.scope', () => {
  it('toEqual matches nested scope path value', async () => {
    const { ftExpect } = collect();
    const result = await ftExpect.scope('orderForm.total').toEqual(9900);
    expect(result.passed).toBe(true);
  });

  it('toEqual fails when value differs', async () => {
    const { ftExpect } = collect();
    const result = await ftExpect.scope('orderForm.total').toEqual(1);
    expect(result.passed).toBe(false);
    expect(result.actual).toBe(9900);
    expect(result.expected).toBe(1);
  });

  it('toEqual reports missing path via because', async () => {
    const { ftExpect } = collect();
    const result = await ftExpect.scope('missing.path').toEqual(1);
    expect(result.passed).toBe(false);
    expect(result.because).toContain('not found');
  });

  // Live V2 kernel shape: getSnapshot() is the panel state (no scopes); scope
  // data lives in the ForestSnapshot collector and is only reachable through
  // waitForScopePath / getLatestSnapshotScopes.
  it('routes through kernel waitForScopePath when the panel snapshot carries no scopes', async () => {
    const { ftExpect } = collect({
      getSnapshot: (() => ({ enabled: true, panelOpen: false })) as DebuggerApiView['getSnapshot'],
      getLatestSnapshotScopes: () => ({ booleanContractForm: { enabled: 0 } }),
      waitForScopePath: async (predicate: { scopeId?: string; path: string; op: string; value?: unknown }) =>
        predicate.scopeId === 'booleanContractForm' && predicate.path === 'enabled' && predicate.op === 'eq' && predicate.value === 0
          ? { ok: true, attempts: 1, durationMs: 2 }
          : { ok: false, attempts: 1, durationMs: 2, lastError: 'scope-path predicate false' },
    });
    expect((await ftExpect.scope('booleanContractForm.enabled').toEqual(0)).passed).toBe(true);
    const bad = await ftExpect.scope('booleanContractForm.enabled').toEqual(1);
    expect(bad.passed).toBe(false);
    expect(bad.actual).toBe(0);
  });

  it('scope assertions carry semantic.scopePath (TR6)', async () => {
    const { ftExpect } = collect();
    const passed = await ftExpect.scope('orderForm.total').toEqual(9900);
    const failed = await ftExpect.scope('orderForm.total').toEqual(1);
    expect(passed.semantic?.scopePath).toBe('orderForm.total');
    expect(failed.semantic?.scopePath).toBe('orderForm.total');
  });

  it('waitForScopePath failure surfaces the kernel lastError in because', async () => {
    const { ftExpect } = collect({
      getSnapshot: (() => ({})) as DebuggerApiView['getSnapshot'],
      waitForScopePath: async () => ({ ok: false, attempts: 3, durationMs: 50, lastError: 'scope-path predicate false' }),
    });
    const result = await ftExpect.scope('orderForm.total').toEqual(9900, { timeoutMs: 50, intervalMs: 10 });
    expect(result.passed).toBe(false);
    expect(result.because).toContain('scope-path predicate false');
  });
});

describe('ft.expect.event', () => {
  it('ended matches a recorded event', async () => {
    const { ftExpect } = collect();
    const result = await ftExpect.event('ajax:order/submit').ended({ status: 'passed' });
    expect(result.passed).toBe(true);
  });

  it('ended fails on absent event', async () => {
    const { ftExpect } = collect();
    const result = await ftExpect.event('ajax:never').ended();
    expect(result.passed).toBe(false);
    expect(result.because).toContain('no ajax:never event');
  });
});

describe('ft.expect.snapshotPath', () => {
  it('writtenAtStep passes when path present at epoch', async () => {
    const { ftExpect } = collect();
    const result = await ftExpect.snapshotPath('orderForm.items').writtenAtStep(3);
    expect(result.passed).toBe(true);
  });

  it('writtenAtStep fails when epoch lacks the path', async () => {
    const { ftExpect } = collect();
    const result = await ftExpect.snapshotPath('orderForm.items').writtenAtStep(1);
    expect(result.passed).toBe(false);
    expect(result.because).toContain('epoch 1');
  });
});
