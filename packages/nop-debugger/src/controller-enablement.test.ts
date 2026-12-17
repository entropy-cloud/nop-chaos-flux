import { describe, expect, it } from 'vitest';
import type { RendererEnv } from '@nop-chaos/flux-core';
import { createNopDebugger } from './controller.js';

function createEnv(): RendererEnv {
  return {
    async fetcher<T>(api: Parameters<RendererEnv['fetcher']>[0]) {
      void api;
      return { status: 0, data: null as T };
    },
    notify(level, message) {
      void level;
      void message;
    },
  };
}

describe('debugger controller enablement contract', () => {
  // performance-design-requirements P6 / debugger-runtime.md enablement
  // baseline: enabled:false must stay a bounded no-op surface — no env
  // decoration, no event append work from any integration point, and the
  // automation/query APIs still answer (with empty history).
  it('disabled controller appends zero events across every integration point', () => {
    const controller = createNopDebugger({ id: 'enablement-disabled', enabled: false });

    const env = createEnv();
    const decorated = controller.decorateEnv(env);
    expect(decorated).toBe(env);

    const schema = { type: 'page' };
    expect(controller.plugin.beforeCompile?.(schema)).toBe(schema);
    const action = { action: 'submitForm' };
    expect(controller.plugin.beforeAction?.(action as never, {} as never)).toBe(action);

    controller.onActionError(new Error('disabled failure'), {
      runtime: {} as never,
      scope: {} as never,
      nodeInstance: {
        templateNode: { id: 'disabled-node', templatePath: 'body.0', rendererType: 'form' },
      } as never,
    });

    expect(controller.queryEvents()).toEqual([]);
    expect(controller.getSnapshot().events).toEqual([]);
    expect(controller.getLatestError()).toBeUndefined();
    expect(controller.getRecentFailures()).toEqual([]);
    expect(controller.getSnapshot().enabled).toBe(false);
  });

  it('enabled controller appends compile, action, and error events', () => {
    const controller = createNopDebugger({ id: 'enablement-enabled', enabled: true });

    controller.plugin.beforeCompile?.({ type: 'page' });
    controller.plugin.beforeAction?.(
      { action: 'submitForm' } as never,
      {
        nodeInstance: {
          templateNode: { id: 'enabled-node', templatePath: 'body.1', rendererType: 'form' },
        },
      } as never,
    );
    controller.onActionError(new Error('enabled failure'), {
      runtime: {} as never,
      scope: {} as never,
      nodeInstance: {
        templateNode: { id: 'enabled-node', templatePath: 'body.1', rendererType: 'form' },
      } as never,
    });

    const kinds = controller.queryEvents().map((event) => event.kind);
    expect(kinds).toContain('compile:start');
    expect(kinds).toContain('action:start');
    expect(kinds).toContain('error');
    expect(controller.getLatestError()).toBeDefined();
    expect(controller.getRecentFailures().length).toBeGreaterThan(0);
    expect(controller.getSnapshot().enabled).toBe(true);
  });

  // decorateDebuggerEnv returns the input env untouched when disabled — the
  // env identity is the structural proof that no fetcher/notify wrapping (and
  // therefore no api:request collection) is installed for disabled hosts.
  it('disabled decorateEnv does not intercept fetcher or notify calls', async () => {
    const controller = createNopDebugger({ id: 'enablement-disabled-env', enabled: false });
    const env = createEnv();

    const decorated = controller.decorateEnv(env);
    const response = await decorated.fetcher({ url: 'https://example.test/x' } as never, {} as never);
    expect(response).toEqual({ status: 0, data: null });
    expect(() => decorated.notify('info', 'disabled page note')).not.toThrow();

    expect(controller.queryEvents().filter((event) => event.kind === 'api:start')).toEqual([]);
    expect(controller.queryEvents().filter((event) => event.kind === 'notify')).toEqual([]);
  });
});
