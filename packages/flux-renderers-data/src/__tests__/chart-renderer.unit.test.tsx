import React from 'react';
import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChartRenderer } from '../chart-renderer.js';
import { addResources, initFluxI18n, resetFluxI18n } from '@nop-chaos/flux-i18n';

const mockState: {
  currentRegistry: { register: ReturnType<typeof vi.fn> } | undefined;
} = {
  currentRegistry: undefined,
};

function simplifyValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (
    value == null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }

  if (typeof value === 'function') {
    return '[function]';
  }

  if (Array.isArray(value)) {
    return value.map((item) => simplifyValue(item, seen));
  }

  if (typeof value === 'object') {
    if (seen.has(value)) {
      return '[circular]';
    }
    seen.add(value);

    if ('$$typeof' in (value as Record<string, unknown>)) {
      return '[react-element]';
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      return '[object]';
    }

    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([key]) => key !== 'children')
        .map(([key, entry]) => [key, simplifyValue(entry, seen)]),
    );
  }

  return String(value);
}

function simplifyProps(props: Record<string, unknown>) {
  return simplifyValue(props) as Record<string, unknown>;
}

function createMockComponent(name: string) {
  return function MockComponent(props: Record<string, unknown>) {
    return React.createElement(
      'div',
      {
        'data-testid': name,
        'data-props': JSON.stringify(simplifyProps(props)),
      },
      props.children as ReactNode,
    );
  };
}

vi.mock('@nop-chaos/flux-react', () => ({
  // M1a Phase 2 install-channel stubs: definition modules imported through
  // the mock chain construct bindings; these tests never render via install.
  bindComponent: (definition: unknown, component: unknown) => ({ definition, component }),
  toRendererBindings: (entries: { definition?: unknown }[]) =>
    entries.map((entry) => ('definition' in entry ? entry : { definition: entry, component: (entry as { component: unknown }).component })),
    asReactNode: (value: unknown) => value as object,
  useCurrentComponentRegistry: () => mockState.currentRegistry,
  hasRendererSlotContent: (content: unknown) => content !== null && content !== undefined && content !== false,
  resolveRendererSlotContent: (props: any, key: string, options: { fallback: string }) =>
    props.regions?.[key]?.render?.() ?? props.props[key] ?? options?.fallback,
}));

vi.mock('@nop-chaos/ui', () => ({
  cn: (...values: Array<string | undefined>) => values.filter(Boolean).join(' '),
  Spinner: (props: Record<string, unknown>) =>
    React.createElement('span', { 'data-testid': 'spinner', ...props }),
}));

vi.mock('@nop-chaos/ui/chart', () => ({
  ChartContainer: createMockComponent('ChartContainer'),
  ChartTooltip: createMockComponent('ChartTooltip'),
  ChartTooltipContent: createMockComponent('ChartTooltipContent'),
  ChartLegend: createMockComponent('ChartLegend'),
  ChartLegendContent: createMockComponent('ChartLegendContent'),
}));

vi.mock('recharts', () => ({
  AreaChart: createMockComponent('AreaChart'),
  Area: createMockComponent('Area'),
  BarChart: createMockComponent('BarChart'),
  Bar: createMockComponent('Bar'),
  LineChart: createMockComponent('LineChart'),
  Line: createMockComponent('Line'),
  PieChart: createMockComponent('PieChart'),
  Pie: createMockComponent('Pie'),
  Cell: createMockComponent('Cell'),
  ScatterChart: createMockComponent('ScatterChart'),
  Scatter: createMockComponent('Scatter'),
  XAxis: createMockComponent('XAxis'),
  YAxis: createMockComponent('YAxis'),
  CartesianGrid: createMockComponent('CartesianGrid'),
}));

function makeProps(overrides: Record<string, unknown> = {}) {
  return {
    id: 'chart-node',
    props: {},
    meta: { cid: 7, className: 'custom-chart', testid: 'chart-root' },
    events: { onClick: vi.fn(), onHover: vi.fn() },
    helpers: {},
    regions: {},
    node: {},
    ...overrides,
  } as any;
}

