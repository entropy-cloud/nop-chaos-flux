// M2 Phase 3 discriminating tests (plan 2026-11-26-mmr-m2, roadmap §3 M2):
// error domain split — locatable compile failures become `error` CompiledNodes
// with the three-branch consumer contract (monitor emit, strict fail-fast,
// prod data-flux-compile-error placeholder); contract errors keep throwing.
import { setFailOnSchemaDiagnosticsGlobal } from '@nop-chaos/flux-core';
import React from 'react';
import { installBindings, toRendererBindings } from '@nop-chaos/flux-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { RuntimeContext, ScopeContext, MonitorContext } from '../contexts.js';
import { RenderNodes } from '../helpers.js';
import {
  createExpressionCompiler,
  createFormulaCompiler,
  createRendererRegistry,
  createRendererRuntime,
  env,
  textRenderer,
} from '../test-support-probes.js';

function makeRuntime(strictMode: boolean) {
  return createRendererRuntime({
    registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
    env,
    strictMode,
    expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
  });
}

afterEach(() => {
  setFailOnSchemaDiagnosticsGlobal(true);
});

describe('compile error domain (M2 Phase 3)', () => {
  it('produces an error node for an unknown renderer (locatable path, lenient compile)', () => {
    const runtime = makeRuntime(false);
    const compiled = runtime.compile({ type: 'no-such-renderer' } as never);
    expect(compiled.node).not.toBeNull();
    expect(compiled.node!.kind).toBe('error');
    if (compiled.node!.kind === 'error') {
      expect(compiled.node!.path).toBe('$');
      expect(compiled.node!.diagnostics[0]!.code).toBe('unknown-renderer-type');
    }
  });

  it('produces an error node for an invalid schema root', () => {
    const runtime = makeRuntime(false);
    const compiled = runtime.compile(42 as never);
    expect(compiled.node).not.toBeNull();
    expect(compiled.node!.kind).toBe('error');
    if (compiled.node!.kind === 'error') {
      expect(compiled.node!.diagnostics[0]!.code).toBe('invalid-root');
    }
  });

  it('produces an empty node with reason no-input for an empty array root', () => {
    const runtime = makeRuntime(false);
    const compiled = runtime.compile([] as never);
    expect(compiled.arity).toBe('many');
    expect(compiled.node).not.toBeNull();
    expect(compiled.node!.kind).toBe('empty');
    if (compiled.node!.kind === 'empty') {
      expect(compiled.node!.reason).toBe('no-input');
    }
  });

  it('keeps contract errors throwing (compileNode boundary, no CompiledSchema channel)', () => {
    const runtime = makeRuntime(false);
    expect(() =>
      runtime.schemaCompiler.compileNode(
        { type: 'no-such-renderer' } as never,
        { path: '$' } as never,
      ),
    ).toThrow(/Renderer not found/);
  });

  it('strict dev path fails fast when rendering an error node', () => {
    setFailOnSchemaDiagnosticsGlobal(true);
    const runtime = makeRuntime(true);
    const compiled = runtime.compile({ type: 'no-such-renderer' } as never);
    const page = runtime.createPageRuntime({});

    expect(() =>
      render(
        <RuntimeContext.Provider value={runtime}>
          <ScopeContext.Provider value={page.scope}>
            <RenderNodes input={compiled as never} />
          </ScopeContext.Provider>
        </RuntimeContext.Provider>,
      ),
    ).toThrow(/Schema compile failed/);
  });

  it('prod path renders the data-flux-compile-error placeholder with diagnostic attributes', () => {
    setFailOnSchemaDiagnosticsGlobal(false);
    const runtime = makeRuntime(false);
    const compiled = runtime.compile({ type: 'no-such-renderer' } as never);
    const page = runtime.createPageRuntime({});

    const { container } = render(
      <RuntimeContext.Provider value={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <RenderNodes input={compiled as never} />
        </ScopeContext.Provider>
      </RuntimeContext.Provider>,
    );

    const anchor = container.querySelector('[data-flux-compile-error]');
    expect(anchor).not.toBeNull();
    expect(anchor!.getAttribute('data-flux-compile-error-path')).toBe('$');
    expect(anchor!.getAttribute('data-flux-compile-error-codes')).toBe('unknown-renderer-type');
  });

  it('emits the RendererMonitor error variant (phase compile, path + diagnostics) once per mount', () => {
    setFailOnSchemaDiagnosticsGlobal(false);
    const runtime = makeRuntime(false);
    const compiled = runtime.compile({ type: 'no-such-renderer' } as never);
    const page = runtime.createPageRuntime({});
    const monitor = vi.fn();

    const { container } = render(
      <MonitorContext.Provider value={monitor}>
        <RuntimeContext.Provider value={runtime}>
          <ScopeContext.Provider value={page.scope}>
            <RenderNodes input={compiled as never} />
          </ScopeContext.Provider>
        </RuntimeContext.Provider>
      </MonitorContext.Provider>,
    );

    expect(container.querySelector('[data-flux-compile-error]')).not.toBeNull();
    expect(monitor).toHaveBeenCalledTimes(1);
    const event = monitor.mock.calls[0]![0] as {
      type: string;
      phase: string;
      path?: string;
      details?: { diagnostics?: unknown[] };
    };
    expect(event.type).toBe('error');
    expect(event.phase).toBe('compile');
    expect(event.path).toBe('$');
    expect(Array.isArray(event.details?.diagnostics)).toBe(true);
  });
});
