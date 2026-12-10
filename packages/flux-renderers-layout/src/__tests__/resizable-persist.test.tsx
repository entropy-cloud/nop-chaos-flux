import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const capturedPanels: Array<{
  id?: string;
  defaultSize?: string | number;
  minSize?: string | number;
  maxSize?: string | number;
  collapsedSize?: string | number;
}> = [];
let capturedOnLayoutChanged: ((layout: Record<string, number>) => void) | undefined;

vi.mock('@nop-chaos/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nop-chaos/ui')>();
  return {
    ...actual,
    ResizablePanelGroup: ({
      children,
      onLayoutChanged,
      orientation,
    }: {
      children?: React.ReactNode;
      onLayoutChanged?: (layout: Record<string, number>) => void;
      orientation?: string;
    }) => {
      capturedOnLayoutChanged = onLayoutChanged;
      return (
        <div data-slot="resizable-panel-group" data-orientation={orientation}>
          {children}
        </div>
      );
    },
    ResizableHandle: () => <div data-slot="resizable-panel-handle" />,
    ResizablePanel: ({
      id,
      defaultSize,
      minSize,
      maxSize,
      collapsedSize,
      children,
    }: {
      id?: string;
      defaultSize?: string | number;
      minSize?: string | number;
      maxSize?: string | number;
      collapsedSize?: string | number;
      children?: React.ReactNode;
    }) => {
      capturedPanels.push({ id, defaultSize, minSize, maxSize, collapsedSize });
      return (
        <div
          data-slot="resizable-panel"
          data-panel-key={id}
          data-default-size={String(defaultSize ?? '')}
          data-collapsed-size={String(collapsedSize ?? '')}
        >
          {children}
        </div>
      );
    },
  };
});

import { createLayoutSchemaRenderer, env, formulaCompiler } from '../test-support.js';
import { resizableRendererBinding } from '../resizable-renderer-definition.js';

const SchemaRenderer = createLayoutSchemaRenderer([resizableRendererBinding]);

afterEach(() => {
  cleanup();
  capturedPanels.length = 0;
  capturedOnLayoutChanged = undefined;
});

describe('ResizableRenderer persistence & collapsedSize=0 regression (P1-MA1.4-003)', () => {
  it('restores persisted sizes from nested persistStatePath and preserves collapsedSize: 0', async () => {
    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://layout/resizable-persist-wired"
        schema={{
          type: 'page',
          body: [
            {
              type: 'resizable',
              direction: 'horizontal',
              persistStatePath: 'ui.splitSizes',
              panels: [
                {
                  key: 'left',
                  defaultSize: 20,
                  min: 10,
                  max: 80,
                  collapsible: true,
                  collapsedSize: 0,
                  body: [{ type: 'text', text: 'LEFT' }],
                },
                {
                  key: 'right',
                  defaultSize: 80,
                  min: 10,
                  max: 90,
                  body: [{ type: 'text', text: 'RIGHT' }],
                },
              ],
            },
          ],
        }}
        data={{ ui: { splitSizes: [42, 58] } }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => {
      expect(container.querySelector('[data-panel-key="left"]')).toBeTruthy();
    });

    const left = container.querySelector('[data-panel-key="left"]') as HTMLElement;
    const right = container.querySelector('[data-panel-key="right"]') as HTMLElement;
    expect(left.getAttribute('data-default-size')).toBe('42%');
    expect(right.getAttribute('data-default-size')).toBe('58%');
    expect(left.getAttribute('data-collapsed-size')).toBe('0%');
  });

  it('writes nested persistStatePath via scope.update so expressions on ui.splitSizes see updated sizes', async () => {
    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://layout/resizable-persist-write"
        schema={{
          type: 'page',
          body: [
            {
              type: 'resizable',
              direction: 'horizontal',
              persistStatePath: 'ui.splitSizes',
              panels: [
                { key: 'left', defaultSize: 30, body: [{ type: 'text', text: 'LEFT' }] },
                { key: 'right', defaultSize: 70, body: [{ type: 'text', text: 'RIGHT' }] },
              ],
            },
            {
              type: 'text',
              testid: 'persisted-readout',
              text: '${ui.splitSizes[0]}:${ui.splitSizes[1]}',
            },
          ],
        }}
        data={{ ui: { splitSizes: [30, 70] } }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => {
      expect(capturedOnLayoutChanged).toBeDefined();
    });

    act(() => {
      capturedOnLayoutChanged?.({ left: 35, right: 65 });
    });

    await waitFor(() => {
      expect(container.textContent).toContain('35:65');
    });
  });
});
