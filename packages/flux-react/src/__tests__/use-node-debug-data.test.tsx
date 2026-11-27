// M3 Phase 3 discriminator (plan 2026-11-27-mmr-m3): the #6 debug channel's
// fieldName chain terminates at the resolved-props channel. The former
// `schema.name` raw-tree fallback is deleted — when the resolved props carry no
// `name` (e.g. an undeclared key skipped by the compiler), sourceHints.fieldName
// stays undefined instead of leaking the raw authored tree.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import type { RendererBindingInput } from '@nop-chaos/flux-react';
import { createSchemaRenderer, toRendererBindings } from '@nop-chaos/flux-react';
import { env, pageRenderer, textRenderer } from '../test-support-core.js';

afterEach(cleanup);

const namedInputRenderer: RendererBindingInput = {
  type: 'named-input',
  component: (props: any) => (
    <input aria-label={String(props.props.name ?? '')} name={String(props.props.name ?? '')} />
  ),
  slots: {
    name: {
      key: 'name',
      kind: 'prop',
      shape: { kind: 'string' },
    },
  },
};

interface DebugSourceHints {
  fieldName?: string;
}

async function captureDebugData(schema: Record<string, unknown>): Promise<DebugSourceHints[]> {
  const onComponentRegistryChange = vi.fn();
  const SchemaRenderer = createSchemaRenderer(
    toRendererBindings([pageRenderer, textRenderer, namedInputRenderer]),
  );

  render(
    <SchemaRenderer
      schemaUrl="test://m3-debug-fallback.json"
      schema={{ type: 'page', body: [schema] } as never}
      env={env}
      formulaCompiler={createFormulaCompiler()}
      onComponentRegistryChange={onComponentRegistryChange}
    />,
  );

  await waitFor(() => expect(onComponentRegistryChange).toHaveBeenCalledTimes(1));
  const registry = onComponentRegistryChange.mock.calls[0][0];
  const setHandleDebugDataSpy = vi.spyOn(registry, 'setHandleDebugData');
  registry.setDebugEnabled?.(true);

  await waitFor(() => expect(setHandleDebugDataSpy).toHaveBeenCalled());
  return setHandleDebugDataSpy.mock.calls.map(
    (call) => (call[1] as { sourceHints?: DebugSourceHints }).sourceHints ?? {},
  );
}

describe('M3 Phase 3: node debug fieldName chain endpoint (#6 schema.name fallback deleted)', () => {
  it('keeps the resolved-props name channel working', async () => {
    const hints = await captureDebugData({
      type: 'named-input',
      name: 'keyword',
    });
    expect(hints.some((hint) => hint.fieldName === 'keyword')).toBe(true);
  });

  it('terminates at undefined when the resolved name is not a string (raw tree no longer leaks)', async () => {
    // `name` is a BaseSchema-level prop; when its expression resolves to a
    // non-string (null here), the resolved-props channel yields a non-string
    // and the chain must terminate at undefined. The former schema.name
    // fallback leaked the RAW authored template string ('${nameVar}') into the
    // debug face — that is exactly the leak this deletion removes.
    const onComponentRegistryChange = vi.fn();
    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([pageRenderer, textRenderer, namedInputRenderer]),
    );

    render(
      <SchemaRenderer
        schemaUrl="test://m3-debug-fallback-null.json"
        schema={
          {
            type: 'page',
            body: [{ type: 'text', name: '${nameVar}', text: 'null-named' }],
          } as never
        }
        data={{ nameVar: null }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
        onComponentRegistryChange={onComponentRegistryChange}
      />,
    );

    await waitFor(() => expect(onComponentRegistryChange).toHaveBeenCalledTimes(1));
    const registry = onComponentRegistryChange.mock.calls[0][0];
    const setHandleDebugDataSpy = vi.spyOn(registry, 'setHandleDebugData');
    registry.setDebugEnabled?.(true);

    await waitFor(() => expect(setHandleDebugDataSpy).toHaveBeenCalled());
    const fieldNames = setHandleDebugDataSpy.mock.calls.map(
      (call) => (call[1] as { sourceHints?: { fieldName?: string } }).sourceHints?.fieldName,
    );
    expect(fieldNames).not.toContain('${nameVar}');
    expect(fieldNames).not.toContain('nameVar');
  });
});
