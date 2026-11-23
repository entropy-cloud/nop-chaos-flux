import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { RendererComponentProps } from '@nop-chaos/flux-core';

const registerReaction = vi.fn(() => ({
  dispose: vi.fn(),
}));

vi.mock('@nop-chaos/flux-react', () => ({
  // M1a Phase 2 install-channel stubs: definition modules imported through
  // the mock chain construct bindings; these tests never render via install.
  bindComponent: (definition: unknown, component: unknown) => ({ definition, component }),
  toRendererBindings: (entries: { definition?: unknown }[]) =>
    entries.map((entry) => ('definition' in entry ? entry : { definition: entry, component: (entry as { component: unknown }).component })),
    asReactNode: (value: unknown) => value as object,
  useRendererRuntime: () => ({ registerReaction }),
  useRenderScope: () => ({ scopeId: 'test-scope' }),
}));

import { ReactionRenderer } from './reaction.js';

function createProps(): RendererComponentProps<any> {
  return {
    id: 'reaction-node',
    type: 'reaction',
    node: { scope: { scopeId: 'node-scope' } },
    templateNode: {},
    props: {},
    meta: {},
    events: {},
    helpers: {
      dispatch: vi.fn(),
    },
    regions: {},
  } as unknown as RendererComponentProps<any>;
}

describe('ReactionRenderer', () => {
  it('throws when compiled reaction metadata is missing', () => {
    expect(() => render(<ReactionRenderer {...createProps()} />)).toThrow(
      /requires compiledReaction/,
    );
    expect(registerReaction).not.toHaveBeenCalled();
  });
});
