import React from 'react';
import type { ReactNode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChartRenderer } from '../chart-renderer.js';
import { initFluxI18n, resetFluxI18n } from '@nop-chaos/flux-i18n';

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
  ReferenceLine: createMockComponent('ReferenceLine'),
  ReferenceArea: createMockComponent('ReferenceArea'),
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

describe('ChartRenderer visual configuration (area/legend/stacked/grid/colors)', () => {
  beforeEach(() => {
    mockState.currentRegistry = undefined;
    resetFluxI18n();
    initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
  });

  afterEach(() => {
    mockState.currentRegistry = undefined;
    cleanup();
  });

  it('renders an area chart when chartType is "area"', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'area',
            xAxis: { dataKey: 'month', label: 'Month' },
            source: [
              { month: 'Jan', revenue: 12 },
              { month: 'Feb', revenue: 15 },
            ],
            series: [{ name: 'Revenue', dataRegionKey: 'revenue' }],
          },
        })}
      />,
    );

    expect(screen.getByTestId('AreaChart')).toBeTruthy();
    const area = screen.getByTestId('Area');
    expect(area.getAttribute('data-props')).toContain('revenue');
    expect(area.getAttribute('data-props')).toContain('monotone');
  });

  it('hides the legend when legend:false even with multiple series', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            xAxis: { dataKey: 'month' },
            source: [
              { month: 'Jan', revenue: 12, expenses: 8 },
              { month: 'Feb', revenue: 15, expenses: 9 },
            ],
            series: [
              { name: 'Revenue', dataRegionKey: 'revenue' },
              { name: 'Expenses', dataRegionKey: 'expenses' },
            ],
            legend: false,
          },
        })}
      />,
    );

    expect(screen.getByTestId('BarChart')).toBeTruthy();
    expect(screen.queryByTestId('ChartLegend')).toBeNull();
  });

  it('shows the legend when legend:true even with a single series', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            source: [{ month: 'Jan', value: 12 }],
            series: [{ name: 'Revenue', dataRegionKey: 'value' }],
            legend: true,
          },
        })}
      />,
    );

    expect(screen.getByTestId('ChartLegend')).toBeTruthy();
  });

  it('adds stackId to bar series when stacked:true', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            xAxis: { dataKey: 'month' },
            source: [
              { month: 'Jan', revenue: 12, expenses: 8 },
              { month: 'Feb', revenue: 15, expenses: 9 },
            ],
            series: [
              { name: 'Revenue', dataRegionKey: 'revenue' },
              { name: 'Expenses', dataRegionKey: 'expenses' },
            ],
            stacked: true,
          },
        })}
      />,
    );

    const bars = screen.getAllByTestId('Bar');
    expect(bars).toHaveLength(2);
    expect(bars[0].getAttribute('data-props')).toContain('"stackId":"a"');
    expect(bars[1].getAttribute('data-props')).toContain('"stackId":"a"');
  });

  it('adds stackId to area series when stacked:true', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'area',
            xAxis: { dataKey: 'month' },
            source: [
              { month: 'Jan', revenue: 12, expenses: 8 },
              { month: 'Feb', revenue: 15, expenses: 9 },
            ],
            series: [
              { name: 'Revenue', dataRegionKey: 'revenue' },
              { name: 'Expenses', dataRegionKey: 'expenses' },
            ],
            stacked: true,
          },
        })}
      />,
    );

    const areas = screen.getAllByTestId('Area');
    expect(areas).toHaveLength(2);
    expect(areas[0].getAttribute('data-props')).toContain('"stackId":"a"');
    expect(areas[1].getAttribute('data-props')).toContain('"stackId":"a"');
  });

  it('ignores stacked on pie (no stackId semantics)', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'pie',
            xAxis: { dataKey: 'label' },
            source: [
              { label: 'Jan', value: 12 },
              { label: 'Feb', value: 8 },
            ],
            series: [{ name: 'Revenue', dataRegionKey: 'value' }],
            stacked: true,
          },
        })}
      />,
    );

    expect(screen.getByTestId('PieChart')).toBeTruthy();
    expect(screen.getByTestId('Pie').getAttribute('data-props')).not.toContain('stackId');
  });

  it('omits CartesianGrid when grid:false', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            source: [{ month: 'Jan', value: 12 }],
            series: [{ name: 'Revenue', dataRegionKey: 'value' }],
            grid: false,
          },
        })}
      />,
    );

    expect(screen.getByTestId('BarChart')).toBeTruthy();
    expect(screen.queryByTestId('CartesianGrid')).toBeNull();
  });

  it('renders CartesianGrid by default (grid not set)', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            source: [{ month: 'Jan', value: 12 }],
            series: [{ name: 'Revenue', dataRegionKey: 'value' }],
          },
        })}
      />,
    );

    expect(screen.getByTestId('CartesianGrid')).toBeTruthy();
  });

  it('uses custom colors palette when colors is a non-empty array', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            xAxis: { dataKey: 'month' },
            source: [
              { month: 'Jan', revenue: 12, expenses: 8 },
              { month: 'Feb', revenue: 15, expenses: 9 },
            ],
            series: [
              { name: 'Revenue', dataRegionKey: 'revenue' },
              { name: 'Expenses', dataRegionKey: 'expenses' },
            ],
            colors: ['#f00', '#0f0'],
          },
        })}
      />,
    );

    const bars = screen.getAllByTestId('Bar');
    expect(bars).toHaveLength(2);
    expect(bars[0].getAttribute('data-props')).toContain('#f00');
    expect(bars[1].getAttribute('data-props')).toContain('#0f0');
    expect(screen.getByTestId('ChartContainer').getAttribute('data-props')).not.toContain(
      'hsl(var(--chart-',
    );
  });

  it('falls back to default COLORS when colors is an empty array', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            source: [{ month: 'Jan', value: 12 }],
            series: [{ name: 'Revenue', dataRegionKey: 'value' }],
            colors: [],
          },
        })}
      />,
    );

    expect(screen.getByTestId('Bar').getAttribute('data-props')).toContain('hsl(var(--chart-1))');
  });
});

