import { afterEach, describe, expect, it } from 'vitest';
import { buildFtGlobal, requireKernel } from './ft.js';
import { toAssertResultPayload } from './kernel.js';
import { createExpect } from './expect.js';
import { createWebExpect } from './expect-web.js';
import type { AssertCheck, AssertResultPayload, DebuggerApiView } from './types.js';

function makeApi(overrides: Partial<DebuggerApiView> = {}): DebuggerApiView {
  return {
    controllerId: 'c-9',
    sessionId: 's-9',
    getSnapshot: () => ({ scopes: { orderForm: { total: 9900 } } }),
    inspectByCid: (cid: number) =>
      cid === 7 ? { cid: 7, mounted: true, metaSummary: { visible: true }, propsSummary: { label: '提交订单' } } : undefined,
    ...overrides,
  } as DebuggerApiView;
}

type HookBag = { __fluxTestNotifyAssert?: (r: AssertCheck) => void };
function removeHook(): void {
  delete (globalThis as HookBag).__fluxTestNotifyAssert;
}

afterEach(removeHook);

// Discriminator ① (TR1): before installFt installs `__fluxTestNotifyAssert`,
// an `ft.expect` verdict must NOT reach any reporting sink; after install
// (the hook is present) every verdict must flow through it — without the
// assertion itself throwing (ft.expect.* failure semantics unchanged).
describe('assert.result two-hop wiring (globalThis.__fluxTestNotifyAssert)', () => {
  it('does not report when the hook is not installed (pre-installFt)', async () => {
    removeHook();
    const seen: AssertCheck[] = [];
    (globalThis as HookBag).__fluxTestNotifyAssert = (r) => seen.push(r);
    // simulate the pre-install state: the hook must be absent, not merely silent
    removeHook();
    const ft = buildFtGlobal(() => makeApi());
    const check = await ft.expect.cid('999').rendered();
    expect(check.passed).toBe(false);
    expect(seen).toHaveLength(0);
  });

  it('reports verdicts through the hook after install and keeps failure non-throwing', async () => {
    const seen: AssertResultPayload[] = [];
    (globalThis as HookBag).__fluxTestNotifyAssert = (r) => seen.push(toAssertResultPayload(r));
    const ft = buildFtGlobal(() => makeApi());
    const failed = await ft.expect.cid('999').rendered();
    expect(failed.passed).toBe(false);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ assertion: 'rendered', passed: false, channel: 'expect' });
    const passed = await ft.expect.cid('7').visible();
    expect(passed.passed).toBe(true);
    expect(seen).toHaveLength(2);
    expect(seen[1]).toMatchObject({ assertion: 'visible', passed: true });
  });

  it('a throwing hook never breaks the assertion verdict', async () => {
    (globalThis as HookBag).__fluxTestNotifyAssert = () => {
      throw new Error('reporter exploded');
    };
    const ft = buildFtGlobal(() => makeApi());
    const check = await ft.expect.cid('7').visible();
    expect(check.passed).toBe(true);
  });

  it('payload carries durationMs and String()-summarized expected/actual', async () => {
    const seen: AssertResultPayload[] = [];
    (globalThis as HookBag).__fluxTestNotifyAssert = (r) => seen.push(toAssertResultPayload(r));
    const ft = buildFtGlobal(() => makeApi());
    const failed = await ft.expect.cid('7').prop('label', 'other');
    expect(failed.passed).toBe(false);
    const payload = seen[0]!;
    expect(typeof payload.durationMs).toBe('number');
    expect(payload.durationMs).toBeGreaterThanOrEqual(0);
    expect(payload.expected).toBe('other');
    expect(payload.actual).toBe('提交订单');
    expect(typeof payload.channel).toBe('string');
  });

  it('expectWeb verdicts report channel expectWeb', async () => {
    const seen: AssertResultPayload[] = [];
    (globalThis as HookBag).__fluxTestNotifyAssert = (r) => seen.push(toAssertResultPayload(r));
    const element = { tagName: 'BUTTON' } as Element;
    const originalDocument = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = {
      querySelectorAll: () => [element, element],
    };
    try {
      const expectWeb = createWebExpect((r) => seen.push(toAssertResultPayload(r as AssertCheck)));
      const locator = {
        count: async () => 2,
      } as unknown as Parameters<typeof expectWeb>[0];
      await expectWeb(locator).toHaveCount(2, { timeoutMs: 100 });
      expect(seen[0]).toMatchObject({ assertion: 'toHaveCount', passed: true, channel: 'expectWeb' });
      expect(typeof seen[0]!.durationMs).toBe('number');
    } finally {
      (globalThis as { document?: unknown }).document = originalDocument;
    }
  });
});

