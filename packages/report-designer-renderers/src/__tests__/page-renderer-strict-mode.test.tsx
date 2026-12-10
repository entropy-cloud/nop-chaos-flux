import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import {
  createSchemaRenderer,
  createDefaultRegistry,
  useScopeSelector,
} from '@nop-chaos/flux-react';
import { createEmptyDocument } from '@nop-chaos/spreadsheet-core';
import { createReportTemplateDocument, type FieldSourceSnapshot } from '@nop-chaos/report-designer-core';
import { defineReportDesignerPageSchema, registerReportDesignerRenderers } from '../index.js';
import { toRendererBindings } from '@nop-chaos/flux-react';
import {
  createRuntimeConfig,
  env,
  pageRenderer,
  actionButtonRenderer,
  textRenderer,
} from '../__tests__/page-renderer.test-support.js';

// React StrictMode double-mounts effects (dev default, HMR). The page renderer
// used to dispose its memoized designer core in the effect cleanup, which killed
// the core on the simulated unmount: the remount's initialize() no-ops
// (`disposed`), so field sources never load and selection mirroring stops.
// Regression: cores survive StrictMode remounts and still initialize.

const fieldSources: FieldSourceSnapshot[] = [
  {
    id: 'orders',
    label: 'Orders Dataset',
    groups: [
      {
        id: 'basic',
        label: 'Basic Fields',
        expanded: true,
        fields: [{ id: 'orderId', label: 'Order ID', path: 'orders.orderId', fieldType: 'number' }],
      },
    ],
  },
];

function FieldSourceProbe() {
  const raw = useScopeSelector((data: Record<string, unknown>) => data.fieldSources);
  return (
    <span data-testid="field-source-probe">
      {String(Array.isArray(raw) ? raw.length : -1)}
    </span>
  );
}

const fieldSourceProbeRenderer = {
  type: 'field-source-probe',
  component: FieldSourceProbe,
};

describe('ReportDesignerPageRenderer under React StrictMode', { timeout: 15000 }, () => {
  it('keeps the designer core alive across StrictMode double-mount and loads field sources', async () => {
    const spreadsheet = createEmptyDocument('strict-mode-probe');
    const document = createReportTemplateDocument(spreadsheet, 'Strict Mode Report');
    const schema = defineReportDesignerPageSchema({
      type: 'report-designer-page',
      document,
      config: createRuntimeConfig({
        fieldSources: fieldSources.map((fs) => ({ ...fs, provider: undefined })),
      }),
      toolbar: [{ type: 'field-source-probe' }],
    });
    const registry = createDefaultRegistry(toRendererBindings([
      pageRenderer,
      actionButtonRenderer,
      textRenderer,
      fieldSourceProbeRenderer,
    ]));
    registerReportDesignerRenderers(registry);
    const SchemaRenderer = createSchemaRenderer();

    render(
      <React.StrictMode>
        <SchemaRenderer
          schemaUrl="test://strict-mode-probe"
          schema={schema}
          env={env}
          registry={registry}
          formulaCompiler={createFormulaCompiler()}
          data={{}}
        />
      </React.StrictMode>,
    );

    await waitFor(() => {
      expect(
        globalThis.document.querySelector('[data-testid="field-source-probe"]')?.textContent,
      ).toBe('1');
    });
  });

  it('disposes the designer core on real unmount and aborts in-flight loads (arm5 P1-MA1.5-014)', async () => {
    const signals: AbortSignal[] = [];
    const fieldSourceProvider = {
      id: 'slow-field-source',
      load: (_context: unknown, options?: { signal?: AbortSignal }) => {
        if (options?.signal) signals.push(options.signal);
        return new Promise<FieldSourceSnapshot[]>(() => {
          // Intentionally pending to observe abort on unmount
        });
      },
    };
    const spreadsheet = createEmptyDocument('dispose-on-unmount');
    const document = createReportTemplateDocument(spreadsheet, 'Unmount Report');
    const schema = defineReportDesignerPageSchema({
      type: 'report-designer-page',
      document,
      config: createRuntimeConfig({
        fieldSources: [
          { id: 'remote', label: 'Remote', provider: 'slow-field-source', groups: [] },
        ],
      }),
      adapters: {
        fieldSources: new Map([[fieldSourceProvider.id, fieldSourceProvider]]),
      },
    });
    const registry = createDefaultRegistry(
      toRendererBindings([pageRenderer, actionButtonRenderer, textRenderer]),
    );
    registerReportDesignerRenderers(registry);
    const SchemaRenderer = createSchemaRenderer();

    const { unmount } = render(
      <React.StrictMode>
        <SchemaRenderer
          schemaUrl="test://dispose-on-unmount"
          schema={schema}
          env={env}
          registry={registry}
          formulaCompiler={createFormulaCompiler()}
          data={{}}
        />
      </React.StrictMode>,
    );

    await waitFor(() => {
      expect(signals.length).toBeGreaterThan(0);
    });
    const activeSignal = signals[signals.length - 1];
    expect(activeSignal.aborted).toBe(false);

    unmount();

    await waitFor(() => {
      expect(activeSignal.aborted).toBe(true);
    });
  });

  it('disposes the previous designer core when replaced by a new document (arm5 P1-MA1.5-014)', async () => {
    const signals: AbortSignal[] = [];
    const fieldSourceProvider = {
      id: 'swap-field-source',
      load: (_context: unknown, options?: { signal?: AbortSignal }) => {
        if (options?.signal) signals.push(options.signal);
        return new Promise<FieldSourceSnapshot[]>(() => {
          // Intentionally pending to observe abort on core swap
        });
      },
    };
    const registry = createDefaultRegistry(
      toRendererBindings([pageRenderer, actionButtonRenderer, textRenderer]),
    );
    registerReportDesignerRenderers(registry);
    const SchemaRenderer = createSchemaRenderer();
    const formulaCompiler = createFormulaCompiler();

    const makeSchema = (docId: string) =>
      defineReportDesignerPageSchema({
        type: 'report-designer-page',
        document: createReportTemplateDocument(createEmptyDocument(docId), docId),
        config: createRuntimeConfig({
          fieldSources: [
            { id: 'remote', label: 'Remote', provider: 'swap-field-source', groups: [] },
          ],
        }),
        adapters: {
          fieldSources: new Map([[fieldSourceProvider.id, fieldSourceProvider]]),
        },
      });

    const { rerender, unmount } = render(
      <SchemaRenderer
        schemaUrl="test://swap-core"
        schema={makeSchema('doc-1')}
        env={env}
        registry={registry}
        formulaCompiler={formulaCompiler}
        data={{}}
      />,
    );

    await waitFor(() => {
      expect(signals).toHaveLength(1);
    });
    const firstSignal = signals[0];
    expect(firstSignal.aborted).toBe(false);

    rerender(
      <SchemaRenderer
        schemaUrl="test://swap-core"
        schema={makeSchema('doc-2')}
        env={env}
        registry={registry}
        formulaCompiler={formulaCompiler}
        data={{}}
      />,
    );

    await waitFor(() => {
      expect(firstSignal.aborted).toBe(true);
      expect(signals.length).toBeGreaterThanOrEqual(2);
    });
    const secondSignal = signals[signals.length - 1];
    expect(secondSignal.aborted).toBe(false);

    unmount();
    await waitFor(() => {
      expect(secondSignal.aborted).toBe(true);
    });
  });
});