// G8: pie/scatter build their data points by hand (unlike the cartesian
// charts which hand a dotted dataKey to recharts). Those hand-built lookups
// must resolve dotted paths through the nested record — same getIn contract
// as the table cell chrome (M-04). Previously they used raw record[key], so a
// dataRegionKey like "metrics.revenue" read undefined and the point vanished.
describe('dotted dataRegionKey / dataKey resolution for pie and scatter (G8)', () => {
  beforeEach(() => {
    mockState.currentRegistry = undefined;
    resetFluxI18n();
    initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
  });

  afterEach(() => {
    mockState.currentRegistry = undefined;
    cleanup();
  });

  it('resolves a dotted dataRegionKey for pie source data', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'pie',
            xAxis: { dataKey: 'label' },
            source: [{ label: 'A', metrics: { revenue: 10 } }],
            series: [{ name: 'Revenue', dataRegionKey: 'metrics.revenue' }],
          },
        })}
      />,
    );

    expect(screen.getByTestId('PieChart')).toBeTruthy();
    const pieProps = screen.getByTestId('Pie').getAttribute('data-props') ?? '';
    expect(pieProps).toContain('"value":10');
    expect(pieProps).not.toContain('"value":0');
  });

  it('resolves dotted xAxis dataKey and dataRegionKey for scatter source data', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'scatter',
            xAxis: { dataKey: 'pos.x' },
            source: [{ label: 'A', pos: { x: 1 }, metrics: { revenue: 5 } }],
            series: [{ name: 'Revenue', dataRegionKey: 'metrics.revenue' }],
          },
        })}
      />,
    );

    const scatterProps = screen.getAllByTestId('Scatter').map((node) =>
      node.getAttribute('data-props'),
    );
    const dataSeriesProps = scatterProps.find((props) => props?.includes('"x":1'));
    expect(dataSeriesProps).toBeTruthy();
    expect(dataSeriesProps).toContain('"y":5');
  });

  it('exposes dotted-path values in the textual data equivalent (sr-only summary)', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            title: 'Revenue chart',
            xAxis: { dataKey: 'label' },
            source: [{ label: 'A', metrics: { revenue: 7 } }],
            series: [{ name: 'Revenue', dataRegionKey: 'metrics.revenue' }],
          },
        })}
      />,
    );

    const equivalent = document.querySelector('[data-slot="chart-data-equivalent"]');
    expect(equivalent?.textContent).toContain('Revenue: 7');
  });
});

