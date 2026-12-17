import { describe, expect, it } from 'vitest';
import React from 'react';
import { bindComponent, installBindings, resolveRendererComponent, toRendererBindings } from './renderer-binding.js';
import { createRendererRegistry } from '@nop-chaos/flux-core';

function Stub(props: Record<string, unknown>) {
  return React.createElement('div', { 'data-stub': String(props['name'] ?? '') });
}

const definition = { type: 'smoke-stub', json: { type: 'smoke-stub' } } as never;

describe('flux-react-bindings', () => {
  it('toRendererBindings accepts bindComponent pairs and installBindings registers them', () => {
    const binding = bindComponent(definition, Stub as never);
    const bindings = toRendererBindings([binding]);
    expect(bindings).toHaveLength(1);
    expect(bindings[0]?.definition).toBe(definition);
    expect(bindings[0]?.component).toBe(binding.component);

    installBindings(createRendererRegistry(), bindings);
    const resolved = resolveRendererComponent(binding.definition);
    expect(typeof resolved).toBe('function');
  });
});
