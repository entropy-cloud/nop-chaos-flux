import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type {
  BaseSchema,
  ExecutableApiRequest,
  RendererComponentProps,
  RendererRegistry,
} from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createDefaultEnv, createDefaultRegistry } from '../defaults.js';
import { createAutoRendererComponent } from '../auto-renderer.js';
import {
  installBindings,
  resolveRendererComponent,
} from '../renderer-binding.js';

describe('defaults and auto renderer', () => {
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

  it('wraps react components into renderer components when needed', () => {
    function PlainComponent(props: Record<string, unknown>) {
      return (
        <button
          type="button"
          data-testid={String(props['data-testid'])}
          data-cid={String(props['data-cid'])}
          className={String(props.className)}
          disabled={Boolean(props.disabled)}
          onClick={() => (props.onClick as (() => void) | undefined)?.()}
        >
          {String(props.label ?? '')}
        </button>
      );
    }

    const Auto = createAutoRendererComponent(PlainComponent);
    const click = vi.fn();
    render(
      <Auto
        id="node-1"
        path="$.body[0]"
        props={{
          label: 'Run',
          disabled: false,
          className: 'x',
          testid: 'auto-btn',
          cid: 'cid-1',
        }}
        schema={{ type: 'button' } as BaseSchema}
        meta={{ disabled: false, className: 'x', testid: 'auto-btn', cid: 'cid-1' } as any}
        events={{ onClick: click as RendererComponentProps['events'][string] }}
        helpers={{} as any}
        regions={{}}
        reactions={{}}
        templateNode={{} as any}
        node={{} as any}
      />,
    );

    const btn = screen.getByTestId('auto-btn');
    expect(btn.getAttribute('data-cid')).toBe('cid-1');
    expect(btn.className).toContain('x');
    expect((btn as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(btn);
    expect(click).toHaveBeenCalled();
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

    const registry = createDefaultRegistry([
      { definition: { type: 'y' }, component },
    ]);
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

  it('skips undefined event handlers and omits empty ids', () => {
    const seen = vi.fn();

    function PlainComponent(props: Record<string, unknown>) {
      seen(props);
      return null;
    }

    const Auto = createAutoRendererComponent(PlainComponent);

    render(
      <Auto
        id="node-2"
        path="$.body[1]"
        props={{ label: 'Idle', disabled: false }}
        schema={{ type: 'button' } as BaseSchema}
        meta={{ disabled: false, className: undefined, testid: '', cid: '' } as any}
        events={{ onClick: undefined }}
        helpers={{} as any}
        regions={{}}
        reactions={{}}
        templateNode={{} as any}
        node={{} as any}
      />,
    );

    const props = seen.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(props.onClick).toBeUndefined();
    expect(props['data-testid']).toBeUndefined();
    expect(props['data-cid']).toBeUndefined();
  });
});
