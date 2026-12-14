// M3 Phase 1 discriminator (plan 2026-11-27-mmr-m3, roadmap §3 M3): the same
// dialog action (expression-bearing body) opened → closed → reopened must
// compile the body schema exactly once — the P14 identity cache dedupes
// reopen compiles because the body leaf is reference-stable through
// evaluateActionArgs (plan-recorded probe evidence). Gate criterion
// (pre-adjudicated in the plan): reopen delta = 0 → P14 channel pinned;
// delta > 0 → surface-level WeakMap fallback required.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import React from 'react';
import { createSchemaRenderer } from '../schema-renderer.js';
import { toRendererBindings } from '@nop-chaos/flux-react-bindings';
import type { RendererRuntime } from '@nop-chaos/flux-core';
import {
  buttonRenderer,
  createFormulaCompiler,
  env,
  pageRenderer,
  textRenderer,
} from '../test-support-probes.js';

describe('M3 Phase 1: dialog reopen compile-once discriminator', () => {
  it('reopening the same dialog action does not recompile the body', async () => {
    let capturedRuntime: RendererRuntime | null = null;
    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([pageRenderer, buttonRenderer, textRenderer]),
    );

    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={
          {
            type: 'page',
            body: [
              {
                type: 'button',
                label: 'opener',
                onClick: {
                  action: 'openDialog',
                  args: {
                    title: 'Dialog ${1 + 1}',
                    body: [{ type: 'text', text: 'dialog body ${1 + 2}' }],
                  },
                },
              },
            ],
          } as never
        }
        env={env}
        formulaCompiler={createFormulaCompiler()}
        onRuntimeChange={(runtime) => {
          capturedRuntime = runtime;
        }}
      />,
    );

    expect(capturedRuntime).not.toBeNull();
    const runtime = capturedRuntime as unknown as RendererRuntime;

    let compileCount = 0;
    const inner = runtime.schemaCompiler.compile.bind(runtime.schemaCompiler);
    (runtime.schemaCompiler as unknown as { compile: unknown }).compile = ((...args: unknown[]) => {
      compileCount += 1;
      return (inner as (...a: unknown[]) => unknown)(...args);
    }) as unknown as typeof runtime.schemaCompiler.compile;

    fireEvent.click(screen.getByText('opener'));
    await waitFor(() => expect(screen.getByText(/dialog body/)).toBeTruthy());
    await waitFor(() => expect(compileCount).toBeGreaterThan(0));
    const afterFirstOpen = compileCount;

    fireEvent.click(document.querySelector('[data-slot="dialog-close"]')!);
    await waitFor(() => expect(screen.queryByText(/dialog body/)).toBeNull());

    fireEvent.click(screen.getByText('opener'));
    await waitFor(() => expect(screen.getByText(/dialog body/)).toBeTruthy());
    const afterReopen = compileCount;

    console.log(
      'M3P1 first-open compiles =',
      afterFirstOpen,
      'reopen delta =',
      afterReopen - afterFirstOpen,
    );
    expect(afterReopen - afterFirstOpen).toBe(0);
    cleanup();
  });
});
