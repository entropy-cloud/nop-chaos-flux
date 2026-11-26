// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { buildFtGlobal } from './ft.js';
import type { DebuggerApiView } from './types.js';

function makeApi(overrides: Partial<DebuggerApiView> = {}): DebuggerApiView {
  return {
    inspectByCid: (cid: number) => ({ cid, mounted: true }),
    evaluateNodeExpression: (args: { cid: number; expression: string }) => ({
      ok: true,
      value: `val(${args.cid},${args.expression})`,
    }),
    ...overrides,
  } as DebuggerApiView;
}

describe('ft.evalNode', () => {
  it('delegates a numeric cid straight to kernel evaluateNodeExpression', async () => {
    const kernel = makeApi();
    const spy = vi.spyOn(kernel, 'evaluateNodeExpression');
    const ft = buildFtGlobal(() => kernel);
    const value = await ft.evalNode(11, 'enabled');
    expect(value).toBe('val(11,enabled)');
    expect(spy).toHaveBeenCalledWith({ cid: 11, expression: 'enabled' });
  });

  it('resolves a string id through the inspect surface before evaluating', async () => {
    document.body.innerHTML = '<div data-cid="42" data-testid="node-42"></div>';
    const kernel = makeApi({
      inspectByElement: (element: Element) => ({
        cid: Number(element.getAttribute('data-cid')),
        mounted: true,
      }),
    }) as DebuggerApiView;
    const spy = vi.spyOn(kernel, 'evaluateNodeExpression');
    const ft = buildFtGlobal(() => kernel);
    const value = await ft.evalNode('node-42', 'enabled');
    expect(value).toBe('val(42,enabled)');
    expect(spy).toHaveBeenCalledWith({ cid: 42, expression: 'enabled' });
  });

  it('propagates a failed kernel evaluation (ok:false) as an error', async () => {
    const kernel = makeApi({
      evaluateNodeExpression: () => ({ ok: false, error: 'Expression evaluation failed' }),
    }) as DebuggerApiView;
    const ft = buildFtGlobal(() => kernel);
    await expect(ft.evalNode(1, 'enabled')).rejects.toThrow('Expression evaluation failed');
  });

  it('throws kernel-not-attached when no api is present', async () => {
    const ft = buildFtGlobal(() => undefined);
    await expect(ft.evalNode(1, 'enabled')).rejects.toThrow('kernel-not-attached');
  });
});
