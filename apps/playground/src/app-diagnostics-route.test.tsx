// @vitest-environment happy-dom

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { readDiagnosticsEnabled } from './route-model';

const performanceTablePageSpy = vi.fn();

vi.mock('@nop-chaos/flux-react', () => ({
  // M1a Phase 2 install-channel stubs: definition modules imported through
  // the mock chain construct bindings; these tests never render via install.
  bindComponent: (definition: unknown, component: unknown) => ({ definition, component }),
  installBindings: () => undefined,
  toRendererBindings: (entries: { definition?: unknown }[]) =>
    entries.map((entry) => ('definition' in entry ? entry : { definition: entry, component: (entry as { component: unknown }).component })),
  createDefaultRegistry: () => ({ register: () => undefined }),
  createSchemaRenderer: () => () => null,
  // graph-definitions（本测试未 mock graph 包）经统一延迟加载机制消费该导出。
  createLazyRendererComponent: () => () => null,
}));

vi.mock('@nop-chaos/flux-renderers-basic', () => ({
  registerBasicRenderers: () => undefined,
}));

vi.mock('@nop-chaos/flux-renderers-form', () => ({
  registerFormRenderers: () => undefined,
}));

vi.mock('@nop-chaos/flux-renderers-form-advanced', () => ({
  registerFormAdvancedRenderers: () => undefined,
}));

vi.mock('@nop-chaos/flux-renderers-data', () => ({
  registerDataRenderers: () => undefined,
}));

vi.mock('@nop-chaos/flux-renderers-map', () => ({
  registerMapRenderers: () => undefined,
}));

vi.mock('@nop-chaos/flux-renderers-pivot', () => ({
  registerPivotRenderers: () => undefined,
}));
vi.mock('@nop-chaos/flux-renderers-industrial', () => ({
  registerScadaRenderers: () => undefined,
  registerScadaSymbols: () => undefined,
}));

vi.mock('@nop-chaos/flux-renderers-industrial/editor', () => ({
  registerScadaEditorRenderers: () => undefined,
  // plan 522 / L5.4：demo 页新消费的内存 storage 工厂（scada-editor-demo.tsx 模块级调用）。
  createInMemoryTemplateStorage: () => ({
    listTemplates: async () => [],
    saveTemplate: async () => undefined,
    deleteTemplate: async () => undefined,
  }),
  createInMemoryStationStorage: () => ({
    loadStation: async () => null,
    saveStation: async () => undefined,
    loadScreen: async () => null,
    saveScreen: async () => undefined,
    deleteScreen: async () => undefined,
  }),
}));

vi.mock('@nop-chaos/nop-debugger', () => ({
  NopDebuggerPanel: () => null,
  createNopDebugger: () => ({
    id: 'test-debugger',
    decorateEnv: (env: unknown) => env,
    plugin: {},
    onActionError: () => undefined,
    setRuntime: () => undefined,
    setComponentRegistry: () => undefined,
    setActionScope: () => undefined,
    getSnapshot: () => ({
      enabled: true,
      panelOpen: false,
      paused: false,
      events: [],
      filters: [],
      activeTab: 'timeline',
      position: { x: 24, y: 24 },
    }),
    subscribe: () => () => undefined,
  }),
}));

vi.mock('./pages/home-page', () => ({
  HomePage: () => <div data-testid="home-page">home</div>,
}));

vi.mock('./component-lab', () => ({
  ComponentLabPage: () => <div data-testid="component-lab-page">lab</div>,
}));

vi.mock('./pages/flux-basic-page', () => ({
  FluxBasicPage: () => <div data-testid="flux-basic-page">flux-basic</div>,
}));

vi.mock('./pages/code-editor-page', () => ({
  CodeEditorPage: () => <div data-testid="code-editor-page">code-editor</div>,
}));

vi.mock('./pages/flow-designer-page', () => ({
  FlowDesignerPage: () => <div data-testid="flow-designer-page">flow-designer</div>,
}));

vi.mock('./pages/taskflow-designer-page', () => ({
  TaskFlowDesignerPage: () => <div data-testid="taskflow-designer-page">taskflow-designer</div>,
}));

vi.mock('./pages/performance-table-page', () => ({
  PerformanceTablePage: (props: unknown) => {
    performanceTablePageSpy(props);
    return <div data-testid="performance-table-page">performance-table</div>;
  },
}));

vi.mock('./pages/component-handles-demo', () => ({
  ComponentHandlesDemoPage: () => <div data-testid="component-handles-page">component-handles</div>,
}));

vi.mock('./pages/event-prevention-demo', () => ({
  EventPreventionDemoPage: () => <div data-testid="event-prevention-page">event-prevention</div>,
}));

import { App } from './App';

describe('App diagnostics routing', () => {
  beforeEach(() => {
    performanceTablePageSpy.mockClear();
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState({}, '', '/');
  });

  it('reads diagnostics query flag from search params', () => {
    expect(readDiagnosticsEnabled('')).toBe(false);
    expect(readDiagnosticsEnabled('?diagnostics=0')).toBe(false);
    expect(readDiagnosticsEnabled('?diagnostics=1')).toBe(true);
    expect(readDiagnosticsEnabled('diagnostics=1')).toBe(true);
  });

  it('keeps ordinary performance-table route lightweight by default', async () => {
    window.history.replaceState({}, '', '/#/performance-table');

    render(<App />);

    // 内核异步加载：RouteHost 就绪后才挂载路由页（见 App.tsx RouteHost 注释）
    expect(await screen.findByTestId('performance-table-page')).toBeTruthy();
    expect(performanceTablePageSpy).toHaveBeenCalledTimes(1);
    expect(performanceTablePageSpy.mock.calls[0][0]).toMatchObject({
      diagnosticsEnabled: false,
      debuggerController: expect.objectContaining({ id: 'test-debugger' }),
    });
  });

  it('enters the same page in diagnostics mode for query-before-hash URLs', async () => {
    window.history.replaceState({}, '', '/?diagnostics=1#/performance-table');

    render(<App />);

    expect(await screen.findByTestId('performance-table-page')).toBeTruthy();
    expect(performanceTablePageSpy).toHaveBeenCalledTimes(1);
    expect(performanceTablePageSpy.mock.calls[0][0]).toMatchObject({
      diagnosticsEnabled: true,
      debuggerController: expect.objectContaining({ id: 'test-debugger' }),
    });
  });
});
