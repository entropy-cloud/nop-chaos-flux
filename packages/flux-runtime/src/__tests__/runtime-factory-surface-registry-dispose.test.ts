import { describe, expect, it } from 'vitest';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createRendererRuntime } from '../index.js';
import { __getSurfaceChildScopeFactoryRegistrySizeForTests } from '../state-kernel/surface.js';
import { toRendererBindings, installBindings, bindComponent } from '@nop-chaos/flux-react-bindings';
import { textRenderer, env } from './test-fixtures.js';

// WI10 (WI6 audit observation): `createRendererRuntime` registers its
// `createChildScope` as the surface child-scope factory keyed by the runtime
// id in the module-level surface registry. `dispose()` must unregister that
// entry — otherwise every created runtime stays retained (with its whole
// object graph) through the factory closure after disposal.
describe('createRendererRuntime - surface child-scope factory registry dispose', () => {
  it('unregisters the runtime factory entry on dispose (no registry growth across cycles)', () => {
    const registry = installBindings(
      createRendererRegistry(),
      toRendererBindings([bindComponent(textRenderer, () => null)]),
    );

    const baseline = __getSurfaceChildScopeFactoryRegistrySizeForTests();

    const runtimes = Array.from({ length: 5 }, () =>
      createRendererRuntime({ registry, env }),
    );
    expect(__getSurfaceChildScopeFactoryRegistrySizeForTests()).toBe(baseline + 5);

    for (const runtime of runtimes) {
      runtime.dispose();
    }
    expect(__getSurfaceChildScopeFactoryRegistrySizeForTests()).toBe(baseline);
  });
});
