// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildFtGlobal } from './ft.js';
import { toAssertResultPayload } from './kernel.js';
import type { AssertCheck, AssertResultPayload, DebuggerApiView, FtGlobal } from './types.js';

type HookBag = { __fluxTestNotifyAssert?: (r: AssertCheck) => void };

function makeFt(): FtGlobal {
  const api = {
    controllerId: 'c-batch',
    sessionId: 's-batch',
    getSnapshot: () => ({}),
    getStability: () => ({ stable: true, counters: {} }),
  } as DebuggerApiView;
  return buildFtGlobal(() => api);
}

beforeEach(() => {
  document.body.innerHTML = '';
  delete (globalThis as HookBag).__fluxTestNotifyAssert;
});

afterEach(() => {
  delete (globalThis as HookBag).__fluxTestNotifyAssert;
});

describe('§6.4 ft.expectBatch', () => {
  it('mode "all" (default) evaluates all 9 read-only kinds and emits assert.result for each', async () => {
    document.body.innerHTML = `
      <div id="vis" data-role="card">  Hello Flux  </div>
      <div id="hid" style="display:none">Hidden</div>
      <input id="inp" value="42" />
      <button id="en">Go</button>
      <button id="dis" disabled>Stop</button>
      <span class="item">1</span><span class="item">2</span>
    `;
    const payloads: AssertResultPayload[] = [];
    (globalThis as HookBag).__fluxTestNotifyAssert = (check) =>
      payloads.push(toAssertResultPayload(check));
    const ft = makeFt();

    const results = await ft.expectBatch([
      { selector: '#vis', kind: 'toBeVisible', timeoutMs: 100 },
      { selector: '#hid', kind: 'toBeHidden', timeoutMs: 100 },
      { selector: '#vis', kind: 'toContainText', expected: 'Flux', timeoutMs: 100 },
      { selector: '#vis', kind: 'toHaveText', expected: 'Hello Flux', timeoutMs: 100 },
      {
        selector: '#vis',
        kind: 'toHaveAttribute',
        attribute: 'data-role',
        expected: 'card',
        timeoutMs: 100,
      },
      { selector: '#inp', kind: 'toHaveValue', expected: '42', timeoutMs: 100 },
      { selector: '.item', kind: 'toHaveCount', expected: 2, timeoutMs: 100 },
      { selector: '#en', kind: 'toBeEnabled', timeoutMs: 100 },
      { selector: '#dis', kind: 'toBeDisabled', timeoutMs: 100 },
    ]);

    expect(results).toHaveLength(9);
    expect(results.every((r) => r.passed)).toBe(true);
    expect(results.map((r) => r.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(payloads).toHaveLength(9);
    expect(payloads.every((p) => p.channel === 'expectWeb' && p.passed)).toBe(true);
    expect(payloads[4]?.assertion).toBe('toHaveAttribute(data-role)');
  });

  it('mode "all" continues after a failure and does not throw when throwOnFailure is false (default)', async () => {
    document.body.innerHTML = `<div id="ok">yes</div>`;
    const payloads: AssertResultPayload[] = [];
    (globalThis as HookBag).__fluxTestNotifyAssert = (check) =>
      payloads.push(toAssertResultPayload(check));
    const ft = makeFt();

    const results = await ft.expectBatch([
      { selector: '#ok', kind: 'toHaveText', expected: 'no', timeoutMs: 30 },
      { selector: '#ok', kind: 'toBeVisible', timeoutMs: 100 },
    ]);

    expect(results).toHaveLength(2);
    expect(results[0]?.passed).toBe(false);
    expect(results[0]?.skipped).toBeUndefined();
    expect(typeof results[0]?.message).toBe('string');
    expect(results[1]?.passed).toBe(true);
    expect(payloads).toHaveLength(2);
    expect(payloads[0]?.passed).toBe(false);
    expect(payloads[1]?.passed).toBe(true);
  });

  it('mode "failFast" stops at first failure, marks remainder skipped: true, and emits notifyAssert only for executed items', async () => {
    document.body.innerHTML = `<div id="a">alpha</div><div id="b">beta</div>`;
    const payloads: AssertResultPayload[] = [];
    (globalThis as HookBag).__fluxTestNotifyAssert = (check) =>
      payloads.push(toAssertResultPayload(check));
    const ft = makeFt();

    const results = await ft.expectBatch(
      [
        { selector: '#a', kind: 'toBeVisible', timeoutMs: 50 },
        { selector: '#a', kind: 'toHaveText', expected: 'WRONG', timeoutMs: 30 },
        { selector: '#b', kind: 'toBeVisible', timeoutMs: 50 },
      ],
      { mode: 'failFast' },
    );

    expect(results).toHaveLength(3);
    expect(results[0]?.passed).toBe(true);
    expect(results[1]?.passed).toBe(false);
    expect(results[1]?.skipped).toBeUndefined();
    expect(results[2]?.passed).toBe(false);
    expect(results[2]?.skipped).toBe(true);
    expect(payloads).toHaveLength(2);
  });

  it('throwOnFailure: true throws after reporting failures and respects not: true', async () => {
    document.body.innerHTML = `<div id="x">hello</div>`;
    const ft = makeFt();

    await expect(
      ft.expectBatch(
        [
          { selector: '#missing', kind: 'toBeVisible', not: true, timeoutMs: 100 },
          { selector: '#x', kind: 'toHaveText', expected: 'hello', not: true, timeoutMs: 30 },
        ],
        { throwOnFailure: true },
      ),
    ).rejects.toThrow(/expectBatch/);
  });

  it('rejects non-read-only / unsupported kinds strictly', async () => {
    const ft = makeFt();
    await expect(
      ft.expectBatch([{ selector: '#x', kind: 'click' as unknown as 'toBeVisible' }]),
    ).rejects.toThrow(/unsupported/i);
  });
});
