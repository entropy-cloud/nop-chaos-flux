import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RendererComponentProps } from '@nop-chaos/flux-core';
import type { EChartsSchema } from '../echarts-schemas.js';

const mockInit = vi.fn(() => ({
  setOption: vi.fn(),
  resize: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock('@nop-chaos/flux-react', () => ({
  bindComponent: (definition: unknown, component: unknown) => ({ definition, component }),
  toRendererBindings: (entries: { definition?: unknown }[]) =>
    entries.map((entry) => ('definition' in entry ? entry : { definition: entry, component: (entry as { component: unknown }).component })),
  asReactNode: (value: unknown) => value as object,
  useCurrentComponentRegistry: () => undefined,
  useRenderScope: () => undefined,
  createNormalizedActionEvent: (event: unknown) => event,
  hasRendererSlotContent: (content: unknown) =>
    content !== null && content !== undefined && content !== false,
  resolveRendererSlotContent: (props: any, key: string, options: { fallback: string }) =>
    props.regions?.[key]?.render?.() ?? props.props[key] ?? options?.fallback,
}));

vi.mock('@nop-chaos/ui', () => ({
  cn: (...values: Array<string | undefined>) => values.filter(Boolean).join(' '),
  Spinner: () => null,
}));

vi.mock('@nop-chaos/flux-i18n', () => ({
  t: (key: string) => key,
}));

function createProps(overrides: Record<string, unknown>): RendererComponentProps<EChartsSchema> {
  return {
    id: 'echarts-recover-1',
    path: '$',
    schema: { type: 'echarts', ...overrides } as unknown as EChartsSchema,
    templateNode: {},
    node: {},
    props: { ...overrides },
    meta: { cid: 7 },
    regions: {},
    events: {},
    reactions: {},
    helpers: {},
  } as unknown as RendererComponentProps<EChartsSchema>;
}

afterEach(() => {
  cleanup();
  vi.doUnmock('../echarts-setup.js');
  vi.resetModules();
  vi.restoreAllMocks();
  mockInit.mockClear();
});

describe('EChartsRenderer chunk failure recovery', () => {
  it('recovers from a transient chunk failure via the bounded auto-retry', async () => {
    let setupAttempts = 0;
    vi.doMock('../echarts-setup.js', () => {
      setupAttempts += 1;
      if (setupAttempts === 1) {
        throw new Error('transient chunk failure');
      }
      return { getECharts: () => ({ init: mockInit, registerMap: vi.fn() }) };
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { EChartsRenderer } = await import('../echarts-renderer.js');
    const { container } = render(
      <EChartsRenderer {...createProps({ option: { series: [{ type: 'bar' }] } })} />,
    );

    await vi.waitFor(
      () => {
        expect(mockInit).toHaveBeenCalled();
      },
      { timeout: 5000 },
    );
    // Exactly two loader attempts: initial failure + one flag-flip auto-retry.
    expect(setupAttempts).toBe(2);
    expect(container.querySelector('[data-slot="echarts-error"]')).toBeNull();
    const canvas = container.querySelector('[data-slot="echarts-canvas"]');
    expect(canvas).not.toBeNull();
    expect(canvas?.hasAttribute('hidden')).toBe(false);
  });

  it('renders the error placeholder in preference to the empty-data placeholder', async () => {
    vi.doMock('../echarts-setup.js', () => {
      throw new Error('echarts chunk unavailable');
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { EChartsRenderer } = await import('../echarts-renderer.js');
    const { container } = render(
      <EChartsRenderer
        {...createProps({ option: { series: [{ type: 'bar' }] }, dataset: { source: [] } })}
      />,
    );

    await vi.waitFor(() => {
      expect(container.querySelector('[data-slot="echarts-error"]')).not.toBeNull();
    });
    expect(container.querySelector('[data-slot="echarts-empty"]')).toBeNull();
  });

  it('keeps a persistent failure stable without retry loops, and retries on an external trigger', async () => {
    let setupAttempts = 0;
    vi.doMock('../echarts-setup.js', () => {
      setupAttempts += 1;
      throw new Error('persistent chunk failure');
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { EChartsRenderer } = await import('../echarts-renderer.js');
    const props = { option: { series: [{ type: 'bar' }] } };
    const { container, rerender } = render(<EChartsRenderer {...createProps(props)} />);

    await vi.waitFor(() => {
      expect(container.querySelector('[data-slot="echarts-error"]')).not.toBeNull();
    });
    const attemptsAfterFailure = setupAttempts;
    // Flag stays true after the single auto-retry, so attempts must settle.
    expect(attemptsAfterFailure).toBe(2);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(setupAttempts).toBe(attemptsAfterFailure);

    // An external dep change (loading toggle) must reach the retry channel.
    rerender(<EChartsRenderer {...createProps({ ...props, loading: true })} />);
    await vi.waitFor(() => {
      expect(setupAttempts).toBeGreaterThan(attemptsAfterFailure);
    });
    expect(container.querySelector('[data-slot="echarts-error"]')).not.toBeNull();
  });
});