// SPC-style enhancement: horizontal reference lines (UCL/LCL/CL), a shaded
// band between bounds, and prominent markers for out-of-control points.
describe('ChartRenderer SPC enhancement (referenceLines / band / markers)', () => {
  beforeEach(() => {
    mockState.currentRegistry = undefined;
    resetFluxI18n();
    initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
  });

  afterEach(() => {
    mockState.currentRegistry = undefined;
    cleanup();
  });

  it('renders a ReferenceLine per referenceLines entry with y/label/dash', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'line',
            xAxis: { dataKey: 'subgroup' },
            source: [
              { subgroup: 1, mean: 10 },
              { subgroup: 2, mean: 11 },
            ],
            series: [{ name: 'Mean', dataRegionKey: 'mean' }],
            referenceLines: [
              { value: 13, label: 'UCL', dashed: true },
              { value: 7, label: 'LCL', dashed: true },
              { value: 10, label: 'CL', color: '#16a34a' },
            ],
          },
        })}
      />,
    );

    const lines = screen.getAllByTestId('ReferenceLine');
    expect(lines).toHaveLength(3);
    expect(lines[0].getAttribute('data-props')).toContain('"y":13');
    expect(lines[0].getAttribute('data-props')).toContain('UCL');
    expect(lines[0].getAttribute('data-props')).toContain('"strokeDasharray":"4 4"');
    expect(lines[2].getAttribute('data-props')).toContain('#16a34a');
    expect(lines[2].getAttribute('data-props')).not.toContain('strokeDasharray');
  });

  it('renders a shaded ReferenceArea when band has upper and lower bounds', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'line',
            xAxis: { dataKey: 'subgroup' },
            source: [{ subgroup: 1, mean: 10 }],
            series: [{ name: 'Mean', dataRegionKey: 'mean' }],
            band: { upper: 13, lower: 7, color: '#22c55e', opacity: 0.15 },
          },
        })}
      />,
    );

    const area = screen.getByTestId('ReferenceArea');
    const props = area.getAttribute('data-props') ?? '';
    expect(props).toContain('"y1":13');
    expect(props).toContain('"y2":7');
    expect(props).toContain('#22c55e');
    expect(props).toContain('"fillOpacity":0.15');
  });

  it('ignores band entries with missing or non-finite bounds', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'line',
            source: [{ subgroup: 1, mean: 10 }],
            series: [{ name: 'Mean', dataRegionKey: 'mean' }],
            band: { upper: 13 },
          },
        })}
      />,
    );

    expect(screen.queryByTestId('ReferenceArea')).toBeNull();
  });

  it('applies a marker dot function when markers.dataKey flags points', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'line',
            xAxis: { dataKey: 'subgroup' },
            source: [
              { subgroup: 1, mean: 10, ooc: false },
              { subgroup: 2, mean: 14, ooc: true },
            ],
            series: [{ name: 'Mean', dataRegionKey: 'mean' }],
            markers: { dataKey: 'ooc', color: '#ef4444' },
          },
        })}
      />,
    );

    const line = screen.getByTestId('Line');
    expect(line.getAttribute('data-props')).toContain('"dot":"[function]"');
  });

  it('applies a marker dot function when markers.indices lists points', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'line',
            source: [{ subgroup: 1, mean: 10 }],
            series: [{ name: 'Mean', dataRegionKey: 'mean' }],
            markers: { indices: [0], color: '#ef4444' },
          },
        })}
      />,
    );

    expect(screen.getByTestId('Line').getAttribute('data-props')).toContain('"dot":"[function]"');
  });

  it('sanitizes referenceLines without a finite value and keeps dot=false when no markers', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'line',
            source: [{ subgroup: 1, mean: 10 }],
            series: [{ name: 'Mean', dataRegionKey: 'mean' }],
            referenceLines: [{ label: 'stray' }, { value: 5 }],
          },
        })}
      />,
    );

    const lines = screen.getAllByTestId('ReferenceLine');
    expect(lines).toHaveLength(1);
    expect(lines[0].getAttribute('data-props')).toContain('"y":5');
    expect(screen.getByTestId('Line').getAttribute('data-props')).toContain('"dot":false');
  });

  it('skips the overlay entirely when referenceLines/band are absent', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            source: [{ month: 'Jan', value: 12 }],
            series: [{ name: 'Revenue', dataRegionKey: 'value' }],
          },
        })}
      />,
    );

    expect(screen.queryByTestId('ReferenceLine')).toBeNull();
    expect(screen.queryByTestId('ReferenceArea')).toBeNull();
  });

  it('does not render the overlay on pie charts', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'pie',
            xAxis: { dataKey: 'label' },
            source: [{ label: 'Jan', value: 12 }],
            series: [{ name: 'Revenue', dataRegionKey: 'value' }],
            referenceLines: [{ value: 10, label: 'UCL' }],
          },
        })}
      />,
    );

    expect(screen.getByTestId('PieChart')).toBeTruthy();
    expect(screen.queryByTestId('ReferenceLine')).toBeNull();
  });

  it('exposes reference lines in the sr-only textual equivalent', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'line',
            xAxis: { dataKey: 'subgroup' },
            source: [{ subgroup: 1, mean: 10 }],
            series: [{ name: 'Mean', dataRegionKey: 'mean' }],
            referenceLines: [
              { value: 13, label: 'UCL' },
              { value: 7, label: 'LCL' },
            ],
          },
        })}
      />,
    );

    const equivalent = document.querySelector('[data-slot="chart-data-equivalent"]');
    expect(equivalent?.textContent).toContain('References: UCL: 13, LCL: 7');
  });

  it('keys the legend config by dataRegionKey so legend lookups match the recharts payload dataKey', () => {
    render(
      <ChartRenderer
        {...makeProps({
          props: {
            chartType: 'bar',
            xAxis: { dataKey: 'month' },
            source: [
              { month: 'Jan', revenue: 12 },
              { month: 'Feb', revenue: 15 },
            ],
            series: [{ name: 'Revenue', dataRegionKey: 'revenue' }],
          },
        })}
      />,
    );

    const containerProps = screen.getByTestId('ChartContainer').getAttribute('data-props') ?? '';
    // dataRegionKey 键（recharts legend payload 的 dataKey）与 name 别名都必须存在，
    // 否则 legend 查找落空只剩色点（2026-09-13 实机确认的空白标签缺陷）。
    expect(containerProps).toContain('"revenue"');
    expect(containerProps).toContain('"Revenue"');
  });
});

describe('ChartRenderer source updates', () => {
  beforeEach(() => {
    resetFluxI18n();
    initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
  });

  afterEach(() => {
    cleanup();
  });

  it('re-renders when source rows change', () => {
    const view = (rows: Array<{ name: string; value: number }>) => (
      <ChartRenderer
        {...makeProps({
          props: { chartType: 'bar', source: rows, xField: 'name', yField: 'value' },
        })}
      />
    );

    const { rerender } = render(view([{ name: 'A', value: 1 }]));
    rerender(view([{ name: 'B', value: 2 }]));

    expect(screen.getAllByTestId('BarChart').length).toBeGreaterThan(0);
  }, 5_000);
});