describe('toAssertResultPayload (driver-side payload contract)', () => {
  it('maps kind→assertion and because→message, summarizes values via String()', () => {
    const payload = toAssertResultPayload({
      passed: false,
      kind: 'scope',
      actual: { total: 9900 },
      expected: 1,
      because: 'scope path mismatch',
      durationMs: 12.5,
      channel: 'expect',
    });
    expect(payload).toEqual({
      channel: 'expect',
      assertion: 'scope',
      passed: false,
      expected: '1',
      actual: '{"total":9900}',
      durationMs: 12.5,
      message: 'scope path mismatch',
    });
  });

  it('omits absent optional fields', () => {
    const payload = toAssertResultPayload({ passed: true, kind: 'meta', actual: {}, expected: {}, channel: 'expect' });
    expect(payload.message).toBeUndefined();
    expect(payload.durationMs).toBeUndefined();
    expect('expected' in payload).toBe(true);
  });
});

// ft.test primitive: registers a case title so the server-side window can
// attribute assertions to a test; a thrown error marks the test failed while
// still propagating (existing spec pass/fail semantics unchanged).
describe('ft.test (case-grouping primitive)', () => {
  type TestHookBag = { __fluxTestNotifyTestEvent?: (p: unknown) => void };

  it('emits start/end frames with title, status and durationMs', async () => {
    const frames: Array<Record<string, unknown>> = [];
    (globalThis as TestHookBag).__fluxTestNotifyTestEvent = (p) => frames.push(p as Record<string, unknown>);
    const ft = buildFtGlobal(() => makeApi());
    await ft.test('fills the order form', async () => {
      await ft.expect.cid('7').visible();
    });
    expect(frames).toHaveLength(2);
    expect(frames[0]).toMatchObject({ phase: 'start', title: 'fills the order form' });
    expect(frames[1]).toMatchObject({ phase: 'end', title: 'fills the order form', status: 'passed' });
    expect(typeof frames[1]!.durationMs).toBe('number');
    expect(frames[1]!.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('marks the test failed on a thrown error and rethrows to keep spec semantics', async () => {
    const frames: Array<Record<string, unknown>> = [];
    (globalThis as TestHookBag).__fluxTestNotifyTestEvent = (p) => frames.push(p as Record<string, unknown>);
    const ft = buildFtGlobal(() => makeApi());
    await expect(
      ft.test('exploding case', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(frames[1]).toMatchObject({ phase: 'end', status: 'failed' });
    expect((frames[1]!.error as { message: string }).message).toBe('boom');
    expect(typeof (frames[1]!.error as { stack?: string }).stack).toBe('string');
  });

  it('a throwing test-event hook never breaks the case body', async () => {
    (globalThis as TestHookBag).__fluxTestNotifyTestEvent = () => {
      throw new Error('sink exploded');
    };
    const ft = buildFtGlobal(() => makeApi());
    await expect(ft.test('ok case', async () => {})).resolves.toBeUndefined();
  });
});

describe('createExpect stamps channel + durationMs on AssertCheck', () => {
  it('every check carries channel expect and a non-negative durationMs', async () => {
    const checks: AssertCheck[] = [];
    const ftExpect = createExpect(() => makeApi(), (c) => checks.push(c));
    await ftExpect.cid('7').visible();
    await ftExpect.cid('7').prop('label', 'x');
    expect(checks[0]).toMatchObject({ channel: 'expect' });
    expect(typeof checks[0]!.durationMs).toBe('number');
    expect(checks[0]!.durationMs).toBeGreaterThanOrEqual(0);
    expect(checks[1]!.channel).toBe('expect');
    expect(typeof checks[1]!.durationMs).toBe('number');
  });
});

describe('requireKernel untouched by reporting', () => {
  it('still throws without api', () => {
    expect(() => requireKernel(undefined)).toThrow(/kernel-not-attached/);
  });
});
