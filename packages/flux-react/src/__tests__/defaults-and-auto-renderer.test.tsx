import { describe, expect, it, vi } from 'vitest';
import type {
  ExecutableApiRequest,
  RendererRegistry,
} from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createDefaultEnv, createDefaultRegistry } from '../defaults.js';
import { installBindings, resolveRendererComponent } from '@nop-chaos/flux-react-bindings';

describe('defaults and renderer component resolution', () => {
  it('creates default env and allows input overrides', async () => {
    const notify = vi.fn();
    const env = createDefaultEnv({ notify });

    expect(
      await env.fetcher<{ ok: true }>({ url: '/api/demo' } as ExecutableApiRequest, {} as any),
    ).toEqual({
      status: 0,
      data: null,
    });
    expect(
      await env.fetcher<{ ok: true }>(
        { url: 'https://example.com' } as ExecutableApiRequest,
        {} as any,
      ),
    ).toEqual({ status: 0, data: null });

    env.notify?.('info', 'message');
    expect(notify).toHaveBeenCalledWith('info', 'message');
  });

  it('resolves wrap:true field-family components unstamped and memoizes the stamped wrapper per definition', () => {
    const component = () => null;
    // 字段族（wrap:true）：原样返回，锚点由 FieldFrame 帧根承担。
    const fieldFamilyDef = { type: 'a', wrap: true } as const;
    installBindings(createRendererRegistry(), [{ definition: fieldFamilyDef, component }]);
    expect(resolveRendererComponent(fieldFamilyDef)).toBe(component);

    // 非字段族：包装且同一 definition 重复 resolve 返回同一包装（渲染身份语义）。
    const plainDef = { type: 'b' } as const;
    installBindings(createRendererRegistry(), [{ definition: plainDef, component }]);
    const wrappedOnce = resolveRendererComponent(plainDef);
    expect(typeof wrappedOnce).toBe('function');
    expect(resolveRendererComponent(plainDef)).toBe(wrappedOnce);

    const registry = createDefaultRegistry([{ definition: { type: 'y' }, component }]);
    expect(registry.get('y')).toBeTruthy();
  });

  it('accepts bare definitions in core registries; component resolution is install-side (M1a Phase 2)', () => {
    const registry = createRendererRegistry() as RendererRegistry;
    const definition = { type: 'plain' };

    registry.register(definition);
    expect(registry.get('plain')).toBe(definition);

    // A definition without an installed binding resolves to undefined —
    // the render path turns that into a loud error instead of a silent
    // undefined component (node-renderer-resolved throw).
    expect(resolveRendererComponent(definition)).toBeUndefined();
  });

});