describe('ChartRenderer', () => {
  beforeEach(() => {
    mockState.currentRegistry = undefined;
    resetFluxI18n();
    initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
  });

  afterEach(() => {
    mockState.currentRegistry = undefined;
    cleanup();
  });

  it('renders empty content when no series data exists', () => {
    render(<ChartRenderer {...makeProps({ props: { empty: 'Nothing to show' } })} />);

    expect(screen.getByText('Nothing to show')).toBeTruthy();
    expect(document.querySelector('[data-slot="chart-empty"]')).toBeTruthy();
    expect(document.querySelector('[data-slot="chart-canvas"]')).toBeNull();
  });

  it('shows the loading state (not the empty state) on a first async load with no data yet', () => {
    render(<ChartRenderer {...makeProps({ props: { loading: true, source: [] } })} />);

    expect(document.querySelector('[data-slot="chart-loading"]')).toBeTruthy();
    expect(screen.getByTestId('spinner')).toBeTruthy();
    expect(document.querySelector('[data-slot="chart-empty"]')).toBeNull();
  });

  // DD1 "explicit empty state, never error" hard contract: every empty-ish
  // source shape ([], undefined, null) resolves to the empty branch instead of
  // throwing, and malformed series never throws (sanitizeSeries/isChartDatum
  // guard the render path).
  it.each([
    ['empty array', []],
    ['undefined source', undefined],
    ['null source', null],
  ])('renders the empty state for %s without erroring (DD1)', (_label, source) => {
    render(
      <ChartRenderer
        {...makeProps({ props: { source, series: [null, { name: 'Bad', data: [null, 'x'] }], empty: 'empty' } })}
      />,
    );

    expect(screen.getByText('empty')).toBeTruthy();
    expect(document.querySelector('[data-slot="chart-empty"]')).toBeTruthy();
    expect(document.querySelector('[data-slot="chart-canvas"]')).toBeNull();
  });

  it('keeps the chart-canvas node identity stable across a data update with no loading flash (DD2)', () => {
    const { rerender } = render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            source: [{ label: 'Jan', value: 3 }],
            series: [{ name: 'Revenue', dataRegionKey: 'value' }],
          },
        })}
      />,
    );

    const canvasBefore = document.querySelector('[data-slot="chart-canvas"]') as HTMLElement;
    expect(canvasBefore).toBeTruthy();
    expect(canvasBefore.getAttribute('data-loading')).toBeNull();
    expect(screen.getByTestId('BarChart')).toBeTruthy();

    // update the data in-place (new prop value)
    rerender(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            source: [
              { label: 'Jan', value: 3 },
              { label: 'Feb', value: 5 },
            ],
            series: [{ name: 'Revenue', dataRegionKey: 'value' }],
          },
        })}
      />,
    );

    const canvasAfter = document.querySelector('[data-slot="chart-canvas"]') as HTMLElement;
    // same host node (no remount), still no loading flash
    expect(canvasAfter).toBe(canvasBefore);
    expect(canvasAfter.getAttribute('data-loading')).toBeNull();
    expect(document.querySelector('[data-slot="chart-empty"]')).toBeNull();
  });

  // I2 leak-guard: a high-surface renderer's default user-visible string must be
  // registry-driven (resolved through t()), NOT a baked-in literal. Overriding
  // the `flux.common.noData` resource must surface in the chart's empty fallback
  // — if a future change hardcodes the string, this guard fails.
  it('drives the empty fallback through the i18n registry, not a baked-in literal (I2)', () => {
    addResources('en-US', 'flux', { common: { noData: 'REGISTRY_NO_DATA_OVERRIDE' } });
    render(<ChartRenderer {...makeProps({ props: { source: [] } })} />);

    expect(screen.getByText('REGISTRY_NO_DATA_OVERRIDE')).toBeTruthy();
  });

  it('renders loading state and forwards click and hover events', () => {
    const onClick = vi.fn();
    const onHover = vi.fn();

    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            source: [{ label: 'Jan', value: 3 }],
            loading: true,
          },
          events: { onClick, onHover },
        })}
      />,
    );

    const canvas = document.querySelector('[data-slot="chart-canvas"]') as HTMLElement;
    expect(canvas).toBeTruthy();
    expect(screen.getByText(/Loading|加载中/)).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Chart' })).toBeTruthy();
    expect(screen.getByRole('status').getAttribute('aria-live')).toBe('polite');

    fireEvent.click(canvas);
    fireEvent.keyDown(canvas, { key: 'Enter' });
    fireEvent.keyDown(canvas, { key: ' ' });
    fireEvent.mouseEnter(canvas);
    expect(onClick).toHaveBeenCalledTimes(3);
    expect(onHover).toHaveBeenCalled();

    // Event payload contract (definition eventContracts): the raw DOM event is
    // the payload (first arg); the second arg is the dispatch context.
    const clickArgs = onClick.mock.calls[0];
    expect(clickArgs[0]).toBeTruthy();
    expect(typeof (clickArgs[0] as { type?: string }).type).toBe('string');
    expect(clickArgs[1]).toEqual({});
  });

  it('uses the chart title as the canvas accessible name when present', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            title: 'Revenue chart',
            source: [{ label: 'Jan', value: 3 }],
          },
        })}
      />,
    );

    expect(screen.getByLabelText('Revenue chart')).toBeTruthy();
  });

  it('colors bar points per-point via the series colors palette', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            source: [
              { label: 'a', v: 1 },
              { label: 'b', v: 2 },
              { label: 'c', v: 3 },
            ],
            series: [{ name: 'S', dataRegionKey: 'v', colors: ['#111111', '#222222'] }],
          },
        })}
      />,
    );

    const cells = document.querySelectorAll('[data-testid="Cell"]');
    expect(cells.length).toBe(3);
    const fills = Array.from(cells).map(
      (cell) => JSON.parse(cell.getAttribute('data-props')!).fill,
    );
    // Palette wraps beyond its length.
    expect(fills).toEqual(['#111111', '#222222', '#111111']);
  });

  it('colors bar points from a colorRegionKey field on each record', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            source: [
              { label: 'a', v: 1, tone: '#ff0000' },
              { label: 'b', v: 2, tone: '#00ff00' },
            ],
            series: [{ name: 'S', dataRegionKey: 'v', colorRegionKey: 'tone' }],
          },
        })}
      />,
    );

    const cells = document.querySelectorAll('[data-testid="Cell"]');
    expect(cells.length).toBe(2);
    const fills = Array.from(cells).map(
      (cell) => JSON.parse(cell.getAttribute('data-props')!).fill,
    );
    expect(fills).toEqual(['#ff0000', '#00ff00']);
  });

  it('emits no cells when the series declares no per-point coloring', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            source: [{ label: 'a', v: 1 }],
            series: [{ name: 'S', dataRegionKey: 'v' }],
          },
        })}
      />,
    );
    expect(document.querySelectorAll('[data-testid="Cell"]').length).toBe(0);
  });

  it('renders a region-backed title and exposes it through aria-labelledby', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            source: [{ label: 'Jan', value: 3 }],
          },
          regions: {
            title: {
              render: () => <span>Revenue slot</span>,
            },
          },
        })}
      />,
    );

    const title = document.querySelector('[data-slot="chart-title"]');
    const canvas = document.querySelector('[data-slot="chart-canvas"]');

    expect(title?.textContent).toContain('Revenue slot');
    expect(title?.id).toBeTruthy();
    expect(canvas?.getAttribute('aria-labelledby')).toBe(title?.id);
    expect(canvas?.getAttribute('aria-label')).toBeNull();
  });

  it('renders a textual data equivalent for assistive technologies', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            title: 'Revenue chart',
            xAxis: { dataKey: 'month' },
            source: [
              { month: 'Jan', value: 3 },
              { month: 'Feb', value: 5 },
            ],
            series: [{ name: 'Revenue', dataRegionKey: 'value' }],
          },
        })}
      />,
    );

    const equivalent = document.querySelector('[data-slot="chart-data-equivalent"]');
    expect(equivalent?.textContent).toContain('Revenue chart');
    expect(equivalent?.textContent).toContain('Jan: Revenue: 3');
    expect(equivalent?.textContent).toContain('Feb: Revenue: 5');
  });

  it('registers a chart handle and supports the resize capability', () => {
    const dispose = vi.fn();
    const register = vi.fn(() => dispose);
    mockState.currentRegistry = { register };

    const { unmount } = render(
      <ChartRenderer
        {...makeProps({
          props: {
            componentId: 'sales-chart',
            source: [{ label: 'Jan', value: 3 }],
            series: [{ name: 'Revenue', dataRegionKey: 'value' }],
          },
        })}
      />,
    );

    const handle = (register.mock.lastCall as unknown[] | undefined)?.[0] as any;
    expect(handle).toBeTruthy();
    expect(register).toHaveBeenCalledWith(expect.any(Object), { cid: 7 });
    expect(handle.id).toBe('sales-chart');
    expect(handle.capabilities.hasMethod('resize')).toBe(true);
    expect(handle.capabilities.listMethods()).toEqual(['resize']);
    expect(handle.capabilities.invoke('resize')).toEqual({ ok: true });
    expect(handle.capabilities.invoke('unknown').ok).toBe(false);

    unmount();
    expect(dispose).toHaveBeenCalled();
  });

  it('renders a pie chart from source data and shows legend for multiple series', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'pie',
            title: 'Sales',
            xAxis: { dataKey: 'label' },
            source: [
              { label: 'Jan', value: 12 },
              { label: 'Feb', value: 8 },
            ],
            series: [
              { name: 'Revenue', dataRegionKey: 'value' },
              { name: 'Costs', dataRegionKey: 'value' },
            ],
          },
        })}
      />,
    );

    expect(screen.getByTestId('PieChart')).toBeTruthy();
    expect(screen.getByTestId('Pie')).toBeTruthy();
    // ux-r12 cp3：pie 图例改为逐切片渲染（PieSliceLegend）——共享 ChartLegendContent
    // 按 ChartConfig 系列查表会把每个切片都标成系列名（订单数×N）
    expect(screen.queryByTestId('ChartLegend')).toBeNull();
    expect(screen.getByText('Jan')).toBeTruthy();
    expect(screen.getByText('Feb')).toBeTruthy();
    expect(screen.getAllByTestId('Cell')).toHaveLength(2);
    expect(screen.getByTestId('ChartContainer').getAttribute('data-props')).toContain('Revenue');
  });

  // plan 839 N5: H22 keyed legend/cell on name+value, which still collides when
  // both name AND value repeat across rows — React warns on duplicate keys and
  // drops one of the siblings, losing a legend entry.
  it('renders duplicate name+value pie rows without duplicate-key warnings', () => {
    const keyWarnings: string[] = [];
    const errorSpy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      const message = args
        .map((item) => (typeof item === 'string' ? item : ''))
        .join(' ');
      if (/same key/i.test(message)) {
        keyWarnings.push(message);
      }
    });

    try {
      render(
        <ChartRenderer
          {...makeProps({
            props: {
              chartType: 'pie',
              legend: true,
              xAxis: { dataKey: 'label' },
              source: [
                { label: 'A', value: 1 },
                { label: 'A', value: 1 },
              ],
              series: [{ name: 'Revenue', dataRegionKey: 'value' }],
            },
          })}
        />,
      );
    } finally {
      errorSpy.mockRestore();
    }

    expect(keyWarnings).toHaveLength(0);
    expect(screen.getAllByText('A')).toHaveLength(2);
    expect(screen.getAllByTestId('Cell')).toHaveLength(2);
    const equivalent = document.querySelector('[data-slot="chart-data-equivalent"]');
    expect(equivalent?.querySelectorAll('li')).toHaveLength(2);
  });

  it('renders scatter data mappings, line fallback series, and bar fallback config branches', () => {
    const { rerender } = render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'scatter',
            xAxis: { dataKey: 'label', label: 'Month' },
            yAxis: { label: 'Value' },
            source: [{ label: 'Jan', value: 9 }],
            series: [
              { name: 'Revenue', dataRegionKey: 'value' },
              { name: 'Costs', dataRegionKey: 'value' },
            ],
          },
        })}
      />,
    );

    expect(screen.getByTestId('ScatterChart')).toBeTruthy();
    expect(screen.getByTestId('XAxis').getAttribute('data-props')).toContain('Month');
    expect(screen.getAllByTestId('Scatter')).toHaveLength(2);

    const scatterProps = screen.getAllByTestId('Scatter').map((node) =>
      node.getAttribute('data-props'),
    );
    expect(scatterProps[0]).toContain('Revenue');

    rerender(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'line',
            series: [{ data: [1, 2, 3] }],
          },
        })}
      />,
    );

    expect(screen.getByTestId('LineChart')).toBeTruthy();
    expect(screen.getByTestId('Line').getAttribute('data-props')).toContain('value');
    expect(screen.getByTestId('Line').getAttribute('data-props')).toContain('hsl(var(--chart-1))');
    expect(screen.getByTestId('ChartContainer').getAttribute('data-props')).toContain('Value');

    rerender(
      <ChartRenderer
        {...makeProps({
          props: {
            source: [{ value: 5 }],
            series: [],
          },
        })}
      />,
    );

    expect(screen.getByTestId('BarChart')).toBeTruthy();
    expect(screen.getByTestId('Bar').getAttribute('data-props')).toContain('value');
    expect(screen.getByTestId('Bar').getAttribute('data-props')).toContain('hsl(var(--chart-1))');
  });

  it('uses visible theme colors for named cartesian series', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'line',
            xAxis: { dataKey: 'month', label: 'Month' },
            source: [
              { month: 'Jan', revenue: 12, expenses: 8 },
              { month: 'Feb', revenue: 15, expenses: 9 },
            ],
            series: [
              { name: 'Revenue', dataRegionKey: 'revenue' },
              { name: 'Expenses', dataRegionKey: 'expenses' },
            ],
          },
        })}
      />,
    );

    const lines = screen.getAllByTestId('Line');
    expect(lines).toHaveLength(2);
    expect(lines[0].getAttribute('data-props')).toContain('hsl(var(--chart-1))');
    expect(lines[1].getAttribute('data-props')).toContain('hsl(var(--chart-2))');
    expect(screen.getByTestId('ChartContainer').getAttribute('data-props')).toContain('Revenue');
    expect(screen.getByTestId('ChartContainer').getAttribute('data-props')).toContain('Expenses');
  });

  it('filters malformed chart series and invalid chart types instead of crashing render', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bogus',
            source: [{ month: 'Jan', value: 3 }],
            xAxis: { dataKey: 'month' },
            series: [null, { name: 'Broken', data: [null, { value: 'bad' }] }, { name: 'Revenue', type: 'line', data: [1, { name: 'Feb', value: 2 }] }],
          },
        })}
      />,
    );

    expect(screen.getByTestId('BarChart')).toBeTruthy();
    expect(screen.getAllByTestId('Bar')).toHaveLength(2);
    expect(screen.getByTestId('ChartContainer').getAttribute('data-props')).toContain('Revenue');
    expect(document.querySelector('[data-slot="chart-empty"]')).toBeNull();
  });
});
