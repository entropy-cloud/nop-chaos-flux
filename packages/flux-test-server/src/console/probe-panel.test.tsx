// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ProbePanel, type ProbeSend } from './probe-panel.js';

afterEach(() => {
  document.body.innerHTML = '';
});

async function mount(send: ProbeSend): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    createRoot(container).render(<ProbePanel send={send} />);
  });
  return container;
}

const clickButton = async (container: HTMLElement, testid: string): Promise<void> => {
  await act(async () => {
    container.querySelector<HTMLElement>(`[data-testid="${testid}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
};

const setNativeValue = (input: HTMLInputElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('WT6 console probe panel', () => {
  it('sends probe.* methods with the form fields as payload', async () => {
    const send = vi.fn(async (method: string, _params: Record<string, unknown>) => ({ probe: method, result: {} }));
    const container = await mount(send);
    await act(async () => { setNativeValue(container.querySelector<HTMLInputElement>('[data-testid="probe-cid"]')!, '9'); });
    await act(async () => { setNativeValue(container.querySelector<HTMLInputElement>('[data-testid="probe-expression"]')!, 'user.name'); });
    await clickButton(container, 'probe-why');
    await clickButton(container, 'probe-explain-value');
    await clickButton(container, 'probe-explain-meta');
    await clickButton(container, 'probe-reactions');
    await act(async () => { setNativeValue(container.querySelector<HTMLInputElement>('[data-testid="probe-impact-path"]')!, 'user.name'); });
    await clickButton(container, 'probe-impact');
    expect(send.mock.calls.map(([method]) => method)).toEqual([
      'probe.why',
      'probe.explainValue',
      'probe.explainMeta',
      'probe.reactions',
      'probe.dependencyImpact',
    ]);
    expect(send.mock.calls[0]?.[1]).toEqual({ cid: 9 });
    expect(send.mock.calls[1]?.[1]).toEqual({ cid: 9, expression: 'user.name' });
    expect(send.mock.calls[2]?.[1]).toEqual({ cid: 9, field: 'visible' });
  });

  it('renders an ok answer card with the serialized probe answer', async () => {
    const send = vi.fn(async () => ({ probe: 'why', cid: 1, result: { verdict: 'visible', parts: [], evidence: [] } }));
    const container = await mount(send);
    await clickButton(container, 'probe-why');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const card = container.querySelector('[data-testid="probe-card"]');
    expect(card).not.toBeNull();
    expect(card?.getAttribute('data-probe-method')).toBe('probe.why');
    expect(card?.textContent).toContain('visible');
  });

  it('renders an error card when the probe channel degrades (no page / kernel absent)', async () => {
    const send = vi.fn(async () => Promise.reject(new Error('kernel-not-attached: __NOP_DEBUGGER_API__ absent')));
    const container = await mount(send);
    await clickButton(container, 'probe-why');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const card = container.querySelector('[data-testid="probe-card"]');
    expect(card?.textContent).toContain('error');
    expect(card?.textContent).toContain('kernel-not-attached');
  });

  it('renders the reactions snapshot as a fireCount/dependencies table with disposed marking', async () => {
    const send = vi.fn(async () => ({
      probe: 'reactions',
      result: {
        reactions: [
          { id: 'r1', scopeId: 'scope-a', when: 'form.valid', dependencies: ['form.valid'], disposed: false, fireCount: 3 },
          { id: 'r2', scopeId: 'scope-b', dependencies: [], disposed: true, fireCount: 0 },
        ],
      },
    }));
    const container = await mount(send);
    await clickButton(container, 'probe-reactions');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const table = container.querySelector('[data-testid="probe-reactions-table"]');
    expect(table).not.toBeNull();
    const rows = container.querySelectorAll('[data-testid="probe-reactions-row"]');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('3');
    expect(rows[0]?.textContent).toContain('form.valid');
    expect(rows[1]?.textContent).toContain('disposed');
  });
});
