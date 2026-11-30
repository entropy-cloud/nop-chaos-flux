import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { RendererComponentProps } from '@nop-chaos/flux-core';
import { Button } from '@nop-chaos/ui';
import { createSchemaRenderer, toRendererBindings, type RendererBindingInput } from '../index.js';
import {
  env,
  pageRenderer,
  probeInputRenderer,
  sharedFormulaCompiler,
} from '../test-support-probes.js';

const eventButtonRenderer: RendererBindingInput = {
  type: 'button',
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
    },
  },
  component: (props: RendererComponentProps) => (
    <Button
      type="button"
      data-testid={props.meta.testid || undefined}
      onClick={(event) => void props.events.onClick?.(event)}
    >
      {String(props.props.label ?? 'Button')}
    </Button>
  ),
};

const SchemaRenderer = createSchemaRenderer(
  toRendererBindings([pageRenderer, eventButtonRenderer, probeInputRenderer]),
);

describe('DialogHost focus management contract (P1-MA3.3-001)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('moves focus inside openDialog and restores focus to trigger on Escape even when trigger was not pre-focused', async () => {
    render(
      <SchemaRenderer
        schemaUrl="test://dialog-focus-return.json"
        schema={{
          type: 'page',
          body: [
            {
              type: 'button',
              label: '新增',
              testid: 'btn-add',
              onClick: {
                action: 'openDialog',
                args: {
                  title: '新增用户',
                  testid: 'user-add-dialog',
                  body: [
                    { type: 'probe-input', name: 'name', testid: 'field-name' },
                    {
                      type: 'button',
                      label: '取消',
                      testid: 'btn-cancel',
                      onClick: { action: 'closeSurface' },
                    },
                  ],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );

    const addBtn = screen.getByTestId('btn-add');
    // Simulate macOS WebKit/IAB click or programmatic click where activeElement stays BODY.
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(addBtn);

    const dialog = await screen.findByTestId('user-add-dialog');
    await waitFor(
      () => {
        expect(dialog.contains(document.activeElement)).toBe(true);
      },
      { timeout: 300 },
    );

    fireEvent.keyDown(document.activeElement ?? dialog, { key: 'Escape', code: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('user-add-dialog')).toBeNull();
    });

    await waitFor(
      () => {
        expect(document.activeElement).toBe(addBtn);
      },
      { timeout: 300 },
    );
  });

  it('moves focus inside openDialog and restores focus to trigger on Escape even when rAF is stalled', async () => {
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(() => 0);
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => undefined);

    render(
      <SchemaRenderer
        schemaUrl="test://dialog-focus-stalled-raf.json"
        schema={{
          type: 'page',
          body: [
            {
              type: 'button',
              label: '新增',
              testid: 'btn-add-stalled',
              onClick: {
                action: 'openDialog',
                args: {
                  title: '新增用户',
                  testid: 'stalled-dialog',
                  body: [{ type: 'probe-input', name: 'name', testid: 'field-name' }],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );

    const addBtn = screen.getByTestId('btn-add-stalled');
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(addBtn);

    const dialog = await screen.findByTestId('stalled-dialog');
    await waitFor(
      () => {
        expect(dialog.contains(document.activeElement)).toBe(true);
      },
      { timeout: 300 },
    );

    fireEvent.keyDown(document.activeElement ?? dialog, { key: 'Escape', code: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('stalled-dialog')).toBeNull();
    });

    await waitFor(
      () => {
        expect(document.activeElement).toBe(addBtn);
      },
      { timeout: 300 },
    );
  });

  it('restores focus layer-by-layer across stacked dialogs on Escape', async () => {
    render(
      <SchemaRenderer
        schemaUrl="test://dialog-focus-stacked.json"
        schema={{
          type: 'page',
          body: [
            {
              type: 'button',
              label: '打开外层',
              testid: 'btn-outer',
              onClick: {
                action: 'openDialog',
                args: {
                  title: '外层弹窗',
                  testid: 'outer-dialog',
                  body: [
                    {
                      type: 'button',
                      label: '打开内层',
                      testid: 'btn-inner',
                      onClick: {
                        action: 'openDialog',
                        args: {
                          title: '内层弹窗',
                          testid: 'inner-dialog',
                          body: [{ type: 'probe-input', name: 'inner', testid: 'inner-input' }],
                        },
                      },
                    },
                  ],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );

    const outerBtn = screen.getByTestId('btn-outer');
    fireEvent.click(outerBtn);

    const outerDialog = await screen.findByTestId('outer-dialog');
    await waitFor(
      () => {
        expect(outerDialog.contains(document.activeElement)).toBe(true);
      },
      { timeout: 300 },
    );

    const innerBtn = screen.getByTestId('btn-inner');
    fireEvent.click(innerBtn);

    const innerDialog = await screen.findByTestId('inner-dialog');
    await waitFor(
      () => {
        expect(innerDialog.contains(document.activeElement)).toBe(true);
      },
      { timeout: 300 },
    );

    fireEvent.keyDown(document.activeElement ?? innerDialog, { key: 'Escape', code: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('inner-dialog')).toBeNull();
    });
    await waitFor(
      () => {
        expect(document.activeElement).toBe(innerBtn);
      },
      { timeout: 300 },
    );

    fireEvent.keyDown(document.activeElement ?? outerDialog, { key: 'Escape', code: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('outer-dialog')).toBeNull();
    });
    await waitFor(
      () => {
        expect(document.activeElement).toBe(outerBtn);
      },
      { timeout: 300 },
    );
  });

  it('leaves focus on document.body intentionally when opened without a focusable trigger instead of jumping to a stale prior trigger', async () => {
    const noEventButtonRenderer: RendererBindingInput = {
      type: 'no-event-button',
      slots: {
        onClick: {
          key: 'onClick',
          kind: 'event',
        },
      },
      component: (props: RendererComponentProps) => (
        <Button
          type="button"
          data-testid={props.meta.testid || undefined}
          onClick={() => void props.events.onClick?.()}
        >
          {String(props.props.label ?? 'NoEvent')}
        </Button>
      ),
    };
    const LocalRenderer = createSchemaRenderer(
      toRendererBindings([pageRenderer, eventButtonRenderer, noEventButtonRenderer, probeInputRenderer]),
    );

    render(
      <LocalRenderer
        schemaUrl="test://dialog-focus-no-stale.json"
        schema={{
          type: 'page',
          body: [
            {
              type: 'button',
              label: '先开后关',
              testid: 'btn-first',
              onClick: {
                action: 'openDialog',
                args: {
                  title: '第一个弹窗',
                  testid: 'first-dialog',
                  body: [{ type: 'probe-input', name: 'a', testid: 'field-a' }],
                },
              },
            },
            {
              type: 'no-event-button',
              label: '无事件打开',
              testid: 'btn-second',
              onClick: {
                action: 'openDialog',
                args: {
                  title: '第二个弹窗',
                  testid: 'second-dialog',
                  body: [{ type: 'probe-input', name: 'b', testid: 'field-b' }],
                },
              },
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );

    // 1. Open and close first dialog so Base UI's module-global previouslyFocusedElements has btn-first.
    const firstBtn = screen.getByTestId('btn-first');
    firstBtn.focus();
    fireEvent.click(firstBtn);
    const firstDialog = await screen.findByTestId('first-dialog');
    await waitFor(() => expect(firstDialog.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement ?? firstDialog, { key: 'Escape', code: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('first-dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(firstBtn));

    // 2. Blur back to body, then open second dialog without passing any DOM trigger event.
    firstBtn.blur();
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(screen.getByTestId('btn-second'));
    const secondDialog = await screen.findByTestId('second-dialog');
    await waitFor(() => expect(secondDialog.contains(document.activeElement)).toBe(true));

    // 3. Closing second dialog must NOT jump to stale btn-first; focus intentionally settles on BODY.
    fireEvent.keyDown(document.activeElement ?? secondDialog, { key: 'Escape', code: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('second-dialog')).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(document.activeElement).toBe(document.body);
  });
});
