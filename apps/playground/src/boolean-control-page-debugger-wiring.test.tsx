// @vitest-environment happy-dom

import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';

// Discriminating test (plan 2026-11-26 kernel-semantic-data-plane-runner-liveness,
// Phase 1): the boolean-control-value-contract route is the E5 Phase 2 pilot
// surface. Before the fix the demo page never received the debugger controller,
// so schema-renderer's onRuntimeChange/onComponentRegistryChange handoff never
// fired and the controller's `componentRegistry` stayed undefined —
// inspectByCid returned undefined and why(cid) degraded to `unknown` on this
// route (kernel data plane consumption-side root cause).

const capturedRendererProps: Array<Record<string, unknown>> = [];

vi.mock('@nop-chaos/flux-react', async () => {
  const actual = await vi.importActual<typeof import('@nop-chaos/flux-react')>('@nop-chaos/flux-react');
  return {
    ...actual,
    createSchemaRenderer: () => (props: Record<string, unknown>) => {
      capturedRendererProps.push(props);
      return React.createElement('div', { 'data-testid': 'schema-renderer-stub' });
    },
  };
});

const { BooleanControlValueContractDemoPage } = await import(
  './pages/boolean-control-value-contract-demo.js'
);

function createStubController() {
  return {
    setRuntime: vi.fn(),
    setComponentRegistry: vi.fn(),
    setActionScope: vi.fn(),
    onActionError: vi.fn(),
  } as unknown as import('@nop-chaos/nop-debugger').NopDebuggerController;
}

describe('boolean-control-value-contract page debugger wiring', () => {
  it('hands runtime / componentRegistry / actionScope to the controller', async () => {
    const controller = createStubController();
    render(React.createElement(BooleanControlValueContractDemoPage, { debuggerController: controller, onBack: () => undefined }));

    await Promise.resolve();
    expect(capturedRendererProps.length).toBeGreaterThan(0);
    const props = capturedRendererProps[capturedRendererProps.length - 1];

    expect(typeof props.onRuntimeChange).toBe('function');
    expect(typeof props.onComponentRegistryChange).toBe('function');
    expect(typeof props.onActionScopeChange).toBe('function');

    (props.onRuntimeChange as (runtime: unknown) => void)({ id: 'rt' });
    (props.onComponentRegistryChange as (registry: unknown) => void)({ id: 'reg' });
    (props.onActionScopeChange as (scope: unknown) => void)({ id: 'scope' });

    expect(controller.setRuntime).toHaveBeenCalledWith({ id: 'rt' });
    expect(controller.setComponentRegistry).toHaveBeenCalledWith({ id: 'reg' });
    expect(controller.setActionScope).toHaveBeenCalledWith({ id: 'scope' });

    cleanup();
  });

  it('stays inert (no crash) when no controller is provided', () => {
    expect(() =>
      render(React.createElement(BooleanControlValueContractDemoPage, { onBack: () => undefined })),
    ).not.toThrow();
    cleanup();
  });
});
