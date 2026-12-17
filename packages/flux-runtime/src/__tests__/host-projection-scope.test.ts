import { describe, expect, it, vi } from 'vitest';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createRendererRuntime } from '../index.js';
import { toRendererBindings, installBindings } from '@nop-chaos/flux-react-bindings';
import { env } from './test-fixtures.js';

describe('createRendererRuntime host projection scope', () => {
  it('replaces projected host snapshots instead of merging stale keys', () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([])),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({ pageValue: 'root' });
    const hostScope = runtime.createHostProjectionScope({
      parentScope: page.scope,
      projection: {
        host: { status: 'ready' },
        stale: 'remove-me',
      },
      path: '$.body[0]',
      scopeLabel: 'host',
    });

    expect(hostScope.readOwn()).toEqual({
      host: { status: 'ready' },
      stale: 'remove-me',
    });

    hostScope.replace?.({
      host: { status: 'updated' },
    });

    expect(hostScope.readOwn()).toEqual({
      host: { status: 'updated' },
    });
    expect(JSON.stringify(hostScope.materializeVisible())).not.toContain('remove-me');
  });

  it('sanitizes dangerous keys from replaced projections (P1-MA2.1-002)', () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([])),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({ pageValue: 'root' });
    const hostScope = runtime.createHostProjectionScope({
      parentScope: page.scope,
      projection: { safe: 1 },
      path: '$.body[0]',
      scopeLabel: 'host',
    });

    // A projection carrying a `__proto__` own key must not poison the scope:
    // the dangerous key is stripped before it ever reaches the snapshot store.
    const polluted: Record<string, unknown> = JSON.parse('{"__proto__": {"injected": "pwn"}, "safe": 2}');
    hostScope.replace?.(polluted);

    const view = hostScope.readVisible() as Record<string, unknown>;
    expect((view as { injected?: string }).injected).toBeUndefined();
    expect((Object.getPrototypeOf(view) as { injected?: string }).injected).toBeUndefined();
    expect(view.safe).toBe(2);
  });

  it('rejects writes to projected host fields while allowing local writes', () => {
    const runtime = createRendererRuntime({
      registry: createRendererRegistry([]),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({ pageValue: 'root' });
    const hostScope = runtime.createHostProjectionScope({
      parentScope: page.scope,
      projection: {
        host: { status: 'ready' },
      },
      path: '$.body[0]',
      scopeLabel: 'host',
    });

    expect(() => hostScope.update('host.status', 'mutated')).toThrow(
      'Cannot write projected host field: host.status',
    );

    hostScope.update('local.note', 'ok');

    expect(hostScope.materializeVisible()).toMatchObject({
      pageValue: 'root',
      host: { status: 'ready' },
      local: { note: 'ok' },
    });
  });

  it('publishes nested changed paths when replacing projected host snapshots', () => {
    const runtime = createRendererRuntime({
      registry: createRendererRegistry([]),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({ pageValue: 'root' });
    const hostScope = runtime.createHostProjectionScope({
      parentScope: page.scope,
      projection: {
        designer: {
          selection: { kind: 'node', id: 'n1' },
          status: 'ready',
        },
      },
      path: '$.body[0]',
      scopeLabel: 'host',
    });
    const listener = vi.fn<(change: any) => void>();
    hostScope.store?.subscribe(listener);

    hostScope.replace?.({
      designer: {
        selection: { kind: 'edge', id: 'e1' },
        status: 'ready',
      },
    });

    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'replace',
        paths: ['designer.selection.id', 'designer.selection.kind'],
      }),
    );
  });
});
